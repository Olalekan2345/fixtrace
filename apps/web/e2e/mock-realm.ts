/**
 * TEST-ONLY in-memory model of realms/fixtrace used by the Playwright "mock"
 * project. It mirrors the realm's rules closely enough to drive UI flows; the
 * real rules are covered by `gno test ./realms/fixtrace/`. Its JSON passes
 * through the same zod schemas as live data, so shape drift fails tests.
 */
type Addr = string;

interface Grant {
  technician: Addr;
  grantedBy: Addr;
  grantedAt: number;
  revokedAt: number;
  revokedBy: Addr;
  revokeReason: string;
  active: boolean;
}
interface Ev {
  assetId: string;
  id: string;
  seq: number;
  type: string;
  author: Addr;
  authorRole: string;
  recordedAt: number;
  recordedHeight: number;
  occurredAt: number;
  meter: number;
  summary: string;
  evidenceHash: string;
  source: string;
  serviceType: string;
  codes: string[];
  decision: string;
  reason: string;
  refEventId: string;
  correctionType: string;
  subject: Addr;
  flags: string[];
  latestReview?: Ev;
  supersededBy: string;
}
interface Asset {
  id: string;
  owner: Addr;
  category: string;
  make: string;
  model: string;
  year: number;
  meterUnit: string;
  initialMeter: number;
  commitment: string;
  createdAt: number;
  createdHeight: number;
  owners: { owner: Addr; since: number; height: number }[];
  grants: Grant[];
  pending: { recipient: Addr; proposedBy: Addr; proposedAt: number } | null;
  events: Ev[];
  baseline: number;
  evidence: Set<string>;
}

export class RealmError extends Error {}
const fail = (m: string): never => {
  throw new RealmError(`fixtrace: ${m}`);
};

export class MockRealm {
  height = 100;
  now = () => Math.floor(Date.now() / 1000);
  assets = new Map<string, Asset>();
  order: string[] = [];
  events = new Map<string, Ev>();

  private asset(id: string) {
    return this.assets.get(id) ?? fail("asset not found");
  }
  private role(a: Asset, c: Addr) {
    if (c === a.owner) return "owner";
    if (a.grants.some((g) => g.active && g.technician === c)) return "technician";
    return fail("caller is not the owner or an authorised technician");
  }
  private newEventId(id: string) {
    if (!/^EV-[0-9A-HJKMNP-TV-Z]{12}$/.test(id)) fail("event id must be EV- followed by 12 Crockford base32 characters");
    if (this.events.has(id)) fail("event id already used");
  }
  private append(a: Asset, e: Partial<Ev> & { type: string; author: Addr; authorRole: string }): Ev {
    const seq = a.events.length;
    const t = this.now();
    const ev: Ev = {
      assetId: a.id,
      id: e.id || `SY-${a.id.slice(3)}-${String(seq).padStart(4, "0")}`,
      seq,
      recordedAt: t,
      recordedHeight: ++this.height,
      occurredAt: e.occurredAt || t,
      meter: 0,
      summary: "",
      evidenceHash: "",
      source: "system",
      serviceType: "",
      codes: [],
      decision: "",
      reason: "",
      refEventId: "",
      correctionType: "",
      subject: "",
      flags: [],
      supersededBy: "",
      ...e,
    } as Ev;
    a.events.push(ev);
    this.events.set(ev.id, ev);
    return ev;
  }
  private flags(a: Asset, meter: number, occurredAt: number, hash: string) {
    const f: string[] = [];
    if (meter > 0) {
      if (meter < a.baseline) f.push("METER_DECREASE");
      else a.baseline = meter;
    }
    if (occurredAt > this.now() + 3600) f.push("FUTURE_DATE");
    if (occurredAt < Date.UTC(a.year - 1, 0, 1) / 1000) f.push("BEFORE_MODEL_YEAR");
    if (hash) {
      if (a.evidence.has(hash)) f.push("DUPLICATE_EVIDENCE");
      else a.evidence.add(hash);
    }
    return f;
  }

