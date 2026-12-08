/**
 * Gno.land backend. Reads use public RPC (`vm/qeval`, no wallet needed, so
 * QR verification works for anyone); writes are MsgCall transactions signed
 * in Adena.
 */
import type {
  AddRecordInput,
  Equipment,
  LogTelemetryInput,
  RegisterEquipmentInput,
  ServiceRecord,
  Technician,
} from "@fixtrace/shared";
import { callRealm } from "./adena";
import type { FixTraceClient } from "./types";

export interface GnoConfig {
  chainId: string;
  rpcUrl: string;
  pkgPath: string;
  webUrl: string;
  txExplorer: string;
  gasFee: number;
  gasWanted: number;
}

function toBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(s: string): string {
  const bin = atob(s);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Converts a Go-quoted string literal body to a JS string. */
function unquoteGo(body: string): string {
  const jsonSafe = body
    .replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1")
    .replace(/\\a/g, "\\u0007")
    .replace(/\\v/g, "\\u000b")
    .replace(/\\U([0-9a-fA-F]{8})/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\'/g, "'");
  return JSON.parse(`"${jsonSafe}"`) as string;
}

/** Parses qeval output such as `("[{...}]" string)`. */
export function parseQevalString(out: string): string {
  const m = out.trim().match(/^\("((?:[^"\\]|\\.)*)" string\)/s);
  if (!m) throw new Error(`Unexpected qeval result: ${out.slice(0, 120)}`);
  return unquoteGo(m[1]);
}

export class GnoClient implements FixTraceClient {
  readonly kind = "gno" as const;
  private qevalStyle: "dot" | "newline" = "dot";

  constructor(private cfg: GnoConfig) {
    if (!cfg.pkgPath) throw new Error("No realm package path configured");
  }

  private async abciQuery(path: string, data: string): Promise<string> {
    const res = await fetch(this.cfg.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "abci_query",
        params: { path, data: toBase64(data), height: "0", prove: false },
      }),
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const body = (await res.json()) as {
      error?: { message?: string; data?: string };
      result?: { response?: { ResponseBase?: { Error?: unknown; Data?: string | null; Log?: string } } };
    };
    if (body.error) throw new Error(body.error.data || body.error.message || "RPC error");
    const base = body.result?.response?.ResponseBase;
    if (!base) throw new Error("Malformed RPC response");
    if (base.Error) throw new Error(base.Log || JSON.stringify(base.Error));
    return base.Data ? fromBase64(base.Data) : "";
  }

  /** Evaluates a read-only expression in the realm and returns its string result. */
  async qeval(expr: string): Promise<string> {
    const attempt = (style: "dot" | "newline") =>
      this.abciQuery("vm/qeval", style === "dot" ? `${this.cfg.pkgPath}.${expr}` : `${this.cfg.pkgPath}\n${expr}`);
    try {
      return parseQevalString(await attempt(this.qevalStyle));
    } catch (e) {
      // Older gno.land nodes used "pkgpath\nexpr"; try the other format once.
      const other = this.qevalStyle === "dot" ? "newline" : "dot";
      try {
        const out = parseQevalString(await attempt(other));
        this.qevalStyle = other;
        return out;
      } catch {
        throw e;
      }
    }
  }

  private async json<T>(expr: string): Promise<T> {
    return JSON.parse(await this.qeval(expr)) as T;
  }

  private q(s: string) {
    return JSON.stringify(s);
  }

  private call(caller: string, func: string, args: (string | number)[]) {
    return callRealm({
      caller,
      pkgPath: this.cfg.pkgPath,
      func,
      args,
      gasFee: this.cfg.gasFee,
      gasWanted: this.cfg.gasWanted,
    });
  }

  listEquipment(owner = "") {
    return this.json<Equipment[]>(`ListEquipment(${this.q(owner)})`);
  }
  getEquipment(id: string) {
    return this.json<Equipment | null>(`GetEquipment(${this.q(id.trim().toUpperCase())})`);
  }
  getRecords(equipmentId: string) {
    return this.json<ServiceRecord[]>(`GetRecords(${this.q(equipmentId.trim().toUpperCase())})`);
  }
  listRecordsByAuthor(author: string) {
    return this.json<ServiceRecord[]>(`ListRecordsByAuthor(${this.q(author)})`);
  }
  listTechnicians(owner: string) {
    return this.json<Technician[]>(`ListTechnicians(${this.q(owner)})`);
  }
  listEmployers(tech: string) {
    return this.json<Technician[]>(`ListEmployers(${this.q(tech)})`);
  }

  async registerEquipment(caller: string, i: RegisterEquipmentInput) {
    const tx = await this.call(caller, "RegisterEquipment", [
      i.type,
      i.make,
      i.model,
      i.year,
      i.serial,
      i.specs,
      i.usageUnit,
      i.odometer,
    ]);
    const id = await this.qeval(`LatestEquipmentID(${this.q(caller)})`);
    return { ...tx, id };
  }
  addRecord(caller: string, i: AddRecordInput) {
    return this.call(caller, "AddRecord", [i.equipmentId, i.kind, i.title, i.description, i.odometer, i.dtcs.join(",")]);
  }
  approveRecord(caller: string, recordId: string) {
    return this.call(caller, "ApproveRecord", [recordId]);
  }
  rejectRecord(caller: string, recordId: string, reason: string) {
    return this.call(caller, "RejectRecord", [recordId, reason]);
  }
  transferOwnership(caller: string, equipmentId: string, newOwner: string) {
    return this.call(caller, "TransferOwnership", [equipmentId, newOwner]);
  }
  authorizeTechnician(caller: string, tech: string, name: string) {
    return this.call(caller, "AuthorizeTechnician", [tech, name]);
  }
  revokeTechnician(caller: string, tech: string) {
    return this.call(caller, "RevokeTechnician", [tech]);
  }
  logTelemetry(caller: string, i: LogTelemetryInput) {
    return this.call(caller, "LogTelemetry", [i.equipmentId, i.odometer, i.dtcs.join(","), i.summary]);
  }

  passportUrl(equipmentId?: string) {
    const path = this.cfg.pkgPath.replace(/^gno\.land/, "");
    return `${this.cfg.webUrl}${path}${equipmentId ? `:${equipmentId}` : ""}`;
  }
  txUrl(hash: string) {
    if (!hash) return null;
    return this.cfg.txExplorer
      .replace("{hash}", encodeURIComponent(hash))
      .replace("{chainId}", encodeURIComponent(this.cfg.chainId));
  }
}
