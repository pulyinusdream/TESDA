import {performance} from 'node:perf_hooks';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import pg from 'pg';

export const staging = join(process.env.LOCALAPPDATA || homedir(), 'ITSM-Supabase-Migration');
const envFile = join(staging, 'connection.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Log timing only; never log SQL, parameters, credentials or record data.
function profile(operation, start, ok, details = {}) {
  if (process.env.ITSM_PROFILE !== '1') return;
  console.log('[ITSM_DB_PROFILE]', JSON.stringify({operation, ms: Math.round((performance.now()-start)*100)/100, ok, ...details}));
}
async function timed(operation, work, details = () => ({})) {
  const start = performance.now();
  let ok = false;
  try { const result = await work(); ok = true; return result; }
  finally { if (process.env.ITSM_PROFILE === '1') profile(operation, start, ok, details()); }
}

// Batch 11C: classify only recognizable connection faults. Do not treat
// SQL errors, authentication errors or schema errors as transient outages.
const connectionCodes = new Set([
  'ECONNRESET','ECONNREFUSED','ECONNABORTED','EPIPE','ETIMEDOUT','ENOTFOUND',
  'EAI_AGAIN','ENETDOWN','ENETUNREACH','EHOSTDOWN','EHOSTUNREACH',
  '57P01','57P02','57P03','53300','EMAXCONNSESSION',
  'ITSM_DB_UNAVAILABLE','ITSM_DB_OUTCOME_UNKNOWN'
]);
export function isDatabaseConnectionError(error) {
  for (let e=error, depth=0; e && depth<5; e=e.cause, depth++) {
    if (connectionCodes.has(e.code) || /^08[A-Z0-9]{3}$/.test(String(e.code || ''))) return true;
    if (/^(?:Connection terminated(?: unexpectedly| due to connection timeout)?|timeout exceeded when trying to connect|Client has encountered a connection error and is not queryable)$/i.test(String(e.message || ''))) return true;
    if (/EMAXCONNSESSION|max clients are limited to pool_size/i.test(String(e.message || ''))) return true;
  }
  return false;
}
export function databaseErrorCode(error) {
  const code = String(error?.code || '');
  return /^[A-Z0-9_]{1,32}$/.test(code) ? code : 'CONNECTION_ERROR';
}
function connectionFailure(error, uncertain = false) {
  const result = new Error(uncertain ? 'Database operation outcome unconfirmed.' : 'Database temporarily unavailable.', {cause:error});
  result.code = uncertain ? 'ITSM_DB_OUTCOME_UNKNOWN' : 'ITSM_DB_UNAVAILABLE';
  return result;
}

// Keep a listener on every physical pg client from pool creation through
// its retirement. pg-pool removes its own idle listener while checked out.
// Merely installing a pool-level error listener does not protect that gap.
// Exported for isolated fault-injection tests; normal callers use connect().
export function createResilientPool(pool) {
  const failures = new WeakMap();
  let unavailable = false;
  // Batch 12R.3A: observe pool demand without changing its configuration.
  const poolStats = () => ({total:pool.totalCount, idle:pool.idleCount, waiting:pool.waitingCount});
  const poolEvent = event => {
    if (process.env.ITSM_PROFILE === '1') {
      console.log('[ITSM_DB_POOL]', JSON.stringify({event, ...poolStats()}));
    }
  };
  async function acquire(operation) {
    const before = poolStats();
    return timed(operation, () => pool.connect(), () => ({before, after:poolStats()}));
  }
  async function profiledQuery(sql, args) {
    // Match pg-pool.query ownership: release once, discarding on query error.
    const client = await acquire('pool.query.acquire');
    let error;
    try {
      return await timed('pool.query.execute', () => client.query(sql, args), poolStats);
    } catch (cause) {
      error = cause;
      throw cause;
    } finally {
      client.release(error);
    }
  }
  pool.on('remove', () => poolEvent('remove'));
  function reportFailure(error) {
    if (unavailable) return;
    unavailable = true;
    console.warn('[ITSM_DB_CONNECTION]', JSON.stringify({event:'unavailable',code:databaseErrorCode(error)}));
  }
  function reportSuccess() {
    if (!unavailable) return;
    unavailable = false;
    console.info('[ITSM_DB_CONNECTION]', JSON.stringify({event:'query_succeeded_after_failure'}));
  }
  pool.on('connect', client => {
    poolEvent('connect');
    client.on('error', error => {
      failures.set(client, error);
      reportFailure(error);
      // The active operation owns release. Never release from this listener:
      // pg-pool's query handler or the transaction may already own that action.
    });
  });
  pool.on('error', error => reportFailure(error));
  return {
    async query(sql, args) {
      try {
        const result = await timed('pool.query', () => process.env.ITSM_PROFILE === '1'
          ? profiledQuery(sql, args) : pool.query(sql, args), poolStats);
        reportSuccess();
        return result;
      } catch (error) {
        if (!isDatabaseConnectionError(error)) throw error;
        reportFailure(error);
        // Generic pool.query is also used by ATLAS writes. On a lost
        // acknowledgement, we cannot prove whether an autocommit write ran.
        throw connectionFailure(error, true);
      }
    },
    async reserve() {
      try { return await acquire('pool.acquire'); }
      catch (error) {
        if (!isDatabaseConnectionError(error)) throw error;
        reportFailure(error);
        throw connectionFailure(error); // No transaction has started.
      }
    },
    close: () => pool.end(),
    clientFailure: client => failures.get(client),
    reportFailure,
    reportSuccess
  };
}

export async function connect(preview = false) {
  if (preview) {
    const {PGlite} = await import('@electric-sql/pglite');
    const db = new PGlite(join(staging, 'preview.pgdata'));
    await db.waitReady;
    return db;
  }
  const {ITSM_DATABASE_URL, ITSM_DATABASE_PASSWORD, ITSM_CA_FILE} = process.env;
  if (!ITSM_DATABASE_URL) throw new Error('Missing ITSM_DATABASE_URL in the private connection.env file.');
  const url = new URL(ITSM_DATABASE_URL);
  const password = ITSM_DATABASE_PASSWORD || decodeURIComponent(url.password);
  if (!password || password.includes('YOUR-DATABASE-PASSWORD')) {
    throw new Error('Set ITSM_DATABASE_PASSWORD in the private connection.env file.');
  }
  if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
      !/^([a-z0-9-]+\.)+(supabase\.co|pooler\.supabase\.com)$/.test(url.hostname)) {
    throw new Error('Expected a Supabase direct or session pooler Postgres connection.');
  }
  // Batch 12R.4: session pooler-safe capacity. The pool is reused by the
  // Vercel runtime, so each warm runtime must stay within the session limit.
  const poolMaxSetting = process.env.ITSM_DB_POOL_MAX ?? '4';
  if (!/^[1-4]$/.test(poolMaxSetting)) {
    throw new Error('ITSM_DB_POOL_MAX must be an integer from 1 to 4.');
  }
  const poolMax = Number(poolMaxSetting);
  // Explicit parameters prevent URI query options from weakening TLS verification.
  const bundledCa = new URL('./prod-ca-2021.crt', import.meta.url);
  const caFile = ITSM_CA_FILE || bundledCa;
  const pool = new pg.Pool({
    host: url.hostname, port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)) || 'postgres',
    user: decodeURIComponent(url.username), password,
    ssl: {rejectUnauthorized: true, ca:readFileSync(caFile)},
    max: poolMax, idleTimeoutMillis: 60000, connectionTimeoutMillis: 15000, keepAlive: true
  });
  if (process.env.ITSM_PROFILE === '1') {
    console.log('[ITSM_DB_POOL]', JSON.stringify({event:'configured', max:poolMax}));
  }
  return createResilientPool(pool);
}

