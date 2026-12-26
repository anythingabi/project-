import { useState } from 'react';
import { Empty, Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { fetchDirectory } from '../../lib/directory.js';
import { LEVELS, academicLevelLabel } from '../../lib/school.js';
import { formatDate, formatNaira, safeError } from '../../lib/format.js';

export default function StudentsAdmin() {
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    const [directory, walletsRes, deptsRes] = await Promise.all([
      fetchDirectory(),
      supabase.from('wallets').select('student_id, balance'),
      supabase.from('departments').select('id, name, faculties(name)'),
    ]);
    const wallets = new Map((walletsRes.data || []).map((wallet) => [wallet.student_id, Number(wallet.balance)]));
    const departments = new Map((deptsRes.data || []).map((dept) => [dept.id, dept]));
    return {
      students: directory.students.map((student) => ({
        ...student,
        balance: wallets.get(student.id) ?? 0,
        department: departments.get(student.department_id) || null,
      })),
    };
  }, []);

  const updateLevel = async (student, level) => {
    setMessage(null);
    if (!level || level === student.academic_level) return;
    setSaving(student.id);
    try {
      const { error: updateError } = await supabase
        .from('students')
        .update({ academic_level: level, updated_at: new Date().toISOString() })
        .eq('id', student.id);
      if (updateError) throw updateError;
      setMessage({ tone: 'success', text: `${student.profile?.full_name || 'Student'} moved to ${academicLevelLabel(level)}.` });
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
    } finally {
      setSaving(null);
    }
  };

  const filtered = (data?.students || []).filter((student) => {
    if (!search.trim()) return true;
    const needle = search.trim().toLowerCase();
    return [student.profile?.full_name, student.profile?.email, student.matric_number, student.department?.name]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });

  return (
    <div>
      <PageHeader
        eyebrow="Student management"
        title="Students"
        text="View student records, wallet balances and update academic levels. New students register themselves."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}

      <section className="card">
        <div className="card__head">
          <h2>Student records</h2>
          <input
            className="input input--search"
            type="search"
            placeholder="Search name, email, matric…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search students"
          />
        </div>

        {loading ? (
          <Loading label="Loading students…" />
        ) : filtered.length === 0 ? (
          <Empty>No student records found.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Matric number</th>
                  <th>Department</th>
                  <th>Level</th>
                  <th className="num">Wallet</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td data-label="Student">
                      {student.profile?.full_name || '—'}
                      <span className="cell-sub">{student.profile?.email}</span>
                      <span className="cell-sub">{student.profile?.phone}</span>
                    </td>
                    <td data-label="Matric number"><strong>{student.matric_number}</strong></td>
                    <td data-label="Department">
                      {student.department?.name || '—'}
                      <span className="cell-sub">{student.department?.faculties?.name}</span>
                    </td>
                    <td data-label="Level">
                      <select
                        className="input input--sm"
                        value={student.academic_level}
                        disabled={saving === student.id}
                        onChange={(event) => updateLevel(student, event.target.value)}
                        aria-label={`Academic level for ${student.profile?.full_name || 'student'}`}
                      >
                        {LEVELS.map((level) => (
                          <option key={level} value={level}>
                            {academicLevelLabel(level)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Wallet" className="num">{formatNaira(student.balance)}</td>
                    <td data-label="Registered">{formatDate(student.created_at)}</td>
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
