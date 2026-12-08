# Testing

| Suite | Command | What it covers |
|---|---|---|
| Gno | `pnpm test:gno` | 15 realm tests + 7 proof-package tests, then `gno lint` |
| Shared + web unit | `pnpm test` | 53 vitest tests: canonical JSON and hash vectors, IDs, DTC rules, anomalies, report parsing, Python/TS parity over `samples/`, RPC decoding, Adena error mapping, the transaction lifecycle, Ollama output validation, history export |
| Gateway | `pnpm test:gateway` | 15 unittest tests: simulator determinism, validation, canonical JSON vectors, ELM327 decoding |
| Static | `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm audit --prod` | |
| E2E (mock) | `pnpm test:e2e` | 12 Playwright tests with an in-memory realm and an Adena stand-in |
| E2E (real chain) | see below | 2 Playwright tests against gnodev with real signed transactions |

Current results are in [progress-log.md](progress-log.md).

## Test doubles

`apps/web/e2e/` contains the only mock wallet and mock realm. They are test-only and never
imported by the app. The mock realm mirrors the realm's rules so UI flows can run in CI without a
chain. The gnodev project checks the real realm.

## Running E2E against gnodev

```bash
pnpm gnodev                                   # terminal 1
# terminal 2: a scratch keybase with local-only keys
export FX_GNOKEY_HOME=/path/to/scratch/gnokey
M="<gnodev's public test mnemonic>"           # local chain only, never a real wallet
for i in 0 1 2; do
  printf '%s\npass\npass\n' "$M" | gnokey add -home $FX_GNOKEY_HOME -recover -index $i -insecure-password-stdin key$i
done
# fund key1 and key2 from key0:
#   gnokey maketx send -send 100000000ugnot -to <addr> ... -chainid dev -remote tcp://127.0.0.1:26657 key0
export FX_E2E_GNODEV=1 FX_GNOKEY_PASSWORD=pass
export FX_GNOKEY_KEYS='{"<owner addr>":"key0","<technician addr>":"key1","<buyer addr>":"key2"}'
cd apps/web && npx playwright test --project=gnodev
```

The owner, technician and buyer addresses in `e2e/fixtures.ts` are indices 0, 1 and 2 of that
mnemonic. The stand-in wallet passes each signature request to `gnokey maketx call`, and the test
asserts state through `vm/qeval`.