export async function transaction(db, work) {
  // Preserve the local PGlite/fixture path and its transaction semantics.
  if (!db.reserve) {
    try {
      await db.query('begin');
      const result = await work(db);
      await db.query('commit');
      return result;
    } catch (error) {
      await db.query('rollback').catch(() => {});
      throw error;
    }
  }
  const transactionStart = performance.now();
  const client = await db.reserve();
  let transactionOk = false;
  let failure = db.clientFailure?.(client);
  let discard;
  let commitStarted = false;
  const onError = error => { failure ||= error; };
  client.on?.('error', onError);
  const broken = () => failure || db.clientFailure?.(client);
  async function query(operation, sql, args) {
    if (broken()) throw broken();
    try {
      const result = await timed(operation, () => client.query(sql, args));
      if (!broken()) db.reportSuccess?.();
      return result;
    } catch (error) {
      if (isDatabaseConnectionError(error)) {
        failure ||= error;
        db.reportFailure?.(error);
      }
      throw error;
    }
  }
  const tx = {
    query: (sql,args) => query('transaction.query',sql,args),
    exec: (sql,args) => query('transaction.exec',sql,args)
  };
  try {
    await tx.query('begin');
    const result = await work(tx);
    // If loss is detected before COMMIT, no commit was issued.
    if (broken()) throw broken();
    commitStarted = true;
    const committed = await tx.query('commit');
    if (committed?.command === 'ROLLBACK') throw new Error('Database transaction was rolled back.');
    // A positively acknowledged COMMIT remains successful even if the
    // socket fails immediately afterwards; the client is still discarded.
    transactionOk = true;
    return result;
  } catch (error) {
    const connectionLost = broken() || (isDatabaseConnectionError(error) ? error : null);
    if (connectionLost) {
      discard = connectionLost;
      db.reportFailure?.(connectionLost);
      // Never replay a transaction or issue another COMMIT. Failure before
      // COMMIT is safe to report as not committed; a lost COMMIT reply is not.
      throw connectionFailure(connectionLost, commitStarted);
    }
    try { await tx.query('rollback'); }
    catch (rollbackError) {
      discard = rollbackError;
      if (isDatabaseConnectionError(rollbackError)) db.reportFailure?.(rollbackError);
    }
    throw error;
  } finally {
    try { client.release(discard || broken() || undefined); }
    finally {
      client.removeListener?.('error', onError);
      profile('transaction.total', transactionStart, transactionOk);
    }
  }
}

