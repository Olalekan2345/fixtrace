/**
 * Transaction lifecycle. A write is "confirmed" only after the expected state
 * is read back from the realm; a hash returned by the wallet is not enough.
 */
import { WalletError, type AdenaAccount, type Submitted, type WalletErrorKind } from "./adena";

export type TxPhase =
  | "idle"
  | "wrong_network"
  | "awaiting_signature"
  | "confirming"
  | "confirmed"
  | "unconfirmed"
  | "rejected"
  | "failed";

export interface TxState {
  phase: TxPhase;
  func?: string;
  hash?: string;
  height?: number | null;
  message?: string;
  errorKind?: WalletErrorKind;
}

export const IDLE: TxState = { phase: "idle" };

export const PHASE_LABEL: Record<TxPhase, string> = {
  idle: "",
  wrong_network: "Wrong network",
  awaiting_signature: "Waiting for your approval in Adena…",
  confirming: "Submitted. Waiting until the record is readable on-chain…",
  confirmed: "Confirmed on-chain",
  unconfirmed: "Submitted, not yet confirmed",
  rejected: "Rejected in wallet",
  failed: "Failed",
};

export const isBusy = (s: TxState) => s.phase === "awaiting_signature" || s.phase === "confirming";

export interface TxRequest {
  func: string;
  args: string[];
  /** Resolves true once the write is visible in realm state. */
  confirm: () => Promise<boolean>;
}

export interface TxDeps {
  send: (caller: string, func: string, args: string[]) => Promise<Submitted>;
  sleep?: (ms: number) => Promise<void>;
  pollMs?: number;
  timeoutMs?: number;
  now?: () => number;
}

/**
 * Runs one write and reports every phase through onUpdate. Never throws:
 * the final state carries the outcome.
 */
export async function runTx(
  account: AdenaAccount,
  expectedChainId: string,
  req: TxRequest,
  onUpdate: (s: TxState) => void,
  deps: TxDeps,
): Promise<TxState> {
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const pollMs = deps.pollMs ?? 2000;
  const timeoutMs = deps.timeoutMs ?? 90000;
  const emit = (s: TxState) => {
    onUpdate(s);
    return s;
  };

  if (account.chainId !== expectedChainId) {
    return emit({
      phase: "wrong_network",
      func: req.func,
      message: `Adena is on "${account.chainId || "unknown"}" but FIXTRACE uses "${expectedChainId}". Switch network and try again.`,
    });
  }

  emit({ phase: "awaiting_signature", func: req.func });
  let sub: Submitted;
  try {
    sub = await deps.send(account.address, req.func, req.args);
  } catch (e) {
    if (e instanceof WalletError) {
      return emit({ phase: e.kind === "rejected" ? "rejected" : "failed", func: req.func, message: e.message, errorKind: e.kind });
    }
    return emit({ phase: "failed", func: req.func, message: (e as Error).message || "Unexpected error", errorKind: "unexpected" });
  }

  emit({ phase: "confirming", func: req.func, hash: sub.hash, height: sub.height });
  const deadline = now() + timeoutMs;
  for (;;) {
    try {
      if (await req.confirm()) return emit({ phase: "confirmed", func: req.func, hash: sub.hash, height: sub.height });
    } catch {
      // Transient read error: keep polling until the deadline.
    }
    if (now() >= deadline) break;
    await sleep(pollMs);
  }
  return emit({
    phase: "unconfirmed",
    func: req.func,
    hash: sub.hash,
    height: sub.height,
    message: "The wallet reported a transaction, but the record is not readable yet. Refresh in a moment; do not resubmit unless it never appears.",
  });
}
