import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {compileFunction} from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {schemaSql} from './schema.mjs';
import {createApi} from './engine.mjs';
import {persistMaintenanceChanges} from './repositories/maintenance.mjs';
import {transaction, readRows} from './db.mjs';

// Entirely synthetic, disposable PostgreSQL fixture. No production data or credentials.
const source=readFileSync(new URL('../Code.gs',import.meta.url),'utf8');
const {formHeaders, historyHeaders, auditHeaders, sheets}=compileFunction(source+
  '\nreturn {formHeaders:getMaintenanceFormHeaders_(),historyHeaders:getMaintenanceHistoryHeaders_(),auditHeaders:ITSM_AUDIT_HEADERS,sheets:ITSM_MAINTENANCE_FORM_SHEETS};')();
const groups=Object.keys(sheets).map(type=>[type,type==='weekly_monitoring'?'2026-12-14':type==='gpmp_master_record'||type==='it_annual_monitoring'?'2026':'2026-12-15']);
const secret=() => randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','');
const sessions=Object.fromEntries(['admin','user','it'].map(u=>[u,secret()]));
const properties=Object.fromEntries(Object.entries(sessions).map(([u,s])=>[
  'itsm_repair_sessions_'+u,JSON.stringify({[createHash('sha256').update(s).digest('base64url')]:Date.now()+3600000})
]));
const call=(api,action,payload={},user='admin')=>api({action,payload:{...payload,repair_session_token:user+':'+sessions[user]}});
const setFlags=(native)=>{
  process.env.ITSM_NATIVE_HISTORY='1';
  process.env.ITSM_NATIVE_MAINTENANCE_READS='1';
  process.env.ITSM_NATIVE_MAINTENANCE_OCCURRENCES='1';
  process.env.ITSM_NATIVE_MAINTENANCE_FORMS=native?'1':'0';
  process.env.ITSM_SCOPED_FORMS='1';
  process.env.ITSM_SCOPED_WRITES='1';
  process.env.ITSM_NATIVE_WRITES=native?'1':'0';
};
async function fixture(t) {
  const db=new PGlite(); await db.waitReady;
  t.after(()=>db.close());
  await db.exec(schemaSql);
  await db.query("insert into itsm.state(source_sha256, properties) values ($1,$2::jsonb)",['0'.repeat(64),JSON.stringify(properties)]);
  const statements=[];
  let failState=false;
  const wrapped={
    async query(sql,args) {
      statements.push(sql);
      if (failState && sql.startsWith('update itsm.state set properties=')) throw new Error('Injected state update failure');
      return db.query(sql,args);
    },
    exec:(sql)=>db.exec(sql)
  };
  async function seed(name,headers,fields) {
    await db.query('insert into itsm.collections values ($1,$2::jsonb,1)',[name,JSON.stringify(headers)]);
    await db.query('insert into itsm.records values ($1,2,$2::jsonb)',[name,JSON.stringify(fields)]);
  }
  for (const [type,period] of groups) {
    const data={rows:[{id:'t1',checks:{d:''},remarks:''}],preparedBy:'Seed'};
    await seed(sheets[type],formHeaders,{Record_ID:type+':shared:'+period,Form_Type:type,Role:'shared',Period:period,
      Created_At:'2026-12-01T00:00:00.000Z',Last_Updated:'2026-12-01T00:00:00.000Z',Form_Data:JSON.stringify(data)});
  }
  await seed('Maintenance_Form_History',historyHeaders,{History_ID:'seed-history',Form_Data:'{}'});
  await seed('Audit_Trail',auditHeaders,{Event_ID:'seed-audit'});
  await seed('Maintenance_Logs',['Timestamp','User','Role','Asset_ID','Tasks','Remarks'],{Tasks:'Seed'});
  await seed('Synthetic_Untouched',['ID'],{ID:'unrelated'});
  const all=async()=> (await db.query('select collection,position,fields from itsm.records order by collection,position')).rows;
  const state=async()=> (await db.query('select version,properties from itsm.state')).rows[0];
  const count=async (name)=> (await db.query('select count(*)::integer as n from itsm.records where collection=$1',[name])).rows[0].n;
  return {db,wrapped,statements,all,state,count,failState:v=>{failState=v;}};
}
const nativeCount=f=>f.statements.filter(s=>s.includes('with initialized as')).length;
const legacyCount=f=>f.statements.filter(s=>s.startsWith('insert into itsm.records select * from jsonb_to_recordset')).length;
function clean(value, key='') {
  if(Array.isArray(value))return value.map(x=>clean(x));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,clean(v,k)]));
  if(typeof value==='number'&&value>1700000000000)return value===Date.parse('2026-12-01T00:00:00.000Z')?value:'<stamp>';
  if(typeof value==='string'){
    if(/^[\[{]/.test(value))try{return clean(JSON.parse(value));}catch{}
    if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&value!=='2026-12-01T00:00:00.000Z')return '<timestamp>';
    return value.replace(/:evt:\d{8}T\d{9}Z:[a-f0-9]{10}/g,':evt:<event>')
      .replace(/MH-\d{8}-\d{6}-[A-F0-9]{8}/g,'MH-<id>')
      .replace(/AUD-\d{8}-\d{9}-[A-F0-9]{8}/g,'AUD-<id>')
      .replace(/rt-(\d+)-\d+/g,'rt-$1-<stamp>');
  }
  return value;
}


