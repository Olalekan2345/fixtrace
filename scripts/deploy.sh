#!/usr/bin/env bash
# Deploy the FIXTRACE realm to Gno.land and point the web app at it.
#
#   GNO_KEY=mykey ./scripts/deploy.sh
#
# Optional env: GNO_CHAIN_ID (onyx-1), GNO_REMOTE, GNO_NAMESPACE (defaults to
# your g1 address), FIXTRACE_PKG_PATH, GNO_PASSWORD, GNO_GAS_FEE, GNO_GAS_WANTED,
# GNOKEY_EXTRA_FLAGS. Get test tokens at https://faucet.gno.land first.
source "$(dirname "${BASH_SOURCE[0]}")/_gno-common.sh"

SRC="$ROOT/apps/contracts/fixtrace"
BUILD="$ROOT/apps/contracts/.build/fixtrace"
rm -rf "$BUILD" && mkdir -p "$BUILD"
cp "$SRC"/*.gno "$BUILD"/
rm -f "$BUILD"/*_test.gno
cat > "$BUILD/gnomod.toml" <<TOML
module = "$FIXTRACE_PKG_PATH"
gno = "0.9"
TOML

echo "Deploying $FIXTRACE_PKG_PATH to $GNO_CHAIN_ID ($GNO_REMOTE) as $GNO_ADDRESS"
GNO_GAS_WANTED="${GNO_DEPLOY_GAS_WANTED:-50000000}" GNO_GAS_FEE="${GNO_DEPLOY_GAS_FEE:-10000000ugnot}" \
  gnotx addpkg -pkgdir "$BUILD" -pkgpath "$FIXTRACE_PKG_PATH"

echo "Verifying…"
realm_query 'Stats()' || die "realm deployed but query failed"

ENV_FILE="$ROOT/apps/web/.env.local"
{
  echo "VITE_FIXTRACE_MODE=gno"
  echo "VITE_GNO_CHAIN_ID=$GNO_CHAIN_ID"
  echo "VITE_GNO_RPC_URL=$GNO_REMOTE"
  echo "VITE_GNO_PKG_PATH=$FIXTRACE_PKG_PATH"
  [ -n "${GNO_WEB_URL:-}" ] && echo "VITE_GNO_WEB_URL=$GNO_WEB_URL"
} > "$ENV_FILE"

cat <<MSG

✅ FIXTRACE realm deployed: $FIXTRACE_PKG_PATH
   Web app configured in apps/web/.env.local. Restart "pnpm dev".
   For Vercel, set the same VITE_* variables in the project settings.
   Optional sample data: GNO_KEY=$GNO_KEY ./scripts/seed-data.sh
MSG
