import { describe, expect, it, vi } from "vitest";
import { explainCode } from "@fixtrace/shared";
import { buildPrompt, paraphrase, validateParaphrase } from "../ollama";
import { sampleReader } from "../sample";
import { toWalletError, WalletError } from "./adena";
import { LiveReader, loadAllEvents } from "./reader";
import { GnoRpc, goString, parseQevalString, RpcError, unquoteGo } from "./rpc";
import { runTx, type TxState } from "./tx";
import * as W from "./writes";
import { buildHistoryExport, HISTORY_EXPORT_FORMAT } from "../export";

const ACC = { address: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5", chainId: "dev" };

describe("qeval decoding", () => {
  it("unquotes Go string literals", () => {
    expect(unquoteGo(String.raw`{\"a\":\"x\\y\"}`)).toBe('{"a":"x\\y"}');
    expect(unquoteGo(String.raw`line\nnext\ttab`)).toBe("line\nnext\ttab");
    expect(unquoteGo(String.raw`é\U0001F527`)).toBe("é🔧");
    expect(unquoteGo(String.raw`\xc3\xa9`)).toBe("é");
    expect(unquoteGo("é raw")).toBe("é raw");
  });
  it("parses the typed result wrapper", () => {
    expect(parseQevalString(String.raw`("{\"assets\":1,\"events\":1}" string)`)).toBe('{"assets":1,"events":1}');
    expect(() => parseQevalString("(1 int)")).toThrow(RpcError);
  });
  it("builds safe Go string arguments", () => {
    expect(goString('FX-"x')).toBe('"FX-\\"x"');
    expect(() => goString("a\nb")).toThrow();
  });
});

function rpcReturning(data: string | null, error: unknown = null, log = "") {
  const b64 = data === null ? null : Buffer.from(data, "utf8").toString("base64");
  return vi.fn(async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { response: { ResponseBase: { Error: error, Data: b64, Log: log } } } })));
}

describe("LiveReader", () => {
  it("sends vm/qeval with base64 data and validates the JSON", async () => {
    const f = rpcReturning(String.raw`("{\"assets\":2,\"events\":7}" string)`);
    const r = new LiveReader(new GnoRpc("http://rpc", f as unknown as typeof fetch), "gno.land/r/dev/fixtrace");
    expect(await r.stats()).toEqual({ assets: 2, events: 7 });
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.method).toBe("abci_query");
    expect(body.params.path).toBe("vm/qeval");
    expect(Buffer.from(body.params.data, "base64").toString()).toBe("gno.land/r/dev/fixtrace.Stats()");
  });
  it("rejects unexpected shapes instead of rendering them", async () => {
    const f = rpcReturning(String.raw`("{\"assets\":\"lots\"}" string)`);
    const r = new LiveReader(new GnoRpc("http://rpc", f as unknown as typeof fetch), "gno.land/r/dev/fixtrace");
    await expect(r.stats()).rejects.toThrow(/unexpected data shape/);
  });
  it("surfaces realm errors from the log", async () => {
    const f = rpcReturning(null, { msg: "x" }, 'panic: fixtrace: asset not found\nstack…');
    const r = new LiveReader(new GnoRpc("http://rpc", f as unknown as typeof fetch), "gno.land/r/dev/fixtrace");
    await expect(r.getAsset("FX-0000000001")).rejects.toThrow("asset not found");
  });
  it("reports network failures", async () => {
    const f = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const r = new LiveReader(new GnoRpc("http://rpc", f as unknown as typeof fetch), "gno.land/r/dev/fixtrace");
    await expect(r.stats()).rejects.toMatchObject({ kind: "network" });
  });
});

