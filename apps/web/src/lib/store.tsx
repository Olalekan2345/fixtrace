import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { DEMO_ACCOUNTS, shortAddress, type TxResult } from "@fixtrace/shared";
import { config } from "./config";
import { DemoClient } from "./chain/demo";
import { GnoClient } from "./chain/gno";
import { connectAdena, getAdena, getConnectedAccount, waitForAdena } from "./chain/adena";
import type { FixTraceClient } from "./chain/types";
import { loadSettings, saveSettings, type Settings } from "./settings";
import { errorMessage } from "./utils";

export type DemoAccountKey = keyof typeof DEMO_ACCOUNTS;

export interface Account {
  address: string;
  label: string;
  source: "demo" | "adena";
}

interface FixTraceContextValue {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  /** Mode actually in use (gno falls back to demo when no realm is configured). */
  mode: "demo" | "gno";
  gnoMisconfigured: boolean;
  client: FixTraceClient;
  account: Account | null;
  adenaDetected: boolean;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  demoAccountKey: DemoAccountKey;
  setDemoAccount: (key: DemoAccountKey) => void;
  /** Bumped after every successful transaction; include in data-hook deps. */
  revision: number;
  refresh: () => void;
}

const Ctx = createContext<FixTraceContextValue | null>(null);
const DEMO_ACCOUNT_KEY = "fixtrace.demo.account";
const ADENA_CONNECTED_KEY = "fixtrace.adena.connected";

export function FixTraceProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [revision, setRevision] = useState(0);
  const [demoAccountKey, setDemoKey] = useState<DemoAccountKey>(
    () => (localStorage.getItem(DEMO_ACCOUNT_KEY) as DemoAccountKey) || "owner",
  );
  const [adenaAddress, setAdenaAddress] = useState<string | null>(null);
  const [adenaDetected, setAdenaDetected] = useState(() => !!getAdena());
  const [connecting, setConnecting] = useState(false);

  const gnoMisconfigured = settings.mode === "gno" && !settings.gno.pkgPath.trim();
  const mode: "demo" | "gno" = settings.mode === "gno" && !gnoMisconfigured ? "gno" : "demo";

  const client = useMemo<FixTraceClient>(() => {
    if (mode === "gno") {
      return new GnoClient({
        ...settings.gno,
        pkgPath: settings.gno.pkgPath.trim(),
        webUrl: settings.gno.webUrl.replace(/\/$/, ""),
        txExplorer: config.gno.txExplorer,
        gasFee: config.gno.gasFee,
        gasWanted: config.gno.gasWanted,
      });
    }
    return new DemoClient();
  }, [mode, settings.gno]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch, gno: { ...prev.gno, ...patch.gno } };
      saveSettings(next);
      return next;
    });
    setRevision((r) => r + 1);
  }, []);

  // Detect Adena (injected asynchronously) and restore a previous connection.
  useEffect(() => {
    let cancelled = false;
    void waitForAdena(2000).then(async (adena) => {
      if (cancelled) return;
      setAdenaDetected(!!adena);
      if (adena && mode === "gno" && localStorage.getItem(ADENA_CONNECTED_KEY)) {
        const acc = await getConnectedAccount();
        if (!cancelled && acc?.address) setAdenaAddress(acc.address);
      }
      adena?.On("changedAccount", (addr) => {
        setAdenaAddress(addr || null);
        setRevision((r) => r + 1);
      });
      adena?.On("changedNetwork", () => setRevision((r) => r + 1));
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const connect = useCallback(async () => {
    if (mode === "demo") return;
    setConnecting(true);
    try {
      const acc = await connectAdena(settings.gno.chainId, settings.gno.rpcUrl);
      setAdenaAddress(acc.address);
      localStorage.setItem(ADENA_CONNECTED_KEY, "1");
      toast.success("Adena connected", { description: shortAddress(acc.address, 10, 6) });
    } catch (e) {
      toast.error("Could not connect wallet", { description: errorMessage(e) });
    } finally {
      setConnecting(false);
    }
  }, [mode, settings.gno.chainId, settings.gno.rpcUrl]);

  const disconnect = useCallback(() => {
    setAdenaAddress(null);
    localStorage.removeItem(ADENA_CONNECTED_KEY);
  }, []);

  const setDemoAccount = useCallback((key: DemoAccountKey) => {
    setDemoKey(key);
    localStorage.setItem(DEMO_ACCOUNT_KEY, key);
    setRevision((r) => r + 1);
  }, []);

  const account: Account | null = useMemo(() => {
    if (mode === "demo") {
      const a = DEMO_ACCOUNTS[demoAccountKey] ?? DEMO_ACCOUNTS.owner;
      return { address: a.address, label: a.name, source: "demo" };
    }
    return adenaAddress ? { address: adenaAddress, label: shortAddress(adenaAddress), source: "adena" } : null;
  }, [mode, demoAccountKey, adenaAddress]);

  const refresh = useCallback(() => setRevision((r) => r + 1), []);

  const value: FixTraceContextValue = {
    settings,
    updateSettings,
    mode,
    gnoMisconfigured,
    client,
    account,
    adenaDetected,
    connecting,
    connect,
    disconnect,
    demoAccountKey,
    setDemoAccount,
    revision,
    refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFixTrace() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useFixTrace must be used inside <FixTraceProvider>");
  return ctx;
}

/**
 * Runs a transaction with consistent toasts and refreshes data afterwards.
 * Returns the result, or undefined if it failed or no account is connected.
 */
export function useTx() {
  const { account, client, refresh, mode, connect } = useFixTrace();
  return useCallback(
    async <T extends TxResult>(
      label: string,
      fn: (caller: string) => Promise<T>,
      successMessage?: (r: T) => string,
    ): Promise<T | undefined> => {
      if (!account) {
        toast.error("Connect your Adena wallet first", {
          action: { label: "Connect", onClick: () => void connect() },
        });
        return undefined;
      }
      const id = toast.loading(mode === "gno" ? `${label}: confirm in Adena…` : `${label}…`);
      try {
        const res = await fn(account.address);
        const url = client.txUrl(res.hash);
        toast.success(successMessage ? successMessage(res) : `${label}: done`, {
          id,
          description: mode === "gno" ? `Tx ${shortAddress(res.hash, 10, 6)} · on-chain on Gno.land` : "Recorded on the demo ledger",
          action: url ? { label: "View tx", onClick: () => window.open(url, "_blank", "noopener") } : undefined,
        });
        refresh();
        return res;
      } catch (e) {
        toast.error(`${label} failed`, { id, description: errorMessage(e) });
        return undefined;
      }
    },
    [account, client, refresh, mode, connect],
  );
}
