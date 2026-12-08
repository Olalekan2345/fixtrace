# Progress log

Evidence-only log. Each entry records what was done and how it was verified.
Nothing here claims a deployment or test passed without the command output.

## 2026-12-08

### Toolchain (local, no cost)
- Go 1.27.4 installed to `~/sdk/go` from go.dev (SHA-256 checked against the published checksum).
- gno cloned at tag `v1.8.1` (commit `296f29a`, the commit onyx-1 runs as v1.8.1-rc.1).
- `go install ./gnovm/cmd/gno ./gno.land/cmd/gnokey` and `contribs/gnodev` built into `~/go/bin`.
- Windows note: `gno test` fails to download example dependencies on Windows (it builds
  `gno.land\p\nt\avl\v0` with backslashes). Workaround: `scripts/gno-deps.sh` copies the
  needed example packages into `.gnodeps/` (git-ignored) inside the `gnowork.toml` workspace.

### Realm and proof package
- `packages/proof` (`gno.land/p/dev/fxproof`): ID, digest, OBD-II/J1939 code validation,
  bounded text cleaning, JSON string encoding, Markdown escaping.
  `gno test ./packages/proof/` → `ok` (7 tests).
- `realms/fixtrace` (`gno.land/r/dev/fixtrace`): register, grant/revoke technician,
  service, diagnostic, append-only reviews, corrections (meter replacement, supersede),
  propose/cancel/accept transfer (accept revokes every technician grant), JSON reads,
  bounded pagination, escaped Render.
  `gno test -v ./realms/fixtrace/` → 15 tests PASS, including cross-realm call rejection,
  replay (duplicate event id) rejection, unauthorised writes rejected without state change,
  transfer permission reset, write-time flags and Render escaping.
- `gno lint ./realms/fixtrace/ ./packages/proof/` → no findings.
- Removed the prototype realm (`apps/contracts`) and `scripts/seed-data.sh` (it generated
  activity that was not real).
