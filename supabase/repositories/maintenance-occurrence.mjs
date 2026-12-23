// Batch 12B: direct occurrence reads, under the existing state write lock.
// History and audit payloads are never read back; only retry ID matches.
import {persistMaintenanceChanges,NATIVE_PERSISTENCE_VERSION} from './maintenance.mjs';
export const NATIVE_OCCURRENCE_REPOSITORY_VERSION='12B';
if(NATIVE_PERSISTENCE_VERSION!=='11B')throw new Error('Batch 12B requires the Batch 11B persistence repository.');
export function createOccurrenceRepository(tx) {
  return {
    async load(sheet,logicalId,period,batchId,retry) {
      const names=[sheet,'Maintenance_Form_History','Audit_Trail'];
      // One round trip: headers, append position, relevant form events, and
      // only matching receipt/event IDs on retry. Noncanonical periods are
      // retained for exact Manila-date/legacy normalization in the service.
      const {rows}=await tx.query(`
        select name as collection, null::integer as position, headers, null::jsonb as fields,
          case when name=$2 then greatest(coalesce((select max(position) from itsm.records where collection=$2),1),1) else null end as last_position
          from itsm.collections where name=any($1::text[])
        union all
        select collection, position, null::jsonb, fields, null::integer
          from itsm.records where collection=$2 and (
            position=1 or coalesce(fields->>'Period','') !~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'
            or fields->>'Period'=$6 or fields->>'Role'='structure'
            or ($3::boolean and lower(fields->>'Record_ID')=lower($7))
          )
        union all
        select collection, position, null::jsonb,
          case when collection='Maintenance_Form_History' then jsonb_build_object('History_ID',fields->>'History_ID')
          else jsonb_build_object('Event_ID',fields->>'Event_ID') end, null::integer
          from itsm.records where collection in ('Maintenance_Form_History','Audit_Trail')
          and (position=1 or ($3::boolean and (
            (collection='Maintenance_Form_History' and lower(fields->>'History_ID')=lower($4))
            or (collection='Audit_Trail' and left(lower(fields->>'Event_ID'),length($5))=lower($5))
          )))
        order by collection,position nulls first
      `,[names,sheet,Boolean(retry&&batchId),(sheet==='IT_Weekly_Monitoring'?'weekly-batch-':'frequency-batch-')+String(batchId||''),(sheet==='IT_Weekly_Monitoring'?'weekly-batch:':'frequency-batch:')+String(batchId||'')+':',period,logicalId+':evt:batch:'+String(batchId||'')]);
      const collections=new Map();
      for(const row of rows){
        if(row.position===null){collections.set(row.collection,{headers:row.headers,rows:[],lastPosition:row.last_position});continue;}
        if(row.position<2 || !collections.has(row.collection))return null;
        collections.get(row.collection).rows.push({position:row.position,fields:row.fields});
      }
      if(!names.every(n=>collections.has(n)))return null;
      const [form,history,audit]=names.map(n=>collections.get(n));
      return {forms:form.rows,lastPosition:form.lastPosition,
        formHeaders:form.headers,historyHeaders:history.headers,auditHeaders:audit.headers,
        historyIds:new Set(history.rows.map(x=>String(x.fields.History_ID||'').toLowerCase())),
        auditIds:new Set(audit.rows.map(x=>String(x.fields.Event_ID||'').toLowerCase()))};
    },
    persist:changes=>persistMaintenanceChanges(tx,changes)
  };
}