#!/usr/bin/env bash
# Stage the FIXTRACE Gno packages for a chain, rewriting package paths.
#
#   scripts/stage-gno.sh <out-dir> <proof-pkgpath> <realm-pkgpath>
#
# Copies non-test sources of packages/proof and realms/fixtrace into
# <out-dir>/proof and <out-dir>/fixtrace, writes their gnomod.toml and points
# the realm's import at <proof-pkgpath>. The output folder also gets an empty
# gnowork.toml so gnodev treats it as a small, self-contained workspace.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:?out dir}"; PROOF_PATH="${2:?proof pkgpath}"; REALM_PATH="${3:?realm pkgpath}"
case "$PROOF_PATH" in gno.land/p/*/fxproof) ;; *) echo "proof path must look like gno.land/p/<ns>/fxproof" >&2; exit 1;; esac
case "$REALM_PATH" in gno.land/r/*/fixtrace) ;; *) echo "realm path must look like gno.land/r/<ns>/fixtrace" >&2; exit 1;; esac
rm -rf "$OUT"; mkdir -p "$OUT/proof" "$OUT/fixtrace"
: > "$OUT/gnowork.toml"
for f in "$ROOT"/packages/proof/*.gno; do case "$f" in *_test.gno) ;; *) cp "$f" "$OUT/proof/";; esac; done
for f in "$ROOT"/realms/fixtrace/*.gno; do case "$f" in *_test.gno) ;; *) cp "$f" "$OUT/fixtrace/";; esac; done
printf 'module = "%s"\ngno = "0.9"\n' "$PROOF_PATH" > "$OUT/proof/gnomod.toml"
printf 'module = "%s"\ngno = "0.9"\n' "$REALM_PATH" > "$OUT/fixtrace/gnomod.toml"
sed -i "s#\"gno.land/p/dev/fxproof\"#\"$PROOF_PATH\"#" "$OUT"/fixtrace/*.gno
grep -q "\"$PROOF_PATH\"" "$OUT/fixtrace/fixtrace.gno" || { echo "import rewrite failed" >&2; exit 1; }
echo "staged $PROOF_PATH and $REALM_PATH in $OUT"
