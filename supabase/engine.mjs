import {performance} from 'node:perf_hooks';
import {compileFunction} from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {transaction, readRows, encodeRow} from './db.mjs';
import {Workbook} from './workbook.mjs';
import {createAuthService, sessionRequired} from './services/auth.mjs';
import {createMaintenanceService} from './services/maintenance.mjs';
import * as maintenancePersistence from './repositories/maintenance.mjs';
import {createMaintenanceReadService, MaintenanceSnapshotChanged, NATIVE_MAINTENANCE_READ_VERSION} from './services/maintenance-read.mjs';

import {saveNativeMaintenanceOccurrence,NATIVE_OCCURRENCE_VERSION} from './services/maintenance-occurrence.mjs';
import {saveNativeMaintenanceForm,NATIVE_MAINTENANCE_WRITE_VERSION} from './services/maintenance-write.mjs';

const source = readFileSync(new URL('../Code.gs',import.meta.url),'utf8');
const readActions = new Set(compileFunction(source + '\nreturn ITSM_READ_ACTIONS;')());
const utilities = {
  getUuid: randomUUID,
  DigestAlgorithm: {SHA_256:'sha256'},
  computeDigest: (hash,value) => createHash(hash).update(value).digest(),
  base64EncodeWebSafe: data => Buffer.from(data).toString('base64url'),
  formatDate(value, zone, format) {
    const iso = new Date(value.getTime() + (zone === 'Asia/Manila' ? 28800000 : 0)).toISOString();
    const parts = {yyyy:iso.slice(0,4), MM:iso.slice(5,7), dd:iso.slice(8,10),
      HH:iso.slice(11,13), mm:iso.slice(14,16), ss:iso.slice(17,19), SSS:iso.slice(20,23)};
    return format.replace(/yyyy|MM|dd|HH|mm|ss|SSS|'[^']*'/g, k => parts[k] ?? k.slice(1,-1));
  }
};

// The progressive bootstrap was a separate Apps Script file. Rebuild the same
// response from the portal's existing authenticated read functions.
function getITSMBootstrap(request) {
  const profile = request.profile || 'full';
  const all = ['tickets','assets','repair_history','maintenance','dashboard'];
  const split = v => String(v || '').split(',').map(x=>x.trim()).filter(Boolean);
  const include = split(request.include);
  const exclude = split(request.exclude);
  const requestedDatasets = (include.length ? include : profile === 'initial' ? ['tickets','dashboard']
    : all.includes(profile) ? [profile] : all).filter(name=>!exclude.includes(name));
  const wants = name => requestedDatasets.includes(name);
  const loaded = {tickets:wants('tickets'),assets:wants('assets'),repairHistory:wants('repair_history'),maintenance:wants('maintenance')};
  const realtime = getRealtimeState();
  const assets = loaded.assets ? getAssets(request) : null;
  const forms = loaded.maintenance ? getMaintenanceForms({role:'shared'}) : null;
  if (assets?.success === false || forms?.success === false) throw new Error('Bootstrap load failed');
  return {success:true, generatedAt:new Date().toISOString(), profile, requestedDatasets, loaded,
    realtime, revisions:realtime.domains, dashboard:wants('dashboard') ? getDashboardMetrics(request) : {},
    tickets:loaded.tickets ? getTickets(request) : [], assets:assets?.assets || [],
    repairHistory:loaded.repairHistory ? getRepairHistory(request) : [], maintenance:forms?.records || []};
}

// Compile only trusted files. Browser input enters through a JSON string parameter.
const execute = compileFunction(source + '\n' + getITSMBootstrap.toString() +
  '\nreturn doPost({postData:{contents:body}});',
  ['body','SpreadsheetApp','PropertiesService','LockService','Utilities','Session','ContentService','CacheService','Logger']);

