# bankingtecher

A full-stack demo banking application. It exposes a small but realistic banking
domain — accounts, deposits, withdrawals, transfers, and a transaction ledger —
through a typed HTTP API and a modern React console.

## Tech stack

| Layer    | Technology                                             |
| -------- | ------------------------------------------------------ |
| API      | Node.js, Express, TypeScript, better-sqlite3, Zod      |
| Client   | React, Vite, TypeScript                                |
| Tests    | Vitest, Supertest                                      |
| Tooling  | npm workspaces, ESLint                                 |

Money is stored as integer cents and every multi-row mutation runs inside a
SQLite transaction, so balances and the ledger can never drift.

## Project layout

```
.
├── server/   Express + TypeScript API (banking domain + SQLite)
├── client/   React + Vite console
└── package.json  npm workspaces root
```

## Prerequisites

- Node.js >= 20 (repo is developed on Node 22)
- npm >= 10

## Getting started

Install all workspace dependencies from the repository root:

```bash
npm install
```

Run the API and the web client together:

```bash
npm run dev
```

- API: http://localhost:4000
- Web console: http://localhost:5173 (proxies `/api` to the API)

You can also run them individually with `npm run dev:server` and
`npm run dev:client`. On first launch the API seeds two demo accounts.

## Common commands

| Command             | Description                                     |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Run API + client together (watch mode)          |
| `npm run dev:server`| Run only the API                                |
| `npm run dev:client`| Run only the web client                         |
| `npm test`          | Run the server test suite (Vitest + Supertest)  |
| `npm run lint`      | Lint both workspaces                            |
| `npm run typecheck` | Type-check both workspaces                       |
| `npm run build`     | Production build of API + client                |

## API reference

| Method | Path                              | Description                       |
| ------ | --------------------------------- | --------------------------------- |
| GET    | `/api/health`                     | Health check                      |
| GET    | `/api/accounts`                   | List accounts                     |
| POST   | `/api/accounts`                   | Create an account                 |
| GET    | `/api/accounts/:id`               | Get one account                   |
| GET    | `/api/accounts/:id/transactions`  | List an account's transactions    |
| POST   | `/api/accounts/:id/deposit`       | Deposit funds                     |
| POST   | `/api/accounts/:id/withdraw`      | Withdraw funds                    |
| POST   | `/api/transfers`                  | Transfer funds between accounts   |

Monetary request fields (`amount`, `initialDeposit`) are expressed in dollars.

### Configuration

| Variable           | Default              | Used by |
| ------------------ | -------------------- | ------- |
| `PORT`             | `4000`               | server  |
| `DB_PATH`          | `server/data/bank.db`| server  |
| `VITE_API_TARGET`  | `http://localhost:4000` | client dev proxy |
