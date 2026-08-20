import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  api,
  formatCents,
  type Account,
  type Transaction,
  type TransactionType,
} from "./api";

const TXN_LABELS: Record<TransactionType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
};

export default function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const selected = useMemo(
    () => accounts.find((a) => a.id === selectedId) ?? null,
    [accounts, selectedId],
  );

  const totalCents = useMemo(
    () => accounts.reduce((sum, a) => sum + a.balanceCents, 0),
    [accounts],
  );

  async function refreshAccounts(preferredId?: string) {
    const list = await api.listAccounts();
    setAccounts(list);
    const nextId = preferredId ?? selectedId ?? list[0]?.id ?? null;
    setSelectedId(nextId);
    return nextId;
  }

  useEffect(() => {
    refreshAccounts()
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setTransactions([]);
      return;
    }
    api
      .listTransactions(selectedId)
      .then(setTransactions)
      .catch((e) => setError(String(e)));
  }, [selectedId, accounts]);

  async function withErrorHandling(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (loading) {
    return <div className="app-loading">Loading bankingtecher…</div>;
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">₿</span>
          <div>
            <h1>bankingtecher</h1>
            <p>Full-stack demo banking console</p>
          </div>
        </div>
        <div className="total-card">
          <span className="total-label">Total on deposit</span>
          <span className="total-value">{formatCents(totalCents)}</span>
        </div>
      </header>

      {error && (
        <div className="banner banner-error" role="alert">
          {error}
          <button onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <main className="layout">
        <section className="panel accounts-panel">
          <div className="panel-head">
            <h2>Accounts</h2>
          </div>
          <ul className="account-list">
            {accounts.map((account) => (
              <li key={account.id}>
                <button
                  className={
                    "account-item" + (account.id === selectedId ? " active" : "")
                  }
                  onClick={() => setSelectedId(account.id)}
                >
                  <span className="account-name">{account.name}</span>
                  <span className="account-balance">
                    {formatCents(account.balanceCents)}
                  </span>
                </button>
              </li>
            ))}
            {accounts.length === 0 && (
              <li className="empty">No accounts yet — open one below.</li>
            )}
          </ul>

          <NewAccountForm
            onCreate={(name, initialDeposit) =>
              withErrorHandling(async () => {
                const created = await api.createAccount(name, initialDeposit);
                await refreshAccounts(created.id);
              })
            }
          />
        </section>

        <section className="panel detail-panel">
          {selected ? (
            <AccountDetail
              account={selected}
              accounts={accounts}
              transactions={transactions}
              onDeposit={(amount, description) =>
                withErrorHandling(async () => {
                  await api.deposit(selected.id, amount, description);
                  await refreshAccounts(selected.id);
                })
              }
              onWithdraw={(amount, description) =>
                withErrorHandling(async () => {
                  await api.withdraw(selected.id, amount, description);
                  await refreshAccounts(selected.id);
                })
              }
              onTransfer={(toId, amount, description) =>
                withErrorHandling(async () => {
                  await api.transfer(selected.id, toId, amount, description);
                  await refreshAccounts(selected.id);
                })
              }
            />
          ) : (
            <div className="empty-detail">Select or create an account.</div>
          )}
        </section>
      </main>
    </div>
  );
}

function NewAccountForm({
  onCreate,
}: {
  onCreate: (name: string, initialDeposit?: number) => void;
}) {
  const [name, setName] = useState("");
  const [deposit, setDeposit] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim(), deposit ? Number(deposit) : undefined);
    setName("");
    setDeposit("");
  }

  return (
    <form className="new-account" onSubmit={submit}>
      <h3>Open an account</h3>
      <input
        placeholder="Account holder name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        type="number"
        min="0"
        step="0.01"
        placeholder="Initial deposit (optional)"
        value={deposit}
        onChange={(e) => setDeposit(e.target.value)}
      />
      <button type="submit" className="btn btn-primary">
        Open account
      </button>
    </form>
  );
}

function AccountDetail({
  account,
  accounts,
  transactions,
  onDeposit,
  onWithdraw,
  onTransfer,
}: {
  account: Account;
  accounts: Account[];
  transactions: Transaction[];
  onDeposit: (amount: number, description?: string) => void;
  onWithdraw: (amount: number, description?: string) => void;
  onTransfer: (toId: string, amount: number, description?: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const others = accounts.filter((a) => a.id !== account.id);
  const [transferTo, setTransferTo] = useState(others[0]?.id ?? "");

  function amountNumber(): number | null {
    const n = Number(amount);
    return amount && n > 0 ? n : null;
  }

  return (
    <div className="detail">
      <div className="detail-head">
        <div>
          <h2>{account.name}</h2>
          <p className="account-id">Account #{account.id.slice(0, 8)}</p>
        </div>
        <div className="detail-balance">{formatCents(account.balanceCents)}</div>
      </div>

      <div className="actions">
        <div className="action-row">
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <input
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="action-buttons">
          <button
            className="btn btn-success"
            onClick={() => {
              const n = amountNumber();
              if (n) {
                onDeposit(n, description || undefined);
                setAmount("");
                setDescription("");
              }
            }}
          >
            Deposit
          </button>
          <button
            className="btn btn-warning"
            onClick={() => {
              const n = amountNumber();
              if (n) {
                onWithdraw(n, description || undefined);
                setAmount("");
                setDescription("");
              }
            }}
          >
            Withdraw
          </button>
        </div>

        {others.length > 0 && (
          <div className="transfer-row">
            <select
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
            >
              {others.map((a) => (
                <option key={a.id} value={a.id}>
                  Transfer to {a.name}
                </option>
              ))}
            </select>
            <button
              className="btn btn-primary"
              onClick={() => {
                const n = amountNumber();
                if (n && transferTo) {
                  onTransfer(transferTo, n, description || undefined);
                  setAmount("");
                  setDescription("");
                }
              }}
            >
              Send transfer
            </button>
          </div>
        )}
      </div>

      <div className="ledger">
        <h3>Transaction history</h3>
        <ul className="txn-list">
          {transactions.map((txn) => (
            <li key={txn.id} className="txn">
              <span className={"txn-type txn-" + txn.type}>
                {TXN_LABELS[txn.type]}
              </span>
              <span className="txn-desc">
                {txn.description || <em>No description</em>}
              </span>
              <span
                className={
                  "txn-amount " +
                  (txn.type === "deposit" || txn.type === "transfer_in"
                    ? "credit"
                    : "debit")
                }
              >
                {txn.type === "deposit" || txn.type === "transfer_in" ? "+" : "−"}
                {formatCents(txn.amountCents)}
              </span>
              <span className="txn-balance">
                {formatCents(txn.balanceAfterCents)}
              </span>
            </li>
          ))}
          {transactions.length === 0 && (
            <li className="empty">No transactions yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
