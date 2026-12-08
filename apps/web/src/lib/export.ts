import type { Asset, ChainEvent, Permissions } from "@fixtrace/shared";
import { config } from "./config";

export const HISTORY_EXPORT_FORMAT = "fixtrace.history-export/v1";

export interface HistoryExport {
  format: typeof HISTORY_EXPORT_FORMAT;
  exportedAt: string;
  /** Where the data was read from. Sample exports say so and name no chain. */
  source: { kind: "live"; chainId: string; rpcUrl: string; pkgPath: string } | { kind: "sample"; note: string };
  asset: Asset;
  permissions: Permissions | null;
  events: ChainEvent[];
}

/**
 * A copy of a passport exactly as read, for keeping alongside the evidence
 * files (for example before a testnet reset). It is not signed and is not
 * proof by itself: the chain is the record, this is a convenience copy.
 */
export function buildHistoryExport(
  asset: Asset,
  events: ChainEvent[],
  permissions: Permissions | null,
  sample: boolean,
  now: Date = new Date(),
): HistoryExport {
  return {
    format: HISTORY_EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    source: sample
      ? { kind: "sample", note: "Illustrative sample data, not read from any chain." }
      : { kind: "live", chainId: config.chainId, rpcUrl: config.rpcUrl, pkgPath: config.pkgPath },
    asset,
    permissions,
    events: [...events].sort((a, b) => a.seq - b.seq),
  };
}

export function downloadHistoryExport(data: HistoryExport): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = `fixtrace-${data.asset.id}-history${data.source.kind === "sample" ? "-SAMPLE" : ""}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
