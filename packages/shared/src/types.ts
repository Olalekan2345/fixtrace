/**
 * Core FIXTRACE domain types.
 *
 * These mirror the JSON emitted by the Gno realm (apps/contracts/fixtrace) so the
 * web app can treat the on-chain realm and the local demo ledger identically.
 * All timestamps are unix milliseconds.
 */

export type Address = string;

export const EQUIPMENT_TYPES = [
  "vehicle",
  "truck",
  "generator",
  "heavy_equipment",
  "industrial",
  "other",
] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

export const USAGE_UNITS = ["km", "hours"] as const;
export type UsageUnit = (typeof USAGE_UNITS)[number];

export interface OwnershipEntry {
  owner: Address;
  since: number;
}

export interface Equipment {
  id: string;
  type: EquipmentType;
  make: string;
  model: string;
  year: number;
  /** VIN for vehicles, manufacturer serial for everything else. */
  serial: string;
  /** Free-form specs, e.g. "2.8L Diesel · Fleet vehicle". */
  specs: string;
  usageUnit: UsageUnit;
  owner: Address;
  registeredAt: number;
  /** Highest verified odometer / hour-meter reading. */
  odometer: number;
  ownerHistory: OwnershipEntry[];
  recordCount: number;
}

export const RECORD_KINDS = [
  "registration",
  "maintenance",
  "repair",
  "inspection",
  "diagnostic",
  "telemetry",
  "transfer",
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/** Kinds a user may submit directly through AddRecord. */
export const SUBMITTABLE_KINDS = ["maintenance", "repair", "inspection", "diagnostic"] as const;
export type SubmittableKind = (typeof SUBMITTABLE_KINDS)[number];

export type RecordStatus = "pending" | "approved" | "rejected";
export type AuthorRole = "owner" | "technician" | "gateway";

/** Flags the realm attaches at write time. */
export const ONCHAIN_FLAGS = {
  ODOMETER_ROLLBACK: "ODOMETER_ROLLBACK",
  UNAUTHORIZED_TECHNICIAN: "UNAUTHORIZED_TECHNICIAN",
} as const;

export interface ServiceRecord {
  id: string;
  equipmentId: string;
  kind: RecordKind;
  title: string;
  description: string;
  odometer: number;
  dtcs: string[];
  author: Address;
  authorRole: AuthorRole;
  technicianAuthorized: boolean;
  status: RecordStatus;
  approvedBy: Address;
  createdAt: number;
  approvedAt: number;
  flags: string[];
  /** Rejection reason or other reviewer note. */
  note: string;
  /** Present when the record came from a real transaction we sent this session. */
  txHash?: string;
}

export interface Technician {
  address: Address;
  name: string;
  owner: Address;
  authorizedAt: number;
  active: boolean;
}

export interface RegisterEquipmentInput {
  type: EquipmentType;
  make: string;
  model: string;
  year: number;
  serial: string;
  specs: string;
  usageUnit: UsageUnit;
  odometer: number;
}

export interface AddRecordInput {
  equipmentId: string;
  kind: SubmittableKind;
  title: string;
  description: string;
  odometer: number;
  dtcs: string[];
}

export interface LogTelemetryInput {
  equipmentId: string;
  odometer: number;
  dtcs: string[];
  summary: string;
}

export interface TxResult {
  /** Transaction hash on Gno.land, or a synthetic demo hash. */
  hash: string;
  height?: number;
}
