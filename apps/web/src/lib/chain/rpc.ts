/**
 * Minimal Gno.land JSON-RPC client for read-only queries.
 *
 * Reads use ABCI query path "vm/qeval" with data "<pkgpath>.<Expr>", the same
 * call `gnokey query vm/qeval` makes. Results come back base64-encoded as a
 * Go-style typed value, e.g. ("{\"assets\":1}" string).
 */

export class RpcError extends Error {
  constructor(
    message: string,
    readonly kind: "network" | "http" | "rpc" | "query" | "decode",
  ) {
    super(message);
    this.name = "RpcError";
  }
}

export type Fetch = typeof fetch;

function b64encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function b64decode(s: string): string {
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Decodes a Go strconv.Quote literal body (without surrounding quotes). */
export function unquoteGo(body: string): string {
  let out = "";
  const bytes: number[] = [];
  const flush = () => {
    if (bytes.length) {
      out += new TextDecoder().decode(new Uint8Array(bytes));
      bytes.length = 0;
    }
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== "\\") {
      flush();
      out += c;
      continue;
    }
    const n = body[++i];
    switch (n) {
      case "n": flush(); out += "\n"; break;
      case "t": flush(); out += "\t"; break;
      case "r": flush(); out += "\r"; break;
      case "a": flush(); out += "\x07"; break;
      case "b": flush(); out += "\b"; break;
      case "f": flush(); out += "\f"; break;
      case "v": flush(); out += "\v"; break;
      case "\\": flush(); out += "\\"; break;
      case '"': flush(); out += '"'; break;
      case "'": flush(); out += "'"; break;
      case "x": {
        const hex = body.slice(i + 1, i + 3);
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new RpcError("Bad \\x escape in query result", "decode");
        bytes.push(parseInt(hex, 16));
        i += 2;
        break;
      }
      case "u":
      case "U": {
        const len = n === "u" ? 4 : 8;
        const hex = body.slice(i + 1, i + 1 + len);
        if (!new RegExp(`^[0-9a-fA-F]{${len}}$`).test(hex)) throw new RpcError("Bad unicode escape in query result", "decode");
        flush();
        out += String.fromCodePoint(parseInt(hex, 16));
        i += len;
        break;
      }
      default:
        throw new RpcError(`Unknown escape \\${n} in query result`, "decode");
    }
  }
  flush();
  return out;
}

/** Extracts the string from a qeval result like ("..." string). */
export function parseQevalString(raw: string): string {
  const m = raw.trim().match(/^\("((?:[^"\\]|\\.)*)" string\)$/s);
  if (!m) throw new RpcError(`Unexpected query result: ${raw.slice(0, 80)}`, "decode");
  return unquoteGo(m[1]);
}

/** Pulls the realm's panic message out of a VM error log, if present. */
export function realmErrorMessage(log: string): string | null {
  const m = log.match(/fixtrace: ([^\n"]+)/);
  return m ? m[1].trim() : null;
}

interface AbciResponse {
  result?: { response?: { ResponseBase?: { Error: unknown; Data: string | null; Log: string } } };
  error?: { message?: string; data?: string };
}

export class GnoRpc {
  constructor(
    readonly url: string,
    private readonly fetchImpl: Fetch = (...a) => fetch(...a),
    private readonly timeoutMs = 15000,
  ) {}

  private async call(method: string, params: Record<string, unknown>): Promise<unknown> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
        signal: ctrl.signal,
      });
    } catch (e) {
      throw new RpcError(`Cannot reach the Gno.land RPC at ${this.url}${(e as Error).name === "AbortError" ? " (timed out)" : ""}`, "network");
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new RpcError(`RPC returned HTTP ${res.status}`, "http");
    const body = (await res.json()) as AbciResponse & { result?: unknown };
    if (body.error) throw new RpcError(body.error.data || body.error.message || "RPC error", "rpc");
    return body.result;
  }

  /** Raw ABCI query; returns the decoded Data string. */
  async abciQuery(path: string, data: string): Promise<string> {
    const result = (await this.call("abci_query", { path, data: b64encode(data) })) as AbciResponse["result"];
    const base = result?.response?.ResponseBase;
    if (!base) throw new RpcError("Malformed ABCI response", "decode");
    if (base.Error) {
      const log = base.Log || "";
      throw new RpcError(realmErrorMessage(log) ?? (log.split("\n")[0] || "Query failed"), "query");
    }
    return base.Data ? b64decode(base.Data) : "";
  }

  /** Evaluates a read-only expression in a realm and returns its string result. */
  async qevalString(pkgPath: string, expr: string): Promise<string> {
    return parseQevalString(await this.abciQuery("vm/qeval", `${pkgPath}.${expr}`));
  }

  async status(): Promise<{ chainId: string; height: number; time: string }> {
    const r = (await this.call("status", {})) as { node_info?: { network?: string }; sync_info?: { latest_block_height?: string; latest_block_time?: string } };
    return {
      chainId: r?.node_info?.network ?? "",
      height: Number(r?.sync_info?.latest_block_height ?? 0),
      time: r?.sync_info?.latest_block_time ?? "",
    };
  }
}

/** Go string literal for building qeval expressions from user input. */
export function goString(s: string): string {
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point of this check
  if (/[\u0000-\u001f\u007f]/.test(s)) throw new RpcError("Control characters are not allowed in query arguments", "decode");
  return JSON.stringify(s);
}
