/**
 * Read-only SAMPLE dataset for exploring the interface without a wallet.
 *
 * - IDs start with SAMPLE- and can never collide with chain IDs (FX-…).
 * - Every screen showing this data carries a "Sample data, not on-chain" banner.
 * - Write actions are disabled in sample mode; nothing here is ever submitted.
 * - The two diagnostic records reference the real SHA-256 of the files in
 *   /samples, so "Check evidence" can be tried with those files.
 */
import { LIMITS, type Asset, type ChainEvent, type Permissions, type VerifyResult } from "@fixtrace/shared";
import type { Page, PendingTransfer, Reader, Stats } from "./chain/reader";

const pad = (s: string) => (s + "x".repeat(38)).slice(0, 38);
export const SAMPLE_ADDR = {
  owner: `g1${pad("samplefleet")}`,
  technician: `g1${pad("samplewrench")}`,
  previousOwner: `g1${pad("samplefirstuser")}`,
};

const d = (iso: string) => Math.floor(Date.parse(iso) / 1000);

type EvIn = Partial<ChainEvent> & Pick<ChainEvent, "type" | "author" | "authorRole" | "recordedAt">;

function build(assetId: string, unit: "km" | "hours", list: EvIn[]): ChainEvent[] {
  return list.map((e, seq) => ({
    assetId,
    id: e.id ?? `SY-${assetId.slice(7)}-${String(seq).padStart(4, "0")}`,
    seq,
    recordedHeight: 1000 + seq * 37,
    occurredAt: e.recordedAt,
    meter: 0,
    meterUnit: unit,
    summary: "",
    evidenceHash: "",
    source: "system",
    serviceType: "",
    codes: [],
    decision: "",
    reason: "",
    refEventId: "",
    correctionType: "",
    subject: "",
    flags: [],
    reviewState: "not_applicable",
    latestReviewId: "",
    supersededBy: "",
    ...e,
  }));
}

const { owner, technician, previousOwner } = SAMPLE_ADDR;

const hiluxEvents = build("SAMPLE-HILUX", "km", [
  { type: "registered", author: previousOwner, authorRole: "owner", recordedAt: d("2025-03-04T08:00:00Z"), meter: 61200 },
  { type: "service", id: "EV-SAMPLE000001", author: previousOwner, authorRole: "owner", recordedAt: d("2025-03-05T10:00:00Z"), occurredAt: d("2025-03-02T00:00:00Z"), meter: 61350, serviceType: "oil_change", summary: "Engine oil and oil filter changed.", source: "manual", reviewState: "owner_authored" },
  { type: "transfer_proposed", author: previousOwner, authorRole: "owner", recordedAt: d("2025-09-01T09:00:00Z"), subject: owner },
  { type: "transfer_accepted", author: owner, authorRole: "owner", recordedAt: d("2025-09-01T15:30:00Z"), subject: previousOwner },
  { type: "technician_granted", author: owner, authorRole: "owner", recordedAt: d("2025-09-02T08:00:00Z"), subject: technician },
  { type: "service", id: "EV-SAMPLE000002", author: technician, authorRole: "technician", recordedAt: d("2025-11-10T14:00:00Z"), occurredAt: d("2025-11-10T00:00:00Z"), meter: 72480, serviceType: "brakes", summary: "Front brake pads replaced; discs within tolerance.", source: "manual", reviewState: "confirmed", latestReviewId: "SY-HILUX-0006" },
  { type: "review", author: owner, authorRole: "owner", recordedAt: d("2025-11-11T09:00:00Z"), decision: "confirmed", refEventId: "EV-SAMPLE000002", source: "manual" },
  { type: "diagnostic", id: "EV-SAMPLE000003", author: technician, authorRole: "technician", recordedAt: d("2026-12-01T09:40:00Z"), meter: 84210, codes: ["P0171", "P0442"], source: "simulated", evidenceHash: "885ab31e631cd848e0a88b9839264d6419feabdb0d793329c26a162f27a12d65", reviewState: "pending" },
  { type: "service", id: "EV-SAMPLE000004", author: technician, authorRole: "technician", recordedAt: d("2026-12-01T11:00:00Z"), occurredAt: d("2026-12-01T00:00:00Z"), meter: 48210, serviceType: "inspection", summary: "Intake and EVAP hoses inspected after scan.", source: "manual", reviewState: "pending", flags: ["METER_DECREASE"] },
]);

