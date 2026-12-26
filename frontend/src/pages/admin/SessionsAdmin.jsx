import { useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { formatDate, safeError } from '../../lib/format.js';

export default function SessionsAdmin() {
  const [sessionForm, setSessionForm] = useState({ name: '', starts_on: '', ends_on: '' });
  const [semesterForm, setSemesterForm] = useState({ session_id: '', name: 'First', starts_on: '', ends_on: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const { data: sessions, loading, error, reload } = useQuery(async () => {
    const { data: rows, error: queryError } = await supabase
      .from('academic_sessions')
      .select('*, semesters(*)')
      .order('name', { ascending: false });
    if (queryError) throw queryError;
    return rows || [];
  }, []);

  const run = async (action, successText) => {
    setMessage(null);
    setBusy(true);
    try {
      await action();
      if (successText) setMessage({ tone: 'success', text: successText });
      reload();
      return true;
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addSession = async (event) => {
    event.preventDefault();
    if (!sessionForm.name.trim()) {
      setMessage({ tone: 'error', text: 'Session name is required (for example 2026/2027).' });
      return;
    }
    const ok = await run(async () => {
      const { error: insertError } = await supabase.from('academic_sessions').insert({
        name: sessionForm.name.trim(),
        starts_on: sessionForm.starts_on || null,
        ends_on: sessionForm.ends_on || null,
        is_current: false,
      });
      if (insertError) throw insertError;
    }, 'Academic session added.');
    if (ok) setSessionForm({ name: '', starts_on: '', ends_on: '' });
  };

  const addSemester = async (event) => {
    event.preventDefault();
    if (!semesterForm.session_id) {
      setMessage({ tone: 'error', text: 'Select the academic session for this semester.' });
      return;
    }
    const ok = await run(async () => {
      const { error: insertError } = await supabase.from('semesters').insert({
        session_id: semesterForm.session_id,
        name: semesterForm.name,
        starts_on: semesterForm.starts_on || null,
        ends_on: semesterForm.ends_on || null,
        is_current: false,
      });
      if (insertError) throw insertError;
    }, 'Semester added.');
    if (ok) setSemesterForm({ session_id: semesterForm.session_id, name: 'First', starts_on: '', ends_on: '' });
  };

  const setCurrentSession = (session) =>
    run(async () => {
      const { error: rpcError } = await supabase.rpc('set_current_session', { p_session_id: session.id });
      if (rpcError) throw rpcError;
    }, `${session.name} is now the current academic session.`);

  const setCurrentSemester = (semester) =>
    run(async () => {
      const { error: rpcError } = await supabase.rpc('set_current_semester', { p_semester_id: semester.id });
      if (rpcError) throw rpcError;
    }, `${semester.name} semester is now the current semester.`);

  const deleteSession = (session) => {
    if (!window.confirm(`Delete the ${session.name} session and its semesters?`)) return;
    run(async () => {
      const { error: deleteError } = await supabase.from('academic_sessions').delete().eq('id', session.id);
      if (deleteError) throw deleteError;
    }, 'Session deleted.');
  };

  const deleteSemester = (semester) => {
    if (!window.confirm(`Delete the ${semester.name} semester?`)) return;
    run(async () => {
      const { error: deleteError } = await supabase.from('semesters').delete().eq('id', semester.id);
      if (deleteError) throw deleteError;
    }, 'Semester deleted.');
  };

  const allSemesters = (sessions || []).flatMap((session) =>
    [...(session.semesters || [])].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((semester) => ({
      ...semester,
      sessionName: session.name,
    }))
  );

  return (
    <div>
      <PageHeader
        eyebrow="Academic setup"
        title="Sessions & Semesters"
        text="Set the current session and semester to open course registration for students."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}

      <div className="grid-2">
        <section className="card">
          <div className="card__head">
            <h2>Add academic session</h2>
          </div>
          <form className="form" onSubmit={addSession} noValidate>
            <div className="form-grid form-grid--3">
              <label className="field" htmlFor="session-name">
                <span className="field__label">Session name *</span>
                <input
                  id="session-name"
                  className="input"
                  placeholder="2026/2027"
                  value={sessionForm.name}
                  onChange={(event) => setSessionForm((prev) => ({ ...prev, name: event.target.value }))}
                />
              </label>
              <label className="field" htmlFor="session-start">
                <span className="field__label">Starts on</span>
                <input
                  id="session-start"
                  className="input"
                  type="date"
                  value={sessionForm.starts_on}
                  onChange={(event) => setSessionForm((prev) => ({ ...prev, starts_on: event.target.value }))}
                />
              </label>
              <label className="field" htmlFor="session-end">
                <span className="field__label">Ends on</span>
                <input
                  id="session-end"
                  className="input"
                  type="date"
                  value={sessionForm.ends_on}
                  onChange={(event) => setSessionForm((prev) => ({ ...prev, ends_on: event.target.value }))}
                />
              </label>
            </div>
            <div className="form-actions">
              <button className="btn btn--gold" type="submit" disabled={busy}>
                Add Session
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Add semester</h2>
          </div>
          <form className="form" onSubmit={addSemester} noValidate>
            <div className="form-grid form-grid--3">
              <label className="field" htmlFor="semester-session">
                <span className="field__label">Session *</span>
                <select
                  id="semester-session"
                  className="input"
                  value={semesterForm.session_id}
                  onChange={(event) => setSemesterForm((prev) => ({ ...prev, session_id: event.target.value }))}
                >
                  <option value="">Select session</option>
                  {(sessions || []).map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor="semester-name">
                <span className="field__label">Semester *</span>
                <select
                  id="semester-name"
                  className="input"
                  value={semesterForm.name}
                  onChange={(event) => setSemesterForm((prev) => ({ ...prev, name: event.target.value }))}
                >
                  <option value="First">First</option>
                  <option value="Second">Second</option>
                </select>
              </label>
              <label className="field" htmlFor="semester-start">
                <span className="field__label">Starts on</span>
                <input
                  id="semester-start"
                  className="input"
                  type="date"
                  value={semesterForm.starts_on}
                  onChange={(event) => setSemesterForm((prev) => ({ ...prev, starts_on: event.target.value }))}
                />
              </label>
              <label className="field" htmlFor="semester-end">
                <span className="field__label">Ends on</span>
                <input
                  id="semester-end"
                  className="input"
                  type="date"
                  value={semesterForm.ends_on}
                  onChange={(event) => setSemesterForm((prev) => ({ ...prev, ends_on: event.target.value }))}
                />
              </label>
            </div>
            <div className="form-actions">
              <button className="btn btn--gold" type="submit" disabled={busy}>
                Add Semester
              </button>
            </div>
          </form>
        </section>
      </div>

      {loading ? (
        <Loading label="Loading sessions…" />
      ) : (
        <>
          <section className="card">
            <div className="card__head">
              <h2>Academic sessions</h2>
            </div>
            {(sessions || []).length === 0 ? (
              <Empty>No academic sessions yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Starts</th>
                      <th>Ends</th>
                      <th>Status</th>
                      <th className="table__actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((session) => (
                      <tr key={session.id}>
                        <td data-label="Session"><strong>{session.name}</strong></td>
                        <td data-label="Starts">{formatDate(session.starts_on)}</td>
                        <td data-label="Ends">{formatDate(session.ends_on)}</td>
                        <td data-label="Status">{session.is_current ? <span className="badge-gold">Current</span> : 'Inactive'}</td>
                        <td className="table__actions">
                          <div className="row-actions">
                            {!session.is_current ? (
                              <button className="btn btn--ghost btn--xs" type="button" disabled={busy} onClick={() => setCurrentSession(session)}>
                                Set current
                              </button>
                            ) : null}
                            <button className="btn btn--danger btn--xs" type="button" disabled={busy} onClick={() => deleteSession(session)}>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__head">
              <h2>Semesters</h2>
            </div>
            {allSemesters.length === 0 ? (
              <Empty>No semesters yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Semester</th>
                      <th>Starts</th>
                      <th>Ends</th>
                      <th>Status</th>
                      <th className="table__actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allSemesters.map((semester) => (
                      <tr key={semester.id}>
                        <td data-label="Session">{semester.sessionName}</td>
                        <td data-label="Semester"><strong>{semester.name}</strong></td>
                        <td data-label="Starts">{formatDate(semester.starts_on)}</td>
                        <td data-label="Ends">{formatDate(semester.ends_on)}</td>
                        <td data-label="Status">{semester.is_current ? <span className="badge-gold">Current</span> : 'Inactive'}</td>
                        <td className="table__actions">
                          <div className="row-actions">
                            {!semester.is_current ? (
                              <button className="btn btn--ghost btn--xs" type="button" disabled={busy} onClick={() => setCurrentSemester(semester)}>
                                Set current
                              </button>
                            ) : null}
                            <button className="btn btn--danger btn--xs" type="button" disabled={busy} onClick={() => deleteSemester(semester)}>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
