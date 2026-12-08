#!/usr/bin/env bash
# Run a local Gno.land dev chain (gnodev) with FIXTRACE loaded.
#   RPC http://127.0.0.1:26657 · gnoweb http://127.0.0.1:8888/r/dev/fixtrace · chain id "dev"
# Packages are staged into .gnobuild/dev so gnodev does not scan node_modules.
# Then run the web app with apps/web/.env.development.local (see .env.example).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
command -v gnodev >/dev/null 2>&1 || { echo "gnodev not found (see docs/setup.md)" >&2; exit 1; }
STAGE="$ROOT/.gnobuild/dev"
bash "$ROOT/scripts/stage-gno.sh" "$STAGE" gno.land/p/dev/fxproof gno.land/r/dev/fixtrace
cd "$STAGE"
exec gnodev local -no-watch -paths gno.land/p/dev/fxproof,gno.land/r/dev/fixtrace "$@" ./proof ./fixtrace
