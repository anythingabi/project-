import { isApiConfigured } from '../lib/api.js';
import { isSupabaseConfigured } from '../lib/supabase.js';

export function FullLoader({ label = 'Loading…' }) {
  return (
    <div className="full-loader">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function Loading({ label = 'Loading…' }) {
  return <p className="loading-line">{label}</p>;
}

export function PageHeader({ eyebrow, title, text, actions }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow ? <p className="page-head__eyebrow">{eyebrow}</p> : null}
        <h1 className="page-head__title">{title}</h1>
        {text ? <p className="page-head__text">{text}</p> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}

export function StatCard({ label, value, hint, accent }) {
  return (
    <div className={`stat-card${accent ? ` stat-card--${accent}` : ''}`}>
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      {hint ? <p className="stat-card__hint">{hint}</p> : null}
    </div>
  );
}

export function StatusPill({ status }) {
  const value = String(status || '').toLowerCase();
  const tone =
    value === 'success' || value === 'paid' || value === 'registered' || value === 'active'
      ? 'ok'
      : value === 'pending'
        ? 'pending'
        : value === 'failed' || value === 'unpaid'
          ? 'bad'
          : 'neutral';
  return <span className={`pill pill--${tone}`}>{value || 'unknown'}</span>;
}

export function Notice({ tone = 'info', children }) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Empty({ children = 'Nothing here yet.' }) {
  return <p className="empty">{children}</p>;
}

export function ConfigNotice() {
  const problems = [];
  if (!isSupabaseConfigured) problems.push('Supabase keys (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)');
  if (!isApiConfigured) problems.push('the backend URL (VITE_API_BASE_URL)');
  if (problems.length === 0) return null;
  return (
    <Notice tone="warning">
      Setup needed: add {problems.join(' and ')} to your environment (see README). Sign in and payments
      will not work until these are set.
    </Notice>
  );
}

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}
