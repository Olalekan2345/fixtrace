#!/usr/bin/env bash
# Copy the example packages FIXTRACE imports from a local gno checkout into
# .gnodeps/ (git-ignored) so `gno test` resolves them inside the workspace
# without downloading. Needed on Windows, where gno v1.8.1's module
# download builds package paths with backslashes and fails.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GNOSRC="${GNOROOT:-$HOME/sdk/gno}"
DEST="$ROOT/.gnodeps"
PKGS="gno.land/p/nt/avl/v0 gno.land/p/nt/ufmt/v0 gno.land/p/nt/testutils/v0 gno.land/p/nt/uassert/v0 gno.land/p/onbloc/diff/v0"
rm -rf "$DEST"
for p in $PKGS; do
  src="$GNOSRC/examples/$p"
  [ -d "$src" ] || { echo "missing $src (set GNOROOT to a gno v1.8.1 checkout)" >&2; exit 1; }
  mkdir -p "$DEST/$p"
  # Package sources only: skip tests/filetests of third-party deps.
  find "$src" -maxdepth 1 -type f \( -name '*.gno' -o -name 'gnomod.toml' \) ! -name '*_test.gno' ! -name '*_filetest.gno' -exec cp {} "$DEST/$p/" \;
done
echo "copied: $PKGS"
