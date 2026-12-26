import { useEffect, useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { supabase } from '../../lib/supabase.js';
import { academicLevelLabel } from '../../lib/school.js';
import { safeError } from '../../lib/format.js';

export default function StudentProfile() {
  const { user, profile, student, refreshProfile } = useAuth();
  const [form, setForm] = useState({ full_name: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (profile) setForm({ full_name: profile.full_name || '', phone: profile.phone || '' });
  }, [profile]);

  if (!student) {
    return (
      <div>
        <PageHeader title="My Profile" />
        <Empty>No student record is linked to this account.</Empty>
      </div>
    );
  }

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!form.full_name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!form.phone.trim()) {
      setError('Phone number is required.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: form.full_name.trim(), phone: form.phone.trim() })
        .eq('id', user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setNotice('Profile updated.');
    } catch (err) {
      setError(safeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Student record"
        title="My Profile"
        text="Your academic details are managed by the registry. Contact support if something is wrong."
      />

      <div className="grid-2">
        <section className="card">
          <div className="card__head">
            <h2>Academic details</h2>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Full name</dt>
              <dd>{profile?.full_name || '—'}</dd>
            </div>
            <div>
              <dt>Email address</dt>
              <dd>{profile?.email || '—'}</dd>
            </div>
            <div>
              <dt>Matriculation number</dt>
              <dd>{student.matric_number}</dd>
            </div>
            <div>
              <dt>Faculty</dt>
              <dd>{student.faculties?.name || '—'}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{student.departments?.name || '—'}</dd>
            </div>
            <div>
              <dt>Programme</dt>
              <dd>{student.programmes?.name || '—'}</dd>
            </div>
            <div>
              <dt>Academic level</dt>
              <dd>{academicLevelLabel(student.academic_level)}</dd>
            </div>
          </dl>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Contact details</h2>
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {notice ? <Notice tone="success">{notice}</Notice> : null}
          <form className="form" onSubmit={onSubmit} noValidate>
            <label className="field" htmlFor="profile-name">
              <span className="field__label">Full name</span>
              <input
                id="profile-name"
                className="input"
                value={form.full_name}
                onChange={(event) => setForm((prev) => ({ ...prev, full_name: event.target.value }))}
              />
            </label>
            <label className="field" htmlFor="profile-phone">
              <span className="field__label">Phone number</span>
              <input
                id="profile-phone"
                className="input"
                type="tel"
                value={form.phone}
                onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
              />
            </label>
            <div className="form-actions">
              <button className="btn btn--gold" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