const request=(type,period,data,extra={})=>({formType:type,role:'shared',period,data,...extra});
const newBatch=()=>randomUUID();
const isNativeSQL=sql=>sql.includes('with initialized as');
const isLegacySQL=sql=>sql.startsWith('insert into itsm.records select * from jsonb_to_recordset');
const before=(f)=>f.statements.length;
async function bothFixtures(t){
  const legacy=await fixture(t),native=await fixture(t);
  setFlags(false);const a=createApi(legacy.wrapped);
  setFlags(true);const b=createApi(native.wrapped);
  async function both(action,payload,user='admin'){
    const expected=await call(a,action,payload,user);
    const queryStart=native.statements.length;
    const actual=await call(b,action,payload,user);
    assert.deepEqual(clean(actual),clean(expected),action+' '+payload.formType+' '+JSON.stringify(payload).slice(0,180));
    assert.deepEqual(clean(await native.all()),clean(await legacy.all()),action+' rows');
    const l=await legacy.state(),n=await native.state();
    assert.equal(n.version,l.version);assert.deepEqual(clean(n.properties),clean(l.properties),action+' state');
    assert.ok(!native.statements.slice(queryStart).some(isLegacySQL),'unexpected legacy persistence '+action);
    return actual;
  }
  return {native,legacy,b,a,both};
}

test('all 15 plans return equivalent API responses and persisted data/history/audit; append-only and stable-ID patch/upsert',async t=>{
  const {both,native,legacy}=await bothFixtures(t);
  // Legacy formatting invokes hideColumns when an update targets row 2.
  // Seed a separate older row so stable-ID parity evaluates the normal row
  // update branch (native first-row support is covered separately).
  for(const f of [native,legacy])for(const type of ['gpmp_master_record','vehicle_maintenance_schedule']){
    const name=sheets[type];
    await f.db.query('update itsm.records set position=3 where collection=$1 and position=2',[name]);
    await f.db.query('insert into itsm.records values($1,2,$2::jsonb)',[name,JSON.stringify({Record_ID:type+':shared:2025',Form_Type:type,Role:'shared',Period:'2025',Form_Data:'{}'})]);
  }
  for(const [type,period] of groups){
    const actor=type==='vehicle_maintenance_schedule'?'user':'admin';
    const payload=request(type,period,{rows:[{id:'t1',checks:{d:'checked'},remarks:'first'}],preparedBy:'Changed'},{batchId:newBatch()});
    const result=await both('saveMaintenanceForm',payload,actor);
    assert.equal(result.success,true,result.message||result.error);
    assert.equal((await both('saveMaintenanceForm',payload,actor)).duplicate,true);
    const patch={formType:type,period,role:'shared',batchId:newBatch(),patches:[{path:['rows',0,'remarks'],value:'second'}]};
    const patched=await both('patchMaintenanceForm',patch,actor);
    assert.equal(patched.success,true,patched.message||patched.error);
    assert.equal((await both('patchMaintenanceForm',patch,actor)).duplicate,true);
    assert.equal(await native.count(sheets[type]),result.appended?3:2);
  }
});
test('editor merge, edit batch, GPMP first patch and stable fields, with rejection on stale layout',async t=>{
  const {both}=await bothFixtures(t);
  const type='housekeeping_maintenance_schedule',period='2026-12-15';
  const basis={rows:[{id:'t1',checks:{d:''},remarks:''}],preparedBy:'Seed'};
  assert.equal((await both('saveMaintenanceForm',request(type,period,{...basis,rows:[{id:'t1',checks:{d:'checked'},remarks:''}]},{editBasis:basis}))).success,true);
  const first={...basis,rows:[{id:'t1',checks:{d:''},remarks:'merged'}]};
  const second={...first,preparedBy:'Other'};
  const edit=request(type,period,second,{maintenanceEdits:[{basis,data:first},{basis:first,data:second}],maintenanceEditSource:'override',batchId:newBatch()});
  const updated=await both('saveMaintenanceRecordEditsBatch',edit);
  assert.equal(updated.success,true,updated.message||updated.error);
  assert.equal(updated.data.rows[0].checks.d,'checked');
  assert.equal(updated.data.rows[0].remarks,'merged');
  assert.equal(updated.data.preparedBy,'Other');
  const conflict=await both('saveMaintenanceForm',request(type,period,{rows:[]},{editBasis:basis}));
  assert.equal(conflict.conflict,true);
  const gpmp={formType:'gpmp_master_record',period:'2027',role:'shared',patches:[{field:'totalBudget',value:'1000'}]};
  const created=await both('patchMaintenanceForm',gpmp);
  assert.equal(created.success,true,created.message||created.error);assert.equal(created.data.year,2027);
  assert.equal(created.saveAction,'Created');
});

