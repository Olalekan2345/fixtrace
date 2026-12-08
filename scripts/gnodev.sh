#!/usr/bin/env bash
# Run a local Gno.land node (gnodev) with the FIXTRACE realm hot-reloaded.
# gnoweb: http://127.0.0.1:8888/r/dev/fixtrace · RPC: http://127.0.0.1:26657 · chain id: dev
#
# Then start the web app against it:
#   VITE_FIXTRACE_MODE=gno VITE_GNO_CHAIN_ID=dev VITE_GNO_RPC_URL=http://127.0.0.1:26657 \
#   VITE_GNO_PKG_PATH=gno.land/r/dev/fixtrace VITE_GNO_WEB_URL=http://127.0.0.1:8888 pnpm dev
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
command -v gnodev >/dev/null 2>&1 || { echo "gnodev not found: https://docs.gno.land/builders/local-dev-with-gnodev/" >&2; exit 1; }
exec gnodev "$ROOT/apps/contracts/fixtrace" "$@"