const genEvents = build("SAMPLE-GEN-01", "hours", [
  { type: "registered", author: owner, authorRole: "owner", recordedAt: d("2026-01-15T07:00:00Z"), meter: 820 },
  { type: "technician_granted", author: owner, authorRole: "owner", recordedAt: d("2026-01-15T07:10:00Z"), subject: technician },
  { type: "service", id: "EV-SAMPLE000010", author: technician, authorRole: "technician", recordedAt: d("2026-06-20T16:00:00Z"), occurredAt: d("2026-06-20T00:00:00Z"), meter: 1080, serviceType: "load_test", summary: "Two-hour load bank test at 75% rated load.", source: "manual", reviewState: "disputed", latestReviewId: "SY-GEN-01-0003" },
  { type: "review", author: owner, authorRole: "owner", recordedAt: d("2026-06-21T08:00:00Z"), decision: "disputed", reason: "Site log shows the test lasted 40 minutes, not two hours.", refEventId: "EV-SAMPLE000010", source: "manual" },
  { type: "diagnostic", id: "EV-SAMPLE000011", author: technician, authorRole: "technician", recordedAt: d("2026-12-02T14:05:00Z"), meter: 1240, codes: ["SPN110-FMI0"], source: "simulated", evidenceHash: "1ff221d89670afb8c84b92a8bd476ef72cfef4089f6f81d9275ad3ab3598265e", reviewState: "confirmed", latestReviewId: "SY-GEN-01-0005" },
  { type: "review", author: owner, authorRole: "owner", recordedAt: d("2026-12-02T15:00:00Z"), decision: "confirmed", refEventId: "EV-SAMPLE000011", source: "manual" },
]);

const assets: Asset[] = [
  {
    id: "SAMPLE-HILUX",
    owner,
    category: "vehicle",
    make: "Toyota",
    model: "Hilux",
    year: 2019,
    meterUnit: "km",
    initialMeter: 61200,
    identifierCommitment: "",
    createdAt: hiluxEvents[0].recordedAt,
    createdHeight: 1000,
    status: "active",
    owners: [
      { owner: previousOwner, since: hiluxEvents[0].recordedAt, height: 1000 },
      { owner, since: hiluxEvents[3].recordedAt, height: 1111 },
    ],
    eventCount: hiluxEvents.length,
    pendingTransfer: null,
  },
  {
    id: "SAMPLE-GEN-01",
    owner,
    category: "generator",
    make: "Perkins",
    model: "1104A-44TG",
    year: 2021,
    meterUnit: "hours",
    initialMeter: 820,
    identifierCommitment: "",
    createdAt: genEvents[0].recordedAt,
    createdHeight: 1000,
    status: "active",
    owners: [{ owner, since: genEvents[0].recordedAt, height: 1000 }],
    eventCount: genEvents.length,
    pendingTransfer: null,
  },
];

const eventsByAsset: Record<string, ChainEvent[]> = { "SAMPLE-HILUX": hiluxEvents, "SAMPLE-GEN-01": genEvents };

const permissions: Record<string, Permissions> = {
  "SAMPLE-HILUX": { assetId: "SAMPLE-HILUX", owner, grants: [{ technician, grantedBy: owner, grantedAt: hiluxEvents[4].recordedAt, revokedAt: 0, revokedBy: "", revokeReason: "", active: true }] },
  "SAMPLE-GEN-01": { assetId: "SAMPLE-GEN-01", owner, grants: [{ technician, grantedBy: owner, grantedAt: genEvents[1].recordedAt, revokedAt: 0, revokedBy: "", revokeReason: "", active: true }] },
};

function page<T>(items: T[], offset: number, limit: number): Page<T> {
  const l = Math.min(Math.max(limit, 1), LIMITS.pageSize);
  return { total: items.length, offset, items: items.slice(offset, offset + l) };
}

export class SampleReader implements Reader {
  readonly kind = "sample" as const;
  async stats(): Promise<Stats> {
    return { assets: assets.length, events: hiluxEvents.length + genEvents.length };
  }
  async getAsset(id: string) {
    return assets.find((a) => a.id === id) ?? null;
  }
  async listAssets(offset = 0, limit: number = LIMITS.pageSize) {
    return page(assets, offset, limit);
  }
  async listAssetsByOwner(o: string, offset = 0, limit: number = LIMITS.pageSize) {
    return page(assets.filter((a) => a.owner === o), offset, limit);
  }
  async listAssetsByTechnician(t: string, offset = 0, limit: number = LIMITS.pageSize) {
    return page(assets.filter((a) => permissions[a.id]?.grants.some((g) => g.active && g.technician === t)), offset, limit);
  }
  async listIncomingTransfers(_r: string, offset = 0) {
    return page<Asset>([], offset, 1);
  }
  async listEvents(assetId: string, offset = 0, limit: number = LIMITS.pageSize) {
    return page(eventsByAsset[assetId] ?? [], offset, limit);
  }
  async getEvent(eventId: string) {
    for (const list of Object.values(eventsByAsset)) {
      const e = list.find((x) => x.id === eventId);
      if (e) return e;
    }
    return null;
  }
  async getPermissions(assetId: string) {
    return permissions[assetId] ?? null;
  }
  async getTransfer(): Promise<PendingTransfer | null> {
    return null;
  }
  async verifyRecord(assetId: string, eventId: string, evidenceHash: string): Promise<VerifyResult> {
    const e = (eventsByAsset[assetId] ?? []).find((x) => x.id === eventId);
    const h = evidenceHash.trim().toLowerCase();
    return {
      found: !!e,
      assetId,
      eventId,
      evidenceRecorded: !!e?.evidenceHash,
      evidenceMatches: !!e?.evidenceHash && e.evidenceHash === h,
      reviewState: e?.reviewState ?? "",
      flags: e?.flags ?? [],
    };
  }
}

export const sampleReader = new SampleReader();
