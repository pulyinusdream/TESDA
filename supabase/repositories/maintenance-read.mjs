// Batch 12A: authorized, version-guarded SQL reads of dedicated maintenance
// collections. No spreadsheet emulator, copied records or schema migration.
export const NATIVE_MAINTENANCE_READ_VERSION = '12A';

export function createMaintenanceReadRepository(db, sheets) {
  if (typeof db?.query !== 'function') throw new TypeError('Database interface required');
  const allowed = new Set([...Object.values(sheets), 'Maintenance_Form_History']);
  return Object.freeze({
    async load({version, collections, period='', prefix='', year='', boundaryWeek='', weeklySheet=''}) {
      if (!Array.isArray(collections) || !collections.every(name=>allowed.has(name)) ||
          ![period,prefix,year,boundaryWeek,weeklySheet].every(value=>typeof value==='string')) {
        throw new TypeError('Invalid maintenance read selection');
      }
      // A successful guard row means all records came from the same committed
      // version as the earlier authorization/state read. SQL prunes periods
      // only when headers and raw values are unambiguously canonical.
      // ISO datetimes, whitespace, nonstandard headers and other legacy keys
      // are intentionally retained for exact JavaScript normalization.
      const {rows} = await db.query(`
        with snapshot as (
          select version from itsm.state where singleton and version=$1::bigint
        ), chosen as (
          select c.name, c.headers,
            (jsonb_typeof(c.headers)='array'
             and c.headers @> '["Period"]'::jsonb
             and not exists (select 1 from jsonb_array_elements_text(c.headers) h(value)
                 where value is null or value !~ '^[A-Za-z][A-Za-z0-9_]*$')
             and jsonb_array_length(c.headers)=(select count(distinct value) from jsonb_array_elements_text(c.headers) h(value))
            ) as canonical,
            exists(select 1 from itsm.records r where r.collection=c.name and r.position>1) as has_records
          from itsm.collections c cross join snapshot
          where c.name=any($2::text[])
        )
        select 0 as kind, null::text as collection, null::integer as position,
          null::jsonb as headers, null::jsonb as fields, false as has_records from snapshot
        union all
        select 1, name, null::integer, headers, null::jsonb, has_records from chosen
        union all
        select 2, r.collection, r.position, null::jsonb, r.fields, false
        from itsm.records r join chosen c on c.name=r.collection
        where r.position>1 and (
          not coalesce(c.canonical,false)
          or coalesce(r.fields->>'Period','') !~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'
          or (
            ($3='' or r.fields->>'Period'=$3)
            and ($4='' or starts_with(r.fields->>'Period',$4))
            and ($5='' or r.fields->>'Period'=$5 or starts_with(r.fields->>'Period',$5||'-')
                 or (r.collection=$7 and $6<>'' and r.fields->>'Period'=$6))
          )
        )
        order by kind, collection, position
      `, [String(version),collections,period,prefix,year,boundaryWeek,weeklySheet]);
      const result = new Map();
      if (rows[0]?.kind !== 0) return {matched:false,collections:result};
      for (const row of rows.slice(1)) {
        if (row.kind===1) result.set(row.collection,{headers:row.headers,hasRecords:row.has_records,rows:[]});
        else if (row.kind===2) result.get(row.collection).rows.push({position:row.position,fields:row.fields});
      }
      return {matched:true,collections:result};
    }
  });
}