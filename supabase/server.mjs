import {performance} from 'node:perf_hooks';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join, extname} from 'node:path';
import {connect, isDatabaseConnectionError, databaseErrorCode} from './db.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {createApi} from './engine.mjs';
import {createAtlasApi} from './atlas.mjs';

const root = fileURLToPath(new URL('../ITSM/', import.meta.url));
const types = {'.js':'text/javascript', '.html':'text/html', '.css':'text/css','.png':'image/png'};
const allowed = /^\/(?:(?:index|user|it|admin)\.html|js\/(?:[\w-]+\/)*[\w.-]+\.js|css\/[\w.-]+\.css|Systems Main Folder\/assets\/Logo\.png|Systems Main Folder\/Systems\/(?:ATLAS\.html|Logo\.png|Bagong_Pilipinas_Logo\.png|TuvSud\.png|KK Logo\.png))$/;

// Explicit allow-list matching Code.gs's current read actions and ATLAS's
// read handlers. POST alone does not distinguish a read from a write.
const itsmReads = new Set([
  'getITSMBootstrap','getDashboard','getTickets','getRepairHistory','getAssets',
  'getWeeklyMonitoring','getMaintenanceForm','getMaintenanceForms','getMaintenanceFormHistory',
  'getITMaintenanceMonitoring','getAuditTrail','getRealtimeState','getTicketFollowups'
]);
const atlasReads = new Set(['get_state','get_entries']);
function isSafeRead(path, action) {
  return (path === '/api/atlas' ? atlasReads : itsmReads).has(String(action || '').trim());
}
export async function runApiWithRecovery(handler, body, path) {
  const read = isSafeRead(path,body.action);
  const start = performance.now();
  try { return await handler(body); }
  catch (error) {
    // Retry at most once, only for a known read and a quickly failed
    // connection. Do not extend an already slow request beyond UI budgets.
    if (!read || !isDatabaseConnectionError(error) || performance.now()-start > 1500) throw error;
    console.warn('[ITSM_DB_CONNECTION]', JSON.stringify({event:'read_retry',endpoint:path,code:databaseErrorCode(error)}));
    await delay(250);
    return handler(body);
  }
}

// Safe startup probes can be retried; configuration/schema errors must
// fail immediately. Keeping startup bounded avoids an endless offline loop.
export async function verifyDatabaseStartup(db, preview = false, wait = delay) {
  for (let attempt=1; ; attempt++) {
    try {
      await db.query('select version from itsm.state');
      return !preview && (await db.query("select to_regclass('itsm.atlas_entries') is not null as ready")).rows[0].ready;
    } catch (error) {
      if (preview || !isDatabaseConnectionError(error) || attempt === 3) throw error;
      console.warn('[ITSM_DB_CONNECTION]', JSON.stringify({event:'startup_retry',attempt,code:databaseErrorCode(error)}));
      await wait(attempt * 500);
    }
  }
}
function databaseResponse(path, action, error) {
  const read = isSafeRead(path,action);
  // A generic network fault from a write may have occurred after commit.
  // Only the transaction/acquire wrapper may explicitly certify no commit.
  const uncertain = !read && error.code !== 'ITSM_DB_UNAVAILABLE';
  const message = uncertain
    ? 'Save result unconfirmed. Refresh and verify the affected record before submitting again.'
    : 'Database temporarily unavailable. Please try again shortly.';
  const details = {code:uncertain ? 'database_outcome_unknown' : 'database_unavailable',message,retryable:!uncertain};
  // The current frontend automatically replays maintenance failures after
  // an HTTP 5xx or transient error wording. A 200 application failure with
  // non-transient wording prevents an unsafe automatic write replay.
  const body = path === '/api/atlas' ? {status:'error',...details} : {success:false,...details};
  return {status:uncertain ? 200 : 503,body};
}

export function portal(api,atlasApi=null) {
  return createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    const origin = 'http://127.0.0.1:' + req.socket.localPort;
    const end = (status,message='') => {res.writeHead(status);res.end(message);};
    if (req.headers.host !== origin.slice(7)) return end(403);
    try {
      const path = decodeURIComponent(new URL(req.url,origin).pathname);
      if (path === '/api/itsm' || path === '/api/atlas') {
        if (req.method !== 'POST' || req.headers.origin !== origin) return end(403);
        if (path === '/api/atlas' && !atlasApi) return end(404);
        const started = performance.now();
        const profiling = process.env.ITSM_PROFILE === '1';
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4000000) return end(413);
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || typeof body.action !== 'string') return end(400);
        res.setHeader('Content-Type','application/json; charset=utf-8');
        const parsedAt = performance.now();
        let result;
        try {
          result = await runApiWithRecovery(path === '/api/atlas' ? atlasApi : api,body,path);
        } catch (error) {
          if (!isDatabaseConnectionError(error)) throw error;
          const unavailable = databaseResponse(path,body.action,error);
          return end(unavailable.status,JSON.stringify(unavailable.body));
        }
        if (String(result?.error || '').startsWith('Server Error:')) {
          return end(500,JSON.stringify({success:false,message:'ITSM operation failed.'}));
        }
        const handledAt = performance.now();
        const json = JSON.stringify(result);
        if (profiling) {
          const serializedAt = performance.now();
          const round = n => Math.round(n * 10) / 10;
          res.once('finish', () => console.log('[ITSM_HTTP_PROFILE]', JSON.stringify({
            endpoint: path, requestBytes: size, responseBytes: Buffer.byteLength(json),
            parseMs: round(parsedAt - started), handlerMs: round(handledAt - parsedAt),
            serializeMs: round(serializedAt - handledAt), totalMs: round(performance.now() - started)
          })));
        }
        return end(200,json);
      }
      const file = path === '/' ? '/index.html' : path;
      if (req.method !== 'GET' || !allowed.test(file)) return end(404);
      const data = await readFile(join(root,file));
      res.setHeader('Content-Type',types[extname(file)]);
      end(200,data);
    } catch (e) {
      end(e.code === 'ENOENT' ? 404 : e instanceof SyntaxError || e instanceof URIError ? 400 : 500);
    }
  });
}

if (import.meta.main) {
  const preview = process.argv.includes('--preview');
  const port = preview ? 4174 : 4173;
  let db;
  try {
    db = await connect(preview);
    const atlasReady = await verifyDatabaseStartup(db, preview);
    const api = createApi(db);
    const atlasApi = atlasReady
      ? createAtlasApi(db, async token => {
        const result=await api({action:'getRealtimeState',payload:{repair_session_token:token}});
        return result.success === true;
      }) : null;
    const server = portal(api,atlasApi);
    server.listen(port,'127.0.0.1',()=>{
      console.log(preview ? 'Local PostgreSQL preview' : 'Supabase', 'http://127.0.0.1:'+port+'/');
    });
    process.once('SIGINT',()=>server.close(()=>db.close()));
  } catch (e) {
    if (isDatabaseConnectionError(e)) {
      console.error('Unable to reach the ITSM database after startup checks. Check internet/DNS and the configured Supabase endpoint. Do not reimport records.', databaseErrorCode(e));
    } else {
      console.error('Unable to initialize ITSM. Verify the connection configuration, database schema and installed release files.', databaseErrorCode(e));
    }
    await db?.close().catch(()=>{});
    process.exitCode = 1;
  }
}
