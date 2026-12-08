/**
 * Anomaly rules over an asset's event log. Results are review flags, never
 * fraud verdicts: a flag means "a human should look at this".
 *
 * Meter comparisons only ever use the asset's single meter unit (km or
 * hours are never compared with each other), and a documented
 * meter_replacement correction starts a new comparison baseline.
 */
import { CHAIN_FLAGS, LIMITS } from "./constants";
import type { Asset, ChainEvent } from "./schemas";

export type AnomalyCode =
  | "METER_DECREASE"
  | "DATE_CONFLICT"
  | "FUTURE_DATE"
  | "BEFORE_MODEL_YEAR"
  | "DUPLICATE_EVIDENCE"
  | "DISPUTED";

export interface AnomalyFlag {
  code: AnomalyCode;
  eventIds: string[];
  title: string;
  detail: string;
}

const METER_TYPES = new Set(["registered", "service", "diagnostic", "correction"]);

/** An event counts as accepted history when registration, owner-authored or owner-confirmed, and not superseded. */
export function isAccepted(e: ChainEvent): boolean {
  if (e.supersededBy) return false;
  if (e.type === "registered") return true;
  return e.reviewState === "owner_authored" || e.reviewState === "confirmed";
}

function hasMeter(e: ChainEvent): boolean {
  if (!METER_TYPES.has(e.type)) return false;
  if (e.type === "correction" && e.correctionType !== "meter_replacement" && e.correctionType !== "supersede") return false;
  return e.type === "registered" || e.meter > 0;
}

function fmt(n: number, unit: string) {
  return `${n.toLocaleString("en-US")} ${unit === "km" ? "km" : "h"}`;
}

export function detectAnomalies(asset: Asset, events: ChainEvent[]): AnomalyFlag[] {
  const flags: AnomalyFlag[] = [];
  const unit = asset.meterUnit;
  const ordered = [...events].sort((a, b) => a.seq - b.seq);

  // 1. Meter lower than the highest prior accepted reading (recording order).
  let baseline = -1;
  let baselineEvent: ChainEvent | undefined;
  for (const e of ordered) {
    if (!hasMeter(e)) continue;
    if (e.type === "correction" && e.correctionType === "meter_replacement" && isAccepted(e)) {
      baseline = e.meter;
      baselineEvent = e;
      continue;
    }
    if (e.type !== "registered" && baseline >= 0 && e.meter < baseline && !e.supersededBy) {
      flags.push({
        code: "METER_DECREASE",
        eventIds: [baselineEvent!.id, e.id],
        title: "Meter reading lower than earlier accepted record",
        detail: `${e.id} reports ${fmt(e.meter, unit)}, below ${fmt(baseline, unit)} accepted in ${baselineEvent!.id}. If the meter was replaced, record a meter-replacement correction.`,
      });
    }
    if (isAccepted(e) && e.meter > baseline) {
      baseline = e.meter;
      baselineEvent = e;
    }
  }

  // 2. Claimed dates contradict meter order among accepted records (per meter baseline segment).
  const segments: ChainEvent[][] = [[]];
  for (const e of ordered) {
    if (!hasMeter(e) || !isAccepted(e)) continue;
    if (e.type === "correction" && e.correctionType === "meter_replacement") {
      segments.push([]);
      continue;
    }
    segments[segments.length - 1].push(e);
  }
  for (const seg of segments) {
    const byDate = [...seg].sort((a, b) => a.occurredAt - b.occurredAt || a.seq - b.seq);
    for (let i = 1; i < byDate.length; i++) {
      const prev = byDate[i - 1];
      const cur = byDate[i];
      if (cur.occurredAt > prev.occurredAt && cur.meter < prev.meter) {
        flags.push({
          code: "DATE_CONFLICT",
          eventIds: [prev.id, cur.id],
          title: "Dates and meter readings conflict",
          detail: `${cur.id} claims a later date than ${prev.id} but a lower reading (${fmt(cur.meter, unit)} vs ${fmt(prev.meter, unit)}).`,
        });
      }
    }
  }

  // 3. Claimed date in the future relative to when it was recorded; 4. before model year.
  const modelYearStart = Date.UTC(asset.year - 1, 0, 1) / 1000;
  for (const e of ordered) {
    if (e.type !== "service" && e.type !== "diagnostic" && e.type !== "correction") continue;
    if (e.occurredAt > e.recordedAt + LIMITS.futureToleranceSec || e.flags.includes(CHAIN_FLAGS.FUTURE_DATE)) {
      flags.push({
        code: "FUTURE_DATE",
        eventIds: [e.id],
        title: "Service date after the time it was recorded",
        detail: `${e.id} claims a date later than the block time at which it was recorded.`,
      });
    }
    if (e.occurredAt < modelYearStart || e.flags.includes(CHAIN_FLAGS.BEFORE_MODEL_YEAR)) {
      flags.push({
        code: "BEFORE_MODEL_YEAR",
        eventIds: [e.id],
        title: "Service date before the model year",
        detail: `${e.id} claims a date before ${asset.year - 1}, earlier than a ${asset.year} model is likely to exist.`,
      });
    }
  }

  // 5. The same evidence digest used by more than one record.
  const byHash = new Map<string, string[]>();
  for (const e of ordered) {
    if (!e.evidenceHash) continue;
    if (e.type === "correction" && e.correctionType === "supersede") continue;
    byHash.set(e.evidenceHash, [...(byHash.get(e.evidenceHash) ?? []), e.id]);
  }
  for (const [hash, ids] of byHash) {
    if (ids.length > 1)
      flags.push({
        code: "DUPLICATE_EVIDENCE",
        eventIds: ids,
        title: "Same evidence file used more than once",
        detail: `Records ${ids.join(", ")} reference the same evidence digest (${hash.slice(0, 12)}…).`,
      });
  }
  for (const e of ordered) {
    if (e.flags.includes(CHAIN_FLAGS.DUPLICATE_EVIDENCE) && !flags.some((f) => f.code === "DUPLICATE_EVIDENCE" && f.eventIds.includes(e.id))) {
      flags.push({
        code: "DUPLICATE_EVIDENCE",
        eventIds: [e.id],
        title: "Evidence digest already used elsewhere",
        detail: `${e.id} references an evidence digest that was already recorded on-chain for another record.`,
      });
    }
  }

  // 6. Owner disputes.
  for (const e of ordered) {
    if (e.reviewState === "disputed" && !e.supersededBy) {
      flags.push({
        code: "DISPUTED",
        eventIds: [e.id],
        title: "Record disputed by the owner",
        detail: `The owner disputed ${e.id}. See the review for the stated reason.`,
      });
    }
  }
  return flags;
}
