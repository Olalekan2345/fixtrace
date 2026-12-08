# Release report

Status on 2026-12-08: **built and verified locally; not published.** Nothing has been pushed to
GitHub, deployed to onyx-1 or hosted on Vercel yet. Each of those needs the project owner's
explicit approval and is recorded below only once it has happened.

## Verified locally (Windows 11, Node 22, Python 3.12.10, Go 1.27.4, gno v1.8.1 `296f29a`)

| Check | Result |
|---|---|
| `scripts/gno-test.sh` (gno test + gno lint) | 22 tests passed (15 realm, 7 proof), exit 0 |
| `pnpm test` (vitest) | 53 passed |
| `python -m unittest discover -s gateway` | 15 passed |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | exit 0 / 0 problems / built (JS 461 kB, gzip 145 kB) |
| `pnpm audit --prod` | No known vulnerabilities found |
| Playwright `--project=mock` | 12 passed |
| Playwright `--project=gnodev` (real signed txs on a local chain) | 2 passed |
| `scripts/deploy.sh` on gnodev, namespaced paths | proof OK at height 27 (tx `in/qfPWasx0k15hDwzE8R06pWPR/ICwYDOaJIpH5Sck=`), realm OK at height 29 (tx `kTYIp1/d74vTDcdkT9ODGz9sn4YsqUxU+qelM2mO40M=`) |
| `scripts/smoke.sh` on that deployment | 4/4 ok |

Details and earlier evidence: [progress-log.md](progress-log.md).

## Onyx testnet (read-only checks only so far)
- `onyx-1` RPC reachable, CORS open for `vm/qeval`, address namespaces enabled.
- No FIXTRACE transaction has been sent to onyx-1.

## Pending, with owner approval
| Step | Evidence to record here |
|---|---|
| Public repository | URL, first CI run link and result |
| onyx-1 deploy | both tx hashes, heights, gas, storage; realm path |
| Smoke on onyx-1 | `scripts/smoke.sh` output |
| Vercel deploy | URL, build log line |
| Live app walkthrough with Adena | asset ID, tx hashes, screenshots of Confirmed states |
| Explorer and gnoweb links | URLs that were opened and checked |
