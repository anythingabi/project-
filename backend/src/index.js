import { corsHeaders, error, httpError, json, newReference, readJson, UUID_RE } from './http.js';
import {
  countRows,
  isAdminUser,
  requireAdmin,
  requireStudent,
  requireUser,
  rest,
  restJson,
  rpc,
} from './supabase.js';
import {
  assertPaystackConfig,
  initializeTransaction,
  paystackMode,
  verifyTransaction,
  verifyWebhookSignature,
} from './paystack.js';

const LEVELS = ['100', '200', '300', '400', '500', '600'];
const MAX_REGISTRATION_UNITS = 24;
const MIN_WALLET_FUNDING = 100;
const MAX_WALLET_FUNDING = 1000000;

function feeApplies(fee, student) {
  return (
    (!fee.faculty_id || fee.faculty_id === student.faculty_id) &&
    (!fee.department_id || fee.department_id === student.department_id) &&
    (!fee.programme_id || fee.programme_id === student.programme_id) &&
    (!fee.academic_level || fee.academic_level === student.academic_level)
  );
}

function mapRpcError(err) {
  const message = String(err && err.message ? err.message : '');
  if (message.includes('INSUFFICIENT_FUNDS')) {
    return httpError('Insufficient wallet balance. Fund your wallet first.', 400);
  }
  if (message.includes('FEE_ALREADY_PAID')) return httpError('This fee has already been paid.', 409);
  if (message.includes('FEE_NOT_APPLICABLE')) {
    return httpError('This fee does not apply to your programme.', 400);
  }
  if (message.includes('FEE_NOT_FOUND')) return httpError('Fee not found or inactive.', 404);
  if (message.includes('PAYMENT_NOT_FOUND')) return httpError('Payment not found.', 404);
  if (message.includes('AMOUNT_MISMATCH')) return httpError('Payment amount does not match.', 400);
  if (message.includes('STUDENT_NOT_FOUND')) return httpError('Student record not found.', 404);
  return err;
}

async function safeRpc(env, fn, args) {
  try {
    return await rpc(env, fn, args);
  } catch (err) {
    throw mapRpcError(err);
  }
}

async function findPayment(env, reference) {
  if (!reference) return null;
  const rows = await restJson(
    env,
    `payments?reference=eq.${encodeURIComponent(reference)}&select=*`
  );
  return rows[0] || null;
}

// ---------------------------------------------------------------------------
// POST /api/payments/initialize
// ---------------------------------------------------------------------------
async function initializePayment(request, env, cors) {
  const user = await requireUser(request, env);
  const student = await requireStudent(env, user.id);
  const body = await readJson(request);
  assertPaystackConfig(env);

  let purpose;
  let amount;
  let feeId = null;

  if (body.purpose === 'wallet_funding') {
    purpose = 'wallet_funding';
    if (body.amount === undefined || body.amount === null || body.amount === '') {
      throw httpError('Enter an amount to fund your wallet.', 400);
    }
    amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < MIN_WALLET_FUNDING) {
      throw httpError(`Minimum wallet funding is NGN ${MIN_WALLET_FUNDING}.`, 400);
    }
    if (amount > MAX_WALLET_FUNDING) {
      throw httpError(`Maximum wallet funding is NGN ${MAX_WALLET_FUNDING}.`, 400);
    }
    amount = Math.round(amount * 100) / 100;
  } else if (body.purpose === 'school_fee') {
    purpose = 'school_fee';
    feeId = String(body.feeId || '');
    if (!UUID_RE.test(feeId)) throw httpError('Invalid fee.', 400);

    const fees = await restJson(env, `school_fees?id=eq.${feeId}&select=*`);
    const fee = fees[0];
    if (!fee || !fee.is_active) throw httpError('Fee not found or inactive.', 404);
    if (!feeApplies(fee, student)) throw httpError('This fee does not apply to your programme.', 400);

    const paid = await restJson(
      env,
      `payments?student_id=eq.${student.id}&fee_id=eq.${feeId}&purpose=eq.school_fee&status=eq.success&select=id`
    );
    if (paid.length) throw httpError('This fee has already been paid.', 409);
    amount = Number(fee.amount);
  } else {
    throw httpError('Unknown payment purpose.', 400);
  }

  const reference = newReference('AUL');
  const callbackUrl = `${String(env.APP_URL || '').replace(/\/$/, '')}/payment/callback`;

  await restJson(env, 'payments', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      student_id: student.id,
      purpose,
      fee_id: feeId,
      amount,
      status: 'pending',
      channel: 'paystack',
      reference,
    },
  });

  try {
    const transaction = await initializeTransaction(env, {
      email: user.email,
      amountKobo: Math.round(amount * 100),
      reference,
      callbackUrl,
      metadata: { student_id: student.id, purpose, fee_id: feeId },
    });
    return json(
      { authorization_url: transaction.authorization_url, access_code: transaction.access_code, reference },
      200,
      cors
    );
  } catch (err) {
    await safeRpc(env, 'fail_payment', { p_reference: reference }).catch(() => {});
    throw httpError(`Paystack could not start the payment: ${err.message}`, 502);
  }
}

