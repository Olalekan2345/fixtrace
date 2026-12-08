#!/usr/bin/env bash
# Run the Gno unit tests and linter for packages/proof and realms/fixtrace.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
command -v gno >/dev/null 2>&1 || { echo "gno not found (see docs/setup.md)" >&2; exit 1; }
# Workspace-local copies of example deps (works around gno's Windows path bug; harmless elsewhere).
bash scripts/gno-deps.sh >/dev/null
gno test -v ./packages/proof/ ./realms/fixtrace/
gno lint ./packages/proof/ ./realms/fixtrace/
