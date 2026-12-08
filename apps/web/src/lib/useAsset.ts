import { useMemo } from "react";
import { detectAnomalies, isAssetId, isSampleId, summarizeAsset, type Asset, type ChainEvent, type Permissions } from "@fixtrace/shared";
import { useApp, useData } from "./app";
import { loadAllEvents, type Reader } from "./chain/reader";
import { sampleReader } from "./sample";

/** SAMPLE- IDs always read from the sample set; FX- IDs only from the live chain. */
export function useReaderFor(id: string | undefined): { reader: Reader | null; sample: boolean; problem?: string } {
  const { liveReader } = useApp();
  if (!id) return { reader: null, sample: false, problem: "No passport ID" };
  if (isSampleId(id)) return { reader: sampleReader, sample: true };
  if (!isAssetId(id)) return { reader: null, sample: false, problem: "That is not a FIXTRACE passport ID (FX- followed by 10 characters)." };
  if (!liveReader) return { reader: null, sample: false, problem: "This deployment is not connected to a FIXTRACE realm, so live passports cannot be read." };
  return { reader: liveReader, sample: false };
}

export interface AssetBundle {
  asset: Asset;
  events: ChainEvent[];
  permissions: Permissions | null;
}

export function useAsset(id: string | undefined) {
  const { reader, sample, problem } = useReaderFor(id);
  const q = useData<AssetBundle | null>(
    reader && id
      ? async () => {
          const asset = await reader.getAsset(id);
          if (!asset) return null;
          const [events, permissions] = await Promise.all([loadAllEvents(reader, id), reader.getPermissions(id)]);
          return { asset, events, permissions };
        }
      : null,
    [reader, id],
  );
  const derived = useMemo(() => {
    if (!q.data) return null;
    return { anomalies: detectAnomalies(q.data.asset, q.data.events), summary: summarizeAsset(q.data.asset, q.data.events) };
  }, [q.data]);
  return { ...q, reader, sample, problem, derived };
}