// ---------------------------------------------------------------------------
// POST /api/payments/verify
// ---------------------------------------------------------------------------
async function verifyPayment(request, env, cors) {
  const user = await requireUser(request, env);
  const body = await readJson(request);
  const reference = String(body.reference || '');
  const payment = await findPayment(env, reference);

  if (!payment) throw httpError('Payment not found.', 404);

  if (payment.student_id !== user.id) {
    const admin = await isAdminUser(env, user.id);
    if (!admin) throw httpError('Payment not found.', 404);
  }

  if (payment.status === 'success') {
    return json({ status: 'success', already_processed: true, payment }, 200, cors);
  }
  if (payment.status === 'failed') {
    return json({ status: 'failed', already_processed: true, payment }, 200, cors);
  }

  const expectedKobo = Math.round(Number(payment.amount) * 100);
  let verified;
  try {
    verified = await verifyTransaction(env, reference);
  } catch (err) {
    throw httpError(`Could not verify the payment with Paystack: ${err.message}`, 502);
  }

  const paid =
    verified &&
    verified.status === 'success' &&
    verified.reference === reference &&
    Number(verified.amount) === expectedKobo &&
    (!verified.currency || verified.currency === 'NGN');

  if (!paid) {
    await safeRpc(env, 'fail_payment', { p_reference: reference }).catch(() => {});
    const failed = await findPayment(env, reference);
    return json(
      {
        status: 'failed',
        payment: failed,
        message: 'The payment was not successful, or the amount did not match.',
      },
      200,
      cors
    );
  }

  const settled = await safeRpc(env, 'settle_paystack_payment', {
    p_reference: reference,
    p_paystack_reference: String(verified.id ?? reference),
    p_amount_kobo: expectedKobo,
  });

  return json(settled, 200, cors);
}

