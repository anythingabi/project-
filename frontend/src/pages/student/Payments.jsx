import { Link } from 'react-router-dom';
import { Empty, Loading, Notice, PageHeader, StatusPill } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { formatDateTime, formatNaira, paymentPurposeLabel } from '../../lib/format.js';

export default function StudentPayments() {
  const { data: payments, loading, error } = useQuery(async () => {
    const { data, error: queryError } = await supabase
      .from('payments')
      .select('*, school_fees(title)')
      .order('created_at', { ascending: false });
    if (queryError) throw queryError;
    return data || [];
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Payment history"
        title="Payments"
        text="Every wallet funding and school fee payment, with successful, pending and failed statuses."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}

      <section className="card">
        <div className="card__head">
          <h2>All payments</h2>
        </div>
        {loading ? (
          <Loading label="Loading payments…" />
        ) : (payments || []).length === 0 ? (
          <Empty>No payments yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Purpose</th>
                  <th>Reference</th>
                  <th>Channel</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th className="table__actions">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td data-label="Date">{formatDateTime(payment.created_at)}</td>
                    <td data-label="Purpose">
                      {paymentPurposeLabel(payment.purpose)}
                      {payment.school_fees?.title ? ` · ${payment.school_fees.title}` : ''}
                    </td>
                    <td data-label="Reference">{payment.reference}</td>
                    <td data-label="Channel">{payment.channel === 'wallet' ? 'Wallet' : 'Paystack'}</td>
                    <td data-label="Amount" className="num">{formatNaira(payment.amount)}</td>
                    <td data-label="Status"><StatusPill status={payment.status} /></td>
                    <td className="table__actions">
                      {payment.status === 'success' ? (
                        <Link className="btn btn--ghost btn--xs" to={`/dashboard/payments/${payment.id}`}>
                          Download
                        </Link>
                      ) : (
                        <span className="muted-text">—</span>
                      )}
                    </td>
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
