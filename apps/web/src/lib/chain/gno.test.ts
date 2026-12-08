import { afterEach, describe, expect, it, vi } from "vitest";
import { GnoClient, parseQevalString } from "./gno";

afterEach(() => vi.unstubAllGlobals());

const cfg = {
  chainId: "dev",
  rpcUrl: "http://127.0.0.1:26657",
  pkgPath: "gno.land/r/dev/fixtrace",
  webUrl: "http://127.0.0.1:8888",
  txExplorer: "https://gnoscan.io/transactions/details?txhash={hash}&chainId={chainId}",
  gasFee: 1,
  gasWanted: 1,
};

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

describe("qeval parsing", () => {
  it("unquotes Go string results containing JSON", () => {
    const out = '("[{\\"id\\":\\"FX-000001\\",\\"specs\\":\\"2.8L · Diesel\\"}]" string)\n';
    expect(JSON.parse(parseQevalString(out))).toEqual([{ id: "FX-000001", specs: "2.8L · Diesel" }]);
  });

  it("rejects unexpected output", () => {
    expect(() => parseQevalString("(42 int)")).toThrow(/Unexpected qeval/);
  });
});

describe("GnoClient", () => {
  it("queries the realm via abci_query vm/qeval", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ result: { response: { ResponseBase: { Error: null, Data: b64('("{\\"equipment\\":3,\\"records\\":9}" string)') } } } }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = new GnoClient(cfg);
    expect(JSON.parse(await client.qeval("Stats()"))).toEqual({ equipment: 3, records: 9 });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.method).toBe("abci_query");
    expect(body.params.path).toBe("vm/qeval");
    expect(Buffer.from(body.params.data, "base64").toString()).toBe("gno.land/r/dev/fixtrace.Stats()");
  });

  it("builds gnoweb and explorer links", () => {
    const client = new GnoClient(cfg);
    expect(client.passportUrl("FX-000001")).toBe("http://127.0.0.1:8888/r/dev/fixtrace:FX-000001");
    expect(client.txUrl("ABC")).toBe("https://gnoscan.io/transactions/details?txhash=ABC&chainId=dev");
  });
});
