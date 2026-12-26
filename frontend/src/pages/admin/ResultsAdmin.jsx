import { useMemo, useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { fetchDirectory } from '../../lib/directory.js';
import { formatDate, safeError } from '../../lib/format.js';

const emptyForm = { student_id: '', course_id: '', session_id: '', semester_id: '', score: '', is_published: false };

export default function ResultsAdmin() {
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [search, setSearch] = useState('');

  const { data, loading, error, reload } = useQuery(async () => {
    const [directory, coursesRes, sessionsRes, semestersRes, resultsRes] = await Promise.all([
      fetchDirectory(),
      supabase.from('courses').select('id, code, title').order('code'),
      supabase.from('academic_sessions').select('id, name').order('name', { ascending: false }),
      supabase.from('semesters').select('id, name, session_id').order('name'),
      supabase
        .from('results')
        .select('*, courses(code, title), academic_sessions(name), semesters(name)')
        .order('created_at', { ascending: false })
        .limit(1000),
    ]);
    const firstError = coursesRes.error || sessionsRes.error || semestersRes.error || resultsRes.error;
    if (firstError) throw firstError;
    return {
      students: directory.students,
      courses: coursesRes.data || [],
      sessions: sessionsRes.data || [],
      semesters: semestersRes.data || [],
      results: resultsRes.data || [],
    };
  }, []);

  const studentsById = useMemo(
    () => new Map((data?.students || []).map((student) => [student.id, student])),
    [data]
  );
  const filteredSemesters = (data?.semesters || []).filter((semester) => semester.session_id === form.session_id);

  const onChange = (event) => {
    const { name, type, value, checked } = event.target;
    setForm((prev) => {
      const next = { ...prev, [name]: type === 'checkbox' ? checked : value };
      if (name === 'session_id') next.semester_id = '';
      return next;
    });
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (!form.student_id || !form.course_id || !form.session_id || !form.semester_id || form.score === '') {
      setMessage({ tone: 'error', text: 'Select the student, course, session, semester and enter a score.' });
      return;
    }
    const score = Number(form.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setMessage({ tone: 'error', text: 'Score must be between 0 and 100.' });
      return;
    }
    setBusy(true);
    try {
      const { error: insertError } = await supabase.from('results').insert({
        student_id: form.student_id,
        course_id: form.course_id,
        session_id: form.session_id,
        semester_id: form.semester_id,
        score,
        is_published: form.is_published,
      });
      if (insertError) throw insertError;
      setMessage({ tone: 'success', text: 'Result saved. Grade and grade point were calculated automatically.' });
      setForm((prev) => ({ ...prev, score: '' }));
      reload();
    } catch (err) {
      if (err.code === '23505') setMessage({ tone: 'error', text: 'A result already exists for this student, course, session and semester. Delete or edit the existing one.' });
      else setMessage({ tone: 'warning', text: safeError(err) });
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (row) => {
    setMessage(null);
    const { error: updateError } = await supabase
      .from('results')
      .update({ is_published: !row.is_published })
      .eq('id', row.id);
    if (updateError) setMessage({ tone: 'warning', text: safeError(updateError) });
    else reload();
  };

  const deleteResult = async (row) => {
    if (!window.confirm('Delete this result? This cannot be undone.')) return;
    setMessage(null);
    const { error: deleteError } = await supabase.from('results').delete().eq('id', row.id);
    if (deleteError) setMessage({ tone: 'warning', text: safeError(deleteError) });
    else reload();
  };

  const importCsv = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !data) return;
    setMessage(null);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (lines.length < 2) throw new Error('CSV is empty. Use the header: matric,course_code,session,semester,score,published');

      const header = lines[0].toLowerCase().split(',').map((cell) => cell.trim());
      const col = (name) => header.indexOf(name);
      const required = ['matric', 'course_code', 'session', 'semester', 'score'];
      if (required.some((name) => col(name) === -1)) {
        throw new Error('CSV header must include: matric,course_code,session,semester,score,published');
      }

      const studentByMatric = new Map(data.students.map((student) => [String(student.matric_number).toUpperCase(), student.id]));
      const courseByCode = new Map(data.courses.map((course) => [String(course.code).toUpperCase(), course.id]));
      const sessionByName = new Map(data.sessions.map((session) => [session.name, session.id]));
      const semesterByKey = new Map(data.semesters.map((semester) => [`${semester.session_id}:${semester.name.toLowerCase()}`, semester.id]));

      const rows = [];
      const errors = [];
      lines.slice(1).forEach((line, index) => {
        const cells = line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
        const matric = (cells[col('matric')] || '').toUpperCase();
        const code = (cells[col('course_code')] || '').toUpperCase();
        const sessionName = cells[col('session')] || '';
        const semesterName = (cells[col('semester')] || '').toLowerCase();
        const score = Number(cells[col('score')]);
        const publishedCell = col('published') >= 0 ? (cells[col('published')] || '').toLowerCase() : '';
        const sessionId = sessionByName.get(sessionName);
        const semesterId = sessionId ? semesterByKey.get(`${sessionId}:${semesterName === '1' || semesterName === 'first' ? 'first' : semesterName === '2' || semesterName === 'second' ? 'second' : semesterName}`) : null;

        if (
          !studentByMatric.has(matric) ||
          !courseByCode.has(code) ||
          !sessionId ||
          !semesterId ||
          !Number.isFinite(score) ||
          score < 0 ||
          score > 100
        ) {
          errors.push(`Row ${index + 2}`);
          return;
        }
        rows.push({
          student_id: studentByMatric.get(matric),
          course_id: courseByCode.get(code),
          session_id: sessionId,
          semester_id: semesterId,
          score,
          is_published: ['true', '1', 'yes', 'published'].includes(publishedCell),
        });
      });

      if (rows.length === 0) throw new Error(`No valid rows found. Invalid rows: ${errors.slice(0, 5).join(', ') || 'none'}`);

      setBusy(true);
      const { error: upsertError } = await supabase
        .from('results')
        .upsert(rows, { onConflict: 'student_id,course_id,session_id,semester_id' });
      if (upsertError) throw upsertError;

      setMessage({
        tone: errors.length ? 'warning' : 'success',
        text: `Imported or updated ${rows.length} result(s).${errors.length ? ` Skipped invalid rows: ${errors.slice(0, 8).join(', ')}${errors.length > 8 ? '…' : ''}.` : ''}`,
      });
      reload();
    } catch (err) {
      setMessage({ tone: 'warning', text: safeError(err) });
    } finally {
      input.value = '';
      setBusy(false);
    }
  };

  const visibleResults = (data?.results || []).filter((row) => {
    if (!search.trim()) return true;
    const student = studentsById.get(row.student_id);
    const needle = search.trim().toLowerCase();
    return [student?.profile?.full_name, student?.matric_number, row.courses?.code, row.courses?.title]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });

  return (
    <div>
      <PageHeader
        eyebrow="Academics"
        title="Results"
        text="Upload results one by one or with a CSV file. Students only see results you publish."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}

      {loading || !data ? (
        <Loading label="Loading results…" />
      ) : (
        <>
          <section className="card">
            <div className="card__head">
              <h2>Upload a result</h2>
            </div>
            <form className="form" onSubmit={onSubmit} noValidate>
              <div className="form-grid form-grid--3">
                <label className="field" htmlFor="result-student">
                  <span className="field__label">Student *</span>
                  <select id="result-student" className="input" name="student_id" value={form.student_id} onChange={onChange}>
                    <option value="">Select student</option>
                    {data.students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.profile?.full_name || 'Unnamed'} — {student.matric_number}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="result-course">
                  <span className="field__label">Course *</span>
                  <select id="result-course" className="input" name="course_id" value={form.course_id} onChange={onChange}>
                    <option value="">Select course</option>
                    {data.courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.code} — {course.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="result-session">
                  <span className="field__label">Session *</span>
                  <select id="result-session" className="input" name="session_id" value={form.session_id} onChange={onChange}>
                    <option value="">Select session</option>
                    {data.sessions.map((session) => (
                      <option key={session.id} value={session.id}>
                        {session.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="result-semester">
                  <span className="field__label">Semester *</span>
                  <select
                    id="result-semester"
                    className="input"
                    name="semester_id"
                    value={form.semester_id}
                    onChange={onChange}
                    disabled={!form.session_id}
                  >
                    <option value="">{form.session_id ? 'Select semester' : 'Choose a session first'}</option>
                    {filteredSemesters.map((semester) => (
                      <option key={semester.id} value={semester.id}>
                        {semester.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" htmlFor="result-score">
                  <span className="field__label">Score (0–100) *</span>
                  <input
                    id="result-score"
                    className="input"
                    name="score"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.score}
                    onChange={onChange}
                  />
                </label>
                <label className="field field--check" htmlFor="result-published">
                  <span className="field__label">Visibility</span>
                  <span className="check-row">
                    <input
                      id="result-published"
                      type="checkbox"
                      name="is_published"
                      checked={form.is_published}
                      onChange={onChange}
                    />
                    <span>Publish to student now</span>
                  </span>
                </label>
              </div>
              <div className="form-actions">
                <button className="btn btn--gold" type="submit" disabled={busy}>
                  {busy ? 'Saving…' : 'Save Result'}
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="card__head">
              <h2>Bulk import (CSV)</h2>
            </div>
            <p className="muted-text">
              Header row: <code>matric,course_code,session,semester,score,published</code>. Example:{' '}
              <code>AUL/CSC/25/001,CSC101,2025/2026,First,78,true</code>. Existing results for the same
              student, course and semester are updated.
            </p>
            <label className="file-drop" htmlFor="results-csv">
              <span>{busy ? 'Importing…' : 'Choose CSV file'}</span>
              <input id="results-csv" type="file" accept=".csv,text/csv" onChange={importCsv} disabled={busy} />
            </label>
          </section>

          <section className="card">
            <div className="card__head">
              <h2>All results</h2>
              <input
                className="input input--search"
                type="search"
                placeholder="Search student, matric, course…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search results"
              />
            </div>
            {visibleResults.length === 0 ? (
              <Empty>No results uploaded yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Course</th>
                      <th>Term</th>
                      <th className="num">Score</th>
                      <th>Grade</th>
                      <th>Published</th>
                      <th className="table__actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleResults.map((row) => {
                      const student = studentsById.get(row.student_id);
                      return (
                        <tr key={row.id}>
                          <td data-label="Student">
                            {student?.profile?.full_name || 'Student'}
                            <span className="cell-sub">{student?.matric_number || ''}</span>
                          </td>
                          <td data-label="Course">
                            <strong>{row.courses?.code || '—'}</strong>
                            <span className="cell-sub">{row.courses?.title || ''}</span>
                          </td>
                          <td data-label="Term">
                            {row.academic_sessions?.name || '—'} · {row.semesters?.name || '—'}
                          </td>
                          <td data-label="Score" className="num">{Number(row.score).toFixed(1)}</td>
                          <td data-label="Grade">
                            {row.grade} <span className="muted-text">({Number(row.grade_point).toFixed(1)})</span>
                          </td>
                          <td data-label="Published">
                            {row.is_published ? <span className="badge-gold">Published</span> : <span className="muted-text">Draft</span>}
                          </td>
                          <td className="table__actions">
                            <div className="row-actions">
                              <button type="button" className="btn btn--ghost btn--xs" onClick={() => togglePublish(row)}>
                                {row.is_published ? 'Unpublish' : 'Publish'}
                              </button>
                              <button type="button" className="btn btn--danger btn--xs" onClick={() => deleteResult(row)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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
