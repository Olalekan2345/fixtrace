# FIXTRACE realm

Gno realm implementing equipment passports, technician-signed / owner-approved records, ownership transfer and write-time fraud flags.

| File | Purpose |
|---|---|
| `fixtrace/fixtrace.gno` | State, crossing functions (writes), JSON read API |
| `fixtrace/json.gno` | Dependency-free JSON encoding |
| `fixtrace/render.gno` | `Render()` Markdown for gnoweb (`/r/…/fixtrace` and `/r/…/fixtrace:FX-000001`) |
| `fixtrace/fixtrace_test.gno` | Lifecycle test (`gno test ./fixtrace`) |
| `fixtrace/gnomod.toml` | Local module path `gno.land/r/dev/fixtrace` (rewritten by `scripts/deploy.sh`) |

The syntax targets the current interrealm spec: crossing functions take `cur realm` as their first parameter, the caller is read with `cur.Previous().Address()`, and addresses use the built-in `address` type. The realm has no imports beyond the standard `strings`, `strconv` and `time`.

The business rules are mirrored in `packages/shared/src/ledger.ts` and unit-tested there (`pnpm test`). Keep the two in sync when changing either.

Example calls with gnokey:

```bash
gnokey maketx call -pkgpath gno.land/r/<ns>/fixtrace -func RegisterEquipment \
  -args vehicle -args Toyota -args Hilux -args 2021 -args VIN123 -args "2.8L Diesel" -args km -args 61200 \
  -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 mykey

gnokey query vm/qeval -remote https://rpc.onyx.testnets.gno.land:443 \
  -data 'gno.land/r/<ns>/fixtrace.GetEquipment("FX-000001")'
```
