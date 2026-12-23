// Batch 12A: native maintenance READ business rules.
// Session authorization is performed by the engine before calling this service.
// No Code.gs function or Workbook is called by these operations.
import {createMaintenanceReadRepository,NATIVE_MAINTENANCE_READ_VERSION as REPOSITORY_VERSION} from '../repositories/maintenance-read.mjs';
export const NATIVE_MAINTENANCE_READ_VERSION = '12A';
if (REPOSITORY_VERSION !== NATIVE_MAINTENANCE_READ_VERSION) throw new Error('Mismatched native maintenance read repository.');

const appendOnly = new Set([
  'it_daily_monitoring','weekly_monitoring','it_monthly_checklist','it_annual_monitoring',
  'housekeeping_maintenance_schedule','waste_disposal_maintenance','building_grounds_preventive_maintenance',
  'plumbing_pm_schedule','lighting_pm_schedule','aircon_pm_schedule','biometric_preventive_maintenance',
  'vehicle_pm_schedule','generator_pm_schedule'
]);
const historyName = 'Maintenance_Form_History';
const text = v=>String(v || '').trim();
const str = v=>String(v || '');
const date = v=>v || ''; // PostgreSQL JSON values already contain serialized dates.
const latestFirst = (a,b)=>str(b.lastUpdated).localeCompare(str(a.lastUpdated));
function normalizePeriod(v) {
  if (v==null || v==='') return '';
  const value=String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const ms=new Date(value).getTime();
    if (Number.isFinite(ms)) return new Date(ms+28800000).toISOString().slice(0,10);
  }
  return value;
}
function normalizeRole(v) {
  const role=String(v || 'shared').trim() || 'shared';
  return ['shared','user','staff','admin','it focal'].includes(role.toLowerCase().replace(/[\s_-]+/g,' '))?'shared':role;
}
const logicalId=(type,role,period)=>[text(type),normalizeRole(role),normalizePeriod(period)].join(':');
function decodeFormData(record) {
  const cell=record.Form_Data;
  if (typeof cell!=='string' || !cell.startsWith('ITSM_JSON_V1:')) return;
  const marker=/^ITSM_JSON_V1:(\d+):(\d+):/.exec(cell);
  const count=Number(marker?.[1]), length=Number(marker?.[2]);
  if (!marker || count<2 || count>Math.ceil(450000/43999) || length<=44000 || length>450000) return;
  const parts=[cell.slice(marker[0].length)];
  for(let i=2;i<=count;i++){
    const part=record['Form_Data_'+i];
    if(typeof part!=='string'||!part.startsWith('ITSM_CHUNK:')) return;
    parts.push(part.slice('ITSM_CHUNK:'.length));
  }
  const json=parts.join('');
  if(json.length===length) record.Form_Data=json;
}
// Reconstruct the same named field mapping as readMappedSheetRow_ and
// readSheetObjects_. Older imports can have padded or duplicate headers;
// unnamed/duplicate columns are stored as __column_N by encodeRow.
function mappedRows(collection) {
  if (!collection || !Array.isArray(collection.headers)) return [];
  const headers=collection.headers;
  return collection.rows.map(({position,fields})=>{
    const row=Object.create(null);
    headers.forEach((header,i)=>{
      const name=text(header);
      if(!name) return;
      const key=header && headers.indexOf(header)===i?String(header):'__column_'+(i+1);
      row[name]=fields?.[key] ?? '';
    });
    decodeFormData(row);
    return {position,row,nonempty:Object.values(fields||{}).some(v=>v!==''&&v!==null)};
  });
}
function collapse(records) {
  const periods=new Map();
  for(const record of records){
    const period=normalizePeriod(record.period);
    if(!period) continue;
    const prior=periods.get(period);
    if(!prior || str(record.lastUpdated).localeCompare(str(prior.lastUpdated))>0 ||
        (str(record.lastUpdated)===str(prior.lastUpdated)&&str(record.recordId).localeCompare(str(prior.recordId))>0)){
      periods.set(period,record);
    }
  }
  return [...periods.keys()].sort().map(p=>periods.get(p));
}
const validHeader=(c,key)=>c?.headers?.some(h=>text(h)===key);
const missing=sheet=>({success:true,found:false,data:null,sourceSheet:sheet});
const same=(row,type,role,period,prefix='')=>text(row.Form_Type)===type &&
  normalizeRole(row.Role||'shared')===role &&
  (!period||normalizePeriod(row.Period)===period) &&
  (!prefix||normalizePeriod(row.Period).startsWith(prefix));
const storedData=row=>JSON.parse(str(row.Form_Data)||'{}');

