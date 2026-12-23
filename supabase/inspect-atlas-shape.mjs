import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {staging} from './db.mjs';
const entries=JSON.parse(readFileSync(join(staging,'atlas-source.json'),'utf8')).entries;
for (const name of ['obNumber','tripTicketNo']) {
  const values=entries.map(e=>e[name]).filter(Boolean);
  console.log(JSON.stringify({field:name,total:values.length,examples:[...new Set(values)].slice(-10)}));
}
