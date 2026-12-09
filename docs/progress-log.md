# Progress log

Evidence-only log. Each entry records what was done and how it was verified.
Nothing here claims a deployment or test passed without the command output.

## 2026-12-08

### Toolchain (local, no cost)
- Go 1.27.4 installed to `~/sdk/go` from go.dev (SHA-256 checked against the published checksum).
- gno cloned at tag `v1.8.1` (commit `296f29a`, the commit onyx-1 runs as v1.8.1-rc.1).
- `go install ./gnovm/cmd/gno ./gno.land/cmd/gnokey` and `contribs/gnodev` built into `~/go/bin`.
- Windows note: `gno test` fails to download example dependencies on Windows (it builds
  `gno.land\p\nt\avl\v0` with backslashes). Workaround: `scripts/gno-deps.sh` copies the
  needed example packages into `.gnodeps/` (git-ignored) inside the `gnowork.toml` workspace.

### Realm and proof package
- `packages/proof` (`gno.land/p/dev/fxproof`): ID, digest, OBD-II/J1939 code validation,
  bounded text cleaning, JSON string encoding, Markdown escaping.
  `gno test ./packages/proof/` → `ok` (7 tests).
- `realms/fixtrace` (`gno.land/r/dev/fixtrace`): register, grant/revoke technician,
  service, diagnostic, append-only reviews, corrections (meter replacement, supersede),
  propose/cancel/accept transfer (accept revokes every technician grant), JSON reads,
  bounded pagination, escaped Render.
  `gno test -v ./realms/fixtrace/` → 15 tests PASS, including cross-realm call rejection,
  replay (duplicate event id) rejection, unauthorised writes rejected without state change,
  transfer permission reset, write-time flags and Render escaping.
- `gno lint ./realms/fixtrace/ ./packages/proof/` → no findings.
- Removed the prototype realm (`apps/contracts`) and `scripts/seed-data.sh` (it generated
  activity that was not real).

### Shared TypeScript package
- Rebuilt `packages/shared`: zod schemas for realm JSON and inputs, `fixtrace.cjson/v1`
  canonical JSON, SHA-256 via Web Crypto, salted identifier commitment, random Crockford IDs,
  rule-based DTC explanations (unknown codes stay unknown), diagnostic report import,
  anomaly rules, proof labels.
- `packages/shared/fixtures/hash-vectors.json`: digests computed independently in Python
  (`json.dumps(sort_keys=True, separators=(',',':'), ensure_ascii=False)` + `hashlib`).
- `npx vitest run packages/shared` → 31 tests passed.

### Local chain (gnodev) end-to-end
- `scripts/stage-gno.sh` stages the packages with rewritten paths; `scripts/gnodev.sh` runs
  gnodev from the staged folder (running it from the repo root stalled while scanning).
- `gnodev local` ready in ~22 s; chain id `dev`.
- `gnokey maketx call … RegisterAsset FX-7K3M9Q2W8P vehicle Toyota Hilux 2019 km 84210 ""`
  → `OK!`, height 3, gas used 9,152,014, storage delta 14,105 bytes (storage fee 1,410,500 ugnot).
- `gnokey query vm/qeval -data 'gno.land/r/dev/fixtrace.GetAsset("FX-7K3M9Q2W8P")'` returned the asset JSON.
- Raw JSON-RPC `abci_query` path `vm/qeval` works with `Access-Control-Allow-Origin: *` (gnodev).
- gnoweb `http://127.0.0.1:8888/r/dev/fixtrace:FX-7K3M9Q2W8P` renders the passport.

### Onyx testnet (read-only probes, nothing sent)
- `https://rpc.onyx.testnets.gno.land:443/status` → network `onyx-1`, height 1,713,437 at time of check.
- Public RPC answers `vm/qeval` with `access-control-allow-origin: *`, so the browser can read directly.
- `gno.land/r/sys/names.IsEnabled()` → `true`: deploy under the deployer's address namespace
  (`gno.land/r/<g1 address>/fixtrace`, `gno.land/p/<g1 address>/fxproof`).
- `gno.land/r/sys/cla` renders "CLA enforcement is currently DISABLED".

### Python gateway (stdlib only)
- `gateway/fixtrace_gateway.py`: `simulate` (deterministic, always `"simulated": true`),
  `validate`, `hash`, `canonical`, `elm327` (decodes a saved ELM327 mode 03 capture; no adapter I/O).
- `python -m unittest discover -s gateway` → 15 tests OK (includes the shared hash vectors).
- `samples/`: simulated JSON/CSV reports and a synthetic ELM327 capture, all labelled.
- Vitest parity test: TS parser accepts the Python-written samples, JSON and CSV parse to the
  same report, digests equal Node `crypto` SHA-256 → 32 tests passed.
- Removed the prototype `apps/gateway` and `apps/ai` packages.

## 2026-12-08 — Web app rewrite (live chain reads/writes) and end-to-end tests

### Web app
- Rewrote `apps/web` against the realm: reads via `vm/qeval` (every response validated with zod),
  writes via Adena `DoContract` (`/vm.m_call`, no gas fields), then **confirmation by reading
  realm state** — a returned hash alone is shown as "submitted", never "confirmed".
- Live mode and labelled sample mode never mix: sample IDs (`SAMPLE-…`) only come from the bundled
  sample reader, `FX-…` IDs only from the chain.
- `npx tsc --noEmit` → exit 0; `vite build` → OK. Vitest (shared + web) → 51 tests passed.

### Playwright, mock project (in-memory realm + Adena stand-in, test-only)
- `npx playwright test --project=mock` → **11 passed** (public verification without wallet,
  register with identifier commitment, technician record → owner dispute needs reason, transfer
  revokes grants, wallet rejection / insufficient funds / wrong network leave state unchanged,
  write-time flags, simulated-report import, unknown/manufacturer codes not interpreted, mobile nav).

