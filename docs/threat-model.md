# Threat model

Scope: the realm, the proof package, the static web app, the Python gateway and the deploy
scripts. FIXTRACE has no server, database or API key of its own.

## Assets worth protecting

1. **Integrity of a passport's history**: who wrote what and when, and the owner's reviews.
2. **Write authority**: only the owner and active technicians can add records, and only the owner can review, grant or transfer.
3. **Privacy of owners and machines**: no personal data or full identifiers on a public chain.
4. **Users' keys**: never seen, stored or proxied by FIXTRACE.
5. **Honest presentation**: no fake success, data, metrics or certainty.

## Trust boundaries

| Boundary | Trusted for | Not trusted for |
|---|---|---|
| Gno chain + realm code | ordering, authorship (signer address), block time | truth of anything a user typed |
| Adena wallet | signing, the account address, network selection | that a returned hash means the transaction succeeded |
| Public RPC | relaying queries | integrity of responses beyond shape. Every response is schema-validated, and a lying RPC can still show false data (see L4 in known-limitations) |
| Browser user | their own inputs | anything else |
| Ollama (opt-in) | rewording a known explanation | facts: its output is validated and rejected on any new code, number, link or certainty claim |
| Report files and ELM327 captures | bytes to hash and parse | correctness of their content. Simulated files are labelled as such |

## Threats and mitigations

| # | Threat (STRIDE) | Mitigation | Where tested |
|---|---|---|---|
| T1 | **Spoofing**: another realm calls a write while impersonating the user | `callerOf(cur)` requires `cur.Previous().IsUser()` | `TestCrossRealmCallRejected` |
| T2 | **Elevation**: a non-owner grants, reviews or transfers | owner checks on every privileged write | `TestUnauthorisedWritesRejected`, gnodev e2e (stale grant rejected) |
| T3 | **Elevation**: a former technician keeps writing after a revoke or transfer | grants are checked at write time; `AcceptTransfer` revokes every grant (`ownership_transferred`) | `TestTransferResetsPermissions`, mock + gnodev e2e |
| T4 | **Tampering**: a record is edited or deleted later | no edit or delete functions; corrections and reviews are new events that point at their target | `TestCorrections` |
| T5 | **Tampering**: a technician hides a bad record by superseding someone else's | technicians may supersede only their own records, and never a meter replacement | `TestCorrections` |
| T6 | **Repudiation**: the owner claims they never confirmed | a review is a signed event with author, height and time | `TestTechnicianFlowAndReviews` |
| T7 | **Replay or double submit**: one record counted twice | client-chosen event IDs must be unique; a duplicate ID panics | `TestReplayAndDuplicateEventIDs` |
| T8 | **Odometer fraud**: lower or implausible meter readings | `METER_DECREASE`, `FUTURE_DATE` and `BEFORE_MODEL_YEAR` set at write time and shown publicly; client-side date and meter conflict checks | `TestWriteFlags`, `shared.test.ts` |
| T9 | **Evidence reuse**: one invoice backs several records | `DUPLICATE_EVIDENCE` flag | `TestWriteFlags` |
| T10 | **Information disclosure**: VIN, plate or personal data on chain | no free-form identity fields; the VIN is stored only as a salted commitment (128-bit salt); summaries are length-capped and the UI warns against personal data | `shared.test.ts` commitment vectors |
| T11 | **Injection**: user text breaks gnoweb Markdown or the JSON reads | `fxproof.CleanText` rejects control and bidi line characters; `EscapeMarkdown` and `JSONString` escape; Render prints IDs, not links | `TestJSONAndRenderEscaping` |
| T12 | **Injection**: user text breaks a qeval expression | `goString` quotes arguments and rejects control characters; IDs are regex-checked first | `chain.test.ts` |
| T13 | **DoS / storage griefing**: huge histories or grant lists | caps: 2,000 events per asset, 20 active technicians, 200 grant records, page size 50, field lengths | `TestActiveTechnicianLimit`, `TestPaginationBounds` |
| T14 | **Misleading UI**: hash shown as success, sample shown as live | confirmation by state read; `unconfirmed` after timeout; Sample mode is banner-labelled and uses `SAMPLE-` IDs the realm rejects | `tx` unit tests, mock e2e |
| T15 | **Wrong network**: signing on another chain | chain ID is checked before signing, with a "Switch network" action | mock e2e wallet states |
| T16 | **Key exposure** | no key handling in the app; `VITE_*` holds public values only; `deploy.sh` signs with the user's local gnokey and never reads the mnemonic | review; `.env.example` |
| T17 | **AI hallucination** | rule-based table; unknown and manufacturer codes return `unknown`; Ollama is opt-in, paraphrase-only and validated | `shared.test.ts`, mock e2e |
| T18 | **Supply chain** | small dependency set; lockfile frozen in CI; gateway is Python stdlib only; Gno deps come from the pinned v1.8.1 examples | CI, `pnpm audit` |

## Residual risks

- Anyone can register a passport for any machine. Two passports can describe the same vehicle.
  The identifier commitment lets an owner **prove** a match, but nothing enforces uniqueness,
  because doing so would mean putting the VIN on chain.
- A technician wallet can be shared or sold. The chain proves which key signed, not which person.
- An owner can confirm a false record, and can collude with a technician.
- The public RPC operator could serve false query results. Self-hosting a node or comparing two
  RPCs reduces this.
- Testnet state may be reset by the network operators (see [retention-plan.md](retention-plan.md)).