test('structure revision guards, effective-year plan rules, nested Weekly wrapper and verified peripheral restrictions',async t=>{
  const {both}=await bothFixtures(t);
  const weekly='weekly_monitoring';
  const structure=request(weekly,'STRUCTURE',{plan:[{items:[{id:'monthly-peripheral-custom',component:'PERIPHERAL DEVICES'}]}]},{role:'structure',expectedStructureRevision:0,batchId:newBatch()});
  assert.equal((await both('saveMaintenanceForm',structure)).structureRevision,1);
  assert.equal((await both('saveMaintenanceForm',structure)).duplicate,true);
  assert.equal((await both('saveMaintenanceForm',{...structure,batchId:newBatch()})).conflict,true);
  assert.equal((await both('saveMaintenanceForm',{...structure,batchId:newBatch()},'user')).code,'forbidden');
  const generator=request('generator_pm_schedule','STRUCTURE-2027',{effectiveYear:2027,plan:[{rows:[]}]},{role:'structure',expectedStructureRevision:0});
  assert.equal((await both('saveMaintenanceForm',generator)).structureRevision,1);
  assert.equal((await both('saveMaintenanceForm',{...generator,data:{effectiveYear:2026,plan:[{rows:[]}]}})).success,false);
  assert.equal((await both('saveWeeklyMonitoring',{formData:{formData:{period:'2026-12-14',data:{items:[{id:'monthly-peripheral-custom',remarks:'ok'}]}}}},'user')).success,true);
  const denied=await both('patchMaintenanceForm',{formType:weekly,period:'2026-12-14',role:'shared',patches:[{field:'nonperipheral:remarks',value:'No'}]},'user');
  assert.equal(denied.code,'forbidden');
  assert.equal((await both('saveWeeklyMonitoring',{formData:{role:'structure',period:'STRUCTURE',data:{plan:[]}}},'user')).code,'forbidden');
});

test('native whole-form autosave keeps authoritative occurrence marks, stamps and receipts; weekly and peripheral saves merge',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const type='it_daily_monitoring',period='2026-12-15',key='daily:0:1:0:0';
  const occurrence=await call(api,'saveMaintenanceFrequencyBatch',{formType:type,period,role:'shared',batchId:newBatch(),changes:[{rowKey:key,frequency:'d',periodKey:period,status:'checked'}]});
  assert.equal(occurrence.success,true,occurrence.message||occurrence.error);
  const edited=await call(api,'saveMaintenanceForm',request(type,period,{[key+':d']:'x',__frequencyPeriods:{[key]:{d:{[period]:'x'}}},preparedBy:'New'}));
  assert.equal(edited.success,true,edited.message||edited.error);
  const read=await call(api,'getMaintenanceForm',{formType:type,period,role:'shared'});
  assert.equal(read.data.__frequencyPeriods[key].d[period],'checked');
  assert.equal(read.data[key+':d'],'checked');
  const user=await call(api,'saveMaintenanceForm',request(type,period,{[key+':remarks']:'Peripheral comment','daily:0:0:0:0:remarks':'Spoofed'}),'user');
  assert.equal(user.success,true,user.message||user.error);
  const observed=await call(api,'getMaintenanceForm',{formType:type,period,role:'shared'});
  assert.equal(observed.data[key+':remarks'],'Peripheral comment');
  assert.equal(observed.data['daily:0:0:0:0:remarks'],undefined);
  assert.equal(observed.data.__frequencyPeriods[key].d[period],'checked');
});

