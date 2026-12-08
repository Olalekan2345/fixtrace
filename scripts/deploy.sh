#!/usr/bin/env bash
# Deploy FIXTRACE (proof package + realm) under YOUR address namespace.
#
#   GNO_KEY=<gnokey key name> scripts/deploy.sh
#
# Publishes, in order:
#   gno.land/p/<your g1 address>/fxproof
#   gno.land/r/<your g1 address>/fixtrace
#
# Environment (defaults target the Onyx testnet):
#   GNO_KEY          required; key name in your gnokey keybase (gnokey list)
#   GNO_HOME         gnokey home dir (default: gnokey's own default)
#   GNO_CHAIN_ID     default onyx-1
#   GNO_REMOTE       default https://rpc.onyx.testnets.gno.land:443
#   GNO_GAS_FEE      default 1000000ugnot (dry run prints the node's current gas price)
#   GNO_GAS_WANTED   default 200000000
#   GNO_MAX_DEPOSIT  default 100000000ugnot (storage deposit cap per package)
#   GNO_PASSWORD     optional; if unset gnokey prompts for the password
#   DRY_RUN=1        simulate only (-simulate only), broadcast nothing
#
# This script never reads, prints or stores your mnemonic or private key.
# It signs with your own key on your own machine; publishing is your decision.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
die() { echo "error: $*" >&2; exit 1; }

command -v gnokey >/dev/null 2>&1 || die "gnokey not found (see docs/setup.md)"
GNO_KEY="${GNO_KEY:?set GNO_KEY to your gnokey key name (gnokey list)}"
GNO_CHAIN_ID="${GNO_CHAIN_ID:-onyx-1}"
GNO_REMOTE="${GNO_REMOTE:-https://rpc.onyx.testnets.gno.land:443}"
GNO_GAS_FEE="${GNO_GAS_FEE:-1000000ugnot}"
GNO_GAS_WANTED="${GNO_GAS_WANTED:-200000000}"
GNO_MAX_DEPOSIT="${GNO_MAX_DEPOSIT:-100000000ugnot}"
HOME_FLAG=(); [ -n "${GNO_HOME:-}" ] && HOME_FLAG=(-home "$GNO_HOME")

ADDR="$(gnokey list "${HOME_FLAG[@]}" | grep -E "^[0-9]+\. ${GNO_KEY} " | sed -n 's/.*addr: \(g1[0-9a-z]*\).*/\1/p' | head -1)"
[ -n "$ADDR" ] || die "no key named '$GNO_KEY' in the keybase"
PROOF="gno.land/p/$ADDR/fxproof"
REALM="gno.land/r/$ADDR/fixtrace"
STAGE="$ROOT/.gnobuild/deploy-$GNO_CHAIN_ID"

echo "chain:   $GNO_CHAIN_ID ($GNO_REMOTE)"
echo "signer:  $GNO_KEY ($ADDR)"
echo "proof:   $PROOF"
echo "realm:   $REALM"
[ "${DRY_RUN:-}" = 1 ] && echo "mode:    DRY RUN (simulate only)"

bash "$ROOT/scripts/stage-gno.sh" "$STAGE" "$PROOF" "$REALM"

addpkg() {
  local dir="$1" path="$2"
  local args=(maketx addpkg -pkgdir "$dir" -pkgpath "$path"
    -gas-fee "$GNO_GAS_FEE" -gas-wanted "$GNO_GAS_WANTED" -max-deposit "$GNO_MAX_DEPOSIT"
    -memo "FIXTRACE deploy" -broadcast -chainid "$GNO_CHAIN_ID" -remote "$GNO_REMOTE" "${HOME_FLAG[@]}")
  [ "${DRY_RUN:-}" = 1 ] && args+=(-simulate only)
  echo "--- addpkg $path"
  if [ -n "${GNO_PASSWORD:-}" ]; then
    printf '%s\n' "$GNO_PASSWORD" | gnokey "${args[@]}" -insecure-password-stdin "$GNO_KEY"
  else
    gnokey "${args[@]}" "$GNO_KEY"
  fi
}

addpkg "$STAGE/proof" "$PROOF"
if [ "${DRY_RUN:-}" = 1 ]; then
  echo "--- dry run: the realm imports $PROOF, so it can only be simulated once the proof package is on chain"
  exit 0
fi
addpkg "$STAGE/fixtrace" "$REALM"

WEB_RPC="$GNO_REMOTE"; case "$WEB_RPC" in tcp://*) WEB_RPC="http://${WEB_RPC#tcp://}";; esac
cat <<EOF

Deployed (verify with scripts/smoke.sh before announcing anything):
  VITE_GNO_CHAIN_ID=$GNO_CHAIN_ID
  VITE_GNO_RPC_URL=$WEB_RPC
  VITE_GNO_PKG_PATH=$REALM
EOF
