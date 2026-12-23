import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {connect, staging, readRows} from './db.mjs';

const snapshot = JSON.parse(readFileSync(join(staging,'snapshot.json'),'utf8'));
let db;
try {
  db = await connect();
  const state = (await db.query('select source_sha256 from itsm.state where singleton')).rows[0];
  if (state?.source_sha256 !== snapshot.sha256) throw new Error('Source fingerprint differs');
  const stored = await readRows(db);
  if (stored.size !== snapshot.sheets.length) throw new Error('Collection count differs');
  let total = 0;
  for (const {name,rows} of snapshot.sheets) {
    const actual = stored.get(name);
    if (!actual || actual.filter(Boolean).length !== rows.length) throw new Error('Row count differs in '+name);
    for (const [position,values] of rows) {
      if (!isDeepStrictEqual(actual[position-1],values)) throw new Error('Row differs in '+name+' at '+position);
    }
    total += rows.length - (name.startsWith('Semi-Expendable_Backup_') ? 0 : 1);
  }
  console.log(JSON.stringify({verified:true,collections:stored.size,records:total}));
} catch (error) {
  console.error('Import verification failed:',error.message);
  process.exitCode = 1;
} finally {
  await db?.close();
}
