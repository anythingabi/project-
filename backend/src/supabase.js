import { httpError } from './http.js';

function baseUrl(env) {
  return String(env.SUPABASE_URL || '').replace(/\/$/, '');
}

export function assertSupabaseConfig(env) {
  if (!baseUrl(env) || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw httpError('Supabase is not configured on the server.', 503);
  }
}

function serviceHeaders(env, extra = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function rest(env, path, { method = 'GET', body, prefer, headers } = {}) {
  assertSupabaseConfig(env);
  return fetch(`${baseUrl(env)}/rest/v1/${path}`, {
    method,
    headers: serviceHeaders(env, { ...(prefer ? { Prefer: prefer } : {}), ...(headers || {}) }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function restJson(env, path, options = {}) {
  const response = await rest(env, path, options);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const message = (data && data.message) || `Database request failed (${response.status})`;
    throw httpError(message, response.status === 404 ? 404 : 400);
  }
  return data;
}

export async function rpc(env, fn, args) {
  return restJson(env, `rpc/${fn}`, { method: 'POST', body: args });
}

export async function countRows(env, path) {
  const response = await rest(env, path, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
  const range = response.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  return Number.isFinite(total) ? total : 0;
}

export async function getUser(request, env) {
  assertSupabaseConfig(env);
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;

  const response = await fetch(`${baseUrl(env)}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: auth,
    },
  });
  if (!response.ok) return null;
  return response.json();
}

export async function requireUser(request, env) {
  const user = await getUser(request, env);
  if (!user || !user.id) {
    throw httpError('Please sign in to continue.', 401);
  }
  return user;
}

export async function requireStudent(env, userId) {
  const rows = await restJson(env, `students?id=eq.${userId}&select=*`);
  if (!rows.length) {
    throw httpError('Student record not found for this account.', 404);
  }
  return rows[0];
}

export async function isAdminUser(env, userId) {
  const rows = await restJson(env, `administrators?id=eq.${userId}&select=id`);
  return rows.length > 0;
}

export async function requireAdmin(request, env) {
  const user = await requireUser(request, env);
  if (!(await isAdminUser(env, user.id))) {
    throw httpError('Administrator access is required.', 403);
  }
  return user;
}