// ---------------------------------------------------------------------------
// POST /api/webhooks/paystack
// ---------------------------------------------------------------------------
async function paystackWebhook(request, env) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-paystack-signature') || '';

  const valid = await verifyWebhookSignature(env, rawBody, signature);
  if (!valid) {
    return new Response('Invalid signature', { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response('Invalid payload', { status: 400 });
  }

  try {
    if (event && event.type === 'charge.success' && event.data) {
      const reference = String(event.data.reference || '');
      const payment = await findPayment(env, reference);

      if (payment && payment.status === 'pending') {
        const expectedKobo = Math.round(Number(payment.amount) * 100);
        const matches =
          event.data.status === 'success' &&
          Number(event.data.amount) === expectedKobo &&
          (!event.data.currency || event.data.currency === 'NGN');

        if (matches) {
          await rpc(env, 'settle_paystack_payment', {
            p_reference: reference,
            p_paystack_reference: String(event.data.id ?? reference),
            p_amount_kobo: expectedKobo,
          });
        } else {
          await rpc(env, 'fail_payment', { p_reference: reference });
        }
      }
    } else if (event && (event.type === 'charge.failed' || event.type === 'transfer.failed') && event.data) {
      await rpc(env, 'fail_payment', { p_reference: String(event.data.reference || '') });
    }
  } catch (err) {
    const message = String(err && err.message ? err.message : '');
    const permanent = ['AMOUNT_MISMATCH', 'FEE_ALREADY_PAID', 'FEE_NOT_FOUND'].some((code) =>
      message.includes(code)
    );
    console.error('Webhook handling error:', message);
    // Business errors are final: acknowledge so Paystack stops retrying.
    // Anything else (temporary database or network failure) returns 500 so
    // Paystack retries the webhook later.
    if (!permanent) return new Response('retry later', { status: 500 });
  }

  return new Response('ok', { status: 200 });
}

// ---------------------------------------------------------------------------
// POST /api/fees/pay  (pay a school fee from the wallet)
// ---------------------------------------------------------------------------
async function payFeeFromWallet(request, env, cors) {
  const user = await requireUser(request, env);
  const body = await readJson(request);
  const feeId = String(body.feeId || '');
  if (!UUID_RE.test(feeId)) throw httpError('Invalid fee.', 400);

  const reference = newReference('FEE');
  const result = await safeRpc(env, 'pay_fee_with_wallet', {
    p_student: user.id,
    p_fee_id: feeId,
    p_reference: reference,
  });
  return json(result, 200, cors);
}

// ---------------------------------------------------------------------------
// POST /api/registrations  (register courses for the current semester)
// ---------------------------------------------------------------------------
async function registerCourses(request, env, cors) {
  const user = await requireUser(request, env);
  const student = await requireStudent(env, user.id);
  const body = await readJson(request);

  const semesterId = String(body.semesterId || '');
  const courseIds = Array.isArray(body.courseIds) ? body.courseIds.map(String) : [];

  if (!UUID_RE.test(semesterId)) throw httpError('Select the current semester first.', 400);
  if (courseIds.length === 0) throw httpError('Select at least one course.', 400);
  if (courseIds.length > 20) throw httpError('Too many courses selected.', 400);
  if (courseIds.some((id) => !UUID_RE.test(id))) throw httpError('Invalid course selected.', 400);
  const uniqueIds = [...new Set(courseIds)];

  const semesters = await restJson(
    env,
    `semesters?id=eq.${semesterId}&select=*,academic_sessions(id,name,is_current)`
  );
  const semester = semesters[0];
  if (!semester || !semester.is_current || !semester.academic_sessions || !semester.academic_sessions.is_current) {
    throw httpError('Course registration is only open for the current semester.', 400);
  }

  const courses = await restJson(env, `courses?id=in.(${uniqueIds.join(',')})&select=*`);
  if (courses.length !== uniqueIds.length) throw httpError('One or more selected courses do not exist.', 400);

  for (const course of courses) {
    if (!course.is_active) throw httpError(`${course.code} is not open for registration.`, 400);
    if (course.department_id !== student.department_id) {
      throw httpError(`${course.code} is not offered in your department.`, 400);
    }
    if (course.academic_level !== student.academic_level) {
      throw httpError(`${course.code} is not offered at your academic level.`, 400);
    }
    if (course.semester_name !== semester.name) {
      throw httpError(`${course.code} is not offered in the ${semester.name} semester.`, 400);
    }
  }

  const existing = await restJson(
    env,
    `course_registrations?student_id=eq.${student.id}&session_id=eq.${semester.session_id}&semester_id=eq.${semesterId}&status=eq.registered&select=course_id,courses(credit_units)`
  );
  const existingIds = new Set(existing.map((row) => row.course_id));

  const newCourses = courses.filter((course) => !existingIds.has(course.id));
  const existingUnits = existing.reduce(
    (sum, row) => sum + Number(row.courses ? row.courses.credit_units : 0),
    0
  );
  const newUnits = newCourses.reduce((sum, course) => sum + Number(course.credit_units), 0);

  if (newCourses.length > 0 && existingUnits + newUnits > MAX_REGISTRATION_UNITS) {
    throw httpError(`Total credit units cannot exceed ${MAX_REGISTRATION_UNITS}.`, 400);
  }

  let inserted = [];
  if (newCourses.length > 0) {
    inserted = await restJson(env, 'course_registrations', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=representation',
      body: newCourses.map((course) => ({
        student_id: student.id,
        course_id: course.id,
        session_id: semester.session_id,
        semester_id: semesterId,
        status: 'registered',
      })),
    });
  }

  return json(
    {
      registered: inserted.length,
      skipped: uniqueIds.length - inserted.length,
      total_units: existingUnits + inserted.reduce((sum, row) => {
        const course = courses.find((item) => item.id === row.course_id);
        return sum + Number(course ? course.credit_units : 0);
      }, 0),
    },
    200,
    cors
  );
}

