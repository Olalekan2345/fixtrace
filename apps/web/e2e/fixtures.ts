/**
 * TEST-ONLY fixtures.
 *
 * - `wallet`: a stand-in for the Adena extension, injected into the page. It
 *   implements the documented response envelope { code, status, type,
 *   message, data } and lets a test switch account/network or force a
 *   rejection. It exists only in Playwright runs; the app never ships it.
 * - mock project: RPC requests are answered by MockRealm and wallet calls
 *   execute against it.
 * - gnodev project: RPC goes to a real local gnodev chain; wallet calls are
 *   signed with gnokey using gnodev's public test key (local dev chain only).
 */
import { test as base, expect, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseQevalString } from "../src/lib/chain/rpc";
import { goTyped, MockRealm, RealmError } from "./mock-realm";

const run = promisify(execFile);

export const RPC = "http://127.0.0.1:26657";
export const CHAIN = "dev";
export const PKG = "gno.land/r/dev/fixtrace";

export const ADDR = {
  owner: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
  technician: "g1kcdd3n0d472g2p5l8svyg9t0wq6h5857nq992f",
  buyer: "g1d598tyfatprdstalqutk62cnzpm3thvyy9mypg",
};

export type FailMode = null | "reject" | "insufficient" | "locked";

export interface WalletControl {
  setAccount(address: string | null): Promise<void>;
  setChain(chainId: string): Promise<void>;
  failNext(mode: FailMode): void;
  calls: { caller: string; func: string; args: string[] }[];
}

interface Signer {
  (caller: string, func: string, args: string[]): Promise<{ ok: true; hash: string; height: number } | { ok: false; log: string }>;
}

async function installWallet(page: Page, signer: Signer): Promise<WalletControl> {
  let failMode: FailMode = null;
  const calls: WalletControl["calls"] = [];
  await page.exposeFunction("__fxSign", async (caller: string, func: string, args: string[]) => {
    calls.push({ caller, func, args });
    const mode = failMode;
    failMode = null;
    if (mode === "reject") return { code: 4000, status: "failure", type: "TRANSACTION_REJECTED", message: "User rejected", data: {} };
    if (mode === "locked") return { code: 2000, status: "failure", type: "WALLET_LOCKED", message: "Wallet locked", data: {} };
    if (mode === "insufficient")
      return { code: 4001, status: "failure", type: "TRANSACTION_FAILED", message: "Transaction failed", data: { error: "insufficient funds to pay for fees" } };
    const r = await signer(caller, func, args);
    return r.ok
      ? { code: 0, status: "success", type: "TRANSACTION_SUCCESS", message: "ok", data: { hash: r.hash, height: r.height } }
      : { code: 4001, status: "failure", type: "TRANSACTION_FAILED", message: "Transaction failed", data: { log: r.log } };
  });
  await page.addInitScript(
    ({ owner, chain }) => {
      const w = window as unknown as Record<string, unknown>;
      // Persist the shim's account/network across reloads within the tab, like a real extension.
      const saved = sessionStorage.getItem("__fxWallet");
      const state = (w.__fxWallet = saved ? (JSON.parse(saved) as { address: string | null; chainId: string }) : { address: owner, chainId: chain });
      const persist = () => sessionStorage.setItem("__fxWallet", JSON.stringify(state));
      persist();
      const ok = (data: unknown) => ({ code: 0, status: "success", type: "SUCCESS", message: "", data });
      const listeners: ((v: unknown) => void)[] = [];
      w.__fxNotify = () => (persist(), listeners.forEach((l) => l(state.address)));
      w.adena = {
        AddEstablish: async () => ok({}),
        GetAccount: async () =>
          state.address ? ok({ address: state.address, chainId: state.chainId, status: "ACTIVE" }) : { code: 3002, status: "failure", type: "NO_ACCOUNT", message: "", data: null },
        SwitchNetwork: async (id: string) => {
          state.chainId = id;
          persist();
          return ok({});
        },
        AddNetwork: async () => ok({}),
        On: (_e: string, cb: (v: unknown) => void) => listeners.push(cb),
        DoContract: async (tx: { messages: { value: { caller: string; func: string; args: string[] } }[] }) => {
          const m = tx.messages[0].value;
          return (w.__fxSign as (c: string, f: string, a: string[]) => Promise<unknown>)(m.caller, m.func, m.args);
        },
      };
    },
    { owner: ADDR.owner, chain: CHAIN },
  );
  return {
    calls,
    failNext: (m) => {
      failMode = m;
    },
    setAccount: async (address) => {
      await page.evaluate((a) => {
        const w = window as unknown as { __fxWallet: { address: string | null }; __fxNotify: () => void };
        w.__fxWallet.address = a;
        w.__fxNotify();
      }, address);
    },
    setChain: async (chainId) => {
      await page.evaluate((c) => {
        const w = window as unknown as { __fxWallet: { chainId: string }; __fxNotify: () => void };
        w.__fxWallet.chainId = c;
        w.__fxNotify();
      }, chainId);
    },
  };
}

