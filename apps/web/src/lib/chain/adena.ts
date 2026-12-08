/**
 * Adena wallet adapter (https://docs.adena.app).
 *
 * Adena injects `window.adena`. Every method resolves to
 * { code, status, type, message, data }. The app never sees or stores a key:
 * signing happens inside the wallet after the user approves.
 *
 * Only methods documented by Adena are used: AddEstablish, GetAccount,
 * SwitchNetwork, AddNetwork, DoContract, On.
 */

export interface AdenaResponse<T = unknown> {
  code: number;
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
}

export interface AdenaAccount {
  address: string;
  chainId: string;
  coins?: string;
  status?: string;
}

export interface MsgCall {
  type: "/vm.m_call";
  value: { caller: string; send: string; pkg_path: string; func: string; args: string[] };
}

export interface AdenaApi {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<AdenaAccount>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse>;
  AddNetwork(net: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse>;
  DoContract(tx: { messages: MsgCall[]; memo?: string }): Promise<AdenaResponse<Record<string, unknown>>>;
  On?(event: "changedAccount" | "changedNetwork", cb: (value: unknown) => void): void;
}

declare global {
  interface Window {
    adena?: AdenaApi;
  }
}

/** Wallet-level failure kinds the UI distinguishes. */
export type WalletErrorKind =
  | "not_installed"
  | "locked"
  | "no_account"
  | "rejected"
  | "wrong_network"
  | "pending_request"
  | "insufficient_funds"
  | "out_of_gas"
  | "realm_error"
  | "failed"
  | "unexpected";

export class WalletError extends Error {
  constructor(
    message: string,
    readonly kind: WalletErrorKind,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "WalletError";
  }
}

export function getAdena(): AdenaApi | null {
  return typeof window !== "undefined" && window.adena ? window.adena : null;
}

/** Adena injects asynchronously; wait briefly before reporting it missing. */
export async function waitForAdena(timeoutMs = 1500): Promise<AdenaApi | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const a = getAdena();
    if (a) return a;
    await new Promise((r) => setTimeout(r, 100));
  }
  return getAdena();
}

function chainLog(data: unknown): string {
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    const parts = [d.error, d.log, (d.deliverTx as Record<string, unknown> | undefined)?.log, (d.checkTx as Record<string, unknown> | undefined)?.log];
    return parts.filter((p) => typeof p === "string" && p).join("\n");
  }
  return typeof data === "string" ? data : "";
}

/** Maps an Adena failure response to a typed error with a plain-language message. */
export function toWalletError(res: AdenaResponse<unknown>, action: string): WalletError {
  const t = res.type || "";
  const log = chainLog(res.data);
  if (t === "WALLET_LOCKED" || res.code === 2000) return new WalletError("Adena is locked. Unlock it and try again.", "locked");
  if (t === "NO_ACCOUNT" || res.code === 3002) return new WalletError("Adena has no account. Create or import one first.", "no_account");
  if (t === "NOT_CONNECTED" || res.code === 1000) return new WalletError("FIXTRACE is not connected to Adena. Connect the wallet again.", "no_account");
  if (t === "UNRESOLVED_TRANSACTION_EXISTS" || res.code === 1001)
    return new WalletError("Adena already has a request waiting. Finish or close it first.", "pending_request");
  if (t.endsWith("_REJECTED") || res.code === 4000) return new WalletError(`${action} was rejected in Adena. Nothing was submitted.`, "rejected");
  if (t === "UNADDED_NETWORK" || t === "UNSUPPORTED_NETWORK") return new WalletError("Adena does not have this network yet.", "wrong_network");
  if (/insufficient (funds|fee)|insufficient coins/i.test(log + res.message))
    return new WalletError("The account does not have enough GNOT for the fee and storage deposit. Get test tokens from the faucet.", "insufficient_funds", log);
  if (/out of gas/i.test(log + res.message)) return new WalletError("The transaction ran out of gas and was not applied.", "out_of_gas", log);
  const m = log.match(/fixtrace: ([^\n"]+)/);
  if (m) return new WalletError(`The realm rejected the transaction: ${m[1].trim()}`, "realm_error", log);
  if (t === "TRANSACTION_FAILED" || res.code === 4001)
    return new WalletError(`${action} failed on-chain${log ? `: ${log.split("\n")[0].slice(0, 200)}` : "."}`, "failed", log);
  return new WalletError(`${action}: ${res.message || t || "unexpected wallet response"}`, "unexpected", log);
}

export async function connectAdena(appName = "FIXTRACE"): Promise<AdenaAccount> {
  const adena = await waitForAdena();
  if (!adena) throw new WalletError("Adena wallet is not installed in this browser.", "not_installed");
  const est = await adena.AddEstablish(appName);
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") throw toWalletError(est, "Connecting");
  const acc = await adena.GetAccount();
  if (acc.status !== "success") throw toWalletError(acc, "Reading the account");
  return acc.data;
}

export async function readAccount(): Promise<AdenaAccount | null> {
  const adena = getAdena();
  if (!adena) return null;
  try {
    const r = await adena.GetAccount();
    return r.status === "success" ? r.data : null;
  } catch {
    return null;
  }
}

/** Asks Adena to switch networks, adding the network first if needed. */
export async function switchNetwork(chainId: string, rpcUrl: string): Promise<void> {
  const adena = getAdena();
  if (!adena) throw new WalletError("Adena wallet is not installed in this browser.", "not_installed");
  let r = await adena.SwitchNetwork(chainId);
  if (r.status !== "success" && (r.type === "UNADDED_NETWORK" || r.type === "UNSUPPORTED_NETWORK" || r.code === 4001)) {
    const add = await adena.AddNetwork({ chainId, chainName: `Gno.land ${chainId}`, rpcUrl });
    if (add.status !== "success" && add.type !== "NETWORK_ALREADY_EXISTS") throw toWalletError(add, "Adding the network");
    r = await adena.SwitchNetwork(chainId);
  }
  if (r.status !== "success") throw toWalletError(r, "Switching network");
}

export interface Submitted {
  hash: string;
  height: number | null;
}

/** Sends one realm call for signing. Resolves when Adena reports the tx was broadcast and included. */
export async function doCall(caller: string, pkgPath: string, func: string, args: string[]): Promise<Submitted> {
  const adena = getAdena();
  if (!adena) throw new WalletError("Adena wallet is not installed in this browser.", "not_installed");
  const res = await adena.DoContract({
    messages: [{ type: "/vm.m_call", value: { caller, send: "", pkg_path: pkgPath, func, args } }],
    memo: "FIXTRACE",
  });
  if (res.status !== "success") throw toWalletError(res, func);
  const d = (res.data ?? {}) as Record<string, unknown>;
  const height = d.height !== undefined && d.height !== null ? Number(d.height) : null;
  return { hash: typeof d.hash === "string" ? d.hash : "", height: Number.isFinite(height) ? height : null };
}
