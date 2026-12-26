import { useMemo, useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { apiFetch } from '../../lib/api.js';
import { academicLevelLabel, fetchCurrentPeriod } from '../../lib/school.js';
import { safeError } from '../../lib/format.js';

const MAX_UNITS = 24;

export default function StudentCourses() {
  const { profile, student } = useAuth();
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    if (!student) return null;
    const period = await fetchCurrentPeriod();
    if (!period.session || !period.semester) {
      return { period, courses: [], registered: [] };
    }
    const [coursesRes, regRes] = await Promise.all([
      supabase
        .from('courses')
        .select('*')
        .eq('department_id', student.department_id)
        .eq('academic_level', student.academic_level)
        .eq('semester_name', period.semester.name)
        .eq('is_active', true)
        .order('code'),
      supabase
        .from('course_registrations')
        .select('*, courses(code, title, credit_units)')
        .eq('student_id', student.id)
        .eq('session_id', period.session.id)
        .eq('semester_id', period.semester.id)
        .eq('status', 'registered')
        .order('created_at'),
    ]);
    if (coursesRes.error) throw coursesRes.error;
    if (regRes.error) throw regRes.error;
    return { period, courses: coursesRes.data || [], registered: regRes.data || [] };
  }, [student?.id]);

  const registeredIds = useMemo(
    () => new Set((data?.registered || []).map((row) => row.course_id)),
    [data]
  );
  const available = (data?.courses || []).filter((course) => !registeredIds.has(course.id));
  const registeredUnits = (data?.registered || []).reduce(
    (sum, row) => sum + Number(row.courses?.credit_units || 0),
    0
  );
  const selectedUnits = available
    .filter((course) => selected.includes(course.id))
    .reduce((sum, course) => sum + Number(course.credit_units), 0);

  if (!student) return <Notice tone="warning">No student record is linked to this account.</Notice>;

  const toggle = (courseId) => {
    setMessage(null);
    setSelected((prev) => (prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]));
  };

  const submit = async () => {
    setMessage(null);
    if (selected.length === 0) {
      setMessage({ tone: 'error', text: 'Select at least one course.' });
      return;
    }
    if (registeredUnits + selectedUnits > MAX_UNITS) {
      setMessage({ tone: 'error', text: `Total credit units cannot exceed ${MAX_UNITS}.` });
      return;
    }
    setBusy(true);
    try {
      const result = await apiFetch('/api/registrations', {
        method: 'POST',
        body: { semesterId: data.period.semester.id, courseIds: selected },
      });
      setSelected([]);
      setMessage({
        tone: 'success',
        text: `Registration complete. ${result.registered} course(s) registered${result.skipped ? `, ${result.skipped} already registered` : ''}. Total units: ${result.total_units}.`,
      });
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
        eyebrow="Course registration"
        title="Courses"
        text="Register the courses offered in your department and level for the current semester."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      {loading || !data ? (
        <Loading label="Loading courses…" />
      ) : !data.period.session || !data.period.semester ? (
        <Notice tone="warning">
          No current academic session or semester is set. Please contact the administrator or check back later.
        </Notice>
      ) : (
        <>
          <section className="card no-print">
            <div className="card__head">
              <div>
                <h2>Available courses</h2>
                <p className="muted-text">
                  {data.period.session.name} session · {data.period.semester.name} semester ·{' '}
                  {student.departments?.name} · {academicLevelLabel(student.academic_level)}
                </p>
              </div>
              <span className="badge-soft">
                {registeredUnits} registered / {registeredUnits + selectedUnits} selected units
              </span>
            </div>

            {available.length === 0 ? (
              <Empty>
                {data.registered.length > 0
                  ? 'You have registered all available courses for this semester.'
                  : 'No courses are listed for your department and level in this semester yet. Check back later or contact your department.'}
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Select</th>
                      <th>Code</th>
                      <th>Course title</th>
                      <th className="num">Units</th>
                      <th>Semester</th>
                    </tr>
                  </thead>
                  <tbody>
                    {available.map((course) => {
                      const checked = selected.includes(course.id);
                      const wouldExceed = !checked && registeredUnits + selectedUnits + Number(course.credit_units) > MAX_UNITS;
                      return (
                        <tr key={course.id}>
                          <td data-label="Select">
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={checked}
                              disabled={wouldExceed}
                              onChange={() => toggle(course.id)}
                              aria-label={`Select ${course.code}`}
                            />
                          </td>
                          <td data-label="Code"><strong>{course.code}</strong></td>
                          <td data-label="Course title">
                            {course.title}
                            {course.description ? <span className="cell-sub">{course.description}</span> : null}
                          </td>
                          <td data-label="Units" className="num">{course.credit_units}</td>
                          <td data-label="Semester">{course.semester_name}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="form-actions">
              <button className="btn btn--gold" type="button" onClick={submit} disabled={busy || selected.length === 0}>
                {busy ? 'Submitting…' : `Submit Registration (${selected.length})`}
              </button>
              {selected.length > 0 ? (
                <button className="btn btn--ghost" type="button" onClick={() => setSelected([])} disabled={busy}>
                  Clear selection
                </button>
              ) : null}
            </div>
          </section>

          <section className="card print-area">
            <div className="card__head">
              <div>
                <h2>Registered courses</h2>
                <p className="muted-text">
                  {profile?.full_name} · {student.matric_number} · {data.period.session.name} ·{' '}
                  {data.period.semester.name} semester
                </p>
              </div>
              {data.registered.length > 0 ? (
                <button className="btn btn--ghost btn--sm no-print" type="button" onClick={() => window.print()}>
                  Print registered courses
                </button>
              ) : null}
            </div>

            {data.registered.length === 0 ? (
              <Empty>You have not registered any course for the current semester yet.</Empty>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Course title</th>
                        <th className="num">Units</th>
                        <th>Status</th>
                        <th>Registered on</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.registered.map((row) => (
                        <tr key={row.id}>
                          <td data-label="Code"><strong>{row.courses?.code || '—'}</strong></td>
                          <td data-label="Course title">{row.courses?.title || '—'}</td>
                          <td data-label="Units" className="num">{row.courses?.credit_units ?? '—'}</td>
                          <td data-label="Status">{row.status}</td>
                          <td data-label="Registered on">{new Date(row.created_at).toLocaleDateString('en-GB')}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={2} className="num"><strong>Total credit units</strong></td>
                        <td className="num"><strong>{registeredUnits}</strong></td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className="print-only print-sign">
                  Student signature: ____________________ &nbsp;&nbsp; Date: ______________
                </p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
