# FIXTRACE architecture

```
 ┌──────────────┐   ┌───────────────┐   ┌────────────────┐
 │  Web app     │   │  Adena wallet │   │  QR verify     │
 │ React + TS   │   │ sign & verify │   │ public, no     │
 │              │   │               │   │ wallet         │
 └──────┬───────┘   └───────┬───────┘   └───────┬────────┘
        └───────────┬───────┴───────────────────┘
          ┌─────────▼──────────────────────────────┐
          │ Application layer (apps/web/src/lib)   │
          │ FixTraceClient: GnoClient | DemoClient │
          └──┬──────────────────┬───────────────┬──┘
   ┌─────────▼──────┐  ┌────────▼────────┐  ┌───▼────────────┐
   │ AI diagnostic  │  │ Gno realm       │  │ Data gateway   │
   │ Ollama / rules │  │ equipment,      │  │ CAN / OBD-II   │
   │ (apps/ai)      │  │ records,        │  │ sim or ELM327  │
   │                │  │ ownership       │  │ (apps/gateway) │
   └────────────────┘  └────────┬────────┘  └────────────────┘
                       ┌────────▼────────┐
                       │ Gno.land        │
                       │ testnet onyx-1  │
                       └─────────────────┘
```

## Components

### Gno realm (`apps/contracts/fixtrace`)

State lives in package-level variables (maps + ordered slices), so it needs no external packages:

| Function | Kind | Who |
|---|---|---|
| `RegisterEquipment(type, make, model, year, serial, specs, usageUnit, odometer) string` | crossing | anyone, becomes owner |
| `AddRecord(equipmentID, kind, title, description, odometer, dtcs) string` | crossing | owner (auto-approved) or technician (pending) |
| `ApproveRecord(recordID)` / `RejectRecord(recordID, reason)` | crossing | owner |
| `TransferOwnership(equipmentID, newOwner)` | crossing | owner |
| `AuthorizeTechnician(tech, name)` / `RevokeTechnician(tech)` | crossing | any owner, for their own fleet |
| `LogTelemetry(equipmentID, odometer, dtcs, summary) string` | crossing | owner or authorized tech (gateway) |
| `GetEquipment`, `ListEquipment`, `GetRecords`, `ListRecordsByAuthor`, `ListTechnicians`, `ListEmployers`, `LatestEquipmentID`, `Stats` | read, JSON | anyone via `vm/qeval` |
| `Render(path)` | Markdown | gnoweb: overview and `:FX-000001` passport pages |

The caller is taken from `cur.Previous().Address()` inside crossing functions. Write-time fraud flags:

- `ODOMETER_ROLLBACK`: the reading is below the highest verified reading.
- `UNAUTHORIZED_TECHNICIAN`: the author is neither the owner nor one of the owner's active technicians.

Records are never deleted. Rejection is a status change with a note.

### Trust model

1. A technician submits a record → status `pending`, signed by the technician's address.
2. The owner reviews it → `approved` (co-signed; the verified odometer advances) or `rejected`.
3. The owner's own entries are `approved` immediately but labelled *owner-reported*.
4. Gateway snapshots are labelled *gateway-logged* and can only be written by the owner or authorized technicians.

### Shared ledger (`packages/shared`)

`ledger.ts` is a line-for-line TypeScript mirror of the realm's rules (same validation, IDs, flags and error messages). It powers:

- **Demo mode**: `DemoClient` persists the ledger in `localStorage`, seeded by `buildSeedLedger()`.
- **Tests**: business rules are unit-tested here, since the realm can't run in Node.

`fraud.ts` (cross-record analysis → trust score) and `health.ts` (open faults, service intervals, health score) run on records from either backend.

### Web app (`apps/web`)

- `lib/chain/gno.ts` handles reads through JSON-RPC `abci_query` → `vm/qeval` (`<pkgpath>.<Expr>`, with a fallback to the older newline format). Results like `("…" string)` are unquoted and parsed as JSON. Reads need no wallet, which is what makes QR verification public.
- `lib/chain/adena.ts` covers `AddEstablish`, `GetAccount`, `SwitchNetwork`/`AddNetwork`, and `DoContract` with a `/vm.m_call` message for every write.
- `lib/store.tsx` holds the mode, the client, the account (Adena or demo identity), and `useTx()` (toasts, explorer links, refresh).
- `pages/*`: Dashboard, Assets, Passport (timeline/diagnostics/details, health, fraud, QR), Maintenance (approvals), Diagnostics, Data Gateway, Transfers, Team, Settings and the public Verify page.

### AI diagnostics (`apps/ai`)

1. The rules engine interprets every code first: curated knowledge base → SAE J2012 structure decoding for unknown codes, plus cross-code patterns (e.g. misfire + lean ⇒ vacuum leak).
2. If enabled and reachable, Ollama (`/api/generate`, `format: "json"`, temperature 0.2) receives the codes, the equipment context and the rules-engine output as grounding.
3. The two results are merged. The model can enrich wording, causes and steps, but it can never lower a severity or mark a code safer than the knowledge base does.
4. Any error or timeout falls back to the rules result, with a visible reason.

### Data gateway (`apps/gateway`)

- `simulator.ts` is a deterministic drive-cycle (or stationary governed-engine) simulator with fault scenarios: EGR, misfire, overheating, lean and weak battery.
- `obd.ts` provides SAE J1979 decoders (PIDs 04/05/0C/0D/0F/10/11/2F/42/A6) and Mode 03 DTC parsing (legacy and CAN).
- `elm327.ts` is an ELM327 client over TCP (WiFi adapters, or serial bridged with socat).
- `server.ts` exposes HTTP + SSE: `/api/health`, `/api/snapshot`, `/api/stream`.

The browser can run the simulator directly. **Log snapshot on-chain** calls `LogTelemetry` with the rounded reading, the DTCs and a summary line.
