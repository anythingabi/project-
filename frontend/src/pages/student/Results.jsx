import { Empty, Loading, Notice, PageHeader, StatCard } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { classOfDegree, summarizeResults } from '../../lib/school.js';
import { formatGpa } from '../../lib/format.js';

function gradeTone(grade) {
  if (grade === 'A' || grade === 'B') return 'ok';
  if (grade === 'C' || grade === 'D' || grade === 'E') return 'pending';
  return 'bad';
}

export default function StudentResults() {
  const { data: results, loading, error } = useQuery(async () => {
    const { data, error: queryError } = await supabase
      .from('results')
      .select('*, courses(code, title), academic_sessions(name), semesters(name)')
      .order('created_at', { ascending: false });
    if (queryError) throw queryError;
    return data || [];
  }, []);

  const summary = summarizeResults(results || []);

  return (
    <div>
      <PageHeader
        eyebrow="Results portal"
        title="Semester Results"
        text="Only results published by the registry are shown here. GPA uses a 5.0 scale."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading ? (
        <Loading label="Loading results…" />
      ) : (results || []).length === 0 ? (
        <section className="card">
          <Empty>No published results yet. Check back after your lecturers upload and publish results.</Empty>
        </section>
      ) : (
        <>
          <div className="stats">
            <StatCard label="CGPA" value={formatGpa(summary.cgpa)} hint={classOfDegree(summary.cgpa)} accent="gold" />
            <StatCard label="Total credit units" value={summary.totalUnits} hint="Across all published semesters" />
            <StatCard label="Semesters published" value={summary.terms.length} hint="Terms with results" />
            <StatCard label="Total quality points" value={summary.totalPoints.toFixed(2)} hint="Sum of units × grade points" />
          </div>

          {summary.terms.map((term) => (
            <section key={term.key} className="card">
              <div className="card__head">
                <div>
                  <h2>
                    {term.sessionName} · {term.semesterName} Semester
                  </h2>
                  <p className="muted-text">
                    {term.rows.length} course(s) · {term.units} credit units
                  </p>
                </div>
                <span className="badge-gold">GPA {formatGpa(term.gpa)}</span>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Course title</th>
                      <th className="num">Units</th>
                      <th className="num">Score</th>
                      <th>Grade</th>
                      <th className="num">Grade point</th>
                    </tr>
                  </thead>
                  <tbody>
                    {term.rows.map((row) => (
                      <tr key={row.id}>
                        <td data-label="Code"><strong>{row.courses?.code || '—'}</strong></td>
                        <td data-label="Course title">{row.courses?.title || '—'}</td>
                        <td data-label="Units" className="num">{row.credit_units}</td>
                        <td data-label="Score" className="num">{Number(row.score).toFixed(1)}</td>
                        <td data-label="Grade">
                          <span className={`pill pill--${gradeTone(row.grade)}`}>{row.grade}</span>
                        </td>
                        <td data-label="Grade point" className="num">{Number(row.grade_point).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
