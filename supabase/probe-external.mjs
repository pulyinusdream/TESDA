import {readFileSync} from 'node:fs';
const config = readFileSync(new URL('../ITSM/js/core/config.js',import.meta.url),'utf8');
const aims = readFileSync(new URL('../ITSM/Systems Main Folder/Systems/AIMS.html',import.meta.url),'utf8');
const sources = [
  ['portal-AIMS',config.match(/AIMS_API_URL:\s*"(https:[^"]+)"/)?.[1]],
  ['standalone-AIMS',aims.match(/const CLOUD_URL = "(https:[^"]+)"/)?.[1]]
];
for (const [name,base] of sources) {
  if (!base) continue;
  for (const type of ['ta_ppe','ta_semi_inv']) {
    try {
      const url = base+'?action=get&type='+encodeURIComponent(type);
      const response = await fetch(url,{signal:AbortSignal.timeout(12000)});
      const body = await response.text();
      let data;
      try { data=JSON.parse(body); } catch { data={}; }
      console.log(JSON.stringify({source:name,type,status:response.status,
        array:Array.isArray(data), count:Array.isArray(data) ? data.length :
          Array.isArray(data.data) ? data.data.length : null,
        keys:Object.keys(data).slice(0,8),error:typeof data.error === 'string' ? data.error.slice(0,100) : undefined}));
    } catch (error) {
      console.log(JSON.stringify({source:name,type,error:error.name}));
    }
  }
}
