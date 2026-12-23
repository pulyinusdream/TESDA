import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {staging} from './db.mjs';
import {createAtlasApi} from './atlas.mjs';
import {atlasSql} from './schema.mjs';

test('ATLAS records and write actions use PostgreSQL',async t=>{
  const snapshot=JSON.parse(readFileSync(join(staging,'atlas-source.json'),'utf8'));
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create schema itsm');
  await db.exec(atlasSql);
  await db.query('insert into itsm.atlas_import (source_sha256,imported_rows) values ($1,$2)',
    [snapshot.sha256,snapshot.entries.length]);
  for (let i=0;i<snapshot.entries.length;i+=100) {
    const records=snapshot.entries.slice(i,i+100).map((payload,index)=>({
      ordinal:i+index+1,source_id:String(payload.id||''),payload
    }));
    await db.query('insert into itsm.atlas_entries select * from jsonb_to_recordset($1::jsonb) '+
      'as r(ordinal integer,source_id text,payload jsonb)',[JSON.stringify(records)]);
  }
  const api=createAtlasApi(db,token=>token==='test-token');
  assert.equal((await api({action:'get_entries'})).status,'error');
  assert.equal((await api({action:'get_state',repair_session_token:'test-token'})).state,null);
  const state={drafts:{purpose:'test'},registry:[{route:'test'}],birthdays:{},usedSequences:[]};
  assert.equal((await api({action:'save_state',state,repair_session_token:'test-token'})).status,'success');
  assert.deepEqual((await api({action:'get_state',repair_session_token:'test-token'})).state,state);
  const initial=await api({action:'get_entries',repair_session_token:'test-token'});
  assert.deepEqual(initial.entries,snapshot.entries);
  const date='2026-12-15',newId='atlas-test-'+Date.now();
  const number=await api({action:'generate_ob',date,repair_session_token:'test-token'});
  assert.match(number.sequence,/^OB2026-12-\d{3,}$/);
  const entry={id:newId,type:'OB',date,obNumber:number.sequence};
  assert.equal((await api({action:'add_entry',entry,repair_session_token:'test-token'})).status,'success');
  assert.equal((await api({action:'add_entry',entry:{...entry,purpose:'updated'},repair_session_token:'test-token'})).status,'success');
  const after=await api({action:'get_entries',repair_session_token:'test-token'});
  assert.equal(after.entries.length,snapshot.entries.length+1);
  assert.equal(after.entries.at(-1).purpose,'updated');
  assert.equal((await api({action:'delete_entry',id:newId,repair_session_token:'test-token'})).status,'success');
  assert.equal((await api({action:'get_entries',repair_session_token:'test-token'})).entries.length,snapshot.entries.length);
});