function latestEvent(collection,items,type,role,period,properties){
  if(!['Form_Type','Role','Period'].every(h=>validHeader(collection,h)))return;
  // A validated Weekly pointer takes priority, matching the current backend.
  if(type==='weekly_monitoring'&&role==='shared'&&/^\d{4}-\d{2}-\d{2}$/.test(period)&&validHeader(collection,'Record_ID')){
    try{
      const pointer=JSON.parse(properties['ITSM_WEEKLY_CURRENT_V1:'+period]||'null');
      if(Array.isArray(pointer)&&Number.isInteger(pointer[0])&&pointer[0]>=2){
        const target=items.find(x=>x.position===pointer[0]);
        if(target&&String(target.row.Record_ID)===pointer[1]&&String(target.row.Form_Type)===type&&
          normalizeRole(target.row.Role)===role&&normalizePeriod(target.row.Period)===period)return target.row;
      }
    }catch{}
  }
  let candidates=items;
  if(role==='structure'){
    // The original TextFinder limits the scan to the first/last exact
    // structure row, before applying normalized role and period matching.
    const structure=items.filter(x=>String(x.row.Role)==='structure');
    if(!structure.length)return;
    const first=structure[0].position,last=structure.at(-1).position;
    candidates=items.filter(x=>x.position>=first&&x.position<=last);
  }
  const matches=candidates.filter(x=>text(x.row.Form_Type)===type&&normalizeRole(x.row.Role)===role&&normalizePeriod(x.row.Period)===period);
  if(matches.length<2||!validHeader(collection,'Last_Updated'))return matches.at(-1)?.row;
  let selected;
  for(const item of matches){
    if(!selected||str(date(item.row.Last_Updated)).localeCompare(str(date(selected.Last_Updated)))>=0)selected=item.row;
  }
  return selected;
}
function formatListRow(row,type,sheet,names,role,monitoring=false){
  const result={
    recordId:monitoring?str(row.Record_ID):row.Record_ID||'',
    logicalRecordId:logicalId(type,row.Role||(monitoring?'shared':role),row.Period),
    formType:monitoring?type:row.Form_Type||type,
    formName:monitoring?str(row.Form_Name||names[type]):row.Form_Name||names[type]||'',
    role:monitoring?str(row.Role||'shared'):row.Role||'shared',
    period:normalizePeriod(row.Period),
    savedBy:monitoring?str(row.Saved_By):row.Saved_By||'',
    savedByRole:monitoring?str(row.Saved_By_Role):row.Saved_By_Role||'',
    ...(!monitoring?{createdAt:date(row.Created_At)}:{}),
    lastUpdated:date(row.Last_Updated),sourceSheet:sheet,data:storedData(row)
  };
  return result;
}
function yearBoundary(year){
  if(!/^\d{4}$/.test(year))return '';
  const first=new Date(year+'-01-01T00:00:00Z');
  const offset=(first.getUTCDay()+6)%7;
  if(!offset)return '';
  first.setUTCDate(1-offset);
  return first.toISOString().slice(0,10);
}
export class MaintenanceSnapshotChanged extends Error {
  constructor(){super('Maintenance snapshot version changed.');this.code='ITSM_MAINTENANCE_SNAPSHOT_CHANGED';}
}