function dispatch(body, workbook, properties) {
  const propertiesApi = {
    getProperty: k => Object.hasOwn(properties,k) ? properties[k] : null,
    getProperties: () => ({...properties}),
    setProperty: (k,v) => { properties[k]=String(v); },
    setProperties: obj => Object.assign(properties,obj),
    deleteProperty: k => { delete properties[k]; }
  };
  // SQL takes the transaction lock before dispatch. Request-local caches never
  // outlive a commit or leak records across portal sessions.
  const cache = new Map();
  const result = execute(body,
    {openById:()=>workbook, flush(){}, WrapStrategy:{CLIP:'CLIP',WRAP:'WRAP'}},
    {getScriptProperties:()=>propertiesApi},
    {getScriptLock:()=>({tryLock:()=>true,waitLock(){},releaseLock(){}})},
    utilities, {getScriptTimeZone:()=> 'Asia/Manila'},
    {MimeType:{JSON:'application/json'},createTextOutput:value=>({setMimeType:()=>value})},
    {getScriptCache:()=>({get:k=>cache.get(k), put:(k,v)=>cache.set(k,v),
      remove:k=>cache.delete(k),removeAll:keys=>keys.forEach(k=>cache.delete(k))})},
    {log(){}});
  return JSON.parse(result);
}

// Daily Check All can cover several calendar dates. Keep each date as its
// own maintenance record while applying the whole selection in one workbook
// transaction and one PostgreSQL commit.
function dispatchDailyMaintenanceDatesBatch(input, workbook, properties) {
  const payload = input?.payload && typeof input.payload === 'object' ? input.payload : {};
  const formType = String(payload.form_type || payload.formType || '').trim();
  const role = String(payload.role || '').trim().toLowerCase();
  const changes = Array.isArray(payload.changes) ? payload.changes : [];
  if (!String(payload.repair_session_token || '').trim()) {
    return {success:false, code:'repair_session_required', message:'Sign in again to access ITSM records.'};
  }
  if (formType !== 'it_daily_monitoring' || role !== 'shared' || !changes.length || changes.length > 100) {
    return {success:false, message:'Invalid daily maintenance date batch.'};
  }
  const outerBatchId = String(payload.batchId || '').trim();
  if (!outerBatchId) return {success:false, message:'Daily maintenance batch ID is required.'};
  const seen = new Set();
  const records = [];
  for (const change of changes) {
    const period = String(change?.periodKey || '').trim();
    const rowKey = String(change?.rowKey || '').trim();
    const frequency = String(change?.frequency || change?.freq || '').trim().toLowerCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(period) || !rowKey || frequency !== 'd' ||
        !['', 'checked', 'x'].includes(change?.status) || seen.has(period)) {
      return {success:false, message:'Invalid daily maintenance date change.'};
    }
    seen.add(period);
    const result = dispatch(JSON.stringify({
      action:'saveMaintenanceFrequencyBatch',
      endpoint:'saveMaintenanceFrequencyBatch',
      payload:{...payload, form_type:formType, formType, role:'shared', period,
        rowKey, frequency:'d', freq:'d', periodKey:period, status:change.status,
        auditTask:change.auditTask, batchId:outerBatchId+'-'+period,
        changes:[{...change, rowKey, frequency:'d', freq:'d', periodKey:period}]}
    }), workbook, properties);
    if (!result?.success) {
      return {success:false, retryable:result?.retryable === true,
        message:result?.message || result?.error || 'Daily maintenance batch failed.'};
    }
    records.push({period, ...result});
  }
  return {success:true, formType, role, records, recordCount:records.length,
    lastUpdated:records.at(-1)?.lastUpdated || null, realtime:records.at(-1)?.realtime || null};
}

// First native read: revisions require only the committed state row.
// Reuse the existing account registry (not the legacy request dispatcher).
const maintenanceSheets = compileFunction(source + '\nreturn ITSM_MAINTENANCE_FORM_SHEETS;')();
const maintenanceFormNames = compileFunction(source + '\nreturn ITSM_MAINTENANCE_FORM_NAMES;')();
const maintenanceITTypes = compileFunction(source + '\nreturn ITSM_IT_MAINTENANCE_FORM_TYPES;')();
const nativeAccounts = compileFunction(source + '\nreturn ITSM_LOGIN_ACCOUNTS;')();
const auth = createAuthService(nativeAccounts);
const authorize = compileFunction(source + '\nreturn isAuthorizedItsmAction_;')();
const decodeHistory = compileFunction(source + '\nreturn decodeMaintenanceSheetRecord_;')();
function nativeRealtime(input, properties) {
  try {
    if (!auth.getActor(input.payload, properties)) return sessionRequired();
    const revision = key => {
      const value = Number(properties['ITSM_RT_' + key] || 0);
      return Number.isFinite(value) && value >= 0 ? value : 0;
    };
    const domains = Object.fromEntries(['tickets','repair_history','assets','maintenance','dashboard']
      .map(domain => [domain, revision(domain.toUpperCase())]));
    let lastEvent = null;
    try { if (properties.ITSM_RT_LAST_EVENT) lastEvent = JSON.parse(properties.ITSM_RT_LAST_EVENT); } catch {}
    return {success:true, revision:revision('GLOBAL'),
      structureRevision:Number(properties.ITSM_MAINTENANCE_STRUCTURE_REVISION || 0) || 0,
      domains, updatedAt:properties.ITSM_RT_UPDATED_AT || '', lastEvent};
  } catch (err) {
    return {success:false, error:'Server Error: ' + err.toString()};
  }
}

// Batch 11B: translate the already validated legacy dispatch into a
// bounded native persistence plan. Do not repeat business rules here.
// Header migrations, deletions, noncontiguous inserts or unexpected sheet
// mutations stay on Workbook.persist, before any native SQL is attempted.
function planNativeMaintenanceChanges(book, base, names, formType) {
  const [formName, historyName, auditName] = names;
  const changes = {formType, updates: [], inserts: [], history: [], audit: []};
  const next = new Map(base);
  for (const name of names) {
    if (!base.get(name)?.[0]?.length || !book.getSheetByName(name)) return null;
  }
  for (const [name, sheet] of book.tables) {
    if (!sheet.changed.size) continue;
    if (!names.includes(name) || sheet.changed.has(1)) return null;
    const previous = base.get(name);
    if (!previous || sheet.rows.length < previous.length) return null;
    const positions = [...sheet.changed].sort((a,b) => a-b);
    let nextPosition = previous.length + 1;
    for (const position of positions) {
      if (position < 2 || !Array.isArray(sheet.rows[position - 1])) return null;
      const fields = encodeRow(name, sheet.rows[0], position, sheet.rows[position - 1]).fields;
      const row = {position, fields};
      if (position <= previous.length) {
        if (name !== formName || !Array.isArray(previous[position - 1])) return null;
        changes.updates.push(row);
      } else {
        if (position !== nextPosition++) return null;
        if (name === formName) changes.inserts.push(row);
        else if (name === historyName) changes.history.push(fields);
        else if (name === auditName) changes.audit.push(fields);
      }
    }
    if (nextPosition !== sheet.rows.length + 1) return null;
    next.set(name, sheet.rows);
  }
  return {changes, next};
}

