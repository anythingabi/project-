import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Crest from '../components/Crest.jsx';
import Lamp from '../lamp/Lamp.jsx';
import { Notice } from '../components/ui.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { apiFetch } from '../lib/api.js';
import { safeError } from '../lib/format.js';
import { LEVELS, academicLevelLabel } from '../lib/school.js';

function AuthShell({ eyebrow, title, text, children, footer, withLamp = false }) {
  const [lampOn, setLampOn] = useState(true);

  const card = (
    <div className="auth-card">
      {withLamp ? (
        <Link to="/" className="auth-brand auth-brand--mobile">
          <Crest size={36} />
          <span>Ara University</span>
        </Link>
      ) : (
        <Link to="/" className="auth-brand">
          <Crest size={40} />
          <span>Ara University</span>
        </Link>
      )}
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="auth-title">{title}</h1>
      {text ? <p className="auth-text">{text}</p> : null}
      {children}
      {footer}
    </div>
  );

  if (withLamp) {
    return (
      <main className="auth-page auth-page--split">
        <div className="auth-glow" aria-hidden="true" />
        <div className="auth-split">
          <aside className={`auth-split__visual${lampOn ? ' is-on' : ''}`}>
            <Link to="/" className="auth-brand auth-split__brand">
              <Crest size={38} />
              <span>Ara University</span>
            </Link>
            <div className="auth-split__stage">
              <Lamp onToggle={setLampOn} />
            </div>
            <p className="auth-split__note">
              The light is on. Create your student account to enter the portal.
            </p>
          </aside>
          {card}
        </div>
        <Link to="/" className="auth-back">
          ← Back to the lamp
        </Link>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-glow" aria-hidden="true" />
      {card}
      <Link to="/" className="auth-back">
        ← Back to the lamp
      </Link>
    </main>
  );
}

function Field({ label, hint, children, htmlFor }) {
  return (
    <label className="field" htmlFor={htmlFor}>
      <span className="field__label">{label}</span>
      {children}
      {hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Sign in                                                             */
/* ------------------------------------------------------------------ */
export function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, loading: authLoading } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authLoading || !session) return;
    let alive = true;
    const from = location.state?.from;
    (async () => {
      const { data: adminRow } = await supabase
        .from('administrators')
        .select('id')
        .eq('id', session.user.id)
        .maybeSingle();
      if (!alive) return;
      if (adminRow) navigate(from && from.startsWith('/admin') ? from : '/admin', { replace: true });
      else navigate(from && !from.startsWith('/admin') ? from : '/dashboard', { replace: true });
    })();
    return () => {
      alive = false;
    };
  }, [authLoading, session, navigate, location.state]);

  const onChange = (event) => setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Sign in is not available right now. Please try again shortly.');
      return;
    }
    if (!form.email.trim() || !form.password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      });
      if (signInError) throw signInError;

      const { data: adminRow } = await supabase
        .from('administrators')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      const from = location.state?.from;
      if (adminRow) navigate(from && from.startsWith('/admin') ? from : '/admin', { replace: true });
      else navigate(from && !from.startsWith('/admin') ? from : '/dashboard', { replace: true });
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Your space"
      title="Welcome back"
      text="Sign in to continue to your university account."
      footer={
        <p className="auth-foot">
          New to Ara? <Link to="/signup">Create an account</Link>
        </p>
      }
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Field label="Email address" htmlFor="signin-email">
          <input
            id="signin-email"
            className="input"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={onChange}
            required
          />
        </Field>
        <Field label="Password" htmlFor="signin-password">
          <input
            id="signin-password"
            className="input"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={form.password}
            onChange={onChange}
            required
          />
        </Field>
        <div className="form-row form-row--between">
          <Link className="text-link" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
        <button className="btn btn--gold btn--block" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */
