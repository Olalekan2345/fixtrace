/**
 * Zod schemas for (a) JSON returned by the realm's read API and (b) user
 * input. Chain responses are validated before use, so a misbehaving RPC
 * cannot inject unexpected shapes into the UI.
 */
import { z } from "zod";
import {
  ADDRESS_RE,
  ASSET_ID_RE,
  CATEGORIES,
  CORRECTION_TYPES,
  DIGEST_RE,
  EVENT_ID_RE,
  EVENT_TYPES,
  J1939_CODE_RE,
  LIMITS,
  METER_UNITS,
  OBD_CODE_RE,
  REVIEW_DECISIONS,
  SAMPLE_ID_RE,
  SERVICE_TYPES,
  SOURCE_TYPES,
} from "./constants";

export const addressSchema = z.string().regex(ADDRESS_RE, "Not a valid g1… address");
export const optionalAddress = z.union([z.literal(""), addressSchema]);
export const assetIdSchema = z.string().refine((v) => ASSET_ID_RE.test(v) || SAMPLE_ID_RE.test(v), "Invalid passport ID");
export const eventIdSchema = z.string().min(1).max(64);
export const digestSchema = z.string().regex(DIGEST_RE, "Must be a 64-character lowercase SHA-256 hex digest");
export const optionalDigest = z.union([z.literal(""), digestSchema]);
export const codeSchema = z
  .string()
  .refine((c) => OBD_CODE_RE.test(c) || J1939_CODE_RE.test(c), "Not a valid OBD-II code (P0401) or J1939 code (SPN110-FMI0)");

const unixSec = z.number().int().nonnegative();

// ---------------------------------------------------------------- chain JSON

export const ownerEntrySchema = z.object({ owner: addressSchema, since: unixSec, height: z.number().int().nonnegative() });

export const pendingTransferSchema = z.object({
  recipient: addressSchema,
  proposedBy: addressSchema,
  proposedAt: unixSec,
});

export const assetSchema = z.object({
  id: assetIdSchema,
  owner: addressSchema,
  category: z.enum(CATEGORIES),
  make: z.string().max(LIMITS.makeModel),
  model: z.string().max(LIMITS.makeModel),
  year: z.number().int(),
  meterUnit: z.enum(METER_UNITS),
  initialMeter: z.number().int().nonnegative(),
  identifierCommitment: optionalDigest,
  createdAt: unixSec,
  createdHeight: z.number().int().nonnegative(),
  status: z.enum(["active"]),
  owners: z.array(ownerEntrySchema),
  eventCount: z.number().int().nonnegative(),
  pendingTransfer: pendingTransferSchema.nullable(),
});
export type Asset = z.infer<typeof assetSchema>;

export const reviewStateSchema = z.enum(["not_applicable", "owner_authored", "pending", "confirmed", "disputed"]);
export type ReviewState = z.infer<typeof reviewStateSchema>;

export const eventSchema = z.object({
  assetId: assetIdSchema,
  id: eventIdSchema,
  seq: z.number().int().nonnegative(),
  type: z.enum(EVENT_TYPES),
  author: addressSchema,
  recordedAt: unixSec,
  recordedHeight: z.number().int().nonnegative(),
  occurredAt: unixSec,
  meter: z.number().int().nonnegative(),
  meterUnit: z.enum(METER_UNITS),
  summary: z.string().max(LIMITS.summary),
  evidenceHash: optionalDigest,
  source: z.enum([...SOURCE_TYPES, "system"]),
  serviceType: z.union([z.literal(""), z.enum(SERVICE_TYPES)]),
  codes: z.array(z.string()).max(LIMITS.maxCodes),
  decision: z.union([z.literal(""), z.enum(REVIEW_DECISIONS)]),
  reason: z.string().max(LIMITS.reason),
  refEventId: z.string(),
  correctionType: z.union([z.literal(""), z.enum(CORRECTION_TYPES)]),
  subject: optionalAddress,
  flags: z.array(z.string()),
  /** Author's role when recorded; "recipient" only for a declined transfer. */
  authorRole: z.enum(["owner", "technician", "recipient"]),
  // Derived at read time by the realm:
  reviewState: reviewStateSchema,
  latestReviewId: z.string(),
  supersededBy: z.string(),
});
export type ChainEvent = z.infer<typeof eventSchema>;

