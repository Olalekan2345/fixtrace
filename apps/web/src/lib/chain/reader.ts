/**
 * Typed read access to the FIXTRACE realm. Every response is validated with
 * the shared zod schemas before the UI sees it.
 */
import { z } from "zod";
import {
  assetSchema,
  eventSchema,
  LIMITS,
  pageSchema,
  permissionsSchema,
  pendingTransferSchema,
  statsSchema,
  verifyResultSchema,
  type Asset,
  type ChainEvent,
  type Permissions,
  type VerifyResult,
} from "@fixtrace/shared";
import { GnoRpc, goString, RpcError } from "./rpc";

export type PendingTransfer = z.infer<typeof pendingTransferSchema>;
export interface Page<T> {
  total: number;
  offset: number;
  items: T[];
}
export interface Stats {
  assets: number;
  events: number;
}

/** Read interface implemented by the live RPC reader and the sample reader. */
export interface Reader {
  readonly kind: "live" | "sample";
  stats(): Promise<Stats>;
  getAsset(id: string): Promise<Asset | null>;
  listAssets(offset?: number, limit?: number): Promise<Page<Asset>>;
  listAssetsByOwner(owner: string, offset?: number, limit?: number): Promise<Page<Asset>>;
  listAssetsByTechnician(tech: string, offset?: number, limit?: number): Promise<Page<Asset>>;
  listIncomingTransfers(recipient: string, offset?: number, limit?: number): Promise<Page<Asset>>;
  listEvents(assetId: string, offset?: number, limit?: number): Promise<Page<ChainEvent>>;
  getEvent(eventId: string): Promise<ChainEvent | null>;
  getPermissions(assetId: string): Promise<Permissions | null>;
  getTransfer(assetId: string): Promise<PendingTransfer | null>;
  verifyRecord(assetId: string, eventId: string, evidenceHash: string): Promise<VerifyResult>;
}

function parseJson<T>(schema: z.ZodType<T>, raw: string, what: string): T {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new RpcError(`${what}: realm returned invalid JSON`, "decode");
  }
  const r = schema.safeParse(data);
  if (!r.success) throw new RpcError(`${what}: unexpected data shape (${r.error.issues[0]?.path.join(".")}: ${r.error.issues[0]?.message})`, "decode");
  return r.data;
}

const int = (n: number) => String(Math.max(0, Math.floor(n)));

export class LiveReader implements Reader {
  readonly kind = "live" as const;
  constructor(
    readonly rpc: GnoRpc,
    readonly pkgPath: string,
  ) {}

  private q(expr: string) {
    return this.rpc.qevalString(this.pkgPath, expr);
  }

  async stats() {
    return parseJson(statsSchema, await this.q("Stats()"), "Stats");
  }
  async getAsset(id: string) {
    return parseJson(assetSchema.nullable(), await this.q(`GetAsset(${goString(id)})`), "GetAsset");
  }
  async listAssets(offset = 0, limit: number = LIMITS.pageSize) {
    return parseJson(pageSchema(assetSchema), await this.q(`ListAssets(${int(offset)}, ${int(limit)})`), "ListAssets");
  }
  async listAssetsByOwner(owner: string, offset = 0, limit: number = LIMITS.pageSize) {
    return parseJson(pageSchema(assetSchema), await this.q(`ListAssetsByOwner(${goString(owner)}, ${int(offset)}, ${int(limit)})`), "ListAssetsByOwner");
  }
  async listAssetsByTechnician(tech: string, offset = 0, limit: number = LIMITS.pageSize) {
    return parseJson(pageSchema(assetSchema), await this.q(`ListAssetsByTechnician(${goString(tech)}, ${int(offset)}, ${int(limit)})`), "ListAssetsByTechnician");
  }
  async listIncomingTransfers(recipient: string, offset = 0, limit: number = LIMITS.pageSize) {
    return parseJson(pageSchema(assetSchema), await this.q(`ListIncomingTransfers(${goString(recipient)}, ${int(offset)}, ${int(limit)})`), "ListIncomingTransfers");
  }
  async listEvents(assetId: string, offset = 0, limit: number = LIMITS.pageSize) {
    return parseJson(pageSchema(eventSchema), await this.q(`ListEvents(${goString(assetId)}, ${int(offset)}, ${int(limit)})`), "ListEvents");
  }
  async getEvent(eventId: string) {
    return parseJson(eventSchema.nullable(), await this.q(`GetEvent(${goString(eventId)})`), "GetEvent");
  }
  async getPermissions(assetId: string) {
    return parseJson(permissionsSchema.nullable(), await this.q(`GetPermissions(${goString(assetId)})`), "GetPermissions");
  }
  async getTransfer(assetId: string) {
    return parseJson(pendingTransferSchema.nullable(), await this.q(`GetTransfer(${goString(assetId)})`), "GetTransfer");
  }
  async verifyRecord(assetId: string, eventId: string, evidenceHash: string) {
    return parseJson(verifyResultSchema, await this.q(`VerifyRecord(${goString(assetId)}, ${goString(eventId)}, ${goString(evidenceHash)})`), "VerifyRecord");
  }
}

/** Loads every event of an asset, page by page (bounded by the realm's per-asset limit). */
export async function loadAllEvents(reader: Reader, assetId: string): Promise<ChainEvent[]> {
  const out: ChainEvent[] = [];
  for (let offset = 0; offset < LIMITS.maxEventsPerAsset; offset += LIMITS.pageSize) {
    const page = await reader.listEvents(assetId, offset, LIMITS.pageSize);
    out.push(...page.items);
    if (page.items.length === 0 || out.length >= page.total) break;
  }
  return out;
}
