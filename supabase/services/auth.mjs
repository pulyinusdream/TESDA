import { createHash } from 'node:crypto';

// Account registry is injected by the engine from the existing trusted registry.
// This service validates existing sessions; login/logout remain legacy for now.
export function createAuthService(accounts) {
  if (!accounts || typeof accounts !== 'object') throw new TypeError('Account registry required');
  function getActor(payload, properties, now = Date.now()) {
    const token = String(payload?.repair_session_token || '');
    const separator = token.lastIndexOf(':');
    if (separator <= 0) return null;
    const username = token.slice(0, separator);
    const secret = token.slice(separator + 1);
    if (!/^[a-f0-9]{64}$/i.test(secret) || !Object.hasOwn(accounts, username)) return null;
    const actor = accounts[username]?.user;
    if (!actor || !['IT Focal', 'IT Personnel', 'User'].includes(actor.role)) return null;
    const digest = createHash('sha256').update(secret).digest('base64url');
    try {
      const sessions = JSON.parse(properties?.['itsm_repair_sessions_' + username] || '{}');
      if (!sessions || !Object.hasOwn(sessions, digest) || !(sessions[digest] > now)) return null;
      return { userId: actor.userId, username: actor.username, role: actor.role, name: actor.name, title: actor.title };
    } catch { return null; }
  }
  return { getActor };
}

export function sessionRequired() {
  return { success: false, code: 'repair_session_required', message: 'Sign in again to access ITSM records.' };
}



