import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ITSM/Systems Main Folder/Systems/ATLAS.html',import.meta.url),'utf8');
const base=html.match(/const GOOGLE_SCRIPT_URL = "(https:[^"]+)"/)?.[1];
if (!base) throw new Error('ATLAS cloud URL not found');
try {
  const res=await fetch(base+'?action=get_entries',{signal:AbortSignal.timeout(15000)});
  const body=await res.json();
  const entries=Array.isArray(body.entries)?body.entries:[];
  const ids=entries.map(e=>String(e.id||''));
  const types=Object.entries(entries.reduce((acc,e)=>(acc[String(e.type||'unknown')]=(acc[String(e.type||'unknown')]||0)+1,acc),{}));
  console.log(JSON.stringify({status:res.status,replyStatus:body.status,entries:Array.isArray(body.entries)?body.entries.length:null,
    message:String(body.message||body.error||'').slice(0,100),keys:Object.keys(entries[0]||{}),
    duplicateIds:ids.length-new Set(ids).size,types}));
} catch(error) {
  console.log(JSON.stringify({error:error.name}));
}
