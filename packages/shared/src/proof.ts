/**
 * Proof of Maintenance labels: a multi-party attestation, NOT proof that
 * physical work happened. Each label is shown separately so a reader can see
 * exactly what is and is not established.
 */
import { explainCode } from "./diagnostics/dtc";
import { isAccepted } from "./anomalies";
import type { Asset, ChainEvent } from "./schemas";

export type EvidenceCheck = "none" | "recorded" | "matches" | "mismatch";

export interface ProofLabel {
  key: "on_chain" | "sample" | "authorized_author" | "owner_confirmed" | "owner_authored" | "pending_review" | "disputed" | "superseded" | "evidence" | "simulated" | "imported";
  text: string;
  tone: "positive" | "neutral" | "warning" | "negative";
}

export function proofLabels(e: ChainEvent, opts: { sample: boolean; evidence?: EvidenceCheck }): ProofLabel[] {
  const out: ProofLabel[] = [];
  out.push(opts.sample ? { key: "sample", text: "Sample data, not on-chain", tone: "warning" } : { key: "on_chain", text: "Recorded on-chain", tone: "positive" });
  if (e.type === "service" || e.type === "diagnostic" || e.type === "correction") {
    out.push({
      key: "authorized_author",
      text: e.authorRole === "owner" ? "Submitted by owner wallet" : "Submitted by authorized technician wallet",
      tone: "positive",
    });
    if (e.reviewState === "confirmed") out.push({ key: "owner_confirmed", text: "Owner confirmed", tone: "positive" });
    if (e.reviewState === "owner_authored") out.push({ key: "owner_authored", text: "Owner-reported (no independent signature)", tone: "neutral" });
    if (e.reviewState === "pending") out.push({ key: "pending_review", text: "Awaiting owner review", tone: "warning" });
    if (e.reviewState === "disputed") out.push({ key: "disputed", text: "Disputed by owner", tone: "negative" });
    const ev = opts.evidence ?? (e.evidenceHash ? "recorded" : "none");
    out.push(
      ev === "none"
        ? { key: "evidence", text: "Evidence unavailable", tone: "neutral" }
        : ev === "recorded"
          ? { key: "evidence", text: "Evidence digest recorded (not checked)", tone: "neutral" }
          : ev === "matches"
            ? { key: "evidence", text: "Evidence matches", tone: "positive" }
            : { key: "evidence", text: "Evidence does not match", tone: "negative" },
    );
    if (e.source === "simulated") out.push({ key: "simulated", text: "Simulated data", tone: "warning" });
    if (e.source === "import") out.push({ key: "imported", text: "Imported report", tone: "neutral" });
  }
  if (e.supersededBy) out.push({ key: "superseded", text: `Superseded by ${e.supersededBy}`, tone: "warning" });
  return out;
}

export interface AssetSummary {
  /** Highest accepted meter reading since the last meter replacement. */
  acceptedMeter: number;
  pendingReviews: number;
  disputed: number;
  /** Codes from the latest accepted diagnostic, with known/unknown status. */
  latestCodes: { code: string; known: boolean }[];
  lastServiceAt: number | null;
  serviceRecords: number;
  activeTechnicians?: number;
}

export function summarizeAsset(asset: Asset, events: ChainEvent[]): AssetSummary {
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  let meter = asset.initialMeter;
  let lastServiceAt: number | null = null;
  let latestDiag: ChainEvent | undefined;
  let serviceRecords = 0;
  for (const e of ordered) {
    if (e.type === "correction" && e.correctionType === "meter_replacement" && isAccepted(e)) meter = e.meter;
    else if ((e.type === "service" || e.type === "diagnostic" || e.type === "correction") && isAccepted(e) && e.meter > meter) meter = e.meter;
    if (e.type === "service" && isAccepted(e)) {
      serviceRecords++;
      lastServiceAt = Math.max(lastServiceAt ?? 0, e.occurredAt);
    }
    if (e.type === "diagnostic" && isAccepted(e)) latestDiag = e;
  }
  return {
    acceptedMeter: meter,
    pendingReviews: ordered.filter((e) => e.reviewState === "pending" && !e.supersededBy).length,
    disputed: ordered.filter((e) => e.reviewState === "disputed" && !e.supersededBy).length,
    latestCodes: (latestDiag?.codes ?? []).map((c) => ({ code: c, known: explainCode(c).status === "known" })),
    lastServiceAt,
    serviceRecords,
  };
}
