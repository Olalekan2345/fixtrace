# Retention plan

## What is kept where

| Data | Location | Kept by |
|---|---|---|
| Passports, events, grants, reviews, transfers | realm state on `onyx-1` | the chain, for as long as the testnet runs |
| Evidence files (invoices, reports, photos) | the owner's or technician's own storage | them. Only the SHA-256 is on chain |
| Identifier salt | downloaded disclosure card | the owner |
| App preferences (mode, Ollama settings) | browser `localStorage` / `sessionStorage` | the browser; cleared with site data |
| Source code, samples, docs | public Git repository | the maintainers |

FIXTRACE runs no server and keeps no logs, analytics or user database.

## Testnet resets

Gno testnets have been replaced by new networks before. If `onyx-1` is reset or retired:

1. The passport data on that chain is gone with it. The realm does not export it anywhere else.
2. Before a known shutdown date, owners can export their history from the passport page
   (JSON download) and keep their evidence files. The digests in the export still match the files.
3. Maintainers redeploy with `scripts/deploy.sh` to the successor network and update the
   `VITE_*` values. Old records are **not** re-written on users' behalf, because re-signing
   someone else's history would fake authorship.

## Personal data

None is written on chain by design (see [threat-model.md](threat-model.md) T10). Text typed into a
summary or reason is public and permanent. The forms say so, and the summary limit is 280
characters. If someone writes personal data there anyway, it cannot be deleted from the chain. The
owner can add a correction, but the original stays.

## Repository

Samples are synthetic and labelled. No real customer data is committed. Playwright traces
(`apps/web/test-results`) are git-ignored, and CI keeps them for 7 days only when a run fails.