function mockSigner(realm: MockRealm): Signer {
  return async (caller, func, args) => {
    try {
      realm.call(caller, func, args);
      return { ok: true, hash: `mock-${realm.height}`, height: realm.height };
    } catch (e) {
      if (e instanceof RealmError) return { ok: false, log: `VM call panic: ${e.message}` };
      throw e;
    }
  };
}

/** gnodev: sign with gnokey (key names map to addresses in the scratch keybase). */
export function gnokeySigner(home: string, keys: Record<string, string>, password: string): Signer {
  return async (caller, func, args) => {
    const key = keys[caller];
    if (!key) return { ok: false, log: `no local key for ${caller}` };
    const argv = ["maketx", "call", "-pkgpath", PKG, "-func", func, ...args.flatMap((a) => ["-args", a]), "-gas-fee", "1000000ugnot", "-gas-wanted", "60000000", "-broadcast", "-chainid", CHAIN, "-remote", RPC.replace("http", "tcp"), "-home", home, "-insecure-password-stdin", key];
    try {
      const child = run("gnokey", argv, { timeout: 60000 });
      child.child.stdin?.end(`${password}\n`);
      const { stdout } = await child;
      const hash = stdout.match(/TX HASH:\s*(\S+)/)?.[1] ?? "";
      const height = Number(stdout.match(/HEIGHT:\s*(\d+)/)?.[1] ?? 0);
      return { ok: true, hash, height };
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string; message: string };
      return { ok: false, log: `${err.stderr ?? ""}\n${err.stdout ?? ""}\n${err.message}` };
    }
  };
}

/** gnodev: the signer configured from FX_GNOKEY_* (for direct calls a test makes outside the UI). */
export function envSigner(): Signer {
  return gnokeySigner(process.env.FX_GNOKEY_HOME ?? "", JSON.parse(process.env.FX_GNOKEY_KEYS ?? "{}"), process.env.FX_GNOKEY_PASSWORD ?? "");
}

/** gnodev: evaluate a realm expression over the real RPC (same path the app uses). */
export async function qeval(expr: string): Promise<string> {
  const data = Buffer.from(`${PKG}.${expr}`).toString("base64");
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: "vm/qeval", data } }),
  });
  const body = (await res.json()) as { result: { response: { ResponseBase: { Error: unknown; Data: string | null } } } };
  const r = body.result.response.ResponseBase;
  if (r.Error) throw new Error(`qeval failed: ${JSON.stringify(r.Error)}`);
  const text = Buffer.from(r.Data ?? "", "base64").toString("utf8");
  return parseQevalString(text);
}

export const test = base.extend<{ realm: MockRealm | null; wallet: WalletControl }>({
  realm: async ({ page }, use, info) => {
    if (info.project.name !== "mock") return use(null);
    const realm = new MockRealm();
    await page.route(`${RPC}/**`, async (route) => {
      const body = route.request().postDataJSON() as { method: string; params: { path?: string; data?: string } };
      const reply = (result: unknown) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, result }) });
      if (body.method === "status") return reply({ node_info: { network: CHAIN }, sync_info: { latest_block_height: String(realm.height), latest_block_time: new Date().toISOString() } });
      if (body.method === "abci_query" && body.params.path === "vm/qeval") {
        const expr = Buffer.from(body.params.data ?? "", "base64").toString("utf8");
        const prefix = `${PKG}.`;
        try {
          if (!expr.startsWith(prefix)) throw new RealmError("unknown package");
          const data = Buffer.from(goTyped(realm.qeval(expr.slice(prefix.length)))).toString("base64");
          return reply({ response: { ResponseBase: { Error: null, Data: data, Log: "" } } });
        } catch (e) {
          return reply({ response: { ResponseBase: { Error: { msg: "err" }, Data: null, Log: (e as Error).message } } });
        }
      }
      return route.fulfill({ status: 400, body: "unsupported" });
    });
    await use(realm);
  },
  wallet: [
    async ({ page, realm }, use, info) => {
    const signer =
      info.project.name === "mock"
        ? mockSigner(realm!)
        : envSigner();
    await use(await installWallet(page, signer));
    },
    { auto: true },
  ],
});

export { expect };
