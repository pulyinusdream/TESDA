import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {connect,staging} from './db.mjs';
const snapshot=JSON.parse(readFileSync(join(staging,'atlas-source.json'),'utf8'));
let db;
try {
  db=await connect();
  const rows=(await db.query('select payload from itsm.atlas_entries order by ordinal')).rows;
  if (rows.length!==snapshot.entries.length ||
      rows.some((row,i)=>!isDeepStrictEqual(row.payload,snapshot.entries[i]))) {
    throw new Error('ATLAS records differ from source');
  }
  console.log(JSON.stringify({verified:true,records:rows.length}));
} finally {
  await db?.close();
}
