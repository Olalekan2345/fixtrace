# Release report

Status on 2026-12-09: **published.** Repository public, CI green, realm deployed on onyx-1 and the
web app live on Vercel. Each step was approved by the project owner. A demo walkthrough is
recorded on onyx-1 and the demo video is made; uploading it and an Adena walkthrough remain (see the end).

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

## Public repository and CI (2026-12-09)
- <https://github.com/Olalekan2345/fixtrace>, public. Contributors API lists one contributor: `Olalekan2345`.
- First CI run `48275149052` on `main`: **success**. Web job ran audit, typecheck, lint, unit tests,
  build and Playwright (12 passed in 47.5 s). The gateway and Gno jobs (realm and proof tests plus lint) passed.

## onyx-1 deployment (2026-12-09)
Deployer `g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32` (a dedicated testnet key), funded from the Onyx faucet with 300 GNOT.

| Package | Height | Gas used | Tx hash | Explorer |
|---|---|---|---|---|
| `gno.land/p/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fxproof` | 1,732,400 | 11,410,351 | `3Nw5j6inFqjqwrqe5pjqJxGJqQa+Uq52BStXiYLuaaE=` | [GnoScan](https://gnoscan.io/transactions/details?txhash=3Nw5j6inFqjqwrqe5pjqJxGJqQa%2BUq52BStXiYLuaaE%3D&chainId=onyx-1) |
| `gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace` | 1,732,402 | 45,211,638 | `okhzgFzizID8a9YSslcZ8YwctVl3XBiM2qucqAjjpAc=` | [GnoScan](https://gnoscan.io/transactions/details?txhash=okhzgFzizID8a9YSslcZ8YwctVl3XBiM2qucqAjjpAc%3D&chainId=onyx-1) |

- RPC `tx` lookup of the realm hash: height 1732402, `msg:0,success:true`.
- Both GnoScan pages opened in Chrome and show Status Success, the right block and package path,
  and type `/vm.m_addpkg`.
- Cost: balance 300 → 289.5524 GNOT, so 10.4476 GNOT = 2 GNOT fees + 8.4476 GNOT storage deposit.
- `scripts/smoke.sh gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace` → Stats, Render home, GetAsset(null), ListAssets all **ok**.
  The first run, seconds after the deploy, got "package not found" from a lagging RPC node. A rerun
  passed, and the script now waits up to 60 s for the package to appear.
- gnoweb: <https://onyx.testnets.gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace> returns HTTP 200 and renders
  "FIXTRACE equipment passports".

## Web app on Vercel (2026-12-09)
- Production: <https://fixtrace-gamma.vercel.app> (project `olalekan2345s-projects/fixtrace`, connected to GitHub).
- The bundle contains realm path `gno.land/r/g18xq3xhtn8l2x2sx0eerlaptkk8yy4vhfhq8r32/fixtrace`, `onyx-1` and the Onyx RPC.
- In Chrome: the landing page reads "Read from onyx-1 just now: 0 passports, 0 recorded events.",
  there is no sample banner, and `/verify/FX-0000000000` says the ID is not registered on this chain.

## Demo walkthrough on onyx-1 (2026-12-09, recorded for the demo video)
Signed by two demo keys made for the recording (owner `g13zmptd3s97a0j6wt5a2jtdmfzfmv38rentmd30`, technician
`g1e739ru84tvxtgky0yewuzfp4myp0equfxmaaey`), funded with 6 and 2 GNOT from the deploy key at the owner's
request. The recording harness replaces Adena with a shim that signs with `gnokey`, and the video says so
on screen. Asset `FX-03K13M44RT`:

| Call | Signer | Height | Gas used | Tx hash |
|---|---|---|---|---|
| RegisterAsset | owner | 1,734,074 | 9,656,169 | `lRRK/lfS9ANAs2qvZBLbtL74g3F4fFS4EVQYte398r4=` |
| GrantTechnician | owner | 1,734,084 | 8,603,372 | `QP6W20GORpwDlbNGlZQlMciNN29wkM0SHWzYkintfu8=` |
| SubmitService | technician | 1,734,095 | 11,249,216 | `HR5ZTXYcfIu6Y0tAv7zhkhpT/qzpJYVJ1bvQ7u41HJ0=` |
| ReviewService (confirm) | owner | 1,734,116 | 9,991,030 | `OmUQFBagsAfGJhO42ADTBmVEKjehug/goUKsaGPANWI=` |
| SubmitDiagnostic (simulated report) | owner | 1,734,127 | 12,997,724 | `vP6TkXaZ/v171YKo9qsivJpZMgBhTsgZsDjTVPIntkk=` |

Read back from the realm: registered, technician_granted, service (technician-authored, owner confirmed),
review, and diagnostic (owner-authored, simulated, codes P0171 and P0420). GnoScan shows the register tx
with a 0.1 GNOT fee and a 1.4551 GNOT storage deposit. The owner's four transactions cost 4.4866 GNOT.
`/verify/FX-03K13M44RT` on the live site matched the report file against its on-chain SHA-256.

## Remaining
| Step | Evidence to record here |
|---|---|
| Walkthrough with the Adena extension itself on onyx-1 | asset ID, tx hashes, Confirmed states |
| Demo video upload | link (video recorded: 1:59.9, 1080p) |
