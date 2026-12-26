import { Empty, Loading, Notice, PageHeader, StatCard } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { apiFetch } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { fetchDirectory } from '../../lib/directory.js';
import { downloadCsv, formatDateTime, formatNaira, paymentPurposeLabel } from '../../lib/format.js';

export default function ReportsAdmin() {
  const { data, loading, error } = useQuery(async () => {
    const [overview, paymentsRes, directory] = await Promise.all([
      apiFetch('/api/admin/overview'),
      supabase.from('payments').select('*, school_fees(title)').order('created_at', { ascending: false }).limit(1000),
      fetchDirectory(),
    ]);
    if (paymentsRes.error) throw paymentsRes.error;
    return {
      overview,
      payments: paymentsRes.data || [],
      studentsById: new Map(directory.students.map((student) => [student.id, student])),
    };
  }, []);

  const exportPayments = () => {
    if (!data) return;
    downloadCsv('aurelia-payment-report.csv', [
      ['Date', 'Student', 'Matric', 'Purpose', 'Fee', 'Reference', 'Channel', 'Amount (NGN)', 'Status', 'Receipt'],
      ...data.payments.map((payment) => {
        const student = data.studentsById.get(payment.student_id);
        return [
          formatDateTime(payment.created_at),
          student?.profile?.full_name || '',
          student?.matric_number || '',
          paymentPurposeLabel(payment.purpose),
          payment.school_fees?.title || '',
          payment.reference,
          payment.channel,
          Number(payment.amount).toFixed(2),
          payment.status,
          payment.receipt_number || '',
        ];
      }),
    ]);
  };

  const maxMonth = Math.max(1, ...((data?.overview?.monthly || []).map((entry) => Number(entry.amount))));

  return (
    <div>
      <PageHeader
        eyebrow="Analytics"
        title="Reports & Analytics"
        text="Revenue totals, monthly collections and exportable payment reports."
        actions={
          <button className="btn btn--ghost btn--sm" type="button" onClick={exportPayments} disabled={!data}>
            Export payment report (CSV)
          </button>
        }
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading || !data ? (
        <Loading label="Building reports…" />
      ) : (
        <>
          <div className="stats">
            <StatCard label="Total collected" value={formatNaira(data.overview.payments_success_total)} hint={`${data.overview.payments_success_count} successful payments`} accent="gold" />
            <StatCard label="Wallet funding" value={formatNaira(data.overview.wallet_funding_total)} hint="Funds added to wallets" />
            <StatCard label="School fees" value={formatNaira(data.overview.school_fee_total)} hint="Fee payments received" />
            <StatCard label="Wallet balances held" value={formatNaira(data.overview.wallet_total)} hint="Unspent student balances" />
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card__head">
                <h2>Monthly collections</h2>
                <span className="muted-text">Successful payments</span>
              </div>
              {(data.overview.monthly || []).length === 0 ? (
                <Empty>No successful payments yet.</Empty>
              ) : (
                <div className="bar-chart" role="img" aria-label="Monthly payment collections">
                  {data.overview.monthly.map((entry) => (
                    <div key={entry.month} className="bar-chart__col">
                      <span className="bar-chart__value">{formatNaira(entry.amount)}</span>
                      <span className="bar-chart__bar" style={{ height: `${Math.max(6, Math.round((entry.amount / maxMonth) * 100))}%` }} />
                      <span className="bar-chart__label">{entry.month}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__head">
                <h2>Payment health</h2>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Successful</dt>
                  <dd>{data.overview.payments_success_count}</dd>
                </div>
                <div>
                  <dt>Pending</dt>
                  <dd>{data.overview.pending_payments}</dd>
                </div>
                <div>
                  <dt>Failed (recent records)</dt>
                  <dd>{data.overview.payments_failed_count}</dd>
                </div>
                <div>
                  <dt>Students</dt>
                  <dd>{data.overview.students}</dd>
                </div>
                <div>
                  <dt>Courses</dt>
                  <dd>{data.overview.courses}</dd>
                </div>
                <div>
                  <dt>School fees defined</dt>
                  <dd>{data.overview.fees}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
