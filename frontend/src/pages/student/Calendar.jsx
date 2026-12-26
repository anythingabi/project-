import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { formatDate } from '../../lib/format.js';

export default function StudentCalendar() {
  const { data: sessions, loading, error } = useQuery(async () => {
    const { data, error: queryError } = await supabase
      .from('academic_sessions')
      .select('*, semesters(*)')
      .order('name', { ascending: false });
    if (queryError) throw queryError;
    return data || [];
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Academic calendar"
        title="Academic Calendar"
        text="Academic sessions and semesters with their start and end dates."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}

      {loading ? (
        <Loading label="Loading calendar…" />
      ) : (sessions || []).length === 0 ? (
        <section className="card">
          <Empty>No academic sessions have been published yet.</Empty>
        </section>
      ) : (
        <div className="timeline">
          {sessions.map((session) => {
            const semesters = [...(session.semesters || [])].sort((a, b) =>
              String(a.name).localeCompare(String(b.name))
            );
            return (
              <section key={session.id} className="card timeline__item">
                <div className="card__head">
                  <div>
                    <h2>
                      {session.name} Session {session.is_current ? <span className="badge-gold">Current</span> : null}
                    </h2>
                    <p className="muted-text">
                      {formatDate(session.starts_on)} — {formatDate(session.ends_on)}
                    </p>
                  </div>
                </div>
                {semesters.length === 0 ? (
                  <Empty>No semesters added for this session.</Empty>
                ) : (
                  <div className="term-grid">
                    {semesters.map((semester) => (
                      <div key={semester.id} className={`term-card${semester.is_current ? ' term-card--current' : ''}`}>
                        <p className="term-card__name">{semester.name} Semester</p>
                        <p className="term-card__dates">
                          {formatDate(semester.starts_on)} — {formatDate(semester.ends_on)}
                        </p>
                        {semester.is_current ? <span className="badge-gold">In progress</span> : null}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
