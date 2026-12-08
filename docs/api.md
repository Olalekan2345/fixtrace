# Realm API (`gno.land/r/<ns>/fixtrace`)

Source: [realms/fixtrace/fixtrace.gno](../realms/fixtrace/fixtrace.gno) (writes) and
[read.gno](../realms/fixtrace/read.gno) (reads). Every failure panics with a message that starts
with `fixtrace: `. The web app shows that text as "The realm rejected the transaction: …".

## Writes (crossing; caller must be a user account)

MsgCall arguments are strings, so lists such as `codes` are comma-separated.

| Function | Arguments | Returns |
|---|---|---|
| `RegisterAsset` | `id, category, make, model, year int, meterUnit, meter int64, identifierCommitment` | asset ID |
| `GrantTechnician` | `assetId, technician` | |
| `RevokeTechnician` | `assetId, technician, reason` | |
| `SubmitService` | `assetId, eventId, serviceType, meter int64, occurredAt int64 (unix s), summary, evidenceHash` | event ID |
| `SubmitDiagnostic` | `assetId, eventId, meter int64, codes, evidenceHash, sourceType` | event ID |
| `ReviewService` | `assetId, eventId, decision, reason` | review event ID |
| `SubmitCorrection` | `assetId, eventId, correctionType, targetEventId, meter int64, summary, evidenceHash` | event ID |
| `ProposeTransfer` | `assetId, recipient` | |
| `CancelTransfer` | `assetId` | |
| `AcceptTransfer` | `assetId` | |

Enumerations:
- `category`: `vehicle`, `generator`
- `meterUnit`: `km`, `hours`
- `serviceType`: `scheduled_maintenance`, `oil_change`, `inspection`, `repair`, `brakes`, `tyres`,
  `battery`, `filters`, `cooling`, `electrical`, `load_test`, `other`
- `sourceType`: `manual`, `import`, `simulated`. `import` and `simulated` require `evidenceHash`.
- `decision`: `confirmed`, `disputed`. `disputed` requires `reason`.
- `correctionType`: `supersede`, `meter_replacement`

Formats: asset ID `FX-[0-9A-HJKMNP-TV-Z]{10}`; event ID `EV-` + 12 of the same alphabet; digest
is 64 lowercase hex characters or empty; codes are OBD-II `[PCBU][0-3][0-9A-F]{3}` or J1939
`SPN<1–6 digits>-FMI<0–31>`.

Write-time flags on the stored event: `METER_DECREASE`, `FUTURE_DATE` (more than 1 h after block
time), `BEFORE_MODEL_YEAR` (before 1 January of year − 1) and `DUPLICATE_EVIDENCE`.

Every event appended to a passport (including system events such as grants and transfers) emits
`FixtraceEvent` with `assetId`, `eventId` and `type`.

## Reads (JSON strings; query with `vm/qeval`)

| Function | Result |
|---|---|
| `GetAsset(id)` | asset object or `null` |
| `ListAssets(offset, limit)` | `{total, offset, items}` newest first |
| `ListAssetsByOwner(addr, offset, limit)` | same shape |
| `ListAssetsByTechnician(addr, offset, limit)` | assets with an active grant |
| `ListIncomingTransfers(addr, offset, limit)` | assets with a pending transfer to `addr` |
| `ListEvents(assetId, offset, limit)` | `{total, offset, items}` in chain order |
| `GetEvent(eventId)` | event or `null` |
| `GetPermissions(assetId)` | `{assetId, owner, grants[]}` with revocation reasons |
| `GetTransfer(assetId)` | pending transfer or `null` |
| `VerifyRecord(assetId, eventId, evidenceHash)` | `{found, evidenceRecorded, evidenceMatches, reviewState, flags}` |
| `Stats()` | `{assets, events}`, the real stored counts |
| `Render(path)` | Markdown: `""` home, `"<assetId>"` passport (last 20 events, user text escaped) |

`limit` is clamped to 1–50.

### Query from the command line

```bash
DATA=$(printf 'gno.land/r/<ns>/fixtrace.Stats()' | base64 -w0)
curl -s https://rpc.onyx.testnets.gno.land:443 -H 'content-type: application/json' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"abci_query\",\"params\":{\"path\":\"vm/qeval\",\"data\":\"$DATA\"}}"
```

`result.response.ResponseBase.Data` is base64 of `("<json>" string)`. `scripts/smoke.sh` does
this for four reads.

### Call from the command line

```bash
gnokey maketx call -pkgpath gno.land/r/<ns>/fixtrace -func GrantTechnician \
  -args FX-XXXXXXXXXX -args g1... \
  -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 mykey
```