/* Create account                                                      */
/* ------------------------------------------------------------------ */
export function SignUp() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [catalog, setCatalog] = useState({ faculties: [], departments: [], programmes: [] });
  const [catalogNotice, setCatalogNotice] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    matric_number: '',
    faculty_id: '',
    department_id: '',
    programme_id: '',
    academic_level: '',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!authLoading && session && !done) navigate('/dashboard', { replace: true });
  }, [authLoading, session, done, navigate]);

  useEffect(() => {
    if (!supabase) {
      setCatalogLoading(false);
      setCatalogNotice(
        'Faculties, departments and programmes are not available right now. This site is not connected to the school database yet.'
      );
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const [faculties, departments, programmes] = await Promise.all([
          supabase.from('faculties').select('id, name, code').order('name'),
          supabase.from('departments').select('id, name, code, faculty_id').order('name'),
          supabase.from('programmes').select('id, name, department_id').order('name'),
        ]);
        if (!alive) return;
        const firstError = faculties.error || departments.error || programmes.error;
        if (firstError) throw firstError;
        const next = {
          faculties: faculties.data || [],
          departments: departments.data || [],
          programmes: programmes.data || [],
        };
        setCatalog(next);
        if (next.faculties.length === 0 || next.departments.length === 0) {
          setCatalogNotice(
            'No faculties or departments are listed yet. The school catalogue must be added before students can create accounts.'
          );
        }
      } catch (err) {
        if (alive) {
          setCatalogNotice(`Could not load the school list. ${safeError(err)}`);
        }
      } finally {
        if (alive) setCatalogLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const departments = catalog.departments.filter((item) => item.faculty_id === form.faculty_id);
  const programmes = catalog.programmes.filter((item) => item.department_id === form.department_id);

  const onChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'faculty_id') {
        next.department_id = '';
        next.programme_id = '';
      }
      if (name === 'department_id') next.programme_id = '';
      return next;
    });
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Account creation is not available right now. Please try again shortly.');
      return;
    }

    const required = [
      ['full_name', 'Full name'],
      ['email', 'Email address'],
      ['phone', 'Phone number'],
      ['matric_number', 'Matriculation number'],
      ['faculty_id', 'Faculty'],
      ['department_id', 'Department'],
      ['programme_id', 'Programme'],
      ['academic_level', 'Academic level'],
    ];
    for (const [key, label] of required) {
      if (!String(form[key]).trim()) {
        setError(`${label} is required.`);
        return;
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: form.full_name.trim(),
            phone: form.phone.trim(),
            matric_number: form.matric_number.trim().toUpperCase(),
            faculty_id: form.faculty_id,
            department_id: form.department_id,
            programme_id: form.programme_id,
            academic_level: form.academic_level,
          },
        },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        navigate('/dashboard', { replace: true });
      } else {
        setDone(true);
      }
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthShell eyebrow="One more step" title="Verify your email">
        <Notice tone="success">
          Your account was created. We sent a verification link to <strong>{form.email.trim()}</strong>. Open
          the link in that email to activate your account, then sign in.
        </Notice>
        <p className="auth-text auth-text--small">
          Did not get it? Check your spam folder. You can try signing in again from the link on this page.
        </p>
        <div className="auth-actions">
          <Link className="btn btn--gold btn--block" to="/signin">
            Go to Sign In
          </Link>
          <Link className="btn btn--ghost btn--block" to="/">
            Back to Home
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      withLamp
      eyebrow="New student"
      title="Create your account"
      text="Enter your details exactly as they appear in your admission letter."
      footer={
        <p className="auth-foot">
          Already have an account? <Link to="/signin">Sign in</Link>
        </p>
      }
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {catalogNotice ? <Notice tone="warning">{catalogNotice}</Notice> : null}

        <div className="form-grid">
          <Field label="Full name" htmlFor="signup-name">
            <input
              id="signup-name"
              className="input"
              name="full_name"
              autoComplete="name"
              placeholder="Adaeze Okafor"
              value={form.full_name}
              onChange={onChange}
              required
            />
          </Field>
          <Field label="Email address" htmlFor="signup-email">
            <input
              id="signup-email"
              className="input"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={onChange}
              required
            />
          </Field>
          <Field label="Phone number" htmlFor="signup-phone">
            <input
              id="signup-phone"
              className="input"
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder="08012345678"
              value={form.phone}
              onChange={onChange}
              required
            />
          </Field>
          <Field label="Matriculation number" htmlFor="signup-matric">
            <input
              id="signup-matric"
              className="input"
              name="matric_number"
              placeholder="ARA/CSC/25/001"
              value={form.matric_number}
              onChange={onChange}
              required
            />
          </Field>
          <Field label="Faculty" htmlFor="signup-faculty">
            <select id="signup-faculty" className="input" name="faculty_id" value={form.faculty_id} onChange={onChange} required>
              <option value="">
                {catalogLoading
                  ? 'Loading faculties…'
                  : catalog.faculties.length
                    ? 'Select faculty'
                    : 'No faculties available'}
              </option>
              {catalog.faculties.map((faculty) => (
                <option key={faculty.id} value={faculty.id}>
                  {faculty.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Department" htmlFor="signup-department">
            <select
              id="signup-department"
              className="input"
              name="department_id"
              value={form.department_id}
              onChange={onChange}
              disabled={!form.faculty_id || catalogLoading}
              required
            >
              <option value="">
                {!form.faculty_id
                  ? catalogLoading
                    ? 'Loading departments…'
                    : 'Choose a faculty first'
                  : departments.length
                    ? 'Select department'
                    : 'No departments in this faculty'}
              </option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Programme" htmlFor="signup-programme">
            <select
              id="signup-programme"
              className="input"
              name="programme_id"
              value={form.programme_id}
              onChange={onChange}
              disabled={!form.department_id || catalogLoading}
              required
            >
              <option value="">
                {!form.department_id
                  ? 'Choose a department first'
                  : programmes.length
                    ? 'Select programme'
                    : 'No programmes in this department'}
              </option>
              {programmes.map((programme) => (
                <option key={programme.id} value={programme.id}>
                  {programme.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Academic level" htmlFor="signup-level">
            <select id="signup-level" className="input" name="academic_level" value={form.academic_level} onChange={onChange} required>
              <option value="">Select level</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {academicLevelLabel(level)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Password" htmlFor="signup-password" hint="At least 8 characters.">
            <input
              id="signup-password"
              className="input"
              type="password"
              name="password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={form.password}
              onChange={onChange}
              required
            />
          </Field>
          <Field label="Confirm password" htmlFor="signup-confirm">
            <input
              id="signup-confirm"
              className="input"
              type="password"
              name="confirm_password"
              autoComplete="new-password"
              placeholder="Repeat your password"
              value={form.confirm_password}
              onChange={onChange}
              required
            />
          </Field>
        </div>

        <button className="btn btn--gold btn--block" type="submit" disabled={busy}>
          {busy ? 'Creating account…' : 'Create Account'}
        </button>
        <p className="auth-text auth-text--small">
          After you create the account, we will email you a verification link.
        </p>
      </form>
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */
/* Forgot password                                                     */
/* ------------------------------------------------------------------ */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Password reset is not available right now. Please try again shortly.');
      return;
    }
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset your password"
      text="Enter your account email and we will send you a secure reset link."
      footer={
        <p className="auth-foot">
          Remembered it? <Link to="/signin">Back to Sign In</Link>
        </p>
      }
    >
      {sent ? (
        <Notice tone="success">
          If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Open it to
          choose a new password.
        </Notice>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Field label="Email address" htmlFor="forgot-email">
            <input
              id="forgot-email"
              className="input"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <button className="btn btn--gold btn--block" type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */
/* Set a new password                                                  */
/* ------------------------------------------------------------------ */
export function ResetPassword() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!loading) setReady(true);
  }, [loading]);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!session) {
      setError('This reset link is invalid or has expired. Request a new one.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: form.password });
      if (updateError) throw updateError;
      setDone(true);
      await supabase.auth.signOut();
      setTimeout(() => navigate('/signin', { replace: true }), 1800);
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell eyebrow="Account security" title="Choose a new password">
      {!ready ? (
        <p className="auth-text">Checking your reset link…</p>
      ) : done ? (
        <Notice tone="success">Password updated. Taking you to Sign In…</Notice>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {!session ? (
            <Notice tone="warning">
              Open this page from the reset email link. If the link has expired,{' '}
              <Link to="/forgot-password">request a new one</Link>.
            </Notice>
          ) : null}
          <Field label="New password" htmlFor="reset-password" hint="At least 8 characters.">
            <input
              id="reset-password"
              className="input"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
              required
            />
          </Field>
          <Field label="Confirm new password" htmlFor="reset-confirm">
            <input
              id="reset-confirm"
              className="input"
              type="password"
              autoComplete="new-password"
              value={form.confirm}
              onChange={(event) => setForm((prev) => ({ ...prev, confirm: event.target.value }))}
              required
            />
          </Field>
          <button className="btn btn--gold btn--block" type="submit" disabled={busy || !session}>
            {busy ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */
/* Email verification callback                                         */
/* ------------------------------------------------------------------ */
export function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setError('Email verification is not available right now. Please try again shortly.');
      return undefined;
    }
    let active = true;
    let tries = 0;

    const finish = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return false;
      const { data: adminRow } = await supabase
        .from('administrators')
        .select('id')
        .eq('id', data.session.user.id)
        .maybeSingle();
      if (active) navigate(adminRow ? '/admin' : '/dashboard', { replace: true });
      return true;
    };

    finish();
    const interval = setInterval(async () => {
      tries += 1;
      const ok = await finish();
      if (ok || tries > 12) {
        clearInterval(interval);
        if (!ok && active) {
          setError('We could not verify this link. It may have expired. Try signing in, or register again.');
        }
      }
    }, 500);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [navigate]);

  return (
    <AuthShell eyebrow="Email verification" title={error ? 'Link not valid' : 'Verifying your email…'}>
      {error ? (
        <>
          <Notice tone="error">{error}</Notice>
          <div className="auth-actions">
            <Link className="btn btn--gold btn--block" to="/signin">
              Go to Sign In
            </Link>
          </div>
        </>
      ) : (
        <p className="auth-text">Please wait a moment while we activate your account.</p>
      )}
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */
/* Paystack return page                                                */
/* ------------------------------------------------------------------ */
export function PaymentCallback() {
  const [params] = useSearchParams();
  const reference = params.get('reference') || params.get('trxref') || '';
  const [state, setState] = useState({ status: 'checking', payment: null, message: '' });

  useEffect(() => {
    let alive = true;
    if (!reference) {
      setState({ status: 'failed', payment: null, message: 'No payment reference was returned.' });
      return undefined;
    }
    (async () => {
      try {
        const result = await apiFetch('/api/payments/verify', {
          method: 'POST',
          body: { reference },
        });
        if (!alive) return;
        if (result.status === 'success') {
          setState({ status: 'success', payment: result.payment, message: '' });
        } else {
          setState({
            status: 'failed',
            payment: result.payment || null,
            message: result.reason === 'FEE_ALREADY_PAID'
              ? 'This fee was already paid with another payment.'
              : 'The payment was not successful, or the amount did not match.',
          });
        }
      } catch (err) {
        if (alive) setState({ status: 'error', payment: null, message: safeError(err) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [reference]);

  return (
    <main className="auth-page">
      <div className="auth-glow" aria-hidden="true" />
      <div className="auth-card auth-card--center">
        <Link to="/" className="auth-brand">
          <Crest size={40} />
          <span>Ara University</span>
        </Link>

        {state.status === 'checking' ? (
          <>
            <div className="spinner spinner--lg" aria-hidden="true" />
            <h1 className="auth-title">Confirming your payment…</h1>
            <p className="auth-text">We are checking the payment with Paystack. Do not close this page.</p>
          </>
        ) : null}

        {state.status === 'success' ? (
          <>
            <span className="result-badge result-badge--ok" aria-hidden="true">✓</span>
            <h1 className="auth-title">Payment successful</h1>
            <p className="auth-text">
              {state.payment?.purpose === 'wallet_funding'
                ? 'Your wallet has been funded.'
                : 'Your school fee payment is confirmed.'}
            </p>
            <div className="receipt-box">
              <p><span>Reference</span><strong>{state.payment?.reference}</strong></p>
              <p><span>Amount</span><strong>NGN {Number(state.payment?.amount || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</strong></p>
              <p><span>Receipt</span><strong>{state.payment?.receipt_number || '—'}</strong></p>
            </div>
            <div className="auth-actions">
              {state.payment?.id ? (
                <Link className="btn btn--gold btn--block" to={`/dashboard/payments/${state.payment.id}`}>
                  View Receipt
                </Link>
              ) : null}
              <Link className="btn btn--ghost btn--block" to="/dashboard/wallet">
                Back to Wallet
              </Link>
            </div>
          </>
        ) : null}

        {state.status === 'failed' || state.status === 'error' ? (
          <>
            <span className="result-badge result-badge--bad" aria-hidden="true">!</span>
            <h1 className="auth-title">Payment not completed</h1>
            <Notice tone="error">{state.message || 'The payment was not successful.'}</Notice>
            <div className="auth-actions">
              <Link className="btn btn--gold btn--block" to="/dashboard/wallet">
                Try Again from Wallet
              </Link>
              <Link className="btn btn--ghost btn--block" to="/dashboard/fees">
                Go to School Fees
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