### Playwright, gnodev project (real local chain, real signed transactions)
- Dev keys derived from gnodev's public test mnemonic (index 0/1/2) in a scratch keybase:
  owner `g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5`, technician `g1kcdd3n0d472g2p5l8svyg9t0wq6h5857nq992f`,
  buyer `g1d598tyfatprdstalqutk62cnzpm3thvyy9mypg`; technician/buyer funded with
  `gnokey maketx send` (OK at heights 5 and 7). Local dev chain only.
- `FX_E2E_GNODEV=1 … npx playwright test --project=gnodev` → **2 passed**:
  1. full lifecycle through the UI (register → grant → technician service → owner confirm →
     transfer offer → buyer accepts → public `/verify/:id`), each step asserted with a real `qeval`.
  2. owner revokes the technician (direct gnokey call) while the technician's form is open; the
     submit is rejected by the realm and the UI shows "The realm rejected the transaction: … not
     the owner or an authorised technician"; no service event exists afterwards.
- After the run: `Stats()` → `{"assets":3,"events":10}`, chain height 26.

### Deploy and smoke scripts (tested on gnodev, not yet on Onyx)
- `scripts/deploy.sh` stages via `stage-gno.sh` and runs `gnokey maketx addpkg` for
  `gno.land/p/<addr>/fxproof` then `gno.land/r/<addr>/fixtrace`. `DRY_RUN=1` uses `-simulate only`.
- On gnodev with the dev key (namespace `g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5`):
  - proof: OK, height 27, gas used 12,537,830, storage 16,107 bytes (fee 1,610,700 ugnot),
    tx `in/qfPWasx0k15hDwzE8R06pWPR/ICwYDOaJIpH5Sck=`
  - realm: OK, height 29, gas used 52,958,618, storage 68,369 bytes (fee 6,836,900 ugnot),
    tx `kTYIp1/d74vTDcdkT9ODGz9sn4YsqUxU+qelM2mO40M=`
  - node reported gas price 1 ugnot / 1000 gas → default `-gas-fee` lowered to 1,000,000 ugnot.
- `scripts/smoke.sh <realm> <rpc>` (read-only): Stats, Render home, GetAsset(null), ListAssets → all ok
  on both `gno.land/r/dev/fixtrace` and the freshly deployed namespaced realm.

### Lint and CI
- ESLint 10 + typescript-eslint. TypeScript 7 ships no API, so per the TS 7.0 announcement the web
  package aliases `typescript` → `@typescript/typescript6` (for typescript-eslint) and
  `@typescript/native` → `typescript@^7.0.2` (`tsc` stays 7.0.2). `pnpm lint` → 0 problems.
- `pnpm typecheck` OK, `pnpm test` 51 passed, `pnpm build` OK.
- `.github/workflows/ci.yml`: web (typecheck, lint, unit, build, Playwright mock on preinstalled
  Chrome), gateway (Python 3.12 unittest), gno (Go 1.25.9, gno v1.8.1 built from source,
  `scripts/gno-test.sh`). Not yet run on GitHub (no remote exists yet).

## 2026-12-08: History export, brand assets, docs

- History export: a "Download history (JSON)" button on the passport tab writes
  `fixtrace.history-export/v1` with its source (chain or labelled sample). Covered by 2 unit tests
  and 1 mock e2e test. `pnpm test` → 53 passed; Playwright mock → 12 passed.
- `assets/`: icon, favicon, logo and one-colour logo SVGs drawn from the app's mark (XML validated).
- Docs rewritten to match the code: README, setup, architecture, API, threat model, known
  limitations, retention plan, testing, demo script, DoraHacks text, submission checklist, release
  report. All relative links resolve. LICENSE: Apache-2.0.
- Re-run before commit: `scripts/gno-test.sh` exit 0 (22 tests), gateway 15 OK,
  `pnpm audit --prod` → no known vulnerabilities. CI now runs the audit too.

## 2026-12-09: Published (owner approved: "go ahead and run everything")

- Git history re-authored to `Olalekan2345 <126165695+Olalekan2345@users.noreply.github.com>`, the
  owner's request ("make only me the contributor"). Public repo <https://github.com/Olalekan2345/fixtrace>.
  First CI run: success (Playwright 12 passed).
- Dedicated deploy key `g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32`. Its backup was written to the
  owner's home folder and never displayed. The owner funded it with 300 GNOT from the Onyx faucet.
- onyx-1: proof at height 1,732,400, realm at height 1,732,402, both `success:true`. Smoke 4/4,
  gnoweb renders, GnoScan pages verified in Chrome. Cost 10.4476 GNOT. Full table in release-report.md.
- `smoke.sh` now waits up to 60 s for a lagging RPC node to see a freshly deployed package.
- Vercel production <https://fixtrace-gamma.vercel.app>: live counts read from onyx-1 in Chrome.
  `VITE_TX_EXPLORER_TEMPLATE` set to the GnoScan format after verifying two real links.

## 2026-12-09: Demo video

- Sent 250 GNOT to the owner's wallet `g1shpezfkchk5mxjtq8q5mfycw5elclrd39hzpv5` (height 1,733,049), as asked.
- Owner approved funding two demo keys (6 and 2 GNOT). A scripted walkthrough on onyx-1 registered
  `FX-03K13M44RT` and ran grant, technician service, owner confirm and a simulated diagnostic
  (heights 1,734,074 to 1,734,127). Hashes in release-report.md.
- Video: 1:59.9, 1080p30, narrated with the CC0 Piper voice `en_US-joe-medium`. Block waits are
  shortened and labelled "sped up". Costs on the closing card are measured balances, not estimates.
