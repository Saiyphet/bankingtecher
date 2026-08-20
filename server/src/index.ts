import { createApp } from "./app.js";
import { Bank } from "./bank.js";
import { createDatabase } from "./db.js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const PORT = Number(process.env.PORT ?? 4000);
const DB_PATH =
  process.env.DB_PATH ??
  resolve(dirname(fileURLToPath(import.meta.url)), "..", "data", "bank.db");

const db = createDatabase(DB_PATH);
const bank = new Bank(db);

// Seed a couple of demo accounts on first run so the UI is not empty.
if (bank.listAccounts().length === 0) {
  const alice = bank.createAccount("Alice Johnson", 1500);
  const bob = bank.createAccount("Bob Smith", 500);
  bank.transfer(alice.id, bob.id, 250, "Welcome transfer");
}

const app = createApp(bank);

app.listen(PORT, () => {
  console.log(`bankingtecher API listening on http://localhost:${PORT}`);
  console.log(`Using database at ${DB_PATH}`);
});
