#!/usr/bin/env bash
# Read-only smoke test of a deployed FIXTRACE realm. Sends no transactions.
#
#   scripts/smoke.sh <realm pkgpath> [rpc url]
#
# Checks: Stats() answers with JSON, Render("") renders the home view,
# GetAsset of a well-formed unknown ID answers null, ListAssets pages.
set -euo pipefail
PKG="${1:?realm pkgpath, e.g. gno.land/r/g1.../fixtrace}"
RPC="${2:-https://rpc.onyx.testnets.gno.land:443}"
command -v curl >/dev/null || { echo "curl required" >&2; exit 1; }

qeval() {
  local data; data="$(printf '%s' "$PKG.$1" | base64 | tr -d '\n')"
  curl -sS -m 20 -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"abci_query\",\"params\":{\"path\":\"vm/qeval\",\"data\":\"$data\"}}" "$RPC" |
    python -c 'import json,sys,base64
r=json.load(sys.stdin)["result"]["response"]["ResponseBase"]
if r["Error"]: print("ERROR", r["Log"]); sys.exit(1)
print(base64.b64decode(r["Data"] or "").decode())'
}

fail=0
check() { # name expr expected-substring
  local out; out="$(qeval "$2")"
  if grep -qF -- "$3" <<<"$out"; then echo "ok   $1: ${out:0:120}"; else echo "FAIL $1: ${out:0:300}"; fail=1; fi
}
# Right after a deploy, a load-balanced RPC node may not have the new block yet: wait up to ~60 s.
for try in 1 2 3 4 5 6 7; do
  out="$(qeval 'Stats()')" || true
  grep -q "package not found" <<<"$out" || break
  [ "$try" = 7 ] || { echo "waiting for the RPC to see $PKG ($try/6)"; sleep 10; }
done
echo "realm $PKG @ $RPC"
check "Stats"       'Stats()'                  '\"assets\":'
check "Render home" 'Render("")'               'FIXTRACE'
check "GetAsset"    'GetAsset("FX-0000000000")' '"null" string'
check "ListAssets"  'ListAssets(0, 5)'         '\"items\":'
exit $fail
