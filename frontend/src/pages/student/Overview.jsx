import { Link } from 'react-router-dom';
import { Empty, Loading, Notice, PageHeader, StatCard } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { academicLevelLabel, fetchCurrentPeriod, feeApplies } from '../../lib/school.js';
import { formatDate, formatNaira, paymentPurposeLabel } from '../../lib/format.js';

export default function StudentOverview() {
  const { profile, student } = useAuth();

  const { data, loading, error } = useQuery(async () => {
    if (!student) return null;
    const period = await fetchCurrentPeriod();
    const [walletRes, paymentsRes, feesRes, annRes, unreadRes] = await Promise.all([
      supabase.from('wallets').select('balance').eq('student_id', student.id).maybeSingle(),
      supabase.from('payments').select('*').eq('student_id', student.id).order('created_at', { ascending: false }).limit(40),
      supabase.from('school_fees').select('*').eq('is_active', true),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(4),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
    ]);

    let registeredCount = 0;
    if (period.session && period.semester) {
      const { count } = await supabase
        .from('course_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', student.id)
        .eq('session_id', period.session.id)
        .eq('semester_id', period.semester.id);
      registeredCount = count || 0;
    }

    const fees = (feesRes.data || []).filter((fee) => feeApplies(fee, student));
    const paidIds = new Set(
      (paymentsRes.data || [])
        .filter((payment) => payment.purpose === 'school_fee' && payment.status === 'success')
        .map((payment) => payment.fee_id)
    );

    return {
      period,
      balance: Number(walletRes.data?.balance || 0),
      payments: paymentsRes.data || [],
      fees,
      outstandingFees: fees.filter((fee) => !paidIds.has(fee.id)),
      announcements: annRes.data || [],
      unread: unreadRes.count || 0,
      registeredCount,
    };
  }, [student?.id]);

  if (!student) {
    return (
      <Notice tone="warning">
        This account has no student record. If you are an administrator, open the Admin Console from the home page.
      </Notice>
    );
  }

  const firstName = (profile?.full_name || 'Student').split(' ')[0];

  return (
    <div>
      <PageHeader
        eyebrow={`${academicLevelLabel(student.academic_level)} · ${student.departments?.name || 'Department'}`}
        title={`Welcome, ${firstName}`}
        text={`Matriculation number ${student.matric_number} · ${student.faculties?.name || ''}`}
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading || !data ? (
        <Loading label="Loading your dashboard…" />
      ) : (
        <>
          <div className="stats">
            <StatCard label="Wallet balance" value={formatNaira(data.balance)} hint="Available for school fees" />
            <StatCard
              label="School fees"
              value={data.fees.length === 0 ? 'No fees yet' : data.outstandingFees.length === 0 ? 'Cleared' : `${data.outstandingFees.length} outstanding`}
              hint={
                data.fees.length === 0
                  ? 'No active fee applies to you'
                  : data.outstandingFees.length === 0
                    ? 'All applicable fees are paid'
                    : `Total due: ${formatNaira(data.outstandingFees.reduce((sum, fee) => sum + Number(fee.amount), 0))}`
              }
            />
            <StatCard
              label="Registered courses"
              value={data.registeredCount}
              hint={
                data.period.semester && data.period.session
                  ? `${data.period.session.name} · ${data.period.semester.name} semester`
                  : 'No current semester set'
              }
            />
            <StatCard label="Unread notifications" value={data.unread} hint="Announcements and payment alerts" />
          </div>

          <section className="card">
            <div className="card__head">
              <h2>Quick actions</h2>
            </div>
            <div className="quick-grid">
              <Link className="quick-tile" to="/dashboard/wallet">
                <span className="quick-tile__title">Fund Wallet</span>
                <span className="quick-tile__text">Top up with Paystack</span>
              </Link>
              <Link className="quick-tile" to="/dashboard/fees">
                <span className="quick-tile__title">Pay School Fees</span>
                <span className="quick-tile__text">Wallet or Paystack</span>
              </Link>
              <Link className="quick-tile" to="/dashboard/courses">
                <span className="quick-tile__title">Register Courses</span>
                <span className="quick-tile__text">Current semester courses</span>
              </Link>
              <Link className="quick-tile" to="/dashboard/results">
                <span className="quick-tile__title">View Results</span>
                <span className="quick-tile__text">GPA and CGPA</span>
              </Link>
            </div>
          </section>

          <div className="grid-2">
            <section className="card">
              <div className="card__head">
                <h2>Announcements</h2>
              </div>
              {data.announcements.length === 0 ? (
                <Empty>No announcements yet.</Empty>
              ) : (
                <ul className="list">
                  {data.announcements.map((item) => (
                    <li key={item.id} className="list__item">
                      <div>
                        <p className="list__title">{item.title}</p>
                        <p className="list__text">{item.body}</p>
                      </div>
                      <span className="list__meta">{formatDate(item.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <div className="card__head">
                <h2>Recent payments</h2>
                <Link className="text-link" to="/dashboard/payments">
                  View all
                </Link>
              </div>
              {data.payments.length === 0 ? (
                <Empty>No payments yet.</Empty>
              ) : (
                <ul className="list">
                  {data.payments.slice(0, 5).map((payment) => (
                    <li key={payment.id} className="list__item">
                      <div>
                        <p className="list__title">{paymentPurposeLabel(payment.purpose)}</p>
                        <p className="list__text">{formatDate(payment.created_at)} · {payment.status}</p>
                      </div>
                      <span className="list__amount">{formatNaira(payment.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