test('vehicle frequency-period checks survive whole-form autosave and reload',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const type='vehicle_pm_schedule',period='2026-12-15';
  const basis={rows:[{id:'vehicle_001',component:'Air Cleaner (Cleaning)',task:'Cleaned Air Filter',checks:{d:'',w:'',m:'',q:'',s:'',a:''}}],__frequencyPeriods:{vehicle_001:{d:{},w:{},m:{},q:{},s:{},a:{}}}};
  const first={...basis,__frequencyPeriods:{...basis.__frequencyPeriods,vehicle_001:{...basis.__frequencyPeriods.vehicle_001,m:{'2026-M12':'checked'}}}};
  const saved=await call(api,'saveMaintenanceForm',request(type,period,first,{editBasis:basis,maintenanceEditSource:'editor',batchId:newBatch()}));
  assert.equal(saved.success,true,saved.message||saved.error);
  const read=await call(api,'getMaintenanceForm',{formType:type,role:'shared',period});
  assert.equal(read.success,true,read.message||read.error);
  assert.equal(read.data.__frequencyPeriods.vehicle_001.m['2026-M12'],'checked');
  const second={...first,__frequencyPeriods:{...first.__frequencyPeriods,vehicle_001:{...first.__frequencyPeriods.vehicle_001,d:{'2026-12-15':'checked'}}}};
  const updated=await call(api,'saveMaintenanceForm',request(type,period,second,{editBasis:first,maintenanceEditSource:'editor',batchId:newBatch()}));
  assert.equal(updated.success,true,updated.message||updated.error);
  const reloaded=await call(api,'getMaintenanceForm',{formType:type,role:'shared',period});
  assert.equal(reloaded.data.__frequencyPeriods.vehicle_001.m['2026-M12'],'checked');
  assert.equal(reloaded.data.__frequencyPeriods.vehicle_001.d['2026-12-15'],'checked');
  const userEdit={...reloaded.data,__frequencyPeriods:{...reloaded.data.__frequencyPeriods,vehicle_001:{...reloaded.data.__frequencyPeriods.vehicle_001,q:{'2026-Q4':'checked'}}}};
  const userSaved=await call(api,'saveMaintenanceForm',request(type,period,userEdit,{editBasis:reloaded.data,maintenanceEditSource:'editor',batchId:newBatch()}),'user');
  assert.equal(userSaved.success,true,userSaved.message||userSaved.error);
  const userRead=await call(api,'getMaintenanceForm',{formType:type,role:'shared',period},'user');
  assert.equal(userRead.data.__frequencyPeriods.vehicle_001.q['2026-Q4'],'checked');
  assert.ok(!f.statements.some(isLegacySQL),'vehicle save unexpectedly used legacy persistence');
});

test('standalone Maintenance Log uses verified actor and direct append with audit and realtime',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const start=before(f);
  const result=await call(api,'submitMaintenanceLog',{role:'IT Focal',user:'Forged identity',asset_id:'asset-1',tasks:'Synthetic task',remarks:'Test'},'user');
  assert.equal(result.success,true,result.message||result.error);
  const {rows:[row]}=await f.db.query("select fields from itsm.records where collection='Maintenance_Logs' and position=3");
  assert.notEqual(row.fields.User,'Forged identity');assert.equal(row.fields.Role,'User');
  assert.equal(result.realtime.lastEvent.actor,row.fields.User);
  assert.ok(!f.statements.slice(start).some(isLegacySQL));assert.equal(await f.count('Audit_Trail'),2);
});

test('native initialization and large chunk columns preserve data and stable record extras; no schema migration',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const type='gpmp_master_record',period='2027';
  const description='x'.repeat(43900)+'😀'+'y'.repeat(26000);
  const result=await call(api,'saveMaintenanceForm',request(type,period,{description}));
  assert.equal(result.success,true,result.message||result.error);
  const existing=await call(api,'getMaintenanceForm',{formType:type,period,role:'shared'});
  assert.equal(existing.data.description,description);
  const {rows:[meta]}=await f.db.query('select headers from itsm.collections where name=$1',[sheets[type]]);
  assert.ok(meta.headers.includes('Form_Data_2'));
  const history=await call(api,'getMaintenanceFormHistory',{formType:type,period,role:'shared'});
  assert.equal(history.records.length,1);
  const updated=await call(api,'patchMaintenanceForm',{formType:type,period,role:'shared',patches:[{field:'description',value:'short'}]});
  assert.equal(updated.success,true,updated.message||updated.error);
  const {rows:[record]}=await f.db.query('select fields from itsm.records where collection=$1 and position=3',[sheets[type]]);
  assert.equal(record.fields.Form_Data_2,undefined);
  assert.ok(record.fields.Created_At);
  const missing=sheets.lighting_pm_schedule;
  await f.db.query('delete from itsm.records where collection=$1',[missing]);
  await f.db.query('delete from itsm.collections where name=$1',[missing]);
  assert.equal((await call(api,'saveMaintenanceForm',request('lighting_pm_schedule','2027',{rows:[]}))).success,true);
  assert.equal(await f.count(missing),1);
});

test('rejected requests and SQL failures cannot change rows, headers or state; retries are not replayed',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const type='gpmp_master_record';
  const req=request(type,'2027',{description:'x'.repeat(50000)});
  const rows=await f.all(),state=await f.state();
  const headers=()=>f.db.query('select name,headers from itsm.collections order by name').then(x=>x.rows);
  const initialHeaders=await headers();
  assert.equal((await api({action:'saveMaintenanceForm',payload:req})).code,'repair_session_required');
  assert.equal((await call(api,'saveMaintenanceForm',req,'user')).code,'forbidden');
  assert.equal((await call(api,'patchMaintenanceForm',{formType:type,period:'2026',role:'shared',patches:[{path:['__proto__','x'],value:1}]})).success,false);
  assert.deepEqual(await f.all(),rows);assert.deepEqual(await f.state(),state);
  f.failState(true);
  await assert.rejects(call(api,'saveMaintenanceForm',req),/Injected state update failure/);
  assert.deepEqual(await f.all(),rows);assert.deepEqual(await f.state(),state);assert.deepEqual(await headers(),initialHeaders);
  f.failState(false);
  assert.equal((await call(api,'saveMaintenanceForm',req)).success,true);
});

test('feature flag off uses compatibility path; older noncanonical headers fall back before persistence',async t=>{
  const f=await fixture(t);setFlags(false);let api=createApi(f.wrapped);
  const type='generator_pm_schedule',period='2026-12-15';
  const req=request(type,period,{rows:[{id:'one'}]});
  let start=before(f);
  assert.equal((await call(api,'saveMaintenanceForm',req)).success,true);
  assert.ok(f.statements.slice(start).some(isLegacySQL));
  // Older padded header maps can be read and written by legacy compatibility.
  const padded=formHeaders.map(h=>h==='Period'?' Period ':h);
  await f.db.query('update itsm.collections set headers=$1::jsonb where name=$2',[JSON.stringify(padded),sheets[type]]);
  await f.db.query("update itsm.records set fields=(fields - 'Period') || jsonb_build_object(' Period ',fields->'Period') where collection=$1 and fields ? 'Period'",[sheets[type]]);
  await f.db.query('update itsm.state set version=version+1');
  setFlags(true);api=createApi(f.wrapped);start=before(f);
  const result=await call(api,'saveMaintenanceForm',{...req,data:{rows:[{id:'one',remarks:'changed'}]}});
  assert.equal(result.success,true,result.message||result.error);
  assert.ok(f.statements.slice(start).some(isLegacySQL));
  assert.ok(!f.statements.slice(start).some(isNativeSQL));
});

