/**
 * Deterministic in-memory ledger implementing exactly the same rules as the
 * Gno realm (apps/contracts/fixtrace/fixtrace.gno). The web app's demo mode
 * persists this state in localStorage so every flow works without a wallet
 * or a deployed realm, and tests use it to pin the business rules.
 *
 * Error messages match the realm's panic messages.
 */
import { ONCHAIN_FLAGS } from "./types";
import type {
  AddRecordInput,
  Address,
  Equipment,
  LogTelemetryInput,
  RegisterEquipmentInput,
  ServiceRecord,
  Technician,
} from "./types";
import {
  LIMITS,
  ValidationError,
  isValidAddress,
  parseDtcList,
  validateDtcs,
  validateOdometer,
  validateRecordInput,
  validateRegisterInput,
} from "./validation";

export interface LedgerState {
  version: 1;
  equipmentSeq: number;
  recordSeq: number;
  equipment: Record<string, Equipment>;
  /** Equipment IDs in registration order. */
  equipmentOrder: string[];
  records: Record<string, ServiceRecord>;
  /** equipmentId -> record IDs in creation order. */
  recordsByEquipment: Record<string, string[]>;
  /** `${owner}/${tech}` -> technician */
  technicians: Record<string, Technician>;
}

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LedgerError";
  }
}

export function createLedger(): LedgerState {
  return {
    version: 1,
    equipmentSeq: 0,
    recordSeq: 0,
    equipment: {},
    equipmentOrder: [],
    records: {},
    recordsByEquipment: {},
    technicians: {},
  };
}

export function formatEquipmentId(seq: number): string {
  return `FX-${String(seq).padStart(6, "0")}`;
}

export function formatRecordId(seq: number): string {
  return `R-${String(seq).padStart(6, "0")}`;
}

function fail(message: string): never {
  throw new LedgerError(`fixtrace: ${message}`);
}

function guard(fn: () => void) {
  try {
    fn();
  } catch (e) {
    if (e instanceof ValidationError) fail(e.message);
    throw e;
  }
}

function mustEquipment(s: LedgerState, id: string): Equipment {
  const eq = s.equipment[id];
  if (!eq) fail("equipment not found");
  return eq;
}

function mustRecord(s: LedgerState, id: string): ServiceRecord {
  const r = s.records[id];
  if (!r) fail("record not found");
  return r;
}

export function isAuthorizedTechnician(s: LedgerState, owner: Address, tech: Address): boolean {
  const t = s.technicians[`${owner}/${tech}`];
  return !!t && t.active;
}

function pushRecord(s: LedgerState, rec: Omit<ServiceRecord, "id">): ServiceRecord {
  s.recordSeq += 1;
  const record: ServiceRecord = { ...rec, id: formatRecordId(s.recordSeq) };
  s.records[record.id] = record;
  (s.recordsByEquipment[record.equipmentId] ??= []).push(record.id);
  s.equipment[record.equipmentId].recordCount += 1;
  return record;
}

const blankRecord = () => ({
  description: "",
  dtcs: [] as string[],
  technicianAuthorized: true,
  approvedBy: "",
  approvedAt: 0,
  flags: [] as string[],
  note: "",
});

// ---------------------------------------------------------------- mutations

export function registerEquipment(
  s: LedgerState,
  caller: Address,
  input: RegisterEquipmentInput,
  now: number,
): string {
  guard(() => validateRegisterInput(input));
  s.equipmentSeq += 1;
  const id = formatEquipmentId(s.equipmentSeq);
  s.equipment[id] = {
    id,
    type: input.type,
    make: input.make.trim(),
    model: input.model.trim(),
    year: input.year,
    serial: input.serial.trim(),
    specs: input.specs.trim(),
    usageUnit: input.usageUnit,
    owner: caller,
    registeredAt: now,
    odometer: input.odometer,
    ownerHistory: [{ owner: caller, since: now }],
    recordCount: 0,
  };
  s.equipmentOrder.push(id);
  pushRecord(s, {
    ...blankRecord(),
    equipmentId: id,
    kind: "registration",
    title: "Digital passport registered",
    description: `${input.year} ${input.make.trim()} ${input.model.trim()} registered on FIXTRACE`,
    odometer: input.odometer,
    author: caller,
    authorRole: "owner",
    status: "approved",
    approvedBy: caller,
    createdAt: now,
    approvedAt: now,
  });
  return id;
}

/**
 * Anyone may submit a record. The owner's own records are approved
 * immediately (marked owner-reported); everyone else's wait for owner approval
 * and are flagged if the author is not an authorized technician.
 */
export function addRecord(s: LedgerState, caller: Address, input: AddRecordInput, now: number): string {
  const dtcs = parseDtcList(input.dtcs);
  guard(() => validateRecordInput({ ...input, dtcs }));
  const eq = mustEquipment(s, input.equipmentId);
  const isOwner = eq.owner === caller;
  const authorized = isOwner || isAuthorizedTechnician(s, eq.owner, caller);
  const flags: string[] = [];
  if (input.odometer > 0 && input.odometer < eq.odometer) flags.push(ONCHAIN_FLAGS.ODOMETER_ROLLBACK);
  if (!authorized) flags.push(ONCHAIN_FLAGS.UNAUTHORIZED_TECHNICIAN);

  const rec = pushRecord(s, {
    ...blankRecord(),
    equipmentId: eq.id,
    kind: input.kind,
    title: input.title.trim(),
    description: input.description.trim(),
    odometer: input.odometer,
    dtcs,
    author: caller,
    authorRole: isOwner ? "owner" : "technician",
    technicianAuthorized: authorized,
    status: isOwner ? "approved" : "pending",
    approvedBy: isOwner ? caller : "",
    approvedAt: isOwner ? now : 0,
    createdAt: now,
    flags,
  });
  if (isOwner && input.odometer > eq.odometer) eq.odometer = input.odometer;
  return rec.id;
}

