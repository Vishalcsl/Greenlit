// Credential-free checks against a provider's live OAuth endpoints. Read-only by design:
// we look for a registration endpoint but never register a client, because that creates
// an identity at a third party that only the developer should own.
import { safeFetch } from './net.js';

const HOSTNAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

async function discover(host) {
  for (const doc of ['oauth-authorization-server', 'openid-configuration']) {
    const url = `https://${host}/.well-known/${doc}`;
    try {
      const res = await safeFetch(url, { timeout: 8000, headers: { accept: 'application/json' } });
      const meta = JSON.parse(res.body);
      if (res.status === 200 && meta.authorization_endpoint) return { url, meta };
    } catch { /* not published here */ }
  }
  return null;
}

export async function probeDiscovery(hosts) {
  const clean = [...new Set(hosts.map((h) => String(h).trim().toLowerCase()))].filter((h) => HOSTNAME.test(h)).slice(0, 8);
  return Promise.all(clean.map(async (host) => {
    const found = await discover(host);
    if (!found) return { type: 'discovery', target: host, ok: false, result: 'No OAuth discovery document published on this host' };
    const { meta, url } = found;
    const pkce = meta.code_challenge_methods_supported?.join(', ');
    const isMcp = host.startsWith('mcp.');
    return {
      type: 'discovery', target: host, url, ok: true,
      result: [
        `Publishes OAuth settings. Authorize: ${meta.authorization_endpoint}. Token: ${meta.token_endpoint ?? 'not listed'}.`,
        pkce ? `PKCE: ${pkce}.` : 'PKCE support not stated.',
        meta.registration_endpoint ? `Advertises self-service client registration${isMcp ? ' for its MCP server' : ''}: ${meta.registration_endpoint}. We did not register a client.` : '',
      ].filter(Boolean).join(' '),
      registration: meta.registration_endpoint ?? null,
      tokenEndpoint: meta.token_endpoint ?? null,
    };
  }));
}

/** Sends a deliberately fake code and client. A live endpoint rejects it, and shows developers the error they will meet. */
export async function probeToken(tokenEndpoint) {
  const base = { type: 'token', target: tokenEndpoint, url: tokenEndpoint };
  try {
    const res = await safeFetch(tokenEndpoint, {
      method: 'POST', redirect: 'manual', timeout: 10_000,
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code', code: 'probe', client_id: 'probe-not-a-real-client',
        client_secret: 'probe', redirect_uri: 'https://example.com/callback',
      }).toString(),
    });
    let error = null;
    try {
      const json = JSON.parse(res.body);
      error = typeof json.error === 'string' ? json.error : (json.error?.code ?? json.error?.type ?? json.message ?? null);
    } catch { /* not JSON */ }
    if (!error) return { ...base, ok: false, result: `Returned HTTP ${res.status} without a readable OAuth error, so this check is inconclusive` };
    return {
      ...base, ok: true, status: res.status, error: String(error).slice(0, 120),
      result: `Live. A fake client and code returned HTTP ${res.status} with error "${String(error).slice(0, 120)}".${res.status === 200 ? ' Note the 200: check the body, not only the status code.' : ''}`,
    };
  } catch (e) {
    return { ...base, ok: false, result: `Could not reach it: ${e.message}` };
  }
}