test('all supported structure layouts enforce revision and year-effective rules; first stable row updates natively',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const simple=[{rows:[]}];
  const plans={
    generator_pm_schedule:simple,
    lighting_pm_schedule:simple,
    vehicle_pm_schedule:simple,
    aircon_pm_schedule:[{section:'weekly',rows:[]},{section:'quarterly',rows:[]}],
    plumbing_pm_schedule:[{section:'weekly',groups:[]},{section:'monthly',groups:[]}],
    building_grounds_preventive_maintenance:[{section:'daily',rows:[]},{section:'weekly',rows:[]},{section:'monthly',rows:[]}],
    housekeeping_maintenance_schedule:[{rows:[{id:'c1',tasks:[{id:'task1'}]}]}],
    biometric_preventive_maintenance:[{rows:[{id:'c1',tasks:[{id:'task1'}]}]}],
    waste_disposal_maintenance:[{rows:[{id:'c1',tasks:[{id:'task1'}]}]}]
  };
  for(const [type,plan] of Object.entries(plans)){
    const req=request(type,'STRUCTURE-2027',{effectiveYear:2027,plan},{role:'structure',expectedStructureRevision:0});
    const result=await call(api,'saveMaintenanceForm',req);
    assert.equal(result.success,true,type+' '+(result.error||result.message));assert.equal(result.structureRevision,1);
    assert.equal((await call(api,'saveMaintenanceForm',req)).conflict,true);
  }
  for(const type of ['weekly_monitoring','it_daily_monitoring','it_monthly_checklist','it_annual_monitoring']){
    const req=request(type,'STRUCTURE',{plan:[]},{role:'structure',expectedStructureRevision:0});
    assert.equal((await call(api,'saveMaintenanceForm',req,'it')).structureRevision,1);
  }
  // GPMP stable position 2 previously hit the Sheet.hideColumns formatting
  // limitation. Native write has no Sheet formatting dependency.
  const saved=await call(api,'saveMaintenanceForm',request('gpmp_master_record','2026',{year:2026,remarks:'first row updated'}));
  assert.equal(saved.saveAction,'Updated');assert.equal(await f.count(sheets.gpmp_master_record),1);
});

test('SQL reads relevant records only, exact stable ID survives period change, and imported extra columns block header extension before mutation',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const gpmp=sheets.gpmp_master_record;
  await f.db.query('insert into itsm.records values($1,7,$2::jsonb)',[gpmp,JSON.stringify({Record_ID:'custom-stable',Form_Type:'gpmp_master_record',Role:'shared',Period:'2025',Form_Data:'{}',Created_At:'2026-12-01T00:00:00.000Z'})]);
  await f.db.query('insert into itsm.records values($1,8,$2::jsonb)',[gpmp,JSON.stringify({Record_ID:'unrelated',Form_Type:'gpmp_master_record',Role:'shared',Period:'2024',Form_Data:'{}'})]);
  const oldQuery=f.wrapped.query.bind(f.wrapped);let seen;
  f.wrapped.query=async(sql,args)=>{
    const result=await oldQuery(sql,args);
    if(sql.includes('from itsm.collections c where name=any'))seen=result.rows.filter(row=>row.collection===gpmp&&row.position!==null);
    return result;
  };
  const moved=await call(api,'saveMaintenanceForm',request('gpmp_master_record','2027',{year:2027,remarks:'new'},{recordId:'CUSTOM-STABLE'}));
  assert.equal(moved.success,true,moved.message||moved.error);assert.equal(moved.saveAction,'Updated');
  assert.ok(seen.some(r=>r.position===7));assert.ok(seen.every(r=>r.position!==8));
  // Invoke repository against a synthetic historical import with an unnamed
  // physical field. It must detect the risk even outside the selected period.
  await f.db.query("update itsm.records set fields=fields || '{\"__column_19\":\"older extra\"}'::jsonb where collection=$1 and position=8",[gpmp]);
  const {createMaintenanceWriteRepository}=await import('./repositories/maintenance-write.mjs');
  const repo=createMaintenanceWriteRepository(f.db,sheets);
  assert.equal(await repo.canExtendHeaders([gpmp]),false);
  assert.equal(await repo.canExtendHeaders([sheets.weekly_monitoring]),true);
});

test('daily Check All saves multiple dates in one grouped action',async t=>{
  const f=await fixture(t);setFlags(true);const api=createApi(f.wrapped);
  const dates=['2026-12-16','2026-12-17'];
  const result=await call(api,'saveITMaintenanceFrequencyDatesBatch',{
    formType:'it_daily_monitoring',form_type:'it_daily_monitoring',role:'shared',period:'2026-12',batchId:newBatch(),
    changes:dates.map(periodKey=>({rowKey:'daily:0:1:0:0',frequency:'d',periodKey,status:'checked'}))
  });
  assert.equal(result.success,true,result.message||result.error);
  assert.deepEqual(result.records.map(record=>record.period),dates);
  assert.equal(result.recordCount,dates.length);
  for(const period of dates){
    const saved=await call(api,'getMaintenanceForm',{formType:'it_daily_monitoring',role:'shared',period,recordId:'it_daily_monitoring:shared:'+period});
    assert.equal(saved.found,true,period);
    assert.equal(saved.data.__frequencyPeriods['daily:0:1:0:0'].d[period],'checked');
  }
  assert.ok(!f.statements.some(isLegacySQL));
});



