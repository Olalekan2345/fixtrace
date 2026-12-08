import type { Equipment, EquipmentType, RecordKind, UsageUnit } from "./types";

export function shortAddress(addr: string, head = 8, tail = 4): string {
  if (!addr) return "—";
  return addr.length > head + tail + 1 ? `${addr.slice(0, head)}…${addr.slice(-tail)}` : addr;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatUsage(n: number, unit: UsageUnit): string {
  return unit === "km" ? `${formatNumber(n)} km` : `${formatNumber(n)} h`;
}

export function formatDate(ts: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(ts: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeTime(ts: number, now = Date.now()): string {
  const diff = Math.round((now - ts) / 1000);
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [30, "day"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];
  let value = abs;
  let unit: Intl.RelativeTimeFormatUnit = "second";
  for (const [step, u] of units) {
    unit = u;
    if (value < step) break;
    value = Math.floor(value / step);
  }
  if (unit === "second" && value < 45) return "just now";
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(diff > 0 ? -value : value, unit);
}

export const EQUIPMENT_TYPE_LABELS: Record<EquipmentType, string> = {
  vehicle: "Vehicle",
  truck: "Truck",
  generator: "Generator",
  heavy_equipment: "Heavy equipment",
  industrial: "Industrial machine",
  other: "Other",
};

export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
  registration: "Registration",
  maintenance: "Maintenance",
  repair: "Repair",
  inspection: "Inspection",
  diagnostic: "Diagnostic scan",
  telemetry: "Gateway telemetry",
  transfer: "Ownership transfer",
};

export function equipmentName(eq: Pick<Equipment, "make" | "model" | "year">): string {
  return `${eq.make} ${eq.model} ${eq.year}`;
}
