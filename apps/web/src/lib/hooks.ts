import { useCallback, useEffect, useRef, useState } from "react";
import type { Equipment, ServiceRecord } from "@fixtrace/shared";
import { useFixTrace } from "./store";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** Runs `fn` whenever deps change; ignores stale responses. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    setLoading(true);
    fn()
      .then((d) => {
        if (mine !== seq.current) return;
        setData(d);
        setError(undefined);
      })
      .catch((e: unknown) => {
        if (mine !== seq.current) return;
        setError(e instanceof Error ? e : new Error(String(e)));
      })
      .finally(() => {
        if (mine === seq.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export interface FleetItem {
  equipment: Equipment;
  records: ServiceRecord[];
}

/** Equipment owned by the active account, with full record histories. */
export function useFleet(): AsyncState<FleetItem[]> {
  const { client, account, revision } = useFixTrace();
  return useAsync(async () => {
    if (!account) return [];
    const list = await client.listEquipment(account.address);
    return Promise.all(list.map(async (equipment) => ({ equipment, records: await client.getRecords(equipment.id) })));
  }, [client, account?.address, revision]);
}

export function usePassport(id: string | undefined): AsyncState<FleetItem | null> {
  const { client, revision } = useFixTrace();
  return useAsync(async () => {
    if (!id) return null;
    const equipment = await client.getEquipment(id);
    if (!equipment) return null;
    return { equipment, records: await client.getRecords(equipment.id) };
  }, [client, id, revision]);
}
