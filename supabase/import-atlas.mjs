import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {connect,staging,transaction} from './db.mjs';
import {atlasSql} from './schema.mjs';

const snapshot=JSON.parse(readFileSync(join(staging,'atlas-source.json'),'utf8'));
const raw=JSON.stringify(snapshot.entries);
const digest=createHash('sha256').update(raw).digest('hex');
if (digest!==snapshot.sha256 || snapshot.entries.length<2000) throw new Error('ATLAS snapshot validation failed');
let db;
try {
  db=await connect();
  await transaction(db,async tx=>{
    const tables=(await tx.query("select tablename from pg_tables where schemaname='itsm' and tablename like 'atlas_%'"))
      .rows.map(row=>row.tablename).sort();
    const expected=['atlas_entries','atlas_import','atlas_sequences','atlas_user_state'];
    if (!tables.length) await tx.exec(atlasSql);
    else if (JSON.stringify(tables)!==JSON.stringify(expected)) throw new Error('ATLAS schema is incomplete.');
    const prior=(await tx.query('select count(*)::int as count from itsm.atlas_entries')).rows[0].count;
    const state=(await tx.query('select count(*)::int as count from itsm.atlas_import')).rows[0].count;
    if (prior || state) throw new Error('ATLAS data already imported. No overwrite.');
    for (let i=0;i<snapshot.entries.length;i+=100) {
      const batch=snapshot.entries.slice(i,i+100).map((payload,index)=>({
        ordinal:i+index+1,source_id:String(payload.id||''),payload
      }));
      await tx.query(
        'insert into itsm.atlas_entries select * from jsonb_to_recordset($1::jsonb) '+
        'as r(ordinal integer,source_id text,payload jsonb)',
        [JSON.stringify(batch)]);
    }
    const count=(await tx.query('select count(*)::int as count from itsm.atlas_entries')).rows[0].count;
    if (count!==snapshot.entries.length) throw new Error('ATLAS import count mismatch');
    await tx.query('insert into itsm.atlas_import (source_sha256,imported_rows) values ($1,$2)',
      [digest,count]);
  });
  console.log(JSON.stringify({imported:true,records:snapshot.entries.length}));
} catch(error) {
  console.error(error.message.startsWith('ATLAS')?error.message:error.code||'ATLAS import failed');
  process.exitCode=1;
} finally {
  await db?.close();
}