  call(caller: Addr, func: string, args: string[]): void {
    const n = (s: string) => {
      if (!/^-?\d+$/.test(s)) fail(`invalid integer ${s}`);
      return Number(s);
    };
    switch (func) {
      case "RegisterAsset": {
        const [id, category, make, model, year, unit, meter, commitment] = args;
        if (!/^FX-[0-9A-HJKMNP-TV-Z]{10}$/.test(id)) fail("asset id must be FX- followed by 10 Crockford base32 characters");
        if (this.assets.has(id)) fail("asset id already registered");
        if (!make.trim() || !model.trim()) fail("make: text is required");
        const t = this.now();
        const a: Asset = {
          id, owner: caller, category, make: make.trim(), model: model.trim(), year: n(year), meterUnit: unit, initialMeter: n(meter), commitment,
          createdAt: t, createdHeight: this.height + 1, owners: [{ owner: caller, since: t, height: this.height + 1 }], grants: [], pending: null,
          events: [], baseline: n(meter), evidence: new Set(),
        };
        this.assets.set(id, a);
        this.order.push(id);
        this.append(a, { type: "registered", author: caller, authorRole: "owner", meter: n(meter) });
        return;
      }
      case "GrantTechnician": {
        const a = this.asset(args[0]);
        if (caller !== a.owner) fail("only the owner can grant technicians");
        if (a.grants.some((g) => g.active && g.technician === args[1])) fail("technician already authorised");
        a.grants.push({ technician: args[1], grantedBy: caller, grantedAt: this.now(), revokedAt: 0, revokedBy: "", revokeReason: "", active: true });
        this.append(a, { type: "technician_granted", author: caller, authorRole: "owner", subject: args[1] });
        return;
      }
      case "RevokeTechnician": {
        const a = this.asset(args[0]);
        if (caller !== a.owner) fail("only the owner can revoke technicians");
        const g = a.grants.find((x) => x.active && x.technician === args[1]) ?? fail("technician is not authorised");
        Object.assign(g, { active: false, revokedAt: this.now(), revokedBy: caller, revokeReason: args[2] });
        this.append(a, { type: "technician_revoked", author: caller, authorRole: "owner", subject: args[1], reason: args[2] });
        return;
      }
      case "SubmitService": {
        const [assetId, id, serviceType, meter, occurredAt, summary, hash] = args;
        const a = this.asset(assetId);
        const role = this.role(a, caller);
        this.newEventId(id);
        const flags = this.flags(a, n(meter), n(occurredAt), hash);
        this.append(a, { id, type: "service", author: caller, authorRole: role, serviceType, meter: n(meter), occurredAt: n(occurredAt), summary, evidenceHash: hash, source: "manual", flags });
        return;
      }
      case "SubmitDiagnostic": {
        const [assetId, id, meter, codes, hash, source] = args;
        const a = this.asset(assetId);
        const role = this.role(a, caller);
        this.newEventId(id);
        if (source !== "manual" && !hash) fail("imported and simulated reports need an evidence hash");
        const list = codes ? [...new Set(codes.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean))] : [];
        const flags = this.flags(a, n(meter), this.now(), hash);
        this.append(a, { id, type: "diagnostic", author: caller, authorRole: role, meter: n(meter), codes: list, evidenceHash: hash, source, flags });
        return;
      }
      case "ReviewService": {
        const [assetId, eventId, decision, reason] = args;
        const a = this.asset(assetId);
        if (caller !== a.owner) fail("only the owner can review records");
        const t = this.events.get(eventId) ?? fail("event not found");
        if (t.authorRole !== "technician") fail("owner-authored records do not need review");
        if (decision === "disputed" && !reason.trim()) fail("reason: text is required");
        t.latestReview = this.append(a, { type: "review", author: caller, authorRole: "owner", decision, reason, refEventId: eventId, source: "manual" });
        return;
      }
      case "SubmitCorrection": {
        const [assetId, id, type, target, meter, summary, hash] = args;
        const a = this.asset(assetId);
        const role = this.role(a, caller);
        this.newEventId(id);
        if (type === "meter_replacement") {
          if (role !== "owner") fail("only the owner can record a meter replacement");
          a.baseline = n(meter);
          this.append(a, { id, type: "correction", correctionType: type, author: caller, authorRole: role, meter: n(meter), summary, evidenceHash: hash, source: "manual" });
        } else {
          const t = this.events.get(target) ?? fail("target event not found");
          if (t.supersededBy) fail("target event is already superseded");
          t.supersededBy = id;
          this.append(a, { id, type: "correction", correctionType: type, refEventId: target, occurredAt: t.occurredAt, author: caller, authorRole: role, meter: n(meter), summary, evidenceHash: hash, source: "manual" });
        }
        return;
      }
      case "ProposeTransfer": {
        const a = this.asset(args[0]);
        if (caller !== a.owner) fail("only the owner can transfer");
        if (a.pending) fail("a transfer is already pending; cancel it first");
        a.pending = { recipient: args[1], proposedBy: caller, proposedAt: this.now() };
        this.append(a, { type: "transfer_proposed", author: caller, authorRole: "owner", subject: args[1] });
        return;
      }
      case "CancelTransfer": {
        const a = this.asset(args[0]);
        if (!a.pending) fail("no pending transfer");
        const role = caller === a.owner ? "owner" : caller === a.pending.recipient ? "recipient" : fail("only the owner or the recipient can cancel");
        const to = a.pending.recipient;
        a.pending = null;
        this.append(a, { type: "transfer_cancelled", author: caller, authorRole: role, subject: to });
        return;
      }
      case "AcceptTransfer": {
        const a = this.asset(args[0]);
        if (!a.pending || a.pending.recipient !== caller) fail("no pending transfer to the caller");
        const prev = a.owner;
        for (const g of a.grants) if (g.active) Object.assign(g, { active: false, revokedAt: this.now(), revokedBy: caller, revokeReason: "ownership_transferred" });
        a.owner = caller;
        a.pending = null;
        a.owners.push({ owner: caller, since: this.now(), height: this.height + 1 });
        this.append(a, { type: "transfer_accepted", author: caller, authorRole: "owner", subject: prev });
        return;
      }
      default:
        fail(`unknown function ${func}`);
    }
  }

  // ------------------------------------------------------------ reads (JSON)
  private assetJson(a: Asset) {
    return {
      id: a.id, owner: a.owner, category: a.category, make: a.make, model: a.model, year: a.year, meterUnit: a.meterUnit, initialMeter: a.initialMeter,
      identifierCommitment: a.commitment, createdAt: a.createdAt, createdHeight: a.createdHeight, status: "active", owners: a.owners,
      eventCount: a.events.length, pendingTransfer: a.pending,
    };
  }
  private eventJson(e: Ev) {
    const a = this.assets.get(e.assetId)!;
    const record = ["service", "diagnostic", "correction"].includes(e.type);
    const reviewState = !record ? "not_applicable" : e.authorRole === "owner" ? "owner_authored" : e.latestReview ? e.latestReview.decision : "pending";
    const { latestReview, ...rest } = e;
    return { ...rest, meterUnit: a.meterUnit, reviewState, latestReviewId: latestReview?.id ?? "" };
  }
  private page<T>(items: T[], offset: number, limit: number) {
    const l = limit <= 0 || limit > 50 ? 50 : limit;
    return { total: items.length, offset, items: items.slice(offset, offset + l) };
  }

  /** Evaluates the qeval expressions the app sends, e.g. GetAsset("FX-…"). */
  qeval(expr: string): string {
    const m = expr.match(/^(\w+)\((.*)\)$/s);
    if (!m) fail("bad expression");
    const args: (string | number)[] = m![2].trim() ? JSON.parse(`[${m![2]}]`) : [];
    const [fn] = [m![1]];
    const s = (i: number) => String(args[i]);
    const i = (k: number) => Number(args[k]);
    const assets = (ids: string[]) => ids.map((id) => this.assetJson(this.assets.get(id)!));
    let out: unknown;
    switch (fn) {
      case "Stats":
        out = { assets: this.assets.size, events: this.events.size };
        break;
      case "GetAsset":
        out = this.assets.has(s(0)) ? this.assetJson(this.assets.get(s(0))!) : null;
        break;
      case "ListAssets":
        out = this.page(assets([...this.order].reverse()), i(0), i(1));
        break;
      case "ListAssetsByOwner":
        out = this.page(assets([...this.assets.values()].filter((a) => a.owner === s(0)).map((a) => a.id).sort()), i(1), i(2));
        break;
      case "ListAssetsByTechnician":
        out = this.page(assets([...this.assets.values()].filter((a) => a.grants.some((g) => g.active && g.technician === s(0))).map((a) => a.id).sort()), i(1), i(2));
        break;
      case "ListIncomingTransfers":
        out = this.page(assets([...this.assets.values()].filter((a) => a.pending?.recipient === s(0)).map((a) => a.id).sort()), i(1), i(2));
        break;
      case "ListEvents": {
        const a = this.assets.get(s(0));
        out = this.page(a ? a.events.map((e) => this.eventJson(e)) : [], i(1), i(2));
        break;
      }
      case "GetEvent":
        out = this.events.has(s(0)) ? this.eventJson(this.events.get(s(0))!) : null;
        break;
      case "GetPermissions": {
        const a = this.assets.get(s(0));
        out = a ? { assetId: a.id, owner: a.owner, grants: a.grants } : null;
        break;
      }
      case "GetTransfer":
        out = this.assets.get(s(0))?.pending ?? null;
        break;
      case "VerifyRecord": {
        const e = this.events.get(s(1));
        const found = !!e && e.assetId === s(0);
        const rec = found && !!e!.evidenceHash;
        out = {
          found, assetId: s(0), eventId: s(1), evidenceRecorded: rec, evidenceMatches: rec && e!.evidenceHash === s(2).toLowerCase(),
          reviewState: found ? (this.eventJson(e!).reviewState as string) : "", flags: found ? e!.flags : [],
        };
        break;
      }
      default:
        fail(`unknown read ${fn}`);
    }
    return JSON.stringify(out);
  }
}

/** Encodes a string like Go's qeval output: ("…" string). */
export function goTyped(s: string): string {
  return `(${JSON.stringify(s)} string)`;
}
