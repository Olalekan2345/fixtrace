<p align="center"><img src="assets/logo.svg" alt="FIXTRACE" width="300"></p>

# FIXTRACE

**Append-only service and diagnostic history for vehicles and generators, on Gno.land.**

FIXTRACE gives a machine a public passport. The owner registers it. Authorised technicians add
service and diagnostic records, and the owner confirms or disputes each one. Ownership can be
transferred, and every technician grant ends when it is. Anyone can open a passport by link or
QR code and read its history without a wallet. They can also check a document they were given
against the SHA-256 digest recorded on chain.

> **What a passport proves.** A record shows which wallet wrote what and when, and whether the
> current owner confirmed or disputed it. It does **not** prove legal title, roadworthiness,
> true mileage, or that the work physically happened. See [docs/known-limitations.md](docs/known-limitations.md).

| | |
|---|---|
| Web app | **<https://fixtrace-gamma.vercel.app>** |
| Realm (onyx-1) | [`gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace`](https://onyx.testnets.gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace) · deploy tx on [GnoScan](https://gnoscan.io/transactions/details?txhash=okhzgFzizID8a9YSslcZ8YwctVl3XBiM2qucqAjjpAc%3D&chainId=onyx-1) |
| Proof package | [`gno.land/p/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fxproof`](https://onyx.testnets.gno.land/p/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fxproof) · deploy tx on [GnoScan](https://gnoscan.io/transactions/details?txhash=3Nw5j6inFqjqwrqe5pjqJxGJqQa%2BUq52BStXiYLuaaE%3D&chainId=onyx-1) |
| Evidence | [docs/release-report.md](docs/release-report.md) |

## What is in the box

| Part | Path | What it does |
|---|---|---|
| Realm | [realms/fixtrace](realms/fixtrace) | Gno realm: passports, events, grants, reviews, corrections, transfers, JSON reads, `Render` |
| Proof helpers | [packages/proof](packages/proof) | Gno package: ID, digest and code validation, text cleaning, Markdown and JSON escaping |
| Shared | [packages/shared](packages/shared) | TypeScript schemas, canonical JSON, hashing, the rule-based DTC library, anomaly checks |
| Web app | [apps/web](apps/web) | React + Vite. Live chain reads, Adena writes confirmed by reading state, public verification |
| Gateway | [gateway](gateway) | Python 3 standard library only. Deterministic simulator, report validator and hasher, ELM327 capture importer |
| Samples | [samples](samples) | Clearly labelled simulated reports and a synthetic ELM327 capture |

### Records
- **Service** (owner or technician): type, meter reading, date, summary of up to 280 characters, optional evidence digest.
- **Diagnostic**: OBD-II or J1939 codes, meter reading, source (`manual`, `import` or `simulated`). An
  imported or simulated record must carry the report's digest.
- **Review**: the owner confirms or disputes a technician's record. A dispute needs a reason.
  Changing a review adds a new review; nothing is edited in place.
- **Correction**: a `supersede` points at an earlier record. A `meter_replacement` (owner only) resets
  the meter baseline.
- **Write-time flags** set by the realm: `METER_DECREASE`, `FUTURE_DATE`, `BEFORE_MODEL_YEAR`,
  `DUPLICATE_EVIDENCE`. Flags are shown, not hidden or scored.

### Diagnostics are rule-based
Code explanations come from a small curated table: 13 OBD-II codes, plus 5 J1939 SPNs with the
standard FMI table. They are labelled **Rule-based**. Codes not in the table, and every
manufacturer-specific code (P1xxx, P3xxx), return **Unknown** with no guessed meaning. FIXTRACE never
calls a machine safe and never states a repair as certain.

An optional local **Ollama** model can rephrase a known explanation. It is off by default and
needs explicit opt-in in Settings. Its output is rejected if it adds codes, numbers, links or
certainty claims.

### Privacy
Names, phone numbers, addresses, plates, full VINs, invoices and raw logs are never put on chain.
A VIN or serial can be bound to a passport as a salted SHA-256 **identifier commitment**. The
owner keeps the salt on a downloadable disclosure card, and can later prove the match to a buyer
in the browser. Evidence files are hashed locally and never uploaded.

## Quick start (local, no wallet funds needed)

Prerequisites: Node 22 (`.nvmrc`), pnpm 9, Python 3.12+. For the chain parts you also need Go 1.25+
and gno v1.8.1 (see [docs/setup.md](docs/setup.md)).

```bash
pnpm install
pnpm test               # shared + web unit tests (vitest)
pnpm test:gateway       # Python gateway tests
pnpm test:gno           # realm + package tests and gno lint (needs gno)
pnpm gnodev             # local chain with the realm at gno.land/r/dev/fixtrace
cp .env.example apps/web/.env.development.local   # then pick the gnodev values
pnpm dev                # http://localhost:5173
```

With no realm configured, the app opens in **Sample mode**. It is read-only, every page carries a
banner, and the two sample passports have `SAMPLE-` IDs that the live realm can never issue.

## Documentation

- [Setup](docs/setup.md): toolchain, gnodev, testnet deploy, Vercel
- [Architecture](docs/architecture.md) · [Realm API](docs/api.md) · [Threat model](docs/threat-model.md)
- [Testing](docs/testing.md) · [Known limitations](docs/known-limitations.md) · [Retention plan](docs/retention-plan.md)
- [Demo script and recording checklist](docs/demo-script.md) · [DoraHacks description](docs/dorahacks.md) · [Submission checklist](docs/submission-checklist.md)
- [Progress log](docs/progress-log.md): what was run, with results

## Licence
Apache-2.0, see [LICENSE](LICENSE).
