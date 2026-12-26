import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Notice, PageHeader } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { supabase } from '../../lib/supabase.js';
import { safeError } from '../../lib/format.js';

export default function StudentSettings() {
  const navigate = useNavigate();
  const { user, profile, student, signOut } = useAuth();
  const [passwords, setPasswords] = useState({ password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const onChangePassword = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (passwords.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (passwords.password !== passwords.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: passwords.password });
      if (updateError) throw updateError;
      setPasswords({ password: '', confirm: '' });
      setNotice('Password updated successfully.');
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Account settings"
        title="Settings"
        text="Manage your password, review account details and sign out of your devices."
      />

      <div className="grid-2">
        <section className="card">
          <div className="card__head">
            <h2>Account</h2>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Full name</dt>
              <dd>{profile?.full_name || '—'}</dd>
            </div>
            <div>
              <dt>Email address</dt>
              <dd>{profile?.email || user?.email || '—'}</dd>
            </div>
            <div>
              <dt>Phone number</dt>
              <dd>{profile?.phone || '—'}</dd>
            </div>
            <div>
              <dt>Matriculation number</dt>
              <dd>{student?.matric_number || '—'}</dd>
            </div>
            <div>
              <dt>Account type</dt>
              <dd>Student</dd>
            </div>
          </dl>
          <div className="form-actions">
            <button className="btn btn--danger btn--sm" type="button" onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Change password</h2>
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {notice ? <Notice tone="success">{notice}</Notice> : null}
          <form className="form" onSubmit={onChangePassword} noValidate>
            <label className="field" htmlFor="settings-password">
              <span className="field__label">New password</span>
              <input
                id="settings-password"
                className="input"
                type="password"
                autoComplete="new-password"
                value={passwords.password}
                onChange={(event) => setPasswords((prev) => ({ ...prev, password: event.target.value }))}
              />
              <span className="field__hint">At least 8 characters.</span>
            </label>
            <label className="field" htmlFor="settings-confirm">
              <span className="field__label">Confirm new password</span>
              <input
                id="settings-confirm"
                className="input"
                type="password"
                autoComplete="new-password"
                value={passwords.confirm}
                onChange={(event) => setPasswords((prev) => ({ ...prev, confirm: event.target.value }))}
              />
            </label>
            <div className="form-actions">
              <button className="btn btn--gold" type="submit" disabled={busy}>
                {busy ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