export function createApi(db) {
  const maintenance = createMaintenanceService(db, {decodeHistory});
  const nativeHistory = process.env.ITSM_NATIVE_HISTORY === '1';
  const nativeMaintenanceReads = process.env.ITSM_NATIVE_MAINTENANCE_READS === '1';
  if (nativeMaintenanceReads && NATIVE_MAINTENANCE_READ_VERSION !== '12A') {
    throw new Error('Batch 12A requires matching native maintenance read service.');
  }
  const readConfig = {sheets:maintenanceSheets,names:maintenanceFormNames,itTypes:maintenanceITTypes};
  const nativeReadActions = new Set(['getMaintenanceForm','getMaintenanceForms','getWeeklyMonitoring','getITMaintenanceMonitoring','getMaintenanceFormHistory']);
  const isNativeMaintenanceRead = action => nativeMaintenanceReads && nativeReadActions.has(action) && readActions.has(action);
  async function authorizedMaintenanceRead(action,input,metrics,connection,lock=false) {
    const start = performance.now();
    const {rows:[state]} = await connection.query('select version, properties from itsm.state where singleton'+(lock?' for share':''));
    metrics.stateMs = (metrics.stateMs||0)+performance.now()-start;
    if (!state) throw new Error('Database not initialized');
    const payload = input.payload || {};
    const actor = auth.getActor(payload,state.properties);
    if (!actor) return sessionRequired();
    if (!authorize(action,payload,actor)) return {success:false,code:'forbidden',message:'Your account is not authorized for this action.'};
    const request = {...payload};
    delete request.repair_session_token;
    const service = createMaintenanceReadService(connection,readConfig);
    return service[action](request,state);
  }
  async function nativeMaintenanceRead(action,input,metrics) {
    metrics.nativeMaintenanceRead = true;
    metrics.nativeRead = true;
    // Normal path: two snapshot-guarded database round trips, no Workbook.
    // If the committed state version changes, authorize again on its new
    // version. After two mismatches use a shared-lock read transaction.
    for (let attempt=0; attempt<2; attempt++) {
      try { return await authorizedMaintenanceRead(action,input,metrics,db); }
      catch (error) {
        if (!(error instanceof MaintenanceSnapshotChanged)) throw error;
        metrics.snapshotRetries = (metrics.snapshotRetries||0)+1;
      }
    }
    metrics.snapshotLockedRead = true;
    return transaction(db,tx=>authorizedMaintenanceRead(action,input,metrics,tx,true));
  }
  const isNative = action => isNativeMaintenanceRead(action) || action === 'getRealtimeState' || (nativeHistory && action === 'getMaintenanceFormHistory');
  const scopedForms = process.env.ITSM_SCOPED_FORMS === '1';
  const isScoped = action => scopedForms && ['getMaintenanceForm','getMaintenanceForms'].includes(action) && readActions.has(action);
  const nativeOccurrences = process.env.ITSM_NATIVE_MAINTENANCE_OCCURRENCES === '1';
  if (nativeOccurrences && NATIVE_OCCURRENCE_VERSION !== '12B') throw new Error('Batch 12B requires matching occurrence services.');
  const nativeMaintenanceForms = process.env.ITSM_NATIVE_MAINTENANCE_FORMS === '1';
  if(nativeMaintenanceForms && NATIVE_MAINTENANCE_WRITE_VERSION!=='12C')throw new Error('Batch 12C requires matching maintenance write services.');
  const maintenanceFormActions=new Set(['saveMaintenanceForm','saveMaintenanceRecordEditsBatch','patchMaintenanceForm','saveWeeklyMonitoring','submitMaintenanceLog']);
  const scopedWrites = process.env.ITSM_SCOPED_WRITES === '1';
  const nativeWrites = process.env.ITSM_NATIVE_WRITES === '1';
  // An engine-only installation must not use Batch 11A's update-only repository.
  if (nativeWrites && maintenancePersistence.NATIVE_PERSISTENCE_VERSION !== '11B') {
    throw new Error('Batch 11B requires the matching maintenance repository. Disable ITSM_NATIVE_WRITES or install both replacements.');
  }
  const writeFormType = (action, payload) => action === 'saveWeeklyMaintenanceFrequencyBatch' ? 'weekly_monitoring' : String(payload?.form_type || payload?.formType || '').trim();
  function writeCollections(action, payload) {
    if (!(scopedWrites || nativeWrites || nativeOccurrences) || !['saveITMaintenanceFrequencyPeriod', 'saveMaintenanceFrequencyBatch', 'saveWeeklyMaintenanceFrequencyBatch', 'saveITMaintenanceFrequencyDatesBatch'].includes(action)) return null;
    const type = writeFormType(action, payload);
    if (!['weekly_monitoring','it_daily_monitoring','it_monthly_checklist','it_annual_monitoring','housekeeping_maintenance_schedule'].includes(type)) return null;
    return [maintenanceSheets[type], 'Maintenance_Form_History', 'Audit_Trail'];
  }
  let cache;
  let queue = Promise.resolve();
  let readers = new Set();
  let refreshQueue = Promise.resolve();
  const concurrent = typeof db.reserve === 'function';
  async function handleRead(input, metrics) {
    if (isNative(String(input.action || input.endpoint || '').trim()) || isScoped(String(input.action || input.endpoint || '').trim())) return handle(input, metrics);
    // A cold cache is loaded by one request at a time. Warm reads can overlap.
    if (!cache) {
      const task = refreshQueue.then(() => handle(input, metrics));
      refreshQueue = task.catch(() => {});
      return task;
    }
    return handle(input, metrics, true);
  }
  async function handle(input, metrics, parallel = false) {
    const action = String(input.action || input.endpoint || '').trim();
    const read = readActions.has(action);
    if (isNativeMaintenanceRead(action)) return nativeMaintenanceRead(action,input,metrics);
    if (isScoped(action)) {
      metrics.scopedRead = true;
      return transaction(db, async tx => {
        const {rows:[state]} = await tx.query('select properties from itsm.state where singleton for share');
        if (!state) throw new Error('Database not initialized');
        const payload = input.payload || {};
        const actor = auth.getActor(payload, state.properties);
        if (!actor) return sessionRequired();
        if (!authorize(action, payload, actor)) return {success:false, code:'forbidden', message:'Your account is not authorized for this action.'};
        let type = String(payload.formType || payload.form_type || '').trim();
        if (!type && action === 'getMaintenanceForm') type = String(payload.recordId || '').trim().split(':')[0].trim();
        const names = type ? (Object.hasOwn(maintenanceSheets,type) ? [maintenanceSheets[type]] : []) : (action === 'getMaintenanceForms' ? Object.values(maintenanceSheets) : []);
        const rows = await readRows(tx, names);
        metrics.scopedCollections = names.length;
        return dispatch(JSON.stringify(input), new Workbook(rows), state.properties);
      });
    }
    if (isNative(action)) {
      const start = performance.now();
      const {rows:[state]} = await db.query('select properties from itsm.state where singleton');
      metrics.stateMs = performance.now() - start;
      metrics.nativeRead = true;
      if (!state) throw new Error('Database not initialized');
      if (action === 'getRealtimeState') return nativeRealtime(input, state.properties);
      const payload = input.payload || {};
      const actor = auth.getActor(payload, state.properties);
      if (!actor) return sessionRequired();
      if (!authorize(action, payload, actor)) return {success:false, code:'forbidden', message:'Your account is not authorized for this action.'};
      const request = {...payload};
      delete request.repair_session_token;
      return maintenance.getMaintenanceFormHistory(request);
    }
    // Warm reads need only one version/properties query. A matching version
    // identifies the committed cached snapshot; dispatch still authenticates
    // against the properties returned by that same query.
    if (read && cache) {
      const snapshot = cache;
      const stateStart = performance.now();
      const {rows:[state]} = await db.query('select version, properties from itsm.state where singleton');
      metrics.stateMs = performance.now() - stateStart;
      if (!state) throw new Error('Database not initialized');
      if (snapshot.version === state.version) {
        metrics.cacheHit = true;
        metrics.cacheMs = 0;
        metrics.readFastPath = true;
        const workbookStart = performance.now();
        const book = new Workbook(snapshot.rows);
        metrics.workbookMs = performance.now() - workbookStart;
        const dispatchStart = performance.now();
        const response = dispatch(JSON.stringify(input), book, state.properties);
        metrics.dispatchMs = performance.now() - dispatchStart;
        return response;
      }
    }
    if (parallel) {
      // Serialize refreshes and revalidate after earlier refreshes complete.
      const task = refreshQueue.then(() => handle(input, metrics));
      refreshQueue = task.catch(() => {});
      return task;
    }
    metrics.readFastPath = false;
    const transactionStart = performance.now();
    const result = await transaction(db,async db => {
      const stateStart = performance.now();
      const {rows:[state]} = await db.query('select version, properties from itsm.state where singleton' +
        (read ? ' for share' : ' for update'));
      metrics.stateMs = performance.now() - stateStart;
      if (!state) throw new Error('Database not initialized');
      const names = !read && writeCollections(action, input.payload);
      const warm = cache && cache.version === state.version;
      metrics.cacheHit = Boolean(warm);
      if (!read && nativeMaintenanceForms && maintenanceFormActions.has(action)) {
        const payload=input.payload||{};
        const actor=auth.getActor(payload,state.properties);
        if (!actor) return {response:sessionRequired()};
        if (!authorize(action,payload,actor)) return {response:{success:false,code:'forbidden',message:'Your account is not authorized for this action.'}};
        const request={...payload,saved_by:actor.name,saved_by_role:actor.role,
          updated_by:actor.name,deleted_by:actor.name,deleted_by_role:actor.role,actor_user_id:actor.userId};
        delete request.repair_session_token;
        if(action==='submitMaintenanceLog'){request.role=actor.role;request.user=actor.name;}
        const start=performance.now();
        const native=await saveNativeMaintenanceForm(db,action,request,state,maintenanceSheets,actor,authorize);
        metrics.dispatchMs=performance.now()-start;
        if(native){
          metrics.nativeMaintenanceFormWrite=true;
          metrics.nativeWrite=true;
          if(native.response.success!==true)return {response:native.response};
          await db.query('update itsm.state set properties=$1::jsonb, version=version+1 where singleton',[JSON.stringify(native.properties)]);
          return {response:native.response,invalidate:true};
        }
        metrics.nativeMaintenanceFormWriteFallback=true;
      }
      if (names && nativeOccurrences && action !== 'saveITMaintenanceFrequencyDatesBatch') {
        const payload=input.payload||{};
        const actor=auth.getActor(payload,state.properties);
        if (!actor) return {response:sessionRequired()};
        if (!authorize(action,payload,actor)) return {response:{success:false,code:'forbidden',message:'Your account is not authorized for this action.'}};
        const request={...payload,saved_by:actor.name,saved_by_role:actor.role,
          updated_by:actor.name,deleted_by:actor.name,deleted_by_role:actor.role,actor_user_id:actor.userId};
        delete request.repair_session_token;
        const start=performance.now();
        const native=await saveNativeMaintenanceOccurrence(db,action,request,state,maintenanceSheets);
        metrics.dispatchMs=performance.now()-start;
        if(native){
          metrics.nativeMaintenanceWrite=true;
          metrics.nativeWrite=true;
          if(native.response.success!==true)return {response:native.response};
          await db.query('update itsm.state set properties=$1::jsonb, version=version+1 where singleton', [JSON.stringify(native.properties)]);
          return {response:native.response,invalidate:true};
        }
        metrics.nativeMaintenanceWriteFallback=true;
      }
      if (names) {
        metrics.scopedWrite = true;
        metrics.scopedCollections = names.length;
        const start = performance.now();
        const base = warm ? new Map(names.filter(name => cache.rows.has(name)).map(name => [name, cache.rows.get(name)])) : await readRows(db, names);
        metrics.cacheMs = performance.now() - start;
        const book = new Workbook(base);
        const response = action === 'saveITMaintenanceFrequencyDatesBatch'
          ? dispatchDailyMaintenanceDatesBatch(input, book, state.properties)
          : dispatch(JSON.stringify(input), book, state.properties);
        if (response.success !== true) return {response};
        const persistStart = performance.now();
        let rows;
        const plan = nativeWrites ? planNativeMaintenanceChanges(book, base, names, writeFormType(action, input.payload)) : null;
        if (plan) {
          // The legacy dispatcher above has authenticated the session and
          // applied its business rules. The state row is already locked.
          // Never fall back after a SQL error; rollback the entire request.
          metrics.nativeWrite = true;
          await maintenancePersistence.persistMaintenanceChanges(db, plan.changes);
          rows = plan.next;
        } else {
          if (nativeWrites) metrics.nativeWriteFallback = true;
          rows = await book.persist(db, base);
        }
        const updated = await db.query('update itsm.state set properties=$1::jsonb, version=version+1 where singleton returning version', [JSON.stringify(state.properties)]);
        metrics.persistMs = performance.now() - persistStart;
        const merged = warm ? new Map([...cache.rows, ...rows]) : null;
        return {response, next: merged ? {version:updated.rows[0].version, rows:merged} : null, invalidate: !merged};
      }
      const cacheStart = performance.now();
      if (!cache || cache.version !== state.version) {
        cache = {version:state.version, rows:await readRows(db)};
      }
      metrics.cacheMs = performance.now() - cacheStart;
      const workbookStart = performance.now();
      const book = new Workbook(cache.rows);
      metrics.workbookMs = performance.now() - workbookStart;
      const dispatchStart = performance.now();
      const response = dispatch(JSON.stringify(input),book,state.properties);
      metrics.dispatchMs = performance.now() - dispatchStart;
      if (read || (response.success !== true && !(action === 'login' && response.message))) return {response};
      const persistStart = performance.now();
      const rows = await book.persist(db, cache.rows);
      const updated = await db.query(
        'update itsm.state set properties=$1::jsonb, version=version+1 where singleton returning version',
        [JSON.stringify(state.properties)]);
      metrics.persistMs = performance.now() - persistStart;
      return {response, next:{version:updated.rows[0].version, rows}};
    });
    metrics.transactionMs = performance.now() - transactionStart;
    if (result.invalidate) cache = undefined;
    else if (result.next) cache = result.next;
    return result.response;
  }
  // Reads overlap on reserved pool connections; writes wait for earlier reads and writes.
  return input => {
    const queuedAt = performance.now();
    const enabled = process.env.ITSM_PROFILE === '1';
    const metrics = {};
    const action = String(input.action || input.endpoint || '').trim();
    const parallelRead = concurrent && readActions.has(action);
    // Batch 12R.3C: realtime reads only committed state, never the Workbook.
    // Opt in on pooled connections; keep all other reader/write barriers intact.
    const independentRealtime = parallelRead && action === 'getRealtimeState' &&
      process.env.ITSM_INDEPENDENT_REALTIME === '1';
    if (independentRealtime) metrics.independentRealtime = true;
    const barrier = independentRealtime ? Promise.resolve() :
      parallelRead ? queue : Promise.all([queue, ...readers]);
    const task = barrier.then(async () => {
      metrics.queueMs = performance.now() - queuedAt;
      let outcome = 'error';
      try {
        const response = await (parallelRead ? handleRead(input, metrics) : handle(input, metrics));
        outcome = response?.success === false ? 'rejected' : 'completed';
        return response;
      } finally {
        if (enabled) {
          metrics.totalMs = performance.now() - queuedAt;
          const action = String(input.action || input.endpoint || '').trim();
          // Log only known read action names; never log request bodies or tokens.
          const label = readActions.has(action) ? action : 'write-or-other';
          const timings = Object.fromEntries(Object.entries(metrics).map(([k,v]) =>
            [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]));
          console.log('[ITSM_PROFILE]', JSON.stringify({action:label,outcome,...timings}));
        }
      }
    });
    if (independentRealtime) {
      // No cache access or writes: neither wait on nor extend the write queue.
    } else if (parallelRead) {
      const settled = task.then(() => {}, () => {});
      readers.add(settled);
      settled.then(() => readers.delete(settled));
    } else {
      queue = task.catch(() => { cache = undefined; });
    }
    return task;
  };
}
