/**
 * Asset health: open faults, service-due status and an overall score used by
 * the dashboard and passport views.
 */
import { detectFraud } from "./fraud";
import type { Equipment, ServiceRecord } from "./types";

export type HealthStatus = "healthy" | "needs_service" | "critical";

export interface ServiceDue {
  intervalUsage: number;
  intervalDays: number;
  lastServiceAt: number | null;
  lastServiceReading: number;
  /** Usage left until next service (negative when overdue). */
  remainingUsage: number;
  daysSinceService: number;
  due: boolean;
  overdue: boolean;
}

export interface AssetHealth {
  score: number;
  status: HealthStatus;
  openFaults: string[];
  serviceDue: ServiceDue;
  pendingApprovals: number;
}

export const SERVICE_INTERVALS = {
  km: { usage: 10_000, days: 180 },
  hours: { usage: 250, days: 180 },
} as const;

const DAY = 86_400_000;

function chronological(records: ServiceRecord[]) {
  return [...records].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

/**
 * Faults stay open until cleared:
 *  - diagnostic records add codes,
 *  - telemetry snapshots replace the set (the live ECU is authoritative),
 *  - approved repair/maintenance records clear the codes they list,
 *    and a repair that lists no codes clears everything.
 */
export function computeOpenFaults(records: ServiceRecord[]): string[] {
  const open = new Set<string>();
  for (const r of chronological(records)) {
    if (r.status !== "approved") continue;
    if (r.kind === "telemetry") {
      open.clear();
      r.dtcs.forEach((d) => open.add(d));
    } else if (r.kind === "diagnostic") {
      r.dtcs.forEach((d) => open.add(d));
    } else if (r.kind === "repair" || r.kind === "maintenance") {
      if (r.dtcs.length) r.dtcs.forEach((d) => open.delete(d));
      else if (r.kind === "repair") open.clear();
    }
  }
  return [...open];
}

export function computeServiceDue(eq: Equipment, records: ServiceRecord[], now = Date.now()): ServiceDue {
  const interval = SERVICE_INTERVALS[eq.usageUnit];
  const services = chronological(records).filter(
    (r) => r.status === "approved" && (r.kind === "maintenance" || r.kind === "repair"),
  );
  const last = services[services.length - 1];
  const baseAt = last?.createdAt ?? eq.registeredAt;
  const baseReading = last ? last.odometer : (records.find((r) => r.kind === "registration")?.odometer ?? eq.odometer);
  const used = Math.max(0, eq.odometer - baseReading);
  const remainingUsage = interval.usage - used;
  const daysSinceService = Math.floor((now - baseAt) / DAY);
  const overdue = remainingUsage < 0 || daysSinceService > interval.days;
  const due = overdue || remainingUsage <= interval.usage * 0.1 || daysSinceService >= interval.days - 15;
  return {
    intervalUsage: interval.usage,
    intervalDays: interval.days,
    lastServiceAt: last?.createdAt ?? null,
    lastServiceReading: baseReading,
    remainingUsage,
    daysSinceService,
    due,
    overdue,
  };
}

export function computeHealth(eq: Equipment, records: ServiceRecord[], now = Date.now()): AssetHealth {
  const openFaults = computeOpenFaults(records);
  const serviceDue = computeServiceDue(eq, records, now);
  const fraud = detectFraud(eq, records);
  let score = 100;
  score -= openFaults.length * 12;
  if (serviceDue.overdue) score -= 30;
  else if (serviceDue.due) score -= 12;
  for (const f of fraud.findings) score -= f.severity === "high" ? 25 : f.severity === "medium" ? 10 : 0;
  score = Math.max(0, Math.min(100, score));
  const status: HealthStatus = score >= 80 ? "healthy" : score >= 50 ? "needs_service" : "critical";
  return {
    score,
    status,
    openFaults,
    serviceDue,
    pendingApprovals: records.filter((r) => r.status === "pending").length,
  };
}

export interface FleetSummary {
  total: number;
  serviceDue: number;
  openFaults: number;
  verifiedRecords: number;
  averageHealth: number;
  byStatus: Record<HealthStatus, number>;
}

export function summarizeFleet(
  items: { equipment: Equipment; records: ServiceRecord[] }[],
  now = Date.now(),
): FleetSummary {
  const byStatus: Record<HealthStatus, number> = { healthy: 0, needs_service: 0, critical: 0 };
  let serviceDue = 0;
  let openFaults = 0;
  let verifiedRecords = 0;
  let scoreSum = 0;
  for (const { equipment, records } of items) {
    const h = computeHealth(equipment, records, now);
    byStatus[h.status] += 1;
    if (h.serviceDue.due) serviceDue += 1;
    openFaults += h.openFaults.length;
    verifiedRecords += records.filter((r) => r.status === "approved").length;
    scoreSum += h.score;
  }
  return {
    total: items.length,
    serviceDue,
    openFaults,
    verifiedRecords,
    averageHealth: items.length ? Math.round(scoreSum / items.length) : 100,
    byStatus,
  };
}
