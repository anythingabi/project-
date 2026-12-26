import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Loading, Notice, PageHeader, StatusPill } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { apiFetch } from '../../lib/api.js';
import { feeApplies } from '../../lib/school.js';
import { formatDate, formatNaira, safeError } from '../../lib/format.js';

export default function StudentFees() {
  const { student } = useAuth();
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    if (!student) return null;
    const [feesRes, paymentsRes, walletRes, sessionsRes] = await Promise.all([
      supabase.from('school_fees').select('*, academic_sessions(name)').eq('is_active', true).order('deadline'),
      supabase
        .from('payments')
        .select('*')
        .eq('student_id', student.id)
        .eq('purpose', 'school_fee')
        .order('created_at', { ascending: false }),
      supabase.from('wallets').select('balance').eq('student_id', student.id).maybeSingle(),
      supabase.from('academic_sessions').select('name').eq('is_current', true).limit(1),
    ]);

    const fees = (feesRes.data || []).filter((fee) => feeApplies(fee, student));
    const payments = paymentsRes.data || [];
    const paidByFee = new Map();
    for (const payment of payments) {
      if (payment.status === 'success' && payment.fee_id && !paidByFee.has(payment.fee_id)) {
        paidByFee.set(payment.fee_id, payment);
      }
    }
    return {
      fees,
      payments,
      paidByFee,
      balance: Number(walletRes.data?.balance || 0),
      currentSession: sessionsRes.data?.[0]?.name || null,
    };
  }, [student?.id]);

  if (!student) return <Notice tone="warning">No student record is linked to this account.</Notice>;

  const payWithWallet = async (fee) => {
    setMessage(null);
    setBusy(`${fee.id}:wallet`);
    try {
      const result = await apiFetch('/api/fees/pay', { method: 'POST', body: { feeId: fee.id } });
      setMessage({
        tone: 'success',
        text: `${fee.title} paid from your wallet. Receipt number ${result.payment?.receipt_number || ''}.`,
      });
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
    } finally {
      setBusy(null);
    }
  };

  const payWithPaystack = async (fee) => {
    setMessage(null);
    setBusy(`${fee.id}:paystack`);
    try {
      const result = await apiFetch('/api/payments/initialize', {
        method: 'POST',
        body: { purpose: 'school_fee', feeId: fee.id },
      });
      if (!result?.authorization_url) throw new Error('Paystack did not return a checkout link.');
      window.location.assign(result.authorization_url);
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
      setBusy(null);
    }
  };

  const scopeLabel = (fee) => {
    if (fee.programme_id) return 'Your programme';
    if (fee.department_id) return 'Your department';
    if (fee.faculty_id) return 'Your faculty';
    if (fee.academic_level) return `${fee.academic_level} Level`;
    return 'All students';
  };

  return (
    <div>
      <PageHeader
        eyebrow="School fees"
        title="School Fees"
        text="Pay applicable fees from your wallet or with Paystack. Paid fees show a downloadable receipt."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading || !data ? (
        <Loading label="Loading school fees…" />
      ) : (
        <>
          <div className="stats stats--wallet">
            <div className="balance-card">
              <p className="balance-card__label">Wallet balance</p>
              <p className="balance-card__value">{formatNaira(data.balance)}</p>
              <p className="balance-card__hint">
                <Link className="text-link" to="/dashboard/wallet">Fund wallet →</Link>
              </p>
            </div>
            <div className="card card--flat">
              <p className="card__kicker">Session</p>
              <p className="card__big">{data.currentSession || 'Not set'}</p>
              <p className="muted-text">{data.fees.length} applicable fee{data.fees.length === 1 ? '' : 's'}</p>
            </div>
          </div>

          {data.fees.length === 0 ? (
            <section className="card">
              <Empty>No active school fees apply to your programme right now.</Empty>
            </section>
          ) : (
            <div className="fee-grid">
              {data.fees.map((fee) => {
                const paid = data.paidByFee.get(fee.id);
                const overdue = !paid && fee.deadline && new Date(fee.deadline) < new Date();
                return (
                  <article key={fee.id} className={`fee-card${paid ? ' fee-card--paid' : ''}`}>
                    <div className="fee-card__top">
                      <div>
                        <p className="fee-card__session">{fee.academic_sessions?.name || 'Session'} · {scopeLabel(fee)}</p>
                        <h2 className="fee-card__title">{fee.title}</h2>
                      </div>
                      <StatusPill status={paid ? 'paid' : overdue ? 'failed' : 'pending'} />
                    </div>
                    <p className="fee-card__amount">{formatNaira(fee.amount)}</p>
                    <p className="fee-card__deadline">
                      Deadline: {formatDate(fee.deadline)}
                      {overdue ? ' · Overdue' : ''}
                    </p>
                    {paid ? (
                      <div className="fee-card__actions">
                        <Link className="btn btn--gold btn--sm" to={`/dashboard/payments/${paid.id}`}>
                          View Receipt
                        </Link>
                        <span className="muted-text">Paid {formatDate(paid.paid_at || paid.created_at)}</span>
                      </div>
                    ) : (
                      <div className="fee-card__actions">
                        <button
                          type="button"
                          className="btn btn--gold btn--sm"
                          onClick={() => payWithPaystack(fee)}
                          disabled={busy !== null}
                        >
                          {busy === `${fee.id}:paystack` ? 'Starting…' : 'Pay with Paystack'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => payWithWallet(fee)}
                          disabled={busy !== null}
                        >
                          {busy === `${fee.id}:wallet` ? 'Paying…' : 'Pay from Wallet'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {data.payments.length > 0 ? (
            <section className="card">
              <div className="card__head">
                <h2>Previous fee payments</h2>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference</th>
                      <th>Channel</th>
                      <th className="num">Amount</th>
                      <th>Status</th>
                      <th className="table__actions">Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td data-label="Date">{formatDate(payment.created_at)}</td>
                        <td data-label="Reference">{payment.reference}</td>
                        <td data-label="Channel">{payment.channel === 'wallet' ? 'Wallet' : 'Paystack'}</td>
                        <td data-label="Amount" className="num">{formatNaira(payment.amount)}</td>
                        <td data-label="Status"><StatusPill status={payment.status} /></td>
                        <td className="table__actions">
                          {payment.status === 'success' ? (
                            <Link className="btn btn--ghost btn--xs" to={`/dashboard/payments/${payment.id}`}>
                              View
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
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
