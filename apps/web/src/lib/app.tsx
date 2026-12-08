/**
 * App-wide state: data source (live chain or read-only sample), Adena wallet
 * connection and the transaction runner.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { config, liveConfigured } from "./config";
import { connectAdena, doCall, getAdena, readAccount, switchNetwork, waitForAdena, WalletError, type AdenaAccount } from "./chain/adena";
import { LiveReader, type Reader } from "./chain/reader";
import { GnoRpc } from "./chain/rpc";
import { IDLE, runTx, type TxState } from "./chain/tx";
import type { Write } from "./chain/writes";
import { sampleReader } from "./sample";

export type Mode = "live" | "sample";

interface ChainInfo {
  status: "unknown" | "ok" | "mismatch" | "unreachable";
  chainId?: string;
  height?: number;
  error?: string;
}

interface AppState {
  mode: Mode;
  setMode: (m: Mode) => void;
  liveAvailable: boolean;
  reader: Reader;
  liveReader: Reader | null;
  /** Bumps after every confirmed write so views refetch. */
  dataVersion: number;
  refresh: () => void;
  chain: ChainInfo;
  adenaDetected: boolean | null;
  account: AdenaAccount | null;
  connecting: boolean;
  walletError: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchToChain: () => Promise<void>;
  wrongNetwork: boolean;
  /** Submits a write through Adena and confirms it by reading state back. */
  submit: (w: Write, onUpdate?: (s: TxState) => void) => Promise<TxState>;
}

const Ctx = createContext<AppState | null>(null);
const MODE_KEY = "fixtrace.mode";

export function AppProvider({ children, rpcFetch }: { children: ReactNode; rpcFetch?: typeof fetch }) {
  const liveReader = useMemo(() => (liveConfigured ? new LiveReader(new GnoRpc(config.rpcUrl, rpcFetch), config.pkgPath) : null), [rpcFetch]);
  const [mode, setModeState] = useState<Mode>(() => {
    const saved = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(MODE_KEY) : null;
    if (saved === "sample" || !liveConfigured) return "sample";
    return "live";
  });
  const setMode = useCallback((m: Mode) => {
    if (m === "live" && !liveConfigured) return;
    sessionStorage.setItem(MODE_KEY, m);
    setModeState(m);
  }, []);
  const reader: Reader = mode === "live" && liveReader ? liveReader : sampleReader;

  const [dataVersion, setDataVersion] = useState(0);
  const refresh = useCallback(() => setDataVersion((v) => v + 1), []);

  const [chain, setChain] = useState<ChainInfo>({ status: "unknown" });
  useEffect(() => {
    if (!liveReader) return;
    let alive = true;
    const rpc = (liveReader as LiveReader).rpc;
    rpc
      .status()
      .then((s) => alive && setChain({ status: s.chainId === config.chainId ? "ok" : "mismatch", chainId: s.chainId, height: s.height }))
      .catch((e) => alive && setChain({ status: "unreachable", error: (e as Error).message }));
    return () => {
      alive = false;
    };
  }, [liveReader, dataVersion]);

  const [adenaDetected, setAdenaDetected] = useState<boolean | null>(null);
  const [account, setAccount] = useState<AdenaAccount | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const manualDisconnect = useRef(false);

  useEffect(() => {
    let alive = true;
    waitForAdena().then(async (a) => {
      if (!alive) return;
      setAdenaDetected(!!a);
      if (!a) return;
      // Reuse an existing approval without prompting.
      const acc = await readAccount();
      if (alive && acc && !manualDisconnect.current) setAccount(acc);
      a.On?.("changedAccount", async () => !manualDisconnect.current && setAccount(await readAccount()));
      a.On?.("changedNetwork", async () => !manualDisconnect.current && setAccount(await readAccount()));
    });
    return () => {
      alive = false;
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setWalletError(null);
    manualDisconnect.current = false;
    try {
      setAccount(await connectAdena());
    } catch (e) {
      setWalletError(e instanceof WalletError ? e.message : (e as Error).message);
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    // Adena has no programmatic disconnect; forget the account in this tab.
    manualDisconnect.current = true;
    setAccount(null);
  }, []);

  const switchToChain = useCallback(async () => {
    setWalletError(null);
    try {
      await switchNetwork(config.chainId, config.rpcUrl);
      setAccount(await readAccount());
    } catch (e) {
      setWalletError((e as Error).message);
    }
  }, []);

  const wrongNetwork = !!account && account.chainId !== config.chainId;

  const submit = useCallback(
    async (w: Write, onUpdate?: (s: TxState) => void) => {
      const notify = onUpdate ?? (() => {});
      if (mode !== "live" || !liveReader) {
        const s: TxState = { phase: "failed", func: w.func, message: "Sample mode is read-only. Switch to live mode to write on-chain." };
        notify(s);
        return s;
      }
      if (!account || !getAdena()) {
        const s: TxState = { phase: "failed", func: w.func, message: "Connect Adena to sign this transaction.", errorKind: "no_account" };
        notify(s);
        return s;
      }
      const final = await runTx(account, config.chainId, w, notify, {
        send: (caller, func, args) => doCall(caller, config.pkgPath, func, args),
      });
      if (final.phase === "confirmed") refresh();
      return final;
    },
    [mode, liveReader, account, refresh],
  );

  const value: AppState = {
    mode,
    setMode,
    liveAvailable: liveConfigured,
    reader,
    liveReader,
    dataVersion,
    refresh,
    chain,
    adenaDetected,
    account,
    connecting,
    walletError,
    connect,
    disconnect,
    switchToChain,
    wrongNetwork,
    submit,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

/** Tracks one transaction's state for a form or dialog. */
export function useTx() {
  const { submit } = useApp();
  const [state, setState] = useState<TxState>(IDLE);
  const run = useCallback((w: Write) => submit(w, setState), [submit]);
  const reset = useCallback(() => setState(IDLE), []);
  return { state, run, reset };
}

/** Minimal async data hook that refetches when deps or dataVersion change. */
export function useData<T>(fn: (() => Promise<T>) | null, deps: unknown[]) {
  const { dataVersion } = useApp();
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: !!fn });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!fn) {
      setState({ loading: false });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fn().then(
      (data) => alive && setState({ data, loading: false }),
      (e) => alive && setState({ error: (e as Error).message || "Failed to load", loading: false }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, dataVersion, nonce]);
  return { ...state, reload: () => setNonce((n) => n + 1) };
}
