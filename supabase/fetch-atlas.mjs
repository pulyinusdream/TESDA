import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {staging} from './db.mjs';

const html=readFileSync(new URL('../ITSM/Systems Main Folder/Systems/ATLAS.html',import.meta.url),'utf8');
const base=html.match(/const GOOGLE_SCRIPT_URL = "(https:[^"]+)"/)?.[1];
if (!base) throw new Error('ATLAS cloud URL not found');
const response=await fetch(base+'?action=get_entries',{signal:AbortSignal.timeout(20000)});
const data=await response.json();
if (response.status!==200 || data.status!=='success' || !Array.isArray(data.entries) ||
    data.entries.length<2000 || data.entries.some(e=>!e || typeof e!=='object')) {
  throw new Error('ATLAS source response is incomplete');
}
const raw=JSON.stringify(data.entries);
const sha256=createHash('sha256').update(raw).digest('hex');
const file=join(staging,'atlas-source.json');
writeFileSync(file,JSON.stringify({sha256,entries:data.entries}));
console.log(JSON.stringify({records:data.entries.length,sha256,file}));
