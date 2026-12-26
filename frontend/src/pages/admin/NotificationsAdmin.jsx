import { useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { apiFetch } from '../../lib/api.js';
import { fetchDirectory } from '../../lib/directory.js';
import { formatDateTime, safeError } from '../../lib/format.js';

export default function NotificationsAdmin() {
  const [form, setForm] = useState({ title: '', body: '', audience: 'students' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    const [notificationsRes, directory] = await Promise.all([
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
      fetchDirectory(),
    ]);
    if (notificationsRes.error) throw notificationsRes.error;
    return {
      notifications: notificationsRes.data || [],
      profilesById: new Map(directory.profiles.map((profile) => [profile.id, profile])),
    };
  }, []);

  const onSubmit = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (form.title.trim().length < 2) {
      setMessage({ tone: 'error', text: 'Enter a notification title.' });
      return;
    }
    if (form.body.trim().length < 2) {
      setMessage({ tone: 'error', text: 'Enter the notification message.' });
      return;
    }
    setBusy(true);
    try {
      const result = await apiFetch('/api/admin/notify', {
        method: 'POST',
        body: { title: form.title.trim(), body: form.body.trim(), audience: form.audience },
      });
      setMessage({ tone: 'success', text: `Notification sent to ${result.sent} user(s).` });
      setForm({ title: '', body: '', audience: form.audience });
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Notifications"
        text="Send a notification to students or to everyone, and review recent notifications."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}

      <section className="card">
        <div className="card__head">
          <h2>Send a notification</h2>
        </div>
        <form className="form" onSubmit={onSubmit} noValidate>
          <div className="form-grid">
            <label className="field" htmlFor="notify-title">
              <span className="field__label">Title *</span>
              <input
                id="notify-title"
                className="input"
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              />
            </label>
            <label className="field" htmlFor="notify-audience">
              <span className="field__label">Audience *</span>
              <select
                id="notify-audience"
                className="input"
                value={form.audience}
                onChange={(event) => setForm((prev) => ({ ...prev, audience: event.target.value }))}
              >
                <option value="students">Students only</option>
                <option value="all">Everyone (students and admins)</option>
              </select>
            </label>
            <label className="field field--wide" htmlFor="notify-body">
              <span className="field__label">Message *</span>
              <textarea
                id="notify-body"
                className="input input--area"
                rows={3}
                value={form.body}
                onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
              />
            </label>
          </div>
          <div className="form-actions">
            <button className="btn btn--gold" type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send Notification'}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__head">
          <h2>Recent notifications</h2>
        </div>
        {loading || !data ? (
          <Loading label="Loading notifications…" />
        ) : data.notifications.length === 0 ? (
          <Empty>No notifications yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Recipient</th>
                  <th>Title</th>
                  <th>Message</th>
                  <th>Read</th>
                </tr>
              </thead>
              <tbody>
                {data.notifications.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Date">{formatDateTime(item.created_at)}</td>
                    <td data-label="Recipient">
                      {data.profilesById.get(item.user_id)?.full_name || 'User'}
                      <span className="cell-sub">{data.profilesById.get(item.user_id)?.email || ''}</span>
                    </td>
                    <td data-label="Title">{item.title}</td>
                    <td data-label="Message">{item.body}</td>
                    <td data-label="Read">{item.is_read ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
