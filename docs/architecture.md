# Architecture

```
 Browser (apps/web, static SPA)                         Gno.land chain (onyx-1 / gnodev)
 ┌──────────────────────────────────────────┐          ┌──────────────────────────────────┐
 │ Public pages: /, /verify/:id, /help      │  reads   │ gno.land/r/<ns>/fixtrace (realm) │
 │ App pages:    /app/...                   │ ───────▶ │   JSON reads via vm/qeval        │
 │                                          │  abci    │   Render() for gnoweb            │
 │ LiveReader ── zod-validated JSON ────────┤  query   │                                  │
 │ Adena ── DoContract(/vm.m_call) ─────────┼────────▶ │   crossing writes (user only)    │
 │ runTx: sign → poll state → confirmed     │  wallet  │ gno.land/p/<ns>/fxproof          │
 │ SHA-256 of files (WebCrypto, local only) │          │   validation + escaping helpers  │
 │ Rule-based DTC table (packages/shared)   │          └──────────────────────────────────┘
 │ Optional: Ollama on localhost (opt-in)   │
 └──────────────────────────────────────────┘
        ▲ report files (JSON/CSV)
        │
 gateway/fixtrace_gateway.py (Python stdlib): simulate · validate · hash · canonical · elm327
```

There is no backend server. The web app is static files. The chain is the only shared state.
The RPC is public, and Onyx answers `vm/qeval` with `access-control-allow-origin: *`, so the
browser reads it directly.

## Realm data model (`realms/fixtrace`)

- `Asset`: ID `FX-` + 10 Crockford base32 characters, generated in the browser and checked by the realm.
  It holds category (`vehicle` or `generator`), make, model, year, meter unit (`km` or `hours`),
  initial meter, optional identifier commitment, owner history, technician grants, a pending
  transfer and an AVL tree of events.
- `Event`: ID `EV-` + 12 characters (client-chosen, so a retry or replay is rejected as a
  duplicate). System events use `SY-…`. Each event stores its author, author role, block time and
  height, meter, summary, evidence digest, source, codes, review data, correction target and
  write-time flags.
- Global indexes: every asset in insertion order, plus per-owner, per-technician and
  per-recipient (incoming transfer) trees. These make "my passports", the "work queue" and
  "incoming transfers" single reads.
- Bounds: summary 280, reason 200, make/model 40 characters, 20 codes, 2,000 events per asset,
  20 active technicians, 200 grant records, page size 50.

## Who can write what

| Function | Owner | Active technician | Recipient | Anyone else |
|---|---|---|---|---|
| RegisterAsset | becomes owner | | | becomes owner |
| GrantTechnician / RevokeTechnician | ✓ | | | |
| SubmitService / SubmitDiagnostic | ✓ | ✓ (awaits review) | | |
| ReviewService | ✓ | | | |
| SubmitCorrection `supersede` | ✓ | own records only | | |
| SubmitCorrection `meter_replacement` | ✓ | | | |
| ProposeTransfer | ✓ | | | |
| CancelTransfer | ✓ | | ✓ (decline) | |
| AcceptTransfer | | | ✓ (all grants revoked) | |

Every write calls `callerOf(cur)`, which rejects any call that does not come directly from a
user account (`cur.Previous().IsUser()`). Another realm therefore cannot write on a user's behalf.

## Write path in the browser

1. Validate the input with the shared zod schemas, mirroring the realm's limits.
2. `runTx` checks that the wallet is on the configured chain, then asks Adena to sign `/vm.m_call`.
3. A returned hash only makes the state **Submitted**. The app then polls a read that must show
   the new state, such as the event ID existing or the owner changing. Only then does it show
   **Confirmed on-chain**. After 90 s it shows **Submitted, not yet confirmed**. It never fakes success.
4. Wallet errors keep their meaning: rejected, locked, wrong network, insufficient funds, out of
   gas, or the realm's own panic message.

## Modes

- **Live**: needs `VITE_GNO_PKG_PATH`. Every number on screen comes from the realm, including the
  landing page counts from `Stats()`.
- **Sample**: read-only bundled data, with a banner on every page. Sample IDs start with `SAMPLE-`,
  which the realm's ID check can never accept, so the two modes cannot mix.

## Evidence and identifiers (`packages/shared`)

- `fixtrace.cjson/v1` canonical JSON (ASCII keys sorted by code point, no whitespace, finite numbers only) is implemented
  identically in TypeScript and Python. A shared vector file, `fixtures/hash-vectors.json`, is
  computed independently and checked by both test suites.
- Evidence digest: SHA-256 of the file's exact bytes, computed with WebCrypto. The file stays local.
- Identifier commitment: `sha256("fixtrace.idc/v1|" + normalised identifier + "|" + salt)`, with a
  random 128-bit salt. The salt goes on a downloadable disclosure card and never on chain.

## Diagnostics

`packages/shared/src/diagnostics` parses OBD-II (`P/C/B/U` + 4 hex) and J1939 (`SPN<n>-FMI<n>`)
codes. It explains them from a curated table and returns `unknown` for anything else. A report
importer accepts the gateway's JSON or CSV. Anomaly checks run on the full history in the browser:
meter decrease, date and meter conflicts, future or pre-model-year dates, reused evidence and
disputed records. They supplement the realm's write-time flags.
