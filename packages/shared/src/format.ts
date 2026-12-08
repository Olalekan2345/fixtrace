import type { Category, EventType, MeterUnit, ServiceType } from "./constants";

/** Display helpers. Chain timestamps are Unix seconds (block time). */

export function shortAddress(addr: string, head = 8, tail = 4): string {
  if (!addr) return "—";
  return addr.length > head + tail + 1 ? `${addr.slice(0, head)}…${addr.slice(-tail)}` : addr;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatMeter(n: number, unit: MeterUnit): string {
  return unit === "km" ? `${formatNumber(n)} km` : `${formatNumber(n)} h`;
}

export function formatDate(unixSec: number): string {
  if (!unixSec) return "—";
  return new Date(unixSec * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatDateTime(unixSec: number): string {
  if (!unixSec) return "—";
  return (
    new Date(unixSec * 1000).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }) + " UTC"
  );
}

export function relativeTime(unixSec: number, nowMs = Date.now()): string {
  const diff = Math.round(nowMs / 1000 - unixSec);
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

/** Convert a yyyy-mm-dd date input (interpreted as UTC midnight) to Unix seconds. */
export function dateInputToUnix(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 0;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

export function unixToDateInput(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

export const CATEGORY_LABELS: Record<Category, string> = {
  vehicle: "Vehicle",
  generator: "Generator",
};

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  scheduled_maintenance: "Scheduled maintenance",
  oil_change: "Oil change",
  inspection: "Inspection",
  repair: "Repair",
  brakes: "Brakes",
  tyres: "Tyres",
  battery: "Battery",
  filters: "Filters",
  cooling: "Cooling system",
  electrical: "Electrical",
  load_test: "Load test",
  other: "Other",
};

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  registered: "Passport registered",
  service: "Service record",
  diagnostic: "Diagnostic scan",
  review: "Owner review",
  correction: "Correction",
  technician_granted: "Technician authorised",
  technician_revoked: "Technician access revoked",
  transfer_proposed: "Transfer proposed",
  transfer_cancelled: "Transfer cancelled",
  transfer_accepted: "Ownership transferred",
};

export function assetName(a: { make: string; model: string; year: number }): string {
  return `${a.make} ${a.model} (${a.year})`;
}