describe("transaction lifecycle", () => {
  const noSleep = async () => {};
  it("confirms only after the record is readable", async () => {
    const states: TxState[] = [];
    let reads = 0;
    const final = await runTx(ACC, "dev", { func: "SubmitService", args: [], confirm: async () => ++reads >= 3 }, (s) => states.push(s), {
      send: async () => ({ hash: "abc", height: 9 }),
      sleep: noSleep,
    });
    expect(states.map((s) => s.phase)).toEqual(["awaiting_signature", "confirming", "confirmed"]);
    expect(final.hash).toBe("abc");
    expect(reads).toBe(3);
  });
  it("a returned hash alone is not confirmation", async () => {
    let t = 0;
    const final = await runTx(ACC, "dev", { func: "X", args: [], confirm: async () => false }, () => {}, {
      send: async () => ({ hash: "abc", height: 9 }),
      sleep: noSleep,
      now: () => (t += 10000),
      timeoutMs: 30000,
    });
    expect(final.phase).toBe("unconfirmed");
  });
  it("stops on wrong network before asking the wallet", async () => {
    const send = vi.fn();
    const final = await runTx({ ...ACC, chainId: "other" }, "dev", { func: "X", args: [], confirm: async () => true }, () => {}, { send });
    expect(final.phase).toBe("wrong_network");
    expect(send).not.toHaveBeenCalled();
  });
  it("maps rejection and failures", async () => {
    const rejected = await runTx(ACC, "dev", { func: "X", args: [], confirm: async () => true }, () => {}, {
      send: async () => {
        throw new WalletError("no", "rejected");
      },
    });
    expect(rejected.phase).toBe("rejected");
    const failed = await runTx(ACC, "dev", { func: "X", args: [], confirm: async () => true }, () => {}, {
      send: async () => {
        throw new WalletError("insufficient", "insufficient_funds");
      },
    });
    expect(failed).toMatchObject({ phase: "failed", errorKind: "insufficient_funds" });
  });
});

describe("Adena response mapping", () => {
  const res = (code: number, type: string, data: unknown = {}) => ({ code, status: "failure" as const, type, message: type, data });
  it("maps documented error types", () => {
    expect(toWalletError(res(4000, "TRANSACTION_REJECTED"), "X").kind).toBe("rejected");
    expect(toWalletError(res(2000, "WALLET_LOCKED"), "X").kind).toBe("locked");
    expect(toWalletError(res(3002, "NO_ACCOUNT"), "X").kind).toBe("no_account");
    expect(toWalletError(res(1001, "UNRESOLVED_TRANSACTION_EXISTS"), "X").kind).toBe("pending_request");
    expect(toWalletError(res(4001, "TRANSACTION_FAILED", { error: "insufficient funds to pay for fees" }), "X").kind).toBe("insufficient_funds");
    expect(toWalletError(res(4001, "TRANSACTION_FAILED", { log: "out of gas in location: ReadFlat" }), "X").kind).toBe("out_of_gas");
    const realm = toWalletError(res(4001, "TRANSACTION_FAILED", { log: "VM call panic: fixtrace: event id already used" }), "X");
    expect(realm.kind).toBe("realm_error");
    expect(realm.message).toMatch(/event id already used/);
  });
});

describe("write builders", () => {
  it("emit arguments in the realm's parameter order", () => {
    const reg = W.registerAsset(sampleReader, { category: "generator", make: "Perkins", model: "X", year: 2021, meterUnit: "hours", meter: 820, identifierCommitment: "" }, "FX-0000000001");
    expect(reg.func).toBe("RegisterAsset");
    expect(reg.args).toEqual(["FX-0000000001", "generator", "Perkins", "X", "2021", "hours", "820", ""]);
    const sv = W.submitService(sampleReader, "FX-0000000001", { serviceType: "oil_change", meter: 10, occurredAt: 1700000000, summary: "Oil", evidenceHash: "" }, "EV-000000000001");
    expect(sv.args).toEqual(["FX-0000000001", "EV-000000000001", "oil_change", "10", "1700000000", "Oil", ""]);
    const dg = W.submitDiagnostic(sampleReader, "FX-0000000001", { meter: 5, codes: ["P0420", "SPN110-FMI0"], evidenceHash: "", sourceType: "manual" }, "EV-000000000002");
    expect(dg.args).toEqual(["FX-0000000001", "EV-000000000002", "5", "P0420,SPN110-FMI0", "", "manual"]);
    const cr = W.submitCorrection(sampleReader, "FX-0000000001", { correctionType: "meter_replacement", targetEventId: "EV-X", meter: 1, summary: "s", evidenceHash: "" }, "EV-000000000003");
    expect(cr.args[3]).toBe("");
  });
  it("confirm by reading state", async () => {
    expect(await W.submitService(sampleReader, "SAMPLE-HILUX", { serviceType: "oil_change", meter: 1, occurredAt: 1, summary: "s", evidenceHash: "" }, "EV-SAMPLE000002").confirm()).toBe(true);
    expect(await W.submitService(sampleReader, "SAMPLE-HILUX", { serviceType: "oil_change", meter: 1, occurredAt: 1, summary: "s", evidenceHash: "" }, "EV-NOTTHERE0001").confirm()).toBe(false);
  });
});