export function approveRecord(s: LedgerState, caller: Address, recordId: string, now: number): void {
  const rec = mustRecord(s, recordId);
  const eq = mustEquipment(s, rec.equipmentId);
  if (eq.owner !== caller) fail("only the equipment owner can approve records");
  if (rec.status !== "pending") fail("record is not pending");
  rec.status = "approved";
  rec.approvedBy = caller;
  rec.approvedAt = now;
  if (rec.odometer > eq.odometer) eq.odometer = rec.odometer;
}

export function rejectRecord(
  s: LedgerState,
  caller: Address,
  recordId: string,
  reason: string,
  now: number,
): void {
  const rec = mustRecord(s, recordId);
  const eq = mustEquipment(s, rec.equipmentId);
  if (eq.owner !== caller) fail("only the equipment owner can reject records");
  if (rec.status !== "pending") fail("record is not pending");
  if (reason.trim().length > LIMITS.title) fail(`reason must be at most ${LIMITS.title} characters`);
  rec.status = "rejected";
  rec.approvedBy = caller;
  rec.approvedAt = now;
  rec.note = reason.trim();
}

export function transferOwnership(
  s: LedgerState,
  caller: Address,
  equipmentId: string,
  newOwner: Address,
  now: number,
): void {
  const eq = mustEquipment(s, equipmentId);
  const to = newOwner.trim();
  if (eq.owner !== caller) fail("only the current owner can transfer");
  if (!isValidAddress(to)) fail("invalid new owner address");
  if (to === caller) fail("new owner must be different from current owner");
  eq.owner = to;
  eq.ownerHistory.push({ owner: to, since: now });
  pushRecord(s, {
    ...blankRecord(),
    equipmentId: eq.id,
    kind: "transfer",
    title: "Ownership transferred",
    description: `Ownership transferred from ${caller} to ${to}`,
    odometer: eq.odometer,
    author: caller,
    authorRole: "owner",
    status: "approved",
    approvedBy: caller,
    createdAt: now,
    approvedAt: now,
  });
}

export function authorizeTechnician(
  s: LedgerState,
  caller: Address,
  tech: Address,
  name: string,
  now: number,
): void {
  const addr = tech.trim();
  if (!isValidAddress(addr)) fail("invalid technician address");
  if (addr === caller) fail("you cannot authorize yourself");
  const n = name.trim();
  if (!n) fail("technician name is required");
  if (n.length > LIMITS.shortText) fail(`technician name must be at most ${LIMITS.shortText} characters`);
  s.technicians[`${caller}/${addr}`] = { address: addr, name: n, owner: caller, authorizedAt: now, active: true };
}

export function revokeTechnician(s: LedgerState, caller: Address, tech: Address): void {
  const t = s.technicians[`${caller}/${tech.trim()}`];
  if (!t || !t.active) fail("technician not authorized");
  t.active = false;
}

/** Machine-to-blockchain gateway: owner (or authorized tech) logs a telemetry snapshot. */
export function logTelemetry(s: LedgerState, caller: Address, input: LogTelemetryInput, now: number): string {
  const eq = mustEquipment(s, input.equipmentId);
  if (eq.owner !== caller && !isAuthorizedTechnician(s, eq.owner, caller))
    fail("only the owner or an authorized technician can log telemetry");
  const dtcs = parseDtcList(input.dtcs);
  guard(() => {
    validateOdometer(input.odometer);
    validateDtcs(dtcs);
  });
  const summary = input.summary.trim();
  if (summary.length > LIMITS.description) fail(`summary must be at most ${LIMITS.description} characters`);
  const flags: string[] = [];
  if (input.odometer > 0 && input.odometer < eq.odometer) flags.push(ONCHAIN_FLAGS.ODOMETER_ROLLBACK);
  const rec = pushRecord(s, {
    ...blankRecord(),
    equipmentId: eq.id,
    kind: "telemetry",
    title: dtcs.length ? `Gateway snapshot · ${dtcs.length} fault code(s)` : "Gateway snapshot · no faults",
    description: summary,
    odometer: input.odometer,
    dtcs,
    author: caller,
    authorRole: "gateway",
    status: "approved",
    approvedBy: caller,
    approvedAt: now,
    createdAt: now,
    flags,
  });
  if (input.odometer > eq.odometer) eq.odometer = input.odometer;
  return rec.id;
}

// ------------------------------------------------------------------ queries

export function listEquipment(s: LedgerState, owner?: Address): Equipment[] {
  return s.equipmentOrder
    .map((id) => s.equipment[id])
    .filter((e) => !owner || e.owner === owner);
}

export function getRecords(s: LedgerState, equipmentId: string): ServiceRecord[] {
  return (s.recordsByEquipment[equipmentId] ?? []).map((id) => s.records[id]);
}

export function listRecordsByAuthor(s: LedgerState, author: Address): ServiceRecord[] {
  return Object.values(s.records).filter((r) => r.author === author);
}

export function listTechnicians(s: LedgerState, owner: Address): Technician[] {
  return Object.values(s.technicians).filter((t) => t.owner === owner);
}

/** Owners who have authorized `tech` (actively). */
export function listEmployers(s: LedgerState, tech: Address): Technician[] {
  return Object.values(s.technicians).filter((t) => t.address === tech && t.active);
}
