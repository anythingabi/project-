import { Empty, Loading, Notice, PageHeader, StatCard, StatusPill } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { fetchDirectory } from '../../lib/directory.js';
import { formatDateTime, formatNaira } from '../../lib/format.js';

export default function WalletsAdmin() {
  const { data, loading, error } = useQuery(async () => {
    const [walletsRes, txRes, directory] = await Promise.all([
      supabase.from('wallets').select('student_id, balance, updated_at').order('balance', { ascending: false }),
      supabase
        .from('wallet_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      fetchDirectory(),
    ]);
    const firstError = walletsRes.error || txRes.error;
    if (firstError) throw firstError;
    return {
      wallets: walletsRes.data || [],
      transactions: txRes.data || [],
      studentsById: new Map(directory.students.map((student) => [student.id, student])),
    };
  }, []);

  const wallets = data?.wallets || [];
  const total = wallets.reduce((sum, wallet) => sum + Number(wallet.balance), 0);
  const withBalance = wallets.filter((wallet) => Number(wallet.balance) > 0).length;

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Wallets"
        text="Student wallet balances and the wallet ledger. Balances can only change through verified payments."
      />

      {error ? <Notice tone="error">{error.message}</Notice> : null}

      {loading || !data ? (
        <Loading label="Loading wallets…" />
      ) : (
        <>
          <div className="stats">
            <StatCard label="Total wallet balances" value={formatNaira(total)} hint={`${wallets.length} wallet(s)`} accent="gold" />
            <StatCard label="Wallets with funds" value={withBalance} hint="Balance greater than zero" />
            <StatCard label="Ledger entries" value={data.transactions.length} hint="Most recent 200 shown" />
          </div>

          <section className="card">
            <div className="card__head">
              <h2>Student wallets</h2>
            </div>
            {wallets.length === 0 ? (
              <Empty>No wallets yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Matric number</th>
                      <th className="num">Balance</th>
                      <th>Last updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallets.map((wallet) => {
                      const student = data.studentsById.get(wallet.student_id);
                      return (
                        <tr key={wallet.student_id}>
                          <td data-label="Student">
                            {student?.profile?.full_name || 'Student'}
                            <span className="cell-sub">{student?.profile?.email || ''}</span>
                          </td>
                          <td data-label="Matric number">{student?.matric_number || '—'}</td>
                          <td data-label="Balance" className="num"><strong>{formatNaira(wallet.balance)}</strong></td>
                          <td data-label="Last updated">{formatDateTime(wallet.updated_at)}</td>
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
              <h2>Wallet transactions</h2>
            </div>
            {data.transactions.length === 0 ? (
              <Empty>No wallet transactions yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Student</th>
                      <th>Description</th>
                      <th>Reference</th>
                      <th className="num">Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((tx) => {
                      const student = data.studentsById.get(tx.student_id);
                      return (
                        <tr key={tx.id}>
                          <td data-label="Date">{formatDateTime(tx.created_at)}</td>
                          <td data-label="Student">{student?.profile?.full_name || 'Student'}</td>
                          <td data-label="Description">{tx.description}</td>
                          <td data-label="Reference">{tx.reference}</td>
                          <td data-label="Amount" className={`num ${tx.type === 'credit' ? 'amount-in' : 'amount-out'}`}>
                            {tx.type === 'credit' ? '+' : '−'}
                            {formatNaira(tx.amount)}
                          </td>
                          <td data-label="Status"><StatusPill status={tx.status} /></td>
                        </tr>
                      );
                    })}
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
