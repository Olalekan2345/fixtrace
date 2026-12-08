/**
 * Enums and limits shared with the Gno realm (realms/fixtrace/fixtrace.gno).
 * Any change here must be mirrored in the realm and its tests.
 */

export const CATEGORIES = ["vehicle", "generator"] as const;
export type Category = (typeof CATEGORIES)[number];

export const METER_UNITS = ["km", "hours"] as const;
export type MeterUnit = (typeof METER_UNITS)[number];

export const SERVICE_TYPES = [
  "scheduled_maintenance",
  "oil_change",
  "inspection",
  "repair",
  "brakes",
  "tyres",
  "battery",
  "filters",
  "cooling",
  "electrical",
  "load_test",
  "other",
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SOURCE_TYPES = ["manual", "import", "simulated"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const REVIEW_DECISIONS = ["confirmed", "disputed"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const CORRECTION_TYPES = ["meter_replacement", "supersede"] as const;
export type CorrectionType = (typeof CORRECTION_TYPES)[number];

export const EVENT_TYPES = [
  "registered",
  "service",
  "diagnostic",
  "review",
  "correction",
  "technician_granted",
  "technician_revoked",
  "transfer_proposed",
  "transfer_cancelled",
  "transfer_accepted",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Write-time flags stored by the realm. Review flags, not fraud verdicts. */
export const CHAIN_FLAGS = {
  METER_DECREASE: "METER_DECREASE",
  FUTURE_DATE: "FUTURE_DATE",
  DUPLICATE_EVIDENCE: "DUPLICATE_EVIDENCE",
  BEFORE_MODEL_YEAR: "BEFORE_MODEL_YEAR",
} as const;

export const LIMITS = {
  makeModel: 40,
  summary: 280,
  reason: 200,
  maxCodes: 20,
  minYear: 1950,
  maxYear: 2100,
  maxMeter: 1_000_000_000,
  maxEventsPerAsset: 2000,
  maxActiveTechnicians: 20,
  pageSize: 50,
  /** Seconds a claimed date may lie in the future before being flagged. */
  futureToleranceSec: 3600,
  /** Max evidence/import file size accepted by the app. */
  maxImportBytes: 256 * 1024,
  maxEvidenceBytes: 10 * 1024 * 1024,
} as const;

/** Crockford base32 alphabet (no I, L, O, U). */
export const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ASSET_ID_RE = /^FX-[0-9A-HJKMNP-TV-Z]{10}$/;
export const EVENT_ID_RE = /^EV-[0-9A-HJKMNP-TV-Z]{12}$/;
export const SAMPLE_ID_RE = /^SAMPLE-[A-Z0-9-]{1,24}$/;
export const ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/;
export const DIGEST_RE = /^[0-9a-f]{64}$/;
export const OBD_CODE_RE = /^[PCBU][0-3][0-9A-F]{3}$/;
export const J1939_CODE_RE = /^SPN[0-9]{1,6}-FMI([0-9]|[12][0-9]|3[01])$/;
