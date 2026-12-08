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
