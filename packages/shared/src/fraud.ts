/**
 * Maintenance fraud detection.
 *
 * Runs over an equipment's full record history (on-chain or demo) and reports
 * odometer rollbacks, impossible usage between records, unauthorized
 * technicians, duplicates and title-washing transfer patterns. The realm
 * stores the cheap, write-time flags (rollback, unauthorized); this module
 * adds the cross-record analysis.
 */
import { ONCHAIN_FLAGS } from "./types";
import type { Equipment, ServiceRecord } from "./types";

export type FindingSeverity = "high" | "medium" | "low";

export interface FraudFinding {
  code:
    | "ODOMETER_ROLLBACK"
    | "UNAUTHORIZED_TECHNICIAN"
    | "IMPOSSIBLE_USAGE"
    | "DUPLICATE_RECORD"
    | "RAPID_TRANSFERS"
    | "UNVERIFIED_HISTORY"
    | "PENDING_APPROVAL";
  severity: FindingSeverity;
  title: string;
  detail: string;
  recordIds: string[];
}

export interface FraudReport {
  /** 0–100, higher is more trustworthy. */
  trustScore: number;
  level: "verified" | "caution" | "alert";
  findings: FraudFinding[];
}

const DAY = 86_400_000;
/** Max plausible usage per day. */
const MAX_RATE = { km: 1500, hours: 24 } as const;

export function detectFraud(equipment: Equipment, records: ServiceRecord[]): FraudReport {
  const findings: FraudFinding[] = [];
  const live = records
    .filter((r) => r.status !== "rejected")
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const unit = equipment.usageUnit;

  // 1. Odometer rollback: a reading lower than one already recorded.
  let maxReading = 0;
  let maxRecord: ServiceRecord | undefined;
  for (const r of live) {
    if (r.odometer <= 0) continue;
    const flagged = r.flags.includes(ONCHAIN_FLAGS.ODOMETER_ROLLBACK);
    if (r.odometer < maxReading || flagged) {
      const prior = maxRecord ? ` (${maxRecord.id} recorded ${fmt(maxReading)} ${unit})` : "";
      findings.push({
        code: "ODOMETER_ROLLBACK",
        severity: "high",
        title: unit === "km" ? "Odometer rollback detected" : "Hour-meter rollback detected",
        detail: `${r.id} reports ${fmt(r.odometer)} ${unit}, lower than an earlier reading${prior}.`,
        recordIds: maxRecord ? [maxRecord.id, r.id] : [r.id],
      });
    }
    if (r.odometer > maxReading) {
      maxReading = r.odometer;
      maxRecord = r;
    }
  }

  // 2. Records written by addresses the owner never authorized.
  for (const r of live) {
    if (r.technicianAuthorized && !r.flags.includes(ONCHAIN_FLAGS.UNAUTHORIZED_TECHNICIAN)) continue;
    findings.push({
      code: "UNAUTHORIZED_TECHNICIAN",
      severity: r.status === "approved" ? "high" : "medium",
      title: "Record from unauthorized technician",
      detail: `${r.id} "${r.title}" was signed by ${short(r.author)}, who is not an authorized technician for this owner${
        r.status === "pending" ? " (still awaiting owner review)" : ""
      }.`,
      recordIds: [r.id],
    });
  }

  // 3. Impossible usage between consecutive readings (conflicting records).
  const readings = live.filter((r) => r.odometer > 0);
  for (let i = 1; i < readings.length; i++) {
    const a = readings[i - 1];
    const b = readings[i];
    const delta = b.odometer - a.odometer;
    if (delta <= 0) continue;
    const days = Math.max((b.createdAt - a.createdAt) / DAY, 1 / 24);
    const rate = delta / days;
    if (rate > MAX_RATE[unit]) {
      findings.push({
        code: "IMPOSSIBLE_USAGE",
        severity: "medium",
        title: "Conflicting usage readings",
        detail: `${fmt(delta)} ${unit} between ${a.id} and ${b.id} implies ${fmt(Math.round(rate))} ${unit}/day, above the plausible maximum of ${fmt(MAX_RATE[unit])}.`,
        recordIds: [a.id, b.id],
      });
    }
  }

  // 4. Duplicates: same kind + title + reading within 24 hours.
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (b.createdAt - a.createdAt > DAY) break;
      if (a.kind === b.kind && a.odometer === b.odometer && a.title.toLowerCase() === b.title.toLowerCase()) {
        findings.push({
          code: "DUPLICATE_RECORD",
          severity: "low",
          title: "Possible duplicate record",
          detail: `${a.id} and ${b.id} describe the same "${a.title}" at the same reading.`,
          recordIds: [a.id, b.id],
        });
      }
    }
  }

  // 5. Title washing: 3+ transfers inside 30 days.
  const transfers = live.filter((r) => r.kind === "transfer");
  for (let i = 2; i < transfers.length; i++) {
    if (transfers[i].createdAt - transfers[i - 2].createdAt <= 30 * DAY) {
      findings.push({
        code: "RAPID_TRANSFERS",
        severity: "medium",
        title: "Rapid ownership changes",
        detail: "Three or more ownership transfers within 30 days, a common title-washing pattern.",
        recordIds: transfers.slice(i - 2, i + 1).map((t) => t.id),
      });
      break;
    }
  }

  // 6. Work history only self-reported by owners.
  const work = live.filter((r) => r.kind === "maintenance" || r.kind === "repair");
  if (work.length >= 2 && work.every((r) => r.authorRole === "owner")) {
    findings.push({
      code: "UNVERIFIED_HISTORY",
      severity: "low",
      title: "Service history is owner-reported only",
      detail: "No maintenance or repair entries are signed by an independent technician.",
      recordIds: work.map((r) => r.id),
    });
  }

  // 7. Pending approvals (informational).
  const pending = live.filter((r) => r.status === "pending");
  if (pending.length) {
    findings.push({
      code: "PENDING_APPROVAL",
      severity: "low",
      title: `${pending.length} record(s) awaiting owner approval`,
      detail: "Technician-signed entries are not part of the verified history until the owner approves them.",
      recordIds: pending.map((r) => r.id),
    });
  }

  const weights = { high: 35, medium: 15, low: 5 } as const;
  const penalty = findings.reduce((sum, f) => sum + weights[f.severity], 0);
  const trustScore = Math.max(0, Math.min(100, 100 - penalty));
  const level = findings.some((f) => f.severity === "high")
    ? "alert"
    : findings.some((f) => f.severity === "medium")
      ? "caution"
      : "verified";
  return { trustScore, level, findings };
}

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

function short(addr: string) {
  return addr.length > 14 ? `${addr.slice(0, 8)}…${addr.slice(-4)}` : addr;
}
