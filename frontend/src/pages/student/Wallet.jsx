import { useState } from 'react';
import { Empty, Loading, Notice, PageHeader, StatusPill } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { apiFetch, apiHealth } from '../../lib/api.js';
import { formatDateTime, formatNaira, safeError } from '../../lib/format.js';

export default function StudentWallet() {
  const { student } = useAuth();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(null);
  const [message, setMessage] = useState(null);

  const { data, loading, error, reload } = useQuery(async () => {
    if (!student) return null;
    const [walletRes, txRes, pendingRes, health] = await Promise.all([
      supabase.from('wallets').select('balance').eq('student_id', student.id).maybeSingle(),
      supabase
        .from('wallet_transactions')
        .select('*')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('payments')
        .select('*')
        .eq('student_id', student.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      apiHealth().catch(() => null),
    ]);
    return {
      balance: Number(walletRes.data?.balance || 0),
      transactions: txRes.data || [],
      pending: pendingRes.data || [],
      health,
    };
  }, [student?.id]);

  if (!student) return <Notice tone="warning">No student record is linked to this account.</Notice>;

  const fundWallet = async (event) => {
    event.preventDefault();
    setMessage(null);
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 100) {
      setMessage({ tone: 'error', text: 'Enter an amount of NGN 100 or more.' });
      return;
    }
    setBusy(true);
    try {
      const result = await apiFetch('/api/payments/initialize', {
        method: 'POST',
        body: { purpose: 'wallet_funding', amount: value },
      });
      if (!result?.authorization_url) throw new Error('Paystack did not return a checkout link.');
      window.location.assign(result.authorization_url);
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
      setBusy(false);
    }
  };

  const verifyPending = async (payment) => {
    setMessage(null);
    setVerifying(payment.reference);
    try {
      const result = await apiFetch('/api/payments/verify', {
        method: 'POST',
        body: { reference: payment.reference },
      });
      if (result.status === 'success') {
        setMessage({
          tone: 'success',
          text: `Payment confirmed. ${formatNaira(result.payment?.amount)} was added to your wallet. Reference ${payment.reference}.`,
        });
      } else {
        setMessage({ tone: 'warning', text: 'No successful payment was found for this reference yet.' });
      }
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: safeError(err) });
    } finally {
      setVerifying(null);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Student wallet"
        title="Wallet"
        text="Fund your wallet with Paystack, then pay school fees instantly from your balance."
      />

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {loading || !data ? (
        <Loading label="Loading wallet…" />
      ) : (
        <>
          <div className="stats stats--wallet">
            <div className="balance-card">
              <p className="balance-card__label">Available balance</p>
              <p className="balance-card__value">{formatNaira(data.balance)}</p>
              <p className="balance-card__hint">
                {data.health?.paystack_mode === 'live'
                  ? 'Live payments'
                  : 'Paystack test mode — no real money is collected'}
              </p>
            </div>

            <section className="card">
              <div className="card__head">
                <h2>Fund wallet</h2>
              </div>
              <form className="form" onSubmit={fundWallet} noValidate>
                <label className="field" htmlFor="fund-amount">
                  <span className="field__label">Amount (NGN)</span>
                  <input
                    id="fund-amount"
                    className="input"
                    type="number"
                    min="100"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Enter amount, e.g. 50000"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                  <span className="field__hint">Minimum NGN 100. You will be redirected to Paystack to complete the payment.</span>
                </label>
                <div className="form-actions">
                  <button className="btn btn--gold" type="submit" disabled={busy}>
                    {busy ? 'Starting Paystack…' : 'Fund with Paystack'}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {data.pending.length > 0 ? (
            <section className="card">
              <div className="card__head">
                <h2>Pending payments</h2>
                <span className="muted-text">If you completed a payment and the balance did not change, verify it here.</span>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th className="table__actions">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pending.map((payment) => (
                      <tr key={payment.id}>
                        <td data-label="Date">{formatDateTime(payment.created_at)}</td>
                        <td data-label="Reference">{payment.reference}</td>
                        <td data-label="Amount">{formatNaira(payment.amount)}</td>
                        <td data-label="Status"><StatusPill status={payment.status} /></td>
                        <td className="table__actions">
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => verifyPending(payment)}
                            disabled={verifying === payment.reference}
                          >
                            {verifying === payment.reference ? 'Checking…' : 'Verify payment'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="card">
            <div className="card__head">
              <h2>Transactions</h2>
            </div>
            {data.transactions.length === 0 ? (
              <Empty>No wallet transactions yet. Fund your wallet to get started.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Reference</th>
                      <th>Type</th>
                      <th className="num">Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td data-label="Date">{formatDateTime(tx.created_at)}</td>
                        <td data-label="Description">{tx.description}</td>
                        <td data-label="Reference">{tx.reference}</td>
                        <td data-label="Type">{tx.type === 'credit' ? 'Credit' : 'Debit'}</td>
                        <td data-label="Amount" className={`num ${tx.type === 'credit' ? 'amount-in' : 'amount-out'}`}>
                          {tx.type === 'credit' ? '+' : '−'}
                          {formatNaira(tx.amount)}
                        </td>
                        <td data-label="Status"><StatusPill status={tx.status} /></td>
                      </tr>
                    ))}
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