// ---------------------------------------------------------------------------
// GET /api/admin/overview
// ---------------------------------------------------------------------------
async function adminOverview(request, env, cors) {
  await requireAdmin(request, env);

  const [students, fees, courses, pending, wallets, payments] = await Promise.all([
    countRows(env, 'students?select=id'),
    countRows(env, 'school_fees?select=id'),
    countRows(env, 'courses?select=id'),
    countRows(env, 'payments?select=id&status=eq.pending'),
    restJson(env, 'wallets?select=balance'),
    restJson(env, 'payments?select=id,amount,status,purpose,channel,reference,created_at,paid_at&order=created_at.desc&limit=500'),
  ]);

  const walletTotal = wallets.reduce((sum, row) => sum + Number(row.balance), 0);
  const success = payments.filter((row) => row.status === 'success');
  const sumBy = (rows) => rows.reduce((sum, row) => sum + Number(row.amount), 0);

  const monthlyMap = new Map();
  for (const payment of success) {
    const date = new Date(payment.paid_at || payment.created_at);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const entry = monthlyMap.get(key) || { month: key, amount: 0, count: 0 };
    entry.amount += Number(payment.amount);
    entry.count += 1;
    monthlyMap.set(key, entry);
  }
  const monthly = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-6);

  return json(
    {
      students,
      fees,
      courses,
      pending_payments: pending,
      wallet_total: walletTotal,
      payments_success_count: success.length,
      payments_success_total: sumBy(success),
      wallet_funding_total: sumBy(success.filter((row) => row.purpose === 'wallet_funding')),
      school_fee_total: sumBy(success.filter((row) => row.purpose === 'school_fee')),
      payments_failed_count: payments.filter((row) => row.status === 'failed').length,
      recent_payments: payments.slice(0, 8),
      monthly,
    },
    200,
    cors
  );
}

// ---------------------------------------------------------------------------
// POST /api/admin/notify
// ---------------------------------------------------------------------------
async function adminNotify(request, env, cors) {
  await requireAdmin(request, env);
  const body = await readJson(request);
  const title = String(body.title || '').trim();
  const message = String(body.body || '').trim();
  const audience = body.audience === 'students' ? 'students' : 'all';

  if (title.length < 2 || title.length > 140) throw httpError('Title must be 2 to 140 characters.', 400);
  if (message.length < 2 || message.length > 2000) throw httpError('Message must be 2 to 2000 characters.', 400);

  const filter = audience === 'students' ? '&role=eq.student' : '';
  const recipients = await restJson(env, `profiles?id=not.is.null${filter}&select=id`);
  if (!recipients.length) return json({ sent: 0 }, 200, cors);

  const rows = recipients.map((row) => ({ user_id: row.id, title, body: message }));
  for (let i = 0; i < rows.length; i += 200) {
    await restJson(env, 'notifications', {
      method: 'POST',
      prefer: 'return=minimal',
      body: rows.slice(i, i + 200),
    });
  }

  return json({ sent: rows.length }, 200, cors);
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
const api = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(env, origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      const route = `${request.method} ${url.pathname.replace(/\/+$/, '') || '/'}`;

      switch (route) {
        case 'GET /api/health': {
          let paystackConfigured = false;
          try {
            assertPaystackConfig(env);
            paystackConfigured = true;
          } catch {
            paystackConfigured = false;
          }
          return json(
            {
              ok: true,
              paystack_mode: paystackMode(env),
              paystack_configured: paystackConfigured,
              supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
            },
            200,
            cors
          );
        }

        case 'POST /api/payments/initialize':
          return await initializePayment(request, env, cors);

        case 'POST /api/payments/verify':
          return await verifyPayment(request, env, cors);

        case 'POST /api/fees/pay':
          return await payFeeFromWallet(request, env, cors);

        case 'POST /api/registrations':
          return await registerCourses(request, env, cors);

        case 'GET /api/admin/overview':
          return await adminOverview(request, env, cors);

        case 'POST /api/admin/notify':
          return await adminNotify(request, env, cors);

        default:
          return error('Route not found.', 404, cors);
      }
    } catch (err) {
      const status = err && err.status ? err.status : 500;
      if (status >= 500) console.error('API error:', err);
      const message = status >= 500 && !(err && err.status)
        ? 'Unexpected server error.'
        : err.message || 'Request failed.';
      return error(message, status, cors);
    }
  },
};

// Paystack sends webhooks without a browser origin. Handle the webhook before
// the JSON router so the raw body is available for signature verification.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.replace(/\/+$/, '') === '/api/webhooks/paystack') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return paystackWebhook(request, env);
    }
    return api.fetch(request, env, ctx);
  },
};
