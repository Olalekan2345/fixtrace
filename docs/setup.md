# Setup

Every command here has been run while building FIXTRACE; results are in
[progress-log.md](progress-log.md). Nothing here costs money: the testnet uses free faucet
tokens, and the hosting suggested is Vercel's free tier.

## 1. Toolchain

| Tool | Version used | Needed for |
|---|---|---|
| Node.js | 22 (`.nvmrc`) | web app, shared package, Playwright |
| pnpm | 9.15.4 (`packageManager`) | workspace install |
| Python | 3.12 | gateway (standard library only) |
| Go | 1.25.9+ (gno's `go.mod`) | building gno |
| gno, gnokey, gnodev | v1.8.1 (commit `296f29a`, what `onyx-1` runs) | realm tests, local chain, deploy |
| Google Chrome | installed browser | Playwright (`channel: "chrome"`, no browser download) |

Build gno from source:

```bash
git clone --depth 1 --branch v1.8.1 https://github.com/gnolang/gno ~/sdk/gno
cd ~/sdk/gno
go install ./gnovm/cmd/gno ./gno.land/cmd/gnokey
(cd contribs/gnodev && go install .)
export PATH="$HOME/go/bin:$PATH"
```

`scripts/gno-deps.sh` reads example packages from `$GNOROOT`, which defaults to `~/sdk/gno`.
On Windows, gno v1.8.1 builds dependency paths with backslashes when downloading. The script
avoids that by copying the dependencies into the git-ignored `.gnodeps/` folder.

## 2. Install and test

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm test:gateway
pnpm test:gno
pnpm test:e2e            # Playwright, mock project
```

See [testing.md](testing.md) for the Playwright project that runs against gnodev.

## 3. Local chain (gnodev)

```bash
pnpm gnodev              # stages into .gnobuild/dev, chain id "dev"
#   RPC     http://127.0.0.1:26657
#   gnoweb  http://127.0.0.1:8888/r/dev/fixtrace
```

Put the gnodev block from [`.env.example`](../.env.example) into `apps/web/.env.development.local`
and run `pnpm dev`.

To sign from a browser, add a custom network to Adena (chain id `dev`, RPC
`http://127.0.0.1:26657`). Then import an account that gnodev funds. gnodev's default
account comes from a **public test mnemonic**, so use it only on a local chain.

## 4. Testnet (Onyx) deployment

This publishes code under your address. Run it only when you mean to publish.

1. Create or recover a key: `gnokey add mykey` (the mnemonic stays on your machine).
2. Fund its address from the faucet at <https://faucet.gno.land> (network `onyx-1`).
3. Dry run (simulates the proof package and prints gas, storage and the node's gas price):
   ```bash
   DRY_RUN=1 GNO_KEY=mykey scripts/deploy.sh
   ```
4. Deploy:
   ```bash
   GNO_KEY=mykey scripts/deploy.sh
   ```
   This publishes `gno.land/p/<addr>/fxproof`, then `gno.land/r/<addr>/fixtrace`. On onyx-1 the
   two packages used 11.4M and 45.2M gas, and the whole deploy cost 10.45 GNOT: 2 GNOT in fees
   plus 8.45 GNOT of storage deposit for 16 KB and 68 KB (see the release report).
   The defaults are `-gas-wanted 200000000`, `-gas-fee 1000000ugnot` and
   `-max-deposit 100000000ugnot`. Override them with `GNO_GAS_WANTED`, `GNO_GAS_FEE` and
   `GNO_MAX_DEPOSIT`.
5. Smoke test (read-only):
   ```bash
   scripts/smoke.sh gno.land/r/<addr>/fixtrace https://rpc.onyx.testnets.gno.land:443
   ```

The script never reads your mnemonic. With `GNO_PASSWORD` unset, gnokey asks for the password.

## 5. Web app hosting (Vercel free tier)

`vercel.json` builds `@fixtrace/web` with pnpm, serves `apps/web/dist` and rewrites all routes
to the SPA. In the Vercel project, set the Onyx `VITE_*` values from `.env.example` with the
deployed realm path. A rebuild is needed whenever they change, because Vite compiles them into
the bundle.

## 6. Ollama (optional)

```bash
ollama serve
ollama pull <model>
```

In the app, go to **Settings → Plain-language paraphrase (optional)**. Enable it, keep the URL at
`http://localhost:11434` and pick a model. Your browser calls Ollama directly. Ollama must allow
the app's origin in `OLLAMA_ORIGINS`, for example `OLLAMA_ORIGINS=http://localhost:5173`. It is
off by default, and nothing is sent until you enable it.

## 7. Gateway

```bash
python gateway/fixtrace_gateway.py simulate --profile vehicle --asset-id MY-CAR --meter 84210 --seed 4 --out report.json
python gateway/fixtrace_gateway.py validate report.json
python gateway/fixtrace_gateway.py elm327 capture.txt --asset-id MY-CAR --meter 84210 --meter-unit km --frame can --out report.json
```

Simulated reports always carry `"simulated": true`, and the app records them as `simulated`.
`elm327` decodes a **saved** mode 03 capture. It never opens an adapter or sends CAN frames.
