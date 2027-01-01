const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const SESSION_PREFIX = 'google-session:';
const STATE_PREFIX = 'google-oauth-state:';
const DEFAULT_PUBLIC_ORIGIN = 'https://tranbienhao1.github.io';
const DEFAULT_REDIRECT_PATH = '/auth/callback';

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers
    }
  });
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || env.PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN)
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
}

function requestOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  return allowedOrigins(env).includes(origin) ? origin : '';
}

function corsHeaders(origin) {
  return origin ? {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'Authorization,Content-Type',
    'access-control-max-age': '86400',
    vary: 'Origin'
  } : {};
}

function randomToken(byteLength = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function redirectUri(request, env) {
  const url = new URL(request.url);
  return `${url.origin}${env.GOOGLE_REDIRECT_PATH || DEFAULT_REDIRECT_PATH}`;
}

function authPopupHtml(result, targetOrigin) {
  const payload = JSON.stringify({ source: 'nocturne-google-oauth', ...result });
  const safeOrigin = JSON.stringify(targetOrigin);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Google authorization</title></head><body><p>You can close this window.</p><script>
    const message = ${payload};
    const targetOrigin = ${safeOrigin};
    if (window.opener && !window.opener.closed) window.opener.postMessage(message, targetOrigin);
    window.close();
  </script></body></html>`;
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
    }
  });
}

async function startLogin(request, env) {
  if (!env.OAUTH_KV) return json({ error: 'oauth_storage_not_configured' }, 500);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ error: 'google_oauth_secrets_not_configured' }, 500);
  const url = new URL(request.url);
  const origin = url.searchParams.get('origin') || env.PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN;
  if (!allowedOrigins(env).includes(origin)) return json({ error: 'origin_not_allowed' }, 400);
  const state = randomToken(24);
  const verifier = randomToken(48);
  const challenge = await pkceChallenge(verifier);
  await env.OAUTH_KV.put(`${STATE_PREFIX}${state}`, JSON.stringify({ origin, verifier, createdAt: Date.now() }), { expirationTtl: 600 });
  const auth = new URL(GOOGLE_AUTH_URL);
  auth.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  auth.searchParams.set('response_type', 'code');
  auth.searchParams.set('redirect_uri', redirectUri(request, env));
  auth.searchParams.set('scope', GOOGLE_SCOPE);
  auth.searchParams.set('access_type', 'offline');
  auth.searchParams.set('prompt', 'consent');
  auth.searchParams.set('include_granted_scopes', 'true');
  auth.searchParams.set('state', state);
  auth.searchParams.set('code_challenge', challenge);
  auth.searchParams.set('code_challenge_method', 'S256');
  return Response.redirect(auth.toString(), 302);
}

async function handleCallback(request, env) {
  if (!env.OAUTH_KV) return html(authPopupHtml({ ok: false, error: 'oauth_storage_not_configured' }, env.PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN), 500);
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const stateKey = `${STATE_PREFIX}${state}`;
  const stored = state ? await env.OAUTH_KV.get(stateKey, 'json') : null;
  if (state) await env.OAUTH_KV.delete(stateKey);
  const targetOrigin = stored && allowedOrigins(env).includes(stored.origin) ? stored.origin : (env.PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN);
  if (!stored) return html(authPopupHtml({ ok: false, error: 'invalid_or_expired_state' }, targetOrigin), 400);
  if (url.searchParams.get('error')) {
    return html(authPopupHtml({ ok: false, error: url.searchParams.get('error') || 'access_denied' }, targetOrigin), 400);
  }
  const code = url.searchParams.get('code') || '';
  if (!code) return html(authPopupHtml({ ok: false, error: 'missing_authorization_code' }, targetOrigin), 400);
  const body = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    code,
    code_verifier: stored.verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri(request, env)
  });
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  const token = await tokenResponse.json();
  if (!tokenResponse.ok || !token.refresh_token) {
    const error = token.error_description || token.error || 'refresh_token_not_returned';
    return html(authPopupHtml({ ok: false, error }, targetOrigin), 400);
  }
  const session = randomToken(32);
  await env.OAUTH_KV.put(`${SESSION_PREFIX}${session}`, JSON.stringify({
    refreshToken: token.refresh_token,
    origin: targetOrigin,
    createdAt: Date.now()
  }));
  return html(authPopupHtml({ ok: true, session }, targetOrigin));
}

async function refreshAccessToken(request, env) {
  const origin = requestOrigin(request, env);
  if (!origin) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.OAUTH_KV || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ error: 'oauth_not_configured' }, 500, corsHeaders(origin));
  const auth = request.headers.get('Authorization') || '';
  const session = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (!session) return json({ error: 'missing_session' }, 401, corsHeaders(origin));
  const record = await env.OAUTH_KV.get(`${SESSION_PREFIX}${session}`, 'json');
  if (!record || record.origin !== origin) return json({ error: 'invalid_session' }, 401, corsHeaders(origin));
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: record.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const token = await tokenResponse.json();
  if (!tokenResponse.ok || !token.access_token) {
    if (token.error === 'invalid_grant') await env.OAUTH_KV.delete(`${SESSION_PREFIX}${session}`);
    return json({ error: token.error || 'token_refresh_failed', error_description: token.error_description || '' }, 401, corsHeaders(origin));
  }
  return json({ access_token: token.access_token, expires_in: Number(token.expires_in) || 3600, token_type: token.token_type || 'Bearer' }, 200, corsHeaders(origin));
}

async function logout(request, env) {
  const origin = requestOrigin(request, env);
  if (!origin) return json({ error: 'origin_not_allowed' }, 403);
  const auth = request.headers.get('Authorization') || '';
  const session = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (session && env.OAUTH_KV) await env.OAUTH_KV.delete(`${SESSION_PREFIX}${session}`);
  return json({ ok: true }, 200, corsHeaders(origin));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      const origin = requestOrigin(request, env);
      return new Response(null, { status: origin ? 204 : 403, headers: corsHeaders(origin) });
    }
    if (url.pathname === '/health') return json({ ok: true, service: 'nocturne-google-auth' });
    if (url.pathname === '/auth/login' && request.method === 'GET') return startLogin(request, env);
    if (url.pathname === '/auth/callback' && request.method === 'GET') return handleCallback(request, env);
    if (url.pathname === '/auth/token' && request.method === 'POST') return refreshAccessToken(request, env);
    if (url.pathname === '/auth/logout' && request.method === 'POST') return logout(request, env);
    return json({ error: 'not_found' }, 404);
  }
};

