import { useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { formatDateTime } from '../../lib/format.js';

export default function StudentNotifications() {
  const [error, setError] = useState(null);
  const { data: notifications, loading, error: loadError, reload } = useQuery(async () => {
    const { data, error: queryError } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (queryError) throw queryError;
    return data || [];
  }, []);

  const markRead = async (id) => {
    setError(null);
    const { error: updateError } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    if (updateError) setError(updateError.message);
    else reload();
  };

  const markAllRead = async () => {
    setError(null);
    const { error: updateError } = await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    if (updateError) setError(updateError.message);
    else reload();
  };

  const unread = (notifications || []).filter((item) => !item.is_read).length;

  return (
    <div>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        text="Payment confirmations, announcements and important updates."
        actions={
          unread > 0 ? (
            <button className="btn btn--ghost btn--sm" type="button" onClick={markAllRead}>
              Mark all as read
            </button>
          ) : null
        }
      />

      {error ? <Notice tone="error">{error}</Notice> : null}
      {loadError ? <Notice tone="error">{loadError.message}</Notice> : null}

      <section className="card">
        {loading ? (
          <Loading label="Loading notifications…" />
        ) : (notifications || []).length === 0 ? (
          <Empty>No notifications yet.</Empty>
        ) : (
          <ul className="notice-list">
            {notifications.map((item) => (
              <li key={item.id} className={`notice-item${item.is_read ? '' : ' notice-item--unread'}`}>
                <div>
                  <p className="notice-item__title">
                    {!item.is_read ? <span className="unread-dot" aria-label="Unread" /> : null}
                    {item.title}
                  </p>
                  <p className="notice-item__body">{item.body}</p>
                  <p className="notice-item__meta">{formatDateTime(item.created_at)}</p>
                </div>
                {!item.is_read ? (
                  <button className="btn btn--ghost btn--xs" type="button" onClick={() => markRead(item.id)}>
                    Mark read
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
