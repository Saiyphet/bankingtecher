export interface Account {
  id: string;
  name: string;
  balanceCents: number;
  createdAt: string;
}

export type TransactionType =
  | "deposit"
  | "withdrawal"
  | "transfer_in"
  | "transfer_out";

export interface Transaction {
  id: string;
  accountId: string;
  type: TransactionType;
  amountCents: number;
  balanceAfterCents: number;
  counterpartyAccountId: string | null;
  description: string | null;
  createdAt: string;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listAccounts: () => request<Account[]>("/api/accounts"),

  createAccount: (name: string, initialDeposit?: number) =>
    request<Account>("/api/accounts", {
      method: "POST",
      body: JSON.stringify({ name, initialDeposit }),
    }),

  listTransactions: (accountId: string) =>
    request<Transaction[]>(`/api/accounts/${accountId}/transactions`),

  deposit: (accountId: string, amount: number, description?: string) =>
    request<Account>(`/api/accounts/${accountId}/deposit`, {
      method: "POST",
      body: JSON.stringify({ amount, description }),
    }),

  withdraw: (accountId: string, amount: number, description?: string) =>
    request<Account>(`/api/accounts/${accountId}/withdraw`, {
      method: "POST",
      body: JSON.stringify({ amount, description }),
    }),

  transfer: (
    fromAccountId: string,
    toAccountId: string,
    amount: number,
    description?: string,
  ) =>
    request<{ from: Account; to: Account }>("/api/transfers", {
      method: "POST",
      body: JSON.stringify({ fromAccountId, toAccountId, amount, description }),
    }),
};

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
