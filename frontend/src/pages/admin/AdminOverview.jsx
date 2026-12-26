import { Link } from 'react-router-dom';
import { Empty, Loading, Notice, PageHeader, StatCard, StatusPill } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { apiFetch } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { fetchDirectory } from '../../lib/directory.js';
import { formatDate, formatNaira, paymentPurposeLabel } from '../../lib/format.js';

export default function AdminOverview() {
  const { data, loading, error } = useQuery(async () => {
    const [overview, directory, paymentsRes] = await Promise.all([
      apiFetch('/api/admin/overview'),
      fetchDirectory(),
      supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(8),
    ]);
    const studentsById = new Map(directory.students.map((student) => [student.id, student]));
    return { overview, studentsById, recent: paymentsRes.data || [] };
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Administrator"
        title="Overview"
        text="A live summary of students, wallets, payments and academic setup."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading || !data ? (
        <Loading label="Loading analytics…" />
      ) : (
        <>
          <div className="stats">
            <StatCard label="Students" value={data.overview.students} hint="Registered student records" />
            <StatCard label="Wallet balances" value={formatNaira(data.overview.wallet_total)} hint="Total held in student wallets" />
            <StatCard
              label="Successful payments"
              value={formatNaira(data.overview.payments_success_total)}
              hint={`${data.overview.payments_success_count} completed transaction(s)`}
              accent="gold"
            />
            <StatCard
              label="Pending payments"
              value={data.overview.pending_payments}
              hint={`${data.overview.payments_failed_count} failed in recent records`}
            />
          </div>

          <div className="stats stats--4">
            <StatCard label="Wallet funding collected" value={formatNaira(data.overview.wallet_funding_total)} />
            <StatCard label="School fees collected" value={formatNaira(data.overview.school_fee_total)} />
            <StatCard label="Courses" value={data.overview.courses} />
            <StatCard label="School fees defined" value={data.overview.fees} />
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card__head">
                <h2>Recent payments</h2>
                <Link className="text-link" to="/admin/payments">
                  View all
                </Link>
              </div>
              {data.recent.length === 0 ? (
                <Empty>No payments yet.</Empty>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Purpose</th>
                        <th className="num">Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent.map((payment) => {
                        const student = data.studentsById.get(payment.student_id);
                        return (
                          <tr key={payment.id}>
                            <td data-label="Student">
                              {student?.profile?.full_name || 'Student'}
                              <span className="cell-sub">{student?.matric_number || ''}</span>
                            </td>
                            <td data-label="Purpose">{paymentPurposeLabel(payment.purpose)}</td>
                            <td data-label="Amount" className="num">{formatNaira(payment.amount)}</td>
                            <td data-label="Status"><StatusPill status={payment.status} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__head">
                <h2>Quick links</h2>
              </div>
              <div className="quick-grid quick-grid--2">
                <Link className="quick-tile" to="/admin/students"><span className="quick-tile__title">Students</span><span className="quick-tile__text">Records and levels</span></Link>
                <Link className="quick-tile" to="/admin/fees"><span className="quick-tile__title">School Fees</span><span className="quick-tile__text">Create and manage fees</span></Link>
                <Link className="quick-tile" to="/admin/results"><span className="quick-tile__title">Results</span><span className="quick-tile__text">Upload and publish</span></Link>
                <Link className="quick-tile" to="/admin/announcements"><span className="quick-tile__title">Announcements</span><span className="quick-tile__text">Notify students</span></Link>
                <Link className="quick-tile" to="/admin/payments"><span className="quick-tile__title">Payments</span><span className="quick-tile__text">Monitor and verify</span></Link>
                <Link className="quick-tile" to="/admin/reports"><span className="quick-tile__title">Reports</span><span className="quick-tile__text">Analytics and export</span></Link>
              </div>
              <p className="muted-text" style={{ marginTop: '1rem' }}>
                Latest payment recorded: {data.recent[0] ? formatDate(data.recent[0].created_at) : '—'}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
