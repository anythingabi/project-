import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Loading, Notice, PageHeader, StatusPill } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { apiFetch } from '../../lib/api.js';
import { fetchDirectory } from '../../lib/directory.js';
import { downloadCsv, formatDateTime, formatNaira, paymentPurposeLabel, safeError } from '../../lib/format.js';

export default function PaymentsAdmin() {
  const [filter, setFilter] = useState('all');
  const [busyRef, setBusyRef] = useState(null);
  const [message, setMessage] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    const [paymentsRes, directory] = await Promise.all([
      supabase
        .from('payments')
        .select('*, school_fees(title)')
        .order('created_at', { ascending: false })
        .limit(500),
      fetchDirectory(),
    ]);
    if (paymentsRes.error) throw paymentsRes.error;
    return {
      payments: paymentsRes.data || [],
      studentsById: new Map(directory.students.map((student) => [student.id, student])),
    };
  }, []);

  const payments = (data?.payments || []).filter((payment) => filter === 'all' || payment.status === filter);

  const verify = async (payment) => {
    setMessage(null);
    setBusyRef(payment.reference);
    try {
      const result = await apiFetch('/api/payments/verify', {
        method: 'POST',
        body: { reference: payment.reference },
      });
      if (result.status === 'success') {
        setMessage({ tone: 'success', text: `Payment ${payment.reference} is confirmed.` });
      } else {
        setMessage({ tone: 'warning', text: `Payment ${payment.reference} was not successful on Paystack and is now marked failed.` });
      }
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
    } finally {
      setBusyRef(null);
    }
  };

  const exportCsv = () => {
    downloadCsv('aurelia-payments.csv', [
      ['Date', 'Student', 'Matric', 'Purpose', 'Fee', 'Reference', 'Channel', 'Amount (NGN)', 'Status', 'Receipt'],
      ...payments.map((payment) => {
        const student = data?.studentsById.get(payment.student_id);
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

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        text="Monitor every Paystack and wallet payment. Verify pending payments against Paystack here."
        actions={
          <button className="btn btn--ghost btn--sm" type="button" onClick={exportCsv} disabled={payments.length === 0}>
            Export CSV
          </button>
        }
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}

      <section className="card">
        <div className="card__head">
          <h2>All payments</h2>
          <div className="filter-row" role="group" aria-label="Filter by status">
            {['all', 'success', 'pending', 'failed'].map((status) => (
              <button
                key={status}
                type="button"
                className={`chip${filter === status ? ' is-active' : ''}`}
                onClick={() => setFilter(status)}
              >
                {status === 'all' ? 'All' : status}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <Loading label="Loading payments…" />
        ) : payments.length === 0 ? (
          <Empty>No payments match this filter.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Student</th>
                  <th>Purpose</th>
                  <th>Reference</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th className="table__actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const student = data.studentsById.get(payment.student_id);
                  return (
                    <tr key={payment.id}>
                      <td data-label="Date">{formatDateTime(payment.created_at)}</td>
                      <td data-label="Student">
                        {student?.profile?.full_name || 'Student'}
                        <span className="cell-sub">{student?.matric_number || ''}</span>
                      </td>
                      <td data-label="Purpose">
                        {paymentPurposeLabel(payment.purpose)}
                        {payment.school_fees?.title ? <span className="cell-sub">{payment.school_fees.title}</span> : null}
                      </td>
                      <td data-label="Reference">{payment.reference}</td>
                      <td data-label="Amount" className="num">{formatNaira(payment.amount)}</td>
                      <td data-label="Status"><StatusPill status={payment.status} /></td>
                      <td className="table__actions">
                        <div className="row-actions">
                          {payment.status === 'pending' ? (
                            <button
                              type="button"
                              className="btn btn--gold btn--xs"
                              disabled={busyRef === payment.reference}
                              onClick={() => verify(payment)}
                            >
                              {busyRef === payment.reference ? 'Verifying…' : 'Verify'}
                            </button>
                          ) : null}
                          {payment.status === 'success' ? (
                            <Link className="btn btn--ghost btn--xs" to={`/admin/payments/${payment.id}`}>
                              Receipt
                            </Link>
                          ) : null}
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
    </div>
  );
}
