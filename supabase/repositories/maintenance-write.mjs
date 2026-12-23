// Batch 12C native maintenance writes. Caller owns the state row write lock.
import {persistMaintenanceChanges,NATIVE_PERSISTENCE_VERSION} from './maintenance.mjs';
export const NATIVE_MAINTENANCE_WRITE_REPOSITORY_VERSION='12C';
if(NATIVE_PERSISTENCE_VERSION!=='11B')throw new Error('Batch 12C requires Batch 11B persistence.');
const HISTORY='Maintenance_Form_History', AUDIT='Audit_Trail';
export function createMaintenanceWriteRepository(tx,sheets){
  const allowed=new Set([...Object.values(sheets),'Maintenance_Logs']);
  return {
    async load(sheet,logicalId,period,log=false){
      if(!allowed.has(sheet)||log!==(sheet==='Maintenance_Logs'))throw new TypeError('Unsupported collection');
      const names=log?[sheet,AUDIT]:[sheet,HISTORY,AUDIT];
      // Canonical period pruning is safe even for stable IDs: exact record-ID
      // candidates and structure rows are included regardless of period.
      // History and audit body payloads are never transferred.
      const {rows}=await tx.query(`
        select name as collection,null::integer as position,headers,null::jsonb as fields,
          greatest(coalesce((select max(position) from itsm.records r where r.collection=c.name),1),1) as last_position
        from itsm.collections c where name=any($1::text[])
        union all
        select collection,position,null::jsonb,fields,null::integer
        from itsm.records where collection=$2 and (
          position=1 or (not $5::boolean and (
            coalesce(fields->>'Period','') !~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'
            or fields->>'Period'=$3 or fields->>'Role'='structure'
            or lower(fields->>'Record_ID')=lower($4)
          ))
        )
        union all
        select collection,position,null::jsonb,null::jsonb,null::integer
        from itsm.records where collection=any($1::text[]) and collection<>$2 and position=1
        order by collection,position nulls first
      `,[names,sheet,period,logicalId,log]);
      const collections=new Map(names.map(n=>[n,{headers:null,rows:[],lastPosition:1}]));
      for(const row of rows){
        if(row.position===null){
          collections.set(row.collection,{headers:row.headers,rows:[],lastPosition:row.last_position});
        }else{
          if(row.position<2 || !row.fields || !collections.has(row.collection))return null;
          collections.get(row.collection).rows.push({position:row.position,fields:row.fields});
        }
      }
      return collections;
    },
    // Before adding headers to existing collections, ensure there are no
    // unnamed/extra physical cells anywhere in those collections, including
    // periods not selected above. Never reinterpret imported row fields.
    async canExtendHeaders(names){
      if(!names.length)return true;
      const {rows:[row]}=await tx.query(`
        select not exists(
          select 1 from itsm.records r join itsm.collections c on c.name=r.collection
          cross join lateral jsonb_object_keys(r.fields) k(name)
          where r.collection=any($1::text[]) and not (c.headers ? k.name)
        ) as safe
      `,[names]);
      return row.safe===true;
    },
    // Only initialize missing canonical collections or append missing headers.
    // Never remap or reorder existing columns. All operations are in the
    // same transaction as the form, history, audit and state update.
    async ensureHeaders(changes){
      if(!changes.length)return;
      const result=await tx.query(`
        insert into itsm.collections(name,headers,imported_rows)
        select name,headers,0 from jsonb_to_recordset($1::jsonb) as h(name text,headers jsonb)
        on conflict(name) do update set headers=excluded.headers
        returning name
      `,[JSON.stringify(changes)]);
      if(result.rows.length!==changes.length)throw new Error('Maintenance header persistence mismatch');
    },
    persist:changes=>persistMaintenanceChanges(tx,changes),
    async persistLog(position,fields,audit){
      const {rows:[counts]}=await tx.query(`
        with appended as (
          insert into itsm.records(collection,position,fields)
          select 'Maintenance_Logs',$1::integer,$2::jsonb
          union all
          select 'Audit_Trail',(base.last_position+item.ordinality)::integer,item.fields
          from (select greatest(coalesce(max(position),1),1) as last_position from itsm.records where collection='Audit_Trail') base
          cross join jsonb_array_elements($3::jsonb) with ordinality as item(fields,ordinality)
          returning collection
        )
        select count(*) filter(where collection='Maintenance_Logs')::integer as logs,
          count(*) filter(where collection='Audit_Trail')::integer as audit from appended
      `,[position,JSON.stringify(fields),JSON.stringify(audit)]);
      if(counts.logs!==1||counts.audit!==audit.length)throw new Error('Maintenance log persistence mismatch');
    }
  };
}
