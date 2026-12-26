import { supabase } from './supabase.js';

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/$/, '');

export const isApiConfigured = Boolean(API_BASE) && !/your-|example/i.test(API_BASE);

export async function apiFetch(path, { method = 'GET', body } = {}) {
  if (!isApiConfigured) {
    throw new Error('The backend API is not configured. Set VITE_API_BASE_URL (Cloudflare Worker URL).');
  }

  let token = null;
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token || null;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and the Worker URL.');
  }

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { error: text };
  }

  if (!response.ok) {
    const err = new Error(payload?.error || payload?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}

export async function apiHealth() {
  return apiFetch('/api/health');
}