// Retain unnamed, repeated and extra columns without overwriting older layouts.
function key(headers, index) {
  const name = headers[index];
  return name && headers.indexOf(name) === index ? name : '__column_' + (index + 1);
}
export function encodeRow(name, headers, position, values) {
  const fields = Object.create(null);
  values.forEach((value, i) => {
    if (value !== '' && value != null) fields[key(headers, i)] = value;
  });
  return {collection:name, position, fields};
}

export async function writeRows(db, records) {
  return timed("writeRows", () => writeRowsInternal(db, records));
}
async function writeRowsInternal(db, records) {
  for (let i = 0; i < records.length; i += 100) {
    await db.query(
      'insert into itsm.records select * from jsonb_to_recordset($1::jsonb) as r(collection text, position integer, fields jsonb) ' +
      'on conflict (collection,position) do update set fields=excluded.fields',
      [JSON.stringify(records.slice(i, i + 100))]);
  }
}

export async function readRows(db, names) {
  return timed("readRows", () => readRowsInternal(db, names));
}
async function readRowsInternal(db, names) {
  const scoped = Array.isArray(names);
  const args = scoped ? [names] : [];
  const collections = new Map();
  const columns = new Map();
  // One statement gives headers and records the same PostgreSQL snapshot.
  // Aggregate headers separately to avoid repeating them for every record.
  const result = await db.query(
    'select name as collection, null::integer as position, headers, null::jsonb as fields from itsm.collections' +
    (scoped ? ' where name = any($1::text[])' : '') +
    ' union all select collection, position, null::jsonb as headers, fields from itsm.records' +
    (scoped ? ' where collection = any($1::text[])' : '') +
    ' order by collection, position nulls first', args);
  for (const {collection, position, headers, fields} of result.rows) {
    if (position === null) {
      collections.set(collection, headers.length ? [headers] : []);
      columns.set(collection, new Map(headers.map((_, i) => [key(headers, i), i])));
      continue;
    }
    const values = [];
    for (const [field, value] of Object.entries(fields)) {
      const i = columns.get(collection).get(field) ?? Number(field.replace('__column_', '')) - 1;
      if (!Number.isSafeInteger(i) || i < 0 || i > 2048) throw new Error('Unexpected column in ' + collection);
      while (values.length < i) values.push('');
      values[i] = value;
    }
    collections.get(collection)[position - 1] = values;
  }
  return collections;
}




// Native repository foundation. Existing workbook callers remain unchanged.
// Values are always bound parameters; no caller-supplied SQL identifiers.
export async function findRecords(db, collection, field, value) {
  if (typeof collection !== 'string' || !collection || typeof field !== 'string' || !field || typeof value !== 'string') {
    throw new TypeError('Expected collection, field and value strings.');
  }
  const result = await db.query(
    'select collection, position, fields from itsm.records where collection = $1 and fields->>$2 = $3 order by position',
    [collection, field, value]);
  return result.rows;
}

export async function getRecord(db, collection, position) {
  if (typeof collection !== 'string' || !collection || !Number.isSafeInteger(position) || position < 1 || position > 2147483647) {
    throw new TypeError('Invalid record identifier.');
  }
  const result = await db.query(
    'select collection, position, fields from itsm.records where collection = $1 and position = $2',
    [collection, position]);
  return result.rows[0] ?? null;
}

// Native services may use this for independent, connection-scoped transactions.
// PGlite uses its own transaction callback to prevent interleaving transactions.
export async function nativeTransaction(db, work) {
  if (typeof work !== 'function') throw new TypeError('Expected transaction callback.');
  if (db.reserve) return transaction(db, work);
  if (typeof db.transaction === 'function') return db.transaction(work);
  throw new TypeError('Database does not support isolated transactions.');
}