export const grantSchema = z.object({
  technician: addressSchema,
  grantedBy: addressSchema,
  grantedAt: unixSec,
  revokedAt: unixSec,
  revokedBy: optionalAddress,
  revokeReason: z.string(),
  active: z.boolean(),
});
export type Grant = z.infer<typeof grantSchema>;

export const permissionsSchema = z.object({ assetId: assetIdSchema, owner: addressSchema, grants: z.array(grantSchema) });
export type Permissions = z.infer<typeof permissionsSchema>;

export const pageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ total: z.number().int().nonnegative(), offset: z.number().int().nonnegative(), items: z.array(item) });

export const verifyResultSchema = z.object({
  found: z.boolean(),
  assetId: z.string(),
  eventId: z.string(),
  evidenceRecorded: z.boolean(),
  evidenceMatches: z.boolean(),
  reviewState: z.string(),
  flags: z.array(z.string()),
});
export type VerifyResult = z.infer<typeof verifyResultSchema>;

export const statsSchema = z.object({ assets: z.number().int(), events: z.number().int() });

// ---------------------------------------------------------------- inputs

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), `${label} contains control characters`);

const currentYear = new Date().getUTCFullYear();

export const registerInputSchema = z.object({
  category: z.enum(CATEGORIES),
  make: text("Make", LIMITS.makeModel),
  model: text("Model", LIMITS.makeModel),
  year: z.number().int().min(LIMITS.minYear, `Year must be ${LIMITS.minYear} or later`).max(currentYear + 1, `Year cannot be after ${currentYear + 1}`),
  meterUnit: z.enum(METER_UNITS),
  meter: z.number().int("Whole numbers only").min(0).max(LIMITS.maxMeter),
  identifierCommitment: optionalDigest,
});
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const serviceInputSchema = z.object({
  serviceType: z.enum(SERVICE_TYPES),
  meter: z.number().int("Whole numbers only").min(0).max(LIMITS.maxMeter),
  occurredAt: unixSec.refine((v) => v > 0, "Service date is required"),
  summary: text("Summary", LIMITS.summary),
  evidenceHash: optionalDigest,
});
export type ServiceInput = z.infer<typeof serviceInputSchema>;

export const diagnosticInputSchema = z.object({
  meter: z.number().int().min(0).max(LIMITS.maxMeter),
  codes: z.array(codeSchema).max(LIMITS.maxCodes),
  evidenceHash: optionalDigest,
  sourceType: z.enum(SOURCE_TYPES),
});
export type DiagnosticInput = z.infer<typeof diagnosticInputSchema>;

export const reviewInputSchema = z
  .object({ decision: z.enum(REVIEW_DECISIONS), reason: z.string().trim().max(LIMITS.reason) })
  .refine((v) => v.decision !== "disputed" || v.reason.length > 0, { message: "Explain why you dispute this record", path: ["reason"] });

export const correctionInputSchema = z
  .object({
    correctionType: z.enum(CORRECTION_TYPES),
    targetEventId: z.string(),
    meter: z.number().int().min(0).max(LIMITS.maxMeter),
    summary: text("Summary", LIMITS.summary),
    evidenceHash: optionalDigest,
  })
  .refine((v) => v.correctionType !== "supersede" || EVENT_ID_RE.test(v.targetEventId), {
    message: "Choose the record to supersede",
    path: ["targetEventId"],
  });
export type CorrectionInput = z.infer<typeof correctionInputSchema>;
