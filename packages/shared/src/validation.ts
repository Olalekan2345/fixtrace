import { EQUIPMENT_TYPES, SUBMITTABLE_KINDS, USAGE_UNITS } from "./types";
import type { AddRecordInput, RegisterEquipmentInput } from "./types";

/** Limits shared with the realm. Keep these in sync with fixtrace.gno. */
export const LIMITS = {
  shortText: 64,
  title: 120,
  specs: 280,
  description: 2000,
  maxDtcs: 16,
  minYear: 1950,
  maxYear: 2100,
  maxOdometer: 100_000_000,
} as const;

const ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/;
const DTC_RE = /^[PBCU][0-3][0-9A-F]{3}$/;

export function isValidAddress(value: string): boolean {
  return ADDRESS_RE.test(value.trim());
}

/** Upper-cases and validates an OBD-II trouble code (e.g. "p0401" -> "P0401"). */
export function normalizeDtc(value: string): string | null {
  const code = value.trim().toUpperCase();
  return DTC_RE.test(code) ? code : null;
}

/** Splits free text ("P0401, p0300 P0171") into unique, valid codes. */
export function parseDtcList(value: string | string[]): string[] {
  const parts = Array.isArray(value) ? value : value.split(/[\s,;]+/);
  const out: string[] = [];
  for (const part of parts) {
    const code = normalizeDtc(part);
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function requireText(label: string, value: string, max: number, required = true) {
  const v = value.trim();
  if (required && !v) throw new ValidationError(`${label} is required`);
  if (v.length > max) throw new ValidationError(`${label} must be at most ${max} characters`);
}

export function validateRegisterInput(input: RegisterEquipmentInput): void {
  if (!EQUIPMENT_TYPES.includes(input.type)) throw new ValidationError("invalid equipment type");
  if (!USAGE_UNITS.includes(input.usageUnit)) throw new ValidationError("invalid usage unit");
  requireText("make", input.make, LIMITS.shortText);
  requireText("model", input.model, LIMITS.shortText);
  requireText("serial", input.serial, LIMITS.shortText);
  requireText("specs", input.specs, LIMITS.specs, false);
  if (!Number.isInteger(input.year) || input.year < LIMITS.minYear || input.year > LIMITS.maxYear)
    throw new ValidationError(`year must be between ${LIMITS.minYear} and ${LIMITS.maxYear}`);
  validateOdometer(input.odometer);
}

export function validateRecordInput(input: AddRecordInput): void {
  if (!SUBMITTABLE_KINDS.includes(input.kind)) throw new ValidationError("invalid record kind");
  requireText("title", input.title, LIMITS.title);
  requireText("description", input.description, LIMITS.description, false);
  validateOdometer(input.odometer);
  validateDtcs(input.dtcs);
}

export function validateOdometer(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > LIMITS.maxOdometer)
    throw new ValidationError("odometer must be a whole number between 0 and 100,000,000");
}

export function validateDtcs(dtcs: string[]): void {
  if (dtcs.length > LIMITS.maxDtcs) throw new ValidationError(`at most ${LIMITS.maxDtcs} trouble codes`);
  for (const d of dtcs) if (!normalizeDtc(d)) throw new ValidationError(`invalid trouble code: ${d}`);
}
