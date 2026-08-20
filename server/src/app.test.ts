import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { Bank } from "./bank.js";
import { createDatabase } from "./db.js";

function newApp() {
  const bank = new Bank(createDatabase(":memory:"));
  return createApp(bank);
}

describe("HTTP API", () => {
  let app: ReturnType<typeof newApp>;

  beforeEach(() => {
    app = newApp();
  });

  it("reports health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("supports the full account lifecycle over HTTP", async () => {
    const created = await request(app)
      .post("/api/accounts")
      .send({ name: "Alice", initialDeposit: 100 });
    expect(created.status).toBe(201);
    expect(created.body.balanceCents).toBe(10000);
    const accountId = created.body.id as string;

    const deposit = await request(app)
      .post(`/api/accounts/${accountId}/deposit`)
      .send({ amount: 50, description: "Paycheck" });
    expect(deposit.status).toBe(200);
    expect(deposit.body.balanceCents).toBe(15000);

    const withdraw = await request(app)
      .post(`/api/accounts/${accountId}/withdraw`)
      .send({ amount: 30 });
    expect(withdraw.status).toBe(200);
    expect(withdraw.body.balanceCents).toBe(12000);

    const txns = await request(app).get(`/api/accounts/${accountId}/transactions`);
    expect(txns.status).toBe(200);
    expect(txns.body).toHaveLength(3);
  });

  it("transfers money between accounts", async () => {
    const a = await request(app)
      .post("/api/accounts")
      .send({ name: "Sender", initialDeposit: 100 });
    const b = await request(app)
      .post("/api/accounts")
      .send({ name: "Receiver" });

    const transfer = await request(app).post("/api/transfers").send({
      fromAccountId: a.body.id,
      toAccountId: b.body.id,
      amount: 40,
      description: "Rent",
    });
    expect(transfer.status).toBe(200);
    expect(transfer.body.from.balanceCents).toBe(6000);
    expect(transfer.body.to.balanceCents).toBe(4000);
  });

  it("returns 400 on invalid input", async () => {
    const res = await request(app).post("/api/accounts").send({ name: "" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
  });

  it("returns 400 on overdraft and 404 on unknown account", async () => {
    const acc = await request(app)
      .post("/api/accounts")
      .send({ name: "Broke", initialDeposit: 1 });
    const overdraft = await request(app)
      .post(`/api/accounts/${acc.body.id}/withdraw`)
      .send({ amount: 100 });
    expect(overdraft.status).toBe(400);
    expect(overdraft.body.error).toBe("Insufficient funds");

    const missing = await request(app).get("/api/accounts/nope");
    expect(missing.status).toBe(404);
  });
});
