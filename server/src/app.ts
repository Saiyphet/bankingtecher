import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { z } from "zod";
import { Bank, BankError } from "./bank.js";
import { dollarsToCents } from "./money.js";

const createAccountSchema = z.object({
  name: z.string().min(1, "Account name is required"),
  initialDeposit: z.number().nonnegative().optional(),
});

const amountSchema = z.object({
  amount: z.number().positive("Amount must be greater than zero"),
  description: z.string().optional(),
});

const transferSchema = z.object({
  fromAccountId: z.string().min(1),
  toAccountId: z.string().min(1),
  amount: z.number().positive("Amount must be greater than zero"),
  description: z.string().optional(),
});

export function createApp(bank: Bank): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  app.get("/api/accounts", (_req, res) => {
    res.json(bank.listAccounts());
  });

  app.post("/api/accounts", (req, res) => {
    const body = createAccountSchema.parse(req.body);
    const account = bank.createAccount(
      body.name,
      body.initialDeposit ? dollarsToCents(body.initialDeposit) : 0,
    );
    res.status(201).json(account);
  });

  app.get("/api/accounts/:id", (req, res) => {
    res.json(bank.getAccount(req.params.id));
  });

  app.get("/api/accounts/:id/transactions", (req, res) => {
    res.json(bank.listTransactions(req.params.id));
  });

  app.post("/api/accounts/:id/deposit", (req, res) => {
    const body = amountSchema.parse(req.body);
    const account = bank.deposit(
      req.params.id,
      dollarsToCents(body.amount),
      body.description,
    );
    res.json(account);
  });

  app.post("/api/accounts/:id/withdraw", (req, res) => {
    const body = amountSchema.parse(req.body);
    const account = bank.withdraw(
      req.params.id,
      dollarsToCents(body.amount),
      body.description,
    );
    res.json(account);
  });

  app.post("/api/transfers", (req, res) => {
    const body = transferSchema.parse(req.body);
    const result = bank.transfer(
      body.fromAccountId,
      body.toAccountId,
      dollarsToCents(body.amount),
      body.description,
    );
    res.json(result);
  });

  // Centralized error handling: Zod -> 400, BankError -> its status, else 500.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: "Validation failed",
        details: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
    }
    if (err instanceof BankError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Unexpected error:", err);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
