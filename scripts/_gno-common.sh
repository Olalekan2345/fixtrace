#!/usr/bin/env bash
# Shared settings for the FIXTRACE Gno.land scripts. Override via env vars.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GNO_CHAIN_ID="${GNO_CHAIN_ID:-onyx-1}"
GNO_REMOTE="${GNO_REMOTE:-https://rpc.onyx.testnets.gno.land:443}"
GNO_GAS_FEE="${GNO_GAS_FEE:-1000000ugnot}"
GNO_GAS_WANTED="${GNO_GAS_WANTED:-20000000}"
# Extra flags appended to every gnokey maketx (e.g. "-max-deposit 100000000ugnot")
GNOKEY_EXTRA_FLAGS="${GNOKEY_EXTRA_FLAGS:-}"

die() { echo "error: $*" >&2; exit 1; }

command -v gnokey >/dev/null 2>&1 || die "gnokey not found. Install the Gno toolchain: https://docs.gno.land/builders/getting-started/"
[ -n "${GNO_KEY:-}" ] || die "set GNO_KEY to the name of your gnokey key (see: gnokey list)"

# Address of the key, parsed from `gnokey list` ("0. name (local) - addr: g1... pub: ...").
GNO_ADDRESS="${GNO_ADDRESS:-$(gnokey list 2>/dev/null | grep -E "[0-9]+\. ${GNO_KEY} " | sed -n 's/.*addr: \(g1[0-9a-z]*\).*/\1/p' | head -1)}"
[ -n "$GNO_ADDRESS" ] || die "could not find the address of key '$GNO_KEY'; set GNO_ADDRESS"

FIXTRACE_PKG_PATH="${FIXTRACE_PKG_PATH:-gno.land/r/${GNO_NAMESPACE:-$GNO_ADDRESS}/fixtrace}"
case "$FIXTRACE_PKG_PATH" in
  */fixtrace) ;;
  *) die "FIXTRACE_PKG_PATH must end with /fixtrace (Render links depend on it)";;
esac

# Runs `gnokey maketx <subcommand> ...` non-interactively when GNO_PASSWORD is set.
gnotx() {
  local sub="$1"; shift
  # shellcheck disable=SC2086
  if [ -n "${GNO_PASSWORD:-}" ]; then
    printf '%s\n' "$GNO_PASSWORD" | gnokey maketx "$sub" "$@" \
      -gas-fee "$GNO_GAS_FEE" -gas-wanted "$GNO_GAS_WANTED" $GNOKEY_EXTRA_FLAGS \
      -broadcast -chainid "$GNO_CHAIN_ID" -remote "$GNO_REMOTE" -insecure-password-stdin=true "$GNO_KEY"
  else
    gnokey maketx "$sub" "$@" \
      -gas-fee "$GNO_GAS_FEE" -gas-wanted "$GNO_GAS_WANTED" $GNOKEY_EXTRA_FLAGS \
      -broadcast -chainid "$GNO_CHAIN_ID" -remote "$GNO_REMOTE" "$GNO_KEY"
  fi
}

# Calls a realm function: realm_call Func arg1 arg2 ...
realm_call() {
  local fn="$1"; shift
  local args=()
  for a in "$@"; do args+=(-args "$a"); done
  gnotx call -pkgpath "$FIXTRACE_PKG_PATH" -func "$fn" "${args[@]}"
}

# Evaluates a read-only expression and prints the raw result.
realm_query() {
  gnokey query vm/qeval -remote "$GNO_REMOTE" -data "${FIXTRACE_PKG_PATH}.$1"
}
