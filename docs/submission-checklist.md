# Submission checklist

Deadline: **18 December 2026, 01:00 UTC**. Target release: 16 December.

Tick an item only with evidence (a command output, URL or hash) recorded in
[release-report.md](release-report.md).

## Code and tests
- [x] Realm and proof package tests pass (`pnpm test:gno`)
- [x] Unit tests pass (`pnpm test`)
- [x] Gateway tests pass (`pnpm test:gateway`)
- [x] Typecheck, lint, build and audit pass
- [x] Playwright mock suite passes
- [x] Playwright against gnodev passes (real signed transactions)
- [x] CI green on GitHub

## Publishing (each needs the owner's explicit approval)
- [x] Public GitHub repository created and pushed
- [x] Testnet key funded from the faucet (free tokens)
- [x] `DRY_RUN=1 scripts/deploy.sh` on onyx-1 reviewed
- [x] `scripts/deploy.sh` on onyx-1: both package transactions OK, hashes recorded
- [x] `scripts/smoke.sh` on onyx-1 passes
- [x] Vercel (free tier) project with the Onyx `VITE_*` values; deployed URL loads
- [ ] Live smoke through the deployed app with Adena: register, grant, technician record, review, verify page
- [x] Explorer and gnoweb links opened and checked to work, then added to the README

## Content
- [x] README, setup, architecture, API, threat model, known limitations, retention plan, testing
- [x] Demo script and recording checklist
- [x] Demo video recorded (FIXTRACE-demo.mp4, 1:59.9)
- [ ] Demo video uploaded and linked in dorahacks.md and the README
- [x] DoraHacks text drafted ([dorahacks.md](dorahacks.md)); links to fill after deployment
- [x] Samples labelled as simulated or synthetic
- [x] Brand assets in `assets/`
- [x] Release report completed with the deployment evidence

## Final review
- [x] No secrets in the repo: `git grep -nE "mnemonic|PRIVATE KEY|password="` reviewed
- [ ] No placeholder links left in README or the DoraHacks text
- [ ] No claim in any text that is not backed by evidence