describe("sample data", () => {
  it("is clearly separated and internally consistent", async () => {
    const all = await sampleReader.listAssets();
    expect(all.items.every((a) => a.id.startsWith("SAMPLE-"))).toBe(true);
    const events = await loadAllEvents(sampleReader, "SAMPLE-HILUX");
    for (const e of events) if (e.latestReviewId) expect((await sampleReader.getEvent(e.latestReviewId))?.type).toBe("review");
    const v = await sampleReader.verifyRecord("SAMPLE-HILUX", "EV-SAMPLE000003", "885ab31e631cd848e0a88b9839264d6419feabdb0d793329c26a162f27a12d65");
    expect(v.evidenceMatches).toBe(true);
  });
});

describe("Ollama paraphrase guard", () => {
  const known = explainCode("P0420");
  it("never sends unknown codes", async () => {
    const f = vi.fn();
    const r = await paraphrase(explainCode("P1ABC"), { url: "http://x", model: "m", fetchImpl: f as unknown as typeof fetch });
    expect(r.ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it("rejects added codes, numbers, links and certainty", () => {
    expect(validateParaphrase(known, "This may relate to the catalytic converter. Have a technician check it.").ok).toBe(true);
    expect(validateParaphrase(known, "Also check P0171.").ok).toBe(false);
    expect(validateParaphrase(known, "It costs 400 to fix.").ok).toBe(false);
    expect(validateParaphrase(known, "The vehicle is safe to drive.").ok).toBe(false);
    expect(validateParaphrase(known, "Replacing the converter will fix it.").ok).toBe(false);
    expect(validateParaphrase(known, "See https://example.com").ok).toBe(false);
  });
  it("prompt contains only the rule-based text", () => {
    expect(buildPrompt(known)).toContain(known.meaning);
  });
  it("uses the documented /api/generate endpoint and validates the result", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ response: "Definitely the converter." })));
    const r = await paraphrase(known, { url: "http://localhost:11434/", model: "m", fetchImpl: f as unknown as typeof fetch });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("http://localhost:11434/api/generate");
    expect(r.ok).toBe(false);
  });
});

describe("history export", () => {
  it("copies what was read, orders events, and labels sample data", async () => {
    const asset = (await sampleReader.getAsset("SAMPLE-HILUX"))!;
    const events = (await sampleReader.listEvents("SAMPLE-HILUX", 0, 50)).items;
    const perms = await sampleReader.getPermissions("SAMPLE-HILUX");
    const out = buildHistoryExport(asset, [...events].reverse(), perms, true, new Date("2026-12-08T00:00:00Z"));
    expect(out.format).toBe(HISTORY_EXPORT_FORMAT);
    expect(out.exportedAt).toBe("2026-12-08T00:00:00.000Z");
    expect(out.source).toEqual({ kind: "sample", note: expect.stringContaining("not read from any chain") });
    expect(out.events.map((e) => e.seq)).toEqual([...events].map((e) => e.seq).sort((a, b) => a - b));
    expect(out.asset).toBe(asset);
  });
  it("names the chain for live data", async () => {
    const asset = (await sampleReader.getAsset("SAMPLE-HILUX"))!;
    const out = buildHistoryExport(asset, [], null, false);
    expect(out.source.kind).toBe("live");
  });
});
