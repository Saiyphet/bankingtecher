import { describe, it, expect, beforeEach } from "vitest";
import { Bank, BankError } from "./bank.js";
import { createDatabase } from "./db.js";

function newBank(): Bank {
  return new Bank(createDatabase(":memory:"));
}

describe("Bank", () => {
  let bank: Bank;

  beforeEach(() => {
    bank = newBank();
  });

  it("creates an account with an initial deposit and ledger entry", () => {
    const account = bank.createAccount("Alice", 1000);
    expect(account.name).toBe("Alice");
    expect(account.balanceCents).toBe(1000);

    const txns = bank.listTransactions(account.id);
    expect(txns).toHaveLength(1);
    expect(txns[0].type).toBe("deposit");
    expect(txns[0].amountCents).toBe(1000);
  });

  it("rejects an empty account name", () => {
    expect(() => bank.createAccount("   ")).toThrow(BankError);
  });

  it("deposits and withdraws funds", () => {
    const account = bank.createAccount("Bob");
    bank.deposit(account.id, 5000);
    const afterWithdraw = bank.withdraw(account.id, 2000);
    expect(afterWithdraw.balanceCents).toBe(3000);
  });

  it("prevents overdrafts", () => {
    const account = bank.createAccount("Carol", 100);
    expect(() => bank.withdraw(account.id, 500)).toThrow("Insufficient funds");
    expect(bank.getAccount(account.id).balanceCents).toBe(100);
  });

  it("rejects non-positive amounts", () => {
    const account = bank.createAccount("Dave", 100);
    expect(() => bank.deposit(account.id, 0)).toThrow(BankError);
    expect(() => bank.deposit(account.id, -50)).toThrow(BankError);
  });

  it("transfers funds atomically and records both sides", () => {
    const from = bank.createAccount("Sender", 10000);
    const to = bank.createAccount("Receiver", 0);

    const result = bank.transfer(from.id, to.id, 4000, "Rent");
    expect(result.from.balanceCents).toBe(6000);
    expect(result.to.balanceCents).toBe(4000);

    const fromTxns = bank.listTransactions(from.id);
    const toTxns = bank.listTransactions(to.id);
    expect(fromTxns[0].type).toBe("transfer_out");
    expect(fromTxns[0].counterpartyAccountId).toBe(to.id);
    expect(toTxns[0].type).toBe("transfer_in");
    expect(toTxns[0].counterpartyAccountId).toBe(from.id);
  });

  it("does not move money when a transfer would overdraw", () => {
    const from = bank.createAccount("Sender", 100);
    const to = bank.createAccount("Receiver", 0);
    expect(() => bank.transfer(from.id, to.id, 500)).toThrow("Insufficient funds");
    expect(bank.getAccount(from.id).balanceCents).toBe(100);
    expect(bank.getAccount(to.id).balanceCents).toBe(0);
  });

  it("rejects transfers to the same account", () => {
    const account = bank.createAccount("Solo", 100);
    expect(() => bank.transfer(account.id, account.id, 50)).toThrow(BankError);
  });

  it("throws a 404 BankError for unknown accounts", () => {
    expect(() => bank.getAccount("does-not-exist")).toThrow(BankError);
    try {
      bank.getAccount("nope");
    } catch (err) {
      expect((err as BankError).status).toBe(404);
    }
  });
});
