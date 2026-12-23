import {createApi} from './engine.mjs';
import {createAtlasApi} from './atlas.mjs';
import {
  connect,
  isDatabaseConnectionError,
  databaseErrorCode
} from './db.mjs';

let runtimePromise;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const db = await connect(false);
      const api = createApi(db);
      const atlasApi = createAtlasApi(db, async token => {
        const result = await api({
          action: 'getRealtimeState',
          payload: {repair_session_token: token}
        });
        return result.success === true;
      });
      return {db, api, atlasApi};
    })().catch(error => {
      runtimePromise = undefined;
      throw error;
    });
  }
  return runtimePromise;
}

function send(response, status, body) {
  response.statusCode = status;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(body));
}

function sameOrigin(request) {
  const origin = String(request.headers?.origin || '').trim();
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = String(request.headers?.['x-forwarded-host'] || request.headers?.host || '').split(',')[0].trim();
    return parsed.host === host;
  } catch {
    return false;
  }
}

async function readBody(request) {
  if (request.body !== undefined) {
    if (typeof request.body === 'string') return JSON.parse(request.body || '{}');
    return request.body || {};
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4000000) throw Object.assign(new Error('Request too large.'), {statusCode: 413});
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function dispatch(request, response, kind) {
  if (request.method !== 'POST') return send(response, 405, {success: false, message: 'POST required.'});
  if (!sameOrigin(request)) return send(response, 403, {success: false, message: 'Invalid request origin.'});

  let body;
  try {
    body = await readBody(request);
  } catch (error) {
    return send(response, error.statusCode || 400, {success: false, message: 'Invalid JSON request.'});
  }
  if (!body || typeof body !== 'object') {
    return send(response, 400, {success: false, message: 'Invalid request.'});
  }

  try {
    const {api, atlasApi} = await getRuntime();
    const result = kind === 'atlas' ? await atlasApi(body) : await api(body);
    return send(response, 200, result);
  } catch (error) {
    if (isDatabaseConnectionError(error)) {
      console.warn('[ITSM_DB_CONNECTION]', JSON.stringify({event: 'request_failure', code: databaseErrorCode(error)}));
      return send(response, 503, {
        success: false,
        code: 'database_unavailable',
        retryable: true,
        message: 'Database temporarily unavailable. Please try again shortly.'
      });
    }
    console.error('[ITSM_API]', error?.message || error);
    return send(response, 500, {success: false, message: 'ITSM operation failed.'});
  }
}

export function handleItsmRequest(request, response) {
  return dispatch(request, response, 'itsm');
}

export function handleAtlasRequest(request, response) {
  return dispatch(request, response, 'atlas');
}
