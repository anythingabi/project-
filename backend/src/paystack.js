import { httpError } from './http.js';

export function paystackMode(env) {
  return String(env.PAYSTACK_MODE || 'test').toLowerCase() === 'live' ? 'live' : 'test';
}

// Test mode is the default. A live secret key is refused unless PAYSTACK_MODE
// is explicitly set to "live" (which requires the owner's approval).
export function assertPaystackConfig(env) {
  if (!env.PAYSTACK_SECRET_KEY) {
    throw httpError('Paystack is not configured on the server.', 503);
  }
  const isLiveKey = String(env.PAYSTACK_SECRET_KEY).startsWith('sk_live_');
  const isTestKey = String(env.PAYSTACK_SECRET_KEY).startsWith('sk_test_');

  if (paystackMode(env) !== 'live' && isLiveKey) {
    throw httpError('Live Paystack key refused in test mode. PAYSTACK_MODE is "test".', 500);
  }
  if (paystackMode(env) === 'test' && !isTestKey) {
    throw httpError('PAYSTACK_SECRET_KEY must be a Paystack test secret key (sk_test_...).', 500);
  }
}

async function paystackRequest(env, path, init = {}) {
  assertPaystackConfig(env);
  const response = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || payload.status === false) {
    const message = (payload && payload.message) || `Paystack request failed (${response.status})`;
    throw new Error(message);
  }

  return payload.data;
}

export async function initializeTransaction(env, { email, amountKobo, reference, callbackUrl, metadata }) {
  return paystackRequest(env, '/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl,
      currency: 'NGN',
      metadata,
    }),
  });
}

export async function verifyTransaction(env, reference) {
  return paystackRequest(env, `/transaction/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
  });
}

export async function verifyWebhookSignature(env, rawBody, signature) {
  if (!env.PAYSTACK_SECRET_KEY || !signature) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(env.PAYSTACK_SECRET_KEY),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody)));

  let hex = '';
  for (const byte of mac) hex += byte.toString(16).padStart(2, '0');

  if (hex.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i += 1) {
    diff |= hex.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return diff === 0;
}
