import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "./db.js";

export type TransactionType =
  | "deposit"
  | "withdrawal"
  | "transfer_in"
  | "transfer_out";

export interface Account {
  id: string;
  name: string;
  balanceCents: number;
  createdAt: string;
}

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

/** Raised for expected, client-facing errors (mapped to HTTP 4xx). */
export class BankError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "BankError";
  }
}

interface AccountRow {
  id: string;
  name: string;
  balance_cents: number;
  created_at: string;
}

interface TransactionRow {
  id: string;
  account_id: string;
  type: TransactionType;
  amount_cents: number;
  balance_after_cents: number;
  counterparty_account_id: string | null;
  description: string | null;
  created_at: string;
}

function mapAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    balanceCents: row.balance_cents,
    createdAt: row.created_at,
  };
}

function mapTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    accountId: row.account_id,
    type: row.type,
    amountCents: row.amount_cents,
    balanceAfterCents: row.balance_after_cents,
    counterpartyAccountId: row.counterparty_account_id,
    description: row.description,
    createdAt: row.created_at,
  };
}

/**
 * Core banking domain service. All mutations that touch more than one row run
 * inside a SQLite transaction so balances and ledger entries can never drift.
 */
export class Bank {
  constructor(private readonly db: DatabaseHandle) {}

  listAccounts(): Account[] {
    const rows = this.db
      .prepare("SELECT * FROM accounts ORDER BY created_at ASC")
      .all() as AccountRow[];
    return rows.map(mapAccount);
  }

  getAccount(id: string): Account {
    const row = this.db
      .prepare("SELECT * FROM accounts WHERE id = ?")
      .get(id) as AccountRow | undefined;
    if (!row) {
      throw new BankError(`Account ${id} not found`, 404);
    }
    return mapAccount(row);
  }

  createAccount(name: string, initialDepositCents = 0): Account {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BankError("Account name is required");
    }
    if (initialDepositCents < 0) {
      throw new BankError("Initial deposit cannot be negative");
    }

    const id = randomUUID();
    const now = new Date().toISOString();

    const create = this.db.transaction(() => {
      this.db
        .prepare(
          "INSERT INTO accounts (id, name, balance_cents, created_at) VALUES (?, ?, ?, ?)",
        )
        .run(id, trimmed, initialDepositCents, now);

      if (initialDepositCents > 0) {
        this.recordTransaction({
          accountId: id,
          type: "deposit",
          amountCents: initialDepositCents,
          balanceAfterCents: initialDepositCents,
          counterpartyAccountId: null,
          description: "Initial deposit",
        });
      }
    });
    create();

    return this.getAccount(id);
  }

  deposit(accountId: string, amountCents: number, description?: string): Account {
    this.assertPositive(amountCents);

    const run = this.db.transaction(() => {
      const account = this.getAccount(accountId);
      const newBalance = account.balanceCents + amountCents;
      this.updateBalance(accountId, newBalance);
      this.recordTransaction({
        accountId,
        type: "deposit",
        amountCents,
        balanceAfterCents: newBalance,
        counterpartyAccountId: null,
        description: description ?? null,
      });
    });
    run();

    return this.getAccount(accountId);
  }

  withdraw(accountId: string, amountCents: number, description?: string): Account {
    this.assertPositive(amountCents);

    const run = this.db.transaction(() => {
      const account = this.getAccount(accountId);
      if (account.balanceCents < amountCents) {
        throw new BankError("Insufficient funds");
      }
      const newBalance = account.balanceCents - amountCents;
      this.updateBalance(accountId, newBalance);
      this.recordTransaction({
        accountId,
        type: "withdrawal",
        amountCents,
        balanceAfterCents: newBalance,
        counterpartyAccountId: null,
        description: description ?? null,
      });
    });
    run();

    return this.getAccount(accountId);
  }

  transfer(
    fromAccountId: string,
    toAccountId: string,
    amountCents: number,
    description?: string,
  ): { from: Account; to: Account } {
    this.assertPositive(amountCents);
    if (fromAccountId === toAccountId) {
      throw new BankError("Cannot transfer to the same account");
    }

    const run = this.db.transaction(() => {
      const from = this.getAccount(fromAccountId);
      const to = this.getAccount(toAccountId);
      if (from.balanceCents < amountCents) {
        throw new BankError("Insufficient funds");
      }

      const fromBalance = from.balanceCents - amountCents;
      const toBalance = to.balanceCents + amountCents;
      this.updateBalance(fromAccountId, fromBalance);
      this.updateBalance(toAccountId, toBalance);

      this.recordTransaction({
        accountId: fromAccountId,
        type: "transfer_out",
        amountCents,
        balanceAfterCents: fromBalance,
        counterpartyAccountId: toAccountId,
        description: description ?? null,
      });
      this.recordTransaction({
        accountId: toAccountId,
        type: "transfer_in",
        amountCents,
        balanceAfterCents: toBalance,
        counterpartyAccountId: fromAccountId,
        description: description ?? null,
      });
    });
    run();

    return {
      from: this.getAccount(fromAccountId),
      to: this.getAccount(toAccountId),
    };
  }

  listTransactions(accountId: string, limit = 50): Transaction[] {
    this.getAccount(accountId);
    const rows = this.db
      .prepare(
        "SELECT * FROM transactions WHERE account_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?",
      )
      .all(accountId, limit) as TransactionRow[];
    return rows.map(mapTransaction);
  }

  private assertPositive(amountCents: number): void {
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new BankError("Amount must be a positive number");
    }
  }

  private updateBalance(accountId: string, balanceCents: number): void {
    this.db
      .prepare("UPDATE accounts SET balance_cents = ? WHERE id = ?")
      .run(balanceCents, accountId);
  }

  private recordTransaction(input: {
    accountId: string;
    type: TransactionType;
    amountCents: number;
    balanceAfterCents: number;
    counterpartyAccountId: string | null;
    description: string | null;
  }): void {
    this.db
      .prepare(
        `INSERT INTO transactions
           (id, account_id, type, amount_cents, balance_after_cents, counterparty_account_id, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        randomUUID(),
        input.accountId,
        input.type,
        input.amountCents,
        input.balanceAfterCents,
        input.counterpartyAccountId,
        input.description,
        new Date().toISOString(),
      );
  }
}