export function createMaintenanceReadService(db,{sheets,names,itTypes}){
  const repository=createMaintenanceReadRepository(db,sheets);
  const hasType=type=>Object.hasOwn(sheets,type)&&Object.hasOwn(names,type);
  async function load(version,selection){
    const result=await repository.load({version,...selection});
    if(!result.matched)throw new MaintenanceSnapshotChanged();
    return result.collections;
  }
  async function getForm(request,state){
    const recordId=text(request.recordId);
    const type=text(request.formType||request.form_type)||text(recordId.split(':')[0]);
    const role=normalizeRole(request.role), period=normalizePeriod(request.period);
    if(!hasType(type))return {success:false,message:'A valid maintenance form type is required.'};
    const sheet=sheets[type], isEvent=appendOnly.has(type);
    const target=period||normalizePeriod(recordId.split(':')[2]||'');
    // No pushdown on structure reads (TextFinder bounds depend on all rows),
    // or non-event exact IDs (the legacy ID lookup ignores period/role).
    const sqlPeriod=role==='structure'||(!isEvent&&recordId)?'':isEvent?target:period;
    const tables=await load(state.version,{collections:[sheet],period:sqlPeriod});
    const collection=tables.get(sheet),items=mappedRows(collection);
    let row;
    if(isEvent) row=latestEvent(collection,items,type,role,target,state.properties);
    else if(recordId&&validHeader(collection,'Record_ID')) row=items.find(x=>String(x.row.Record_ID).toLowerCase()===recordId.toLowerCase())?.row;
    else if(!recordId) row=items.filter(x=>x.nonempty&&same(x.row,type,role,period)).map(x=>x.row).sort((a,b)=>
      str(b.Last_Updated).localeCompare(str(a.Last_Updated))||str(b.Record_ID).localeCompare(str(a.Record_ID)))[0];
    if(!row)return missing(sheet);
    let data;
    try{data=storedData(row);}catch{return {...missing(sheet),success:false,message:'Stored maintenance form data is not valid JSON.'};}
    return {success:true,found:true,recordId:row.Record_ID||'',logicalRecordId:logicalId(type,row.Role||role,row.Period||period),
      formType:row.Form_Type||type,formName:row.Form_Name||names[type]||'',role:row.Role||'',period:normalizePeriod(row.Period),
      savedBy:row.Saved_By||'',savedByRole:row.Saved_By_Role||'',createdAt:date(row.Created_At),lastUpdated:date(row.Last_Updated),
      sourceSheet:sheet,data};
  }
  async function listForms(request,state,monitoring=false){
    const type=text(request.formType||request.form_type), role=monitoring?'shared':normalizeRole(request.role);
    const period=monitoring?'':normalizePeriod(request.period);
    const prefix=monitoring?'':text(request.periodPrefix||request.period_prefix);
    const year=monitoring?text(request.year):'', boundaryWeek=monitoring?yearBoundary(year):'';
    if(!monitoring&&type&&!hasType(type))return {success:false,records:[],total:0,warnings:[],message:'Unsupported maintenance form type: '+type};
    const types=monitoring?itTypes:type?[type]:Object.keys(sheets);
    const tables=await load(state.version,{collections:types.map(t=>sheets[t]),period,prefix,year,boundaryWeek,weeklySheet:sheets.weekly_monitoring});
    const records=[],warnings=[];
    for(const t of types){
      const sheet=sheets[t],current=[];
      for(const {row,nonempty} of mappedRows(tables.get(sheet))){
        if(!nonempty||!same(row,t,role,period,prefix))continue;
        const rowPeriod=normalizePeriod(row.Period);
        if(monitoring&&year&&!(rowPeriod===year||rowPeriod.startsWith(year+'-')||(t==='weekly_monitoring'&&boundaryWeek&&rowPeriod===boundaryWeek)))continue;
        try{current.push(formatListRow(row,t,sheet,names,role,monitoring));}
        catch{warnings.push('Invalid JSON in '+sheet+' record '+str(row.Record_ID||'unknown')+'.');}
      }
      records.push(...(appendOnly.has(t)?collapse(current):current));
    }
    records.sort(latestFirst);
    return monitoring?{success:true,year,records,total:records.length,warnings,dailyStorageMode:'append-only-daily-weekly-collapsed-to-latest'}:
      {success:true,records,total:records.length,migrated:0,warnings,sourceMode:type?(appendOnly.has(type)?'append-only-event-collapsed':'dedicated-sheet'):'dedicated-sheets'};
  }
  async function history(request,state){
    const id=text(request.recordId),type=text(request.formType||request.form_type),role=normalizeRole(request.role),period=normalizePeriod(request.period);
    const limit=Math.max(1,Math.min(Number(request.limit)||100,500));
    const tables=await load(state.version,{collections:[historyName],period});
    const collection=tables.get(historyName);
    if(!collection?.hasRecords)return {success:true,records:[],total:0};
    const rows=mappedRows(collection).filter(({row,nonempty})=>nonempty&&(!id||text(row.Record_ID)===id)&&
      (!type||text(row.Form_Type)===type)&&(!request.role||text(row.Role||'shared')===role)&&(!period||normalizePeriod(row.Period)===period))
      .map(x=>x.row).sort((a,b)=>str(b.Saved_At).localeCompare(str(a.Saved_At))).slice(0,limit);
    const records=[],warnings=[];
    const fields={historyId:'History_ID',recordId:'Record_ID',formType:'Form_Type',formName:'Form_Name',savedBy:'Saved_By',savedByRole:'Saved_By_Role',saveAction:'Save_Action',
      changeSummary:'Change_Summary',preparedBy:'Prepared_By',approvedBy:'Approved_By',itemCount:'Item_Count',completedItems:'Completed_Items',pendingItems:'Pending_Items',progressStatus:'Progress_Status'};
    for(const row of rows){
      try{records.push({...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,row[v]||''])),role:row.Role||'shared',period:normalizePeriod(row.Period),savedAt:date(row.Saved_At),data:storedData(row)});}
      catch{warnings.push('Invalid JSON in maintenance history record '+str(row.History_ID||'unknown')+'.');}
    }
    return {success:true,records,total:records.length,warnings};
  }
  return Object.freeze({
    getMaintenanceForm:getForm,
    getMaintenanceForms:(r,s)=>listForms(r,s),
    getITMaintenanceMonitoring:(r,s)=>listForms(r,s,true),
    getMaintenanceFormHistory:history,
    async getWeeklyMonitoring(request,state){
      const recordId=text(request.recordId);
      if(!recordId)return {success:false,message:'Maintenance record ID is required.'};
      const result=await getForm({recordId,formType:'weekly_monitoring',role:'shared'},state);
      if(!result.success)return result;
      return {success:true,formData:result.found?result.data:null,lastUpdated:result.lastUpdated||'',sourceSheet:sheets.weekly_monitoring};
    }
  });
}