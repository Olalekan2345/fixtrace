/**
 * Adena wallet integration (https://docs.adena.app). Adena injects
 * `window.adena`; every call resolves to { code, status, type, message, data }.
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
  publicKey?: unknown;
  status?: string;
}

export interface AdenaMsgCall {
  type: "/vm.m_call";
  value: {
    caller: string;
    send: string;
    pkg_path: string;
    func: string;
    args: string[];
  };
}

export interface AdenaApi {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<AdenaAccount>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse>;
  AddNetwork(net: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse>;
  DoContract(tx: { messages: AdenaMsgCall[]; gasFee: number; gasWanted: number; memo?: string }): Promise<
    AdenaResponse<{ hash?: string; height?: string | number } & Record<string, unknown>>
  >;
  On(event: "changedAccount" | "changedNetwork", cb: (value: string) => void): void;
}

declare global {
  interface Window {
    adena?: AdenaApi;
  }
}

export class WalletError extends Error {
  constructor(
    message: string,
    readonly type?: string,
  ) {
    super(message);
    this.name = "WalletError";
  }
}

export function getAdena(): AdenaApi | null {
  return typeof window !== "undefined" && window.adena ? window.adena : null;
}

/** Adena injects asynchronously; wait briefly before declaring it missing. */
export async function waitForAdena(timeoutMs = 1500): Promise<AdenaApi | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const a = getAdena();
    if (a) return a;
    await new Promise((r) => setTimeout(r, 100));
  }
  return getAdena();
}

function ensure<T>(res: AdenaResponse<T>, action: string): T {
  if (res.status !== "success") {
    const msg = res.type === "TRANSACTION_REJECTED" || res.code === 4001 ? "Request rejected in Adena" : res.message || res.type;
    throw new WalletError(`${action}: ${msg}`, res.type);
  }
  return res.data;
}

/** Connects (establish + network check/switch) and returns the active account. */
export async function connectAdena(chainId: string, rpcUrl: string): Promise<AdenaAccount> {
  const adena = await waitForAdena();
  if (!adena) throw new WalletError("Adena wallet is not installed", "NOT_INSTALLED");

  const est = await adena.AddEstablish("FIXTRACE");
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") ensure(est, "Connect");

  let account = ensure(await adena.GetAccount(), "Get account");
  if (account.chainId !== chainId) {
    let sw = await adena.SwitchNetwork(chainId);
    if (sw.status !== "success") {
      await adena.AddNetwork({ chainId, chainName: `Gno.land ${chainId}`, rpcUrl });
      sw = await adena.SwitchNetwork(chainId);
    }
    if (sw.status !== "success")
      throw new WalletError(`Switch Adena to the "${chainId}" network and try again`, "WRONG_NETWORK");
    account = ensure(await adena.GetAccount(), "Get account");
  }
  return account;
}

export async function getConnectedAccount(): Promise<AdenaAccount | null> {
  const adena = getAdena();
  if (!adena) return null;
  try {
    const res = await adena.GetAccount();
    return res.status === "success" ? res.data : null;
  } catch {
    return null;
  }
}

export async function callRealm(opts: {
  caller: string;
  pkgPath: string;
  func: string;
  args: (string | number)[];
  gasFee: number;
  gasWanted: number;
}): Promise<{ hash: string; height?: number }> {
  const adena = getAdena();
  if (!adena) throw new WalletError("Adena wallet is not installed", "NOT_INSTALLED");
  const res = await adena.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: {
          caller: opts.caller,
          send: "",
          pkg_path: opts.pkgPath,
          func: opts.func,
          args: opts.args.map(String),
        },
      },
    ],
    gasFee: opts.gasFee,
    gasWanted: opts.gasWanted,
    memo: "FIXTRACE",
  });
  const data = ensure(res, opts.func);
  const hash = String(data?.hash ?? "");
  const height = data?.height !== undefined ? Number(data.height) : undefined;
  return { hash, height };
}
