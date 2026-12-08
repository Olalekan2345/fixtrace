# Setup guide

## 1. Local demo (no blockchain needed)

```bash
pnpm install
pnpm dev
```

Open <http://localhost:5173>. Try this walkthrough:

1. **Acting as: Northwind Logistics (owner)**. The Dashboard shows six assets.
2. Open **FX-000142 Toyota Hilux**. Approve the pending *Wheel alignment* record from AutoCare Workshop.
3. Open **FX-000143 Isuzu NPR**. The fraud panel shows an odometer rollback from QuickFix Garage, an unauthorized workshop. Reject it on the Maintenance page.
4. **Diagnostics** → `P0401` → *Save to equipment passport*.
5. **Data Gateway** → scenario *EGR fault* → Start → *Log snapshot on-chain*.
6. Switch **Acting as → AutoCare Workshop** and submit a record for `FX-000144`. Switch back to the owner to approve it.
7. **Transfers** → transfer an asset to Bright Motors, then switch to Bright Motors and open it.
8. Open the QR link (`/verify/FX-000142`) in a new tab. That is the buyer view.

**Settings → Reset demo data** restores the sample fleet.

## 2. Gno.land testnet

Network (from <https://docs.gno.land/resources/gnoland-networks/>):

| | |
|---|---|
| Chain ID | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| Faucet | <https://faucet.gno.land> |

Steps:

```bash
# Install gno + gnokey: https://docs.gno.land/builders/getting-started/
gnokey add mykey                       # or: gnokey add mykey --recover
# fund the address at https://faucet.gno.land (network onyx-1)
GNO_KEY=mykey pnpm deploy:contracts    # publishes gno.land/r/<address>/fixtrace
GNO_KEY=mykey pnpm seed                # optional sample data
pnpm dev
```

Environment variables for the scripts:

| Var | Default | Notes |
|---|---|---|
| `GNO_KEY` | (required) | gnokey key name |
| `GNO_CHAIN_ID` | `onyx-1` | |
| `GNO_REMOTE` | `https://rpc.onyx.testnets.gno.land:443` | |
| `GNO_NAMESPACE` | your g1 address | Use your registered username if you have one |
| `FIXTRACE_PKG_PATH` | `gno.land/r/$GNO_NAMESPACE/fixtrace` | Must end with `/fixtrace` |
| `GNO_PASSWORD` | (prompt) | Set it to run without prompts |
| `GNOKEY_EXTRA_FLAGS` | | Appended to every `gnokey maketx` (e.g. storage deposit flags if your gnokey version requires them) |
| `TECH_KEY` | | Seed: a second key that signs as an authorized technician |

In the browser, install **Adena**, import or create the account, and click **Connect Adena**. FIXTRACE asks Adena to switch to (or add) the configured network. Every write opens an Adena confirmation.

Without a deployed realm you can still point at someone else's realm: **Settings → Gno.land → Realm package path**.

## 3. Local chain with gnodev

```bash
./scripts/gnodev.sh          # realm at gno.land/r/dev/fixtrace, gnoweb :8888, RPC :26657
```

```bash
VITE_FIXTRACE_MODE=gno VITE_GNO_CHAIN_ID=dev VITE_GNO_RPC_URL=http://127.0.0.1:26657 \
VITE_GNO_PKG_PATH=gno.land/r/dev/fixtrace VITE_GNO_WEB_URL=http://127.0.0.1:8888 pnpm dev
```

In Adena, add a custom network with chain ID `dev` and RPC `http://127.0.0.1:26657`, then import a gnodev pre-funded account (see the gnodev docs).

Run the realm's tests with `gno test ./apps/contracts/fixtrace`.

## 4. Ollama

```bash
ollama serve
ollama pull llama3.2      # or any model; set it in Settings / VITE_OLLAMA_MODEL
```

Ollama allows `localhost` origins by default. If you serve the web app from another origin, set `OLLAMA_ORIGINS` (for example `OLLAMA_ORIGINS=https://your-app.vercel.app`). Note that a hosted site can only reach an Ollama on the visitor's own machine.

## 5. Data gateway

```bash
pnpm gateway                                   # simulator on http://localhost:8787
GATEWAY_MODE=elm327 ELM327_HOST=192.168.0.10 pnpm gateway   # real vehicle (WiFi ELM327)
```

| Var | Default |
|---|---|
| `GATEWAY_PORT` | `8787` |
| `GATEWAY_MODE` | `sim` (`elm327` for hardware) |
| `ELM327_HOST` / `ELM327_PORT` | `192.168.0.10` / `35000` |
| `ELM327_UNIT` | `km` (`hours` for equipment) |

For Bluetooth/USB adapters, expose the serial port over TCP, e.g. `socat TCP-LISTEN:35000,fork /dev/rfcomm0,raw`.

## 6. Vercel

1. Import the repository. `vercel.json` sets the install/build commands and the SPA rewrites.
2. Add the environment variables `VITE_FIXTRACE_MODE=gno`, `VITE_GNO_CHAIN_ID`, `VITE_GNO_RPC_URL`, `VITE_GNO_PKG_PATH`, and optionally `VITE_GNO_WEB_URL` and `VITE_PUBLIC_URL` (the base URL printed in QR codes).
3. Deploy. QR codes now verify from any phone against the on-chain realm.
