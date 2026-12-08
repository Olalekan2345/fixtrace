# FIXTRACE

**Every machine has a story. Make it verifiable.**

FIXTRACE is a decentralized, AI-powered equipment passport and maintenance verification platform built on [Gno.land](https://gno.land). Vehicles, trucks, generators and heavy equipment get a tamper-proof digital passport. Technicians sign maintenance records, owners co-sign them, and ownership transfers on-chain. Buyers scan a QR code to see the verified history without a wallet.

| Problem | FIXTRACE |
|---|---|
| Fake or incomplete maintenance records | Technician-signed, owner-approved records stored in a Gno realm |
| Unreliable history when buying/selling | Public QR verification and an immutable timeline that travels with ownership |
| Odometer fraud, unauthorized "repairs" | On-chain write-time flags plus cross-record fraud detection |
| Expensive, untraceable repairs | AI diagnostic assistant (local Ollama, rules-engine fallback) |

## Features

1. **Digital equipment passport**: register type, make, model, year, VIN/serial, specs and usage (km or engine hours). Each passport gets an ID like `FX-000142`.
2. **Verifiable maintenance history**: records are signed by a technician's wallet and co-signed by the owner. Rejected records stay on-chain but are excluded from the verified history.
3. **AI diagnostic assistant**: plain-language explanations of OBD-II codes (e.g. `P0401`) with likely causes and inspection steps. It uses a local Ollama model when available and a built-in rules engine (60+ curated codes plus SAE structure decoding) otherwise.
4. **QR verification**: every passport has a QR code linking to a public `/verify/:id` page. No wallet is needed.
5. **Ownership transfer**: transfers happen on-chain and the full ownership history is preserved.
6. **Fraud detection**: flags odometer/hour-meter rollback, unauthorized technicians, impossible usage between readings, duplicates, rapid title transfers and owner-only histories. It produces a trust score.
7. **Fleet dashboard**: assets, service due, open faults, verified records, asset health and recent activity.
8. **Machine-to-blockchain gateway**: a CAN/OBD-II simulator with fault scenarios plus a real ELM327 (WiFi/TCP) bridge. Live readings stream to the UI and snapshots are anchored on-chain.
9. **Testnet deployment and one-command dev**: scripts for gnokey deployment, seeding and local gnodev.

## Quick start

Prerequisites: Node.js 20+ and pnpm 9 (`npm i -g pnpm`). npm also works.

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

The app starts in **demo mode**: a local ledger in your browser, pre-seeded with a sample fleet. It enforces exactly the same rules as the realm. Use the **Acting as** switcher in the top bar to play the fleet owner, the authorized technician, a buyer or an unauthorized garage. That lets you walk through the full sign → approve → verify → transfer flow without a wallet.

Other commands:

| Command | What it does |
|---|---|
| `pnpm dev:all` | Web app + data gateway server together |
| `pnpm gateway` | Data gateway only (simulator on `:8787`) |
| `pnpm test` | Unit tests (ledger rules, fraud, health, AI, OBD decoding, Gno client) |
| `pnpm typecheck` | TypeScript across all packages |
| `pnpm build` | Production build of the web app (`apps/web/dist`) |
| `pnpm deploy:contracts` | Deploy the realm to Gno.land (see below) |
| `pnpm seed` | Seed a deployed realm with sample data |

### Go on-chain (Gno.land testnet)

1. Install the Gno toolchain (`gnokey`) and create a key: `gnokey add mykey`.
2. Get test tokens at <https://faucet.gno.land> (network **onyx-1**).
3. Deploy the realm:
   ```bash
   GNO_KEY=mykey pnpm deploy:contracts
   ```
   This publishes `gno.land/r/<your-address>/fixtrace` and writes `apps/web/.env.local`.
4. Install the [Adena wallet](https://www.adena.app), import the same account, restart `pnpm dev`, and click **Connect Adena**.

You can also switch modes and paste a realm path at runtime under **Settings**. For a fully local chain, run `scripts/gnodev.sh` (details in [docs/setup.md](docs/setup.md)).

### AI diagnostics (optional)

```bash
ollama serve
ollama pull llama3.2
```

The Diagnostics page detects Ollama automatically. Without it, the rules engine answers instantly.

### Real vehicle data (optional)

With a WiFi ELM327 adapter plugged into the OBD-II port:

```bash
GATEWAY_MODE=elm327 ELM327_HOST=192.168.0.10 ELM327_PORT=35000 pnpm gateway
```

Then choose **Gateway server** as the source on the Data Gateway page.

### Deploy the web app (Vercel)

`vercel.json` is included. Import the repo in Vercel (free tier) and set the `VITE_*` variables from [apps/web/.env.example](apps/web/.env.example) (at least `VITE_GNO_PKG_PATH`). Without them the deployed site runs in demo mode.

## Tech stack

| Layer | Choice |
|---|---|
| Blockchain | Gno.land testnet (onyx-1), Gno realm in `apps/contracts/fixtrace` |
| Wallet | Adena (`window.adena`: establish, network switch, `DoContract` MsgCall) |
| Frontend | React 19 + TypeScript + Vite, Tailwind CSS v4, shadcn/ui-style components (Radix) |
| AI | Ollama (local, free) with a deterministic rules-engine fallback |
| Data | CAN/OBD-II simulator, ELM327 TCP client, SSE gateway server |
| Deployment | Vercel (frontend), gnokey (realm) |

## Project structure

```
fixtrace/
├─ apps/
│  ├─ web/          React + TS + Tailwind app (pages, Adena + RPC client, demo ledger)
│  ├─ contracts/    Gno realm: fixtrace.gno, json.gno, render.gno, tests
│  ├─ gateway/      OBD-II simulator, ELM327 client, SSE server
│  └─ ai/           DTC knowledge base, rules engine, Ollama client
├─ packages/
│  └─ shared/       Types, ledger rules (mirror of the realm), fraud, health, seed data
├─ scripts/         deploy.sh · seed-data.sh · gnodev.sh
├─ docs/            architecture.md · setup.md
└─ README.md
```

More detail: [docs/architecture.md](docs/architecture.md) · [docs/setup.md](docs/setup.md) · [apps/contracts/README.md](apps/contracts/README.md)
