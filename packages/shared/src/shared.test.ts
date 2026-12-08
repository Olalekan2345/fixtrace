import { describe, expect, it } from "vitest";
import vectors from "../fixtures/hash-vectors.json";
import {
  assetSchema,
  canonicalize,
  CanonicalizationError,
  correctionInputSchema,
  detectAnomalies,
  diagnosticInputSchema,
  eventSchema,
  explainCode,
  identifierCommitment,
  isAssetId,
  isEventId,
  newAssetId,
  newEventId,
  normalizeAssetId,
  parseDiagnosticReport,
  proofLabels,
  randomBase32,
  registerInputSchema,
  ReportError,
  reviewInputSchema,
  sha256Hex,
  summarizeAsset,
  type Asset,
  type ChainEvent,
} from "./index";

const OWNER = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
const TECH = "g1us8428u2a5satrlxzagqqa5m6vmuze025anjlj";
const T0 = 1780315200; // 2026-06-01T12:00:00Z

function asset(over: Partial<Asset> = {}): Asset {
  return {
    id: "FX-0000000001",
    owner: OWNER,
    category: "vehicle",
    make: "Toyota",
    model: "Hilux",
    year: 2019,
    meterUnit: "km",
    initialMeter: 50000,
    identifierCommitment: "",
    createdAt: T0,
    createdHeight: 10,
    status: "active",
    owners: [{ owner: OWNER, since: T0, height: 10 }],
    eventCount: 1,
    pendingTransfer: null,
    ...over,
  };
}

let seq = 0;
function ev(over: Partial<ChainEvent> = {}): ChainEvent {
  const s = over.seq ?? ++seq;
  return {
    assetId: "FX-0000000001",
    id: `EV-${String(s).padStart(12, "0")}`,
    seq: s,
    type: "service",
    author: OWNER,
    authorRole: "owner",
    recordedAt: T0 + s * 60,
    recordedHeight: 10 + s,
    occurredAt: T0 + s * 60,
    meter: 0,
    meterUnit: "km",
    summary: "",
    evidenceHash: "",
    source: "manual",
    serviceType: "oil_change",
    codes: [],
    decision: "",
    reason: "",
    refEventId: "",
    correctionType: "",
    subject: "",
    flags: [],
    reviewState: "owner_authored",
    latestReviewId: "",
    supersededBy: "",
    ...over,
  };
}

describe("canonical JSON + SHA-256 vectors (shared with the Python gateway)", () => {
  for (const v of vectors.vectors) {
    it(v.name, async () => {
      expect(canonicalize(v.input)).toBe(v.canonical);
      expect(await sha256Hex(v.canonical)).toBe(v.sha256);
    });
  }
  it("hashes raw bytes", async () => {
    for (const b of vectors.bytes) expect(await sha256Hex(new TextEncoder().encode(b.text))).toBe(b.sha256);
  });
  it("rejects values that do not hash identically across languages", () => {
    expect(() => canonicalize({ a: undefined })).toThrow(CanonicalizationError);
    expect(() => canonicalize({ a: NaN })).toThrow(CanonicalizationError);
    expect(() => canonicalize({ a: Infinity })).toThrow(CanonicalizationError);
    expect(() => canonicalize({ a: 1e-7 })).toThrow(CanonicalizationError);
    expect(() => canonicalize({ a: 2 ** 60 })).toThrow(CanonicalizationError);
    expect(() => canonicalize({ "ключ": 1 })).toThrow(CanonicalizationError);
    expect(canonicalize({ a: -0 })).toBe('{"a":0}');
  });
});

describe("identifier commitment", () => {
  it("matches the independent vectors", async () => {
    for (const c of vectors.identifierCommitments) expect(await identifierCommitment(c.identifier, c.salt)).toBe(c.commitment);
  });
  it("requires a random salt", async () => {
    await expect(identifierCommitment("JTDKB20U793123456", "")).rejects.toThrow();
    await expect(identifierCommitment("JTDKB20U793123456", "abc")).rejects.toThrow();
  });
});

describe("ids", () => {
  it("generates valid random ids", () => {
    const a = new Set(Array.from({ length: 200 }, newAssetId));
    expect(a.size).toBe(200);
    for (const id of a) expect(isAssetId(id)).toBe(true);
    expect(isEventId(newEventId())).toBe(true);
  });
  it("maps random bytes uniformly onto the 32-symbol alphabet", () => {
    expect(randomBase32(4, () => new Uint8Array([0, 31, 32, 255]))).toBe("0Z0Z");
  });
  it("normalises typed ids", () => {
    expect(normalizeAssetId(" fx-0o1il23456 ")).toBe("FX-0011123456");
    expect(normalizeAssetId("fx0000000001")).toBe("FX-0000000001");
    expect(normalizeAssetId("sample-hilux")).toBe("SAMPLE-HILUX");
  });
});

describe("input schemas", () => {
  it("validates registration", () => {
    expect(registerInputSchema.safeParse({ category: "vehicle", make: "Toyota", model: "Hilux", year: 2019, meterUnit: "km", meter: 1, identifierCommitment: "" }).success).toBe(true);
    expect(registerInputSchema.safeParse({ category: "boat", make: "x", model: "y", year: 2019, meterUnit: "km", meter: 1, identifierCommitment: "" }).success).toBe(false);
    expect(registerInputSchema.safeParse({ category: "vehicle", make: "a\u0007", model: "y", year: 2019, meterUnit: "km", meter: 1, identifierCommitment: "" }).success).toBe(false);
    expect(registerInputSchema.safeParse({ category: "vehicle", make: "a", model: "y", year: 1800, meterUnit: "km", meter: 1, identifierCommitment: "" }).success).toBe(false);
    expect(registerInputSchema.safeParse({ category: "vehicle", make: "a", model: "y", year: 2019, meterUnit: "km", meter: 1.5, identifierCommitment: "" }).success).toBe(false);
  });
  it("validates diagnostics, reviews and corrections", () => {
    expect(diagnosticInputSchema.safeParse({ meter: 1, codes: ["P0420", "SPN110-FMI0"], evidenceHash: "", sourceType: "manual" }).success).toBe(true);
    expect(diagnosticInputSchema.safeParse({ meter: 1, codes: ["P9999X"], evidenceHash: "", sourceType: "manual" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ decision: "disputed", reason: "" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ decision: "confirmed", reason: "" }).success).toBe(true);
    expect(correctionInputSchema.safeParse({ correctionType: "supersede", targetEventId: "", meter: 1, summary: "x", evidenceHash: "" }).success).toBe(false);
  });
  it("parses realm JSON shapes", () => {
    expect(assetSchema.safeParse(asset()).success).toBe(true);
    expect(eventSchema.safeParse(ev()).success).toBe(true);
    expect(eventSchema.safeParse({ ...ev(), reviewState: "approved" }).success).toBe(false);
  });
});

describe("rule-based diagnostic explanations", () => {
  it("explains a known OBD-II code and labels it rule-based", () => {
    const e = explainCode("p0420");
    expect(e.status).toBe("known");
    expect(e.source).toBe("rule-based");
    expect(e.uncertainty.length).toBeGreaterThan(0);
  });
  it("never interprets unknown or manufacturer-specific codes", () => {
    const m = explainCode("P1ABC");
    expect(m.status).toBe("unknown");
    expect(m.meaning).toMatch(/manufacturer-specific/);
    expect(m.possibleCauses).toEqual([]);
    expect(explainCode("P0999").status).toBe("unknown");
    expect(explainCode("SPN999999-FMI1").status).toBe("unknown");
    expect(explainCode("hello").protocol).toBe("invalid");
  });
  it("explains a known J1939 SPN/FMI pair", () => {
    const e = explainCode("SPN110-FMI0");
    expect(e.status).toBe("known");
    expect(e.protocol).toBe("J1939");
  });
});

const enc = (s: string) => new TextEncoder().encode(s);
const NOW = Date.parse("2026-12-08T12:00:00Z");
const reportJson = {
  schema: "fixtrace.diagnostic-report/v1",
  simulated: true,
  assetId: "FX-0000000001",
  generatedAt: "2026-12-08T10:00:00Z",
  source: { tool: "fixtrace-gateway-sim", version: "1.0.0", protocol: "OBD-II" },
  meter: { value: 84210, unit: "km" },
  codes: [{ code: "P0420", status: "stored" }],
  readings: [{ t: "2026-12-08T10:00:00Z", rpm: 780, coolantC: 88, batteryV: 13.8 }],
};

describe("diagnostic report import", () => {
  it("parses JSON and hashes the exact bytes", async () => {
    const text = JSON.stringify(reportJson);
    const r = await parseDiagnosticReport(enc(text), { now: NOW });
    expect(r.format).toBe("json");
    expect(r.digest).toBe(await sha256Hex(text));
    expect(r.warnings.some((w) => /SIMULATED/.test(w))).toBe(true);
  });
  it("parses CSV", async () => {
    const header = "schema,simulated,asset_id,generated_at,tool,tool_version,protocol,meter,meter_unit,t,rpm,coolant_c,battery_v,speed_kph,load_pct,oil_pressure_kpa,codes";
    const row = (t: string, codes: string) => `fixtrace.diagnostic-report/v1,false,FX-0000000001,2026-12-08T10:00:00Z,obd-tool,2.1,OBD-II,84210,km,${t},800,90,14.1,0,20,,${codes}`;
    const csv = [header, row("2026-12-08T10:00:00Z", "P0420;P0171"), row("2026-12-08T10:00:05Z", "P0420")].join("\n");
    const r = await parseDiagnosticReport(enc(csv), { now: NOW });
    expect(r.format).toBe("csv");
    expect(r.report.codes.map((c) => c.code)).toEqual(["P0420", "P0171"]);
    expect(r.report.readings).toHaveLength(2);
    expect(r.warnings).toEqual([]);
  });
  it("rejects malformed, oversized and non-UTF-8 input", async () => {
    await expect(parseDiagnosticReport(enc(""))).rejects.toThrow(ReportError);
    await expect(parseDiagnosticReport(enc("{not json"))).rejects.toThrow(/not valid JSON/);
    await expect(parseDiagnosticReport(new Uint8Array([0xff, 0xfe, 0x00]))).rejects.toThrow(/UTF-8/);
    await expect(parseDiagnosticReport(new Uint8Array(300 * 1024).fill(0x20))).rejects.toThrow(/too large/);
    await expect(parseDiagnosticReport(enc(JSON.stringify({ ...reportJson, extra: 1 })))).rejects.toThrow(ReportError);
    await expect(parseDiagnosticReport(enc(JSON.stringify({ ...reportJson, generatedAt: "08/12/2026" })))).rejects.toThrow(ReportError);
    await expect(parseDiagnosticReport(enc(JSON.stringify({ ...reportJson, codes: [{ code: "BAD", status: "stored" }] })))).rejects.toThrow(ReportError);
  });
  it("warns about future timestamps and protocol mismatch", async () => {
    const r = await parseDiagnosticReport(
      enc(JSON.stringify({ ...reportJson, generatedAt: "2027-01-01T00:00:00Z", codes: [{ code: "SPN110-FMI0", status: "active" }] })),
      { now: NOW },
    );
    expect(r.warnings.some((w) => /future/.test(w))).toBe(true);
    expect(r.warnings.some((w) => /protocol/.test(w))).toBe(true);
  });
});

describe("anomaly rules", () => {
  it("flags a meter decrease against accepted history only", () => {
    seq = 0;
    const events = [
      ev({ type: "registered", meter: 50000, source: "system", reviewState: "not_applicable" }),
      ev({ meter: 60000 }),
      ev({ meter: 999999, authorRole: "technician", author: TECH, reviewState: "pending" }),
      ev({ meter: 61000 }),
      ev({ meter: 55000 }),
    ];
    const flags = detectAnomalies(asset(), events);
    const dec = flags.filter((f) => f.code === "METER_DECREASE");
    expect(dec).toHaveLength(1);
    expect(dec[0].eventIds).toEqual([events[3].id, events[4].id]);
  });
  it("starts a new baseline after an accepted meter replacement", () => {
    seq = 0;
    const events = [
      ev({ type: "registered", meter: 50000, source: "system", reviewState: "not_applicable" }),
      ev({ meter: 60000 }),
      ev({ type: "correction", correctionType: "meter_replacement", meter: 10, serviceType: "" }),
      ev({ meter: 500 }),
    ];
    expect(detectAnomalies(asset(), events).filter((f) => f.code === "METER_DECREASE")).toEqual([]);
  });
  it("flags date conflicts, future dates, pre-model-year dates, duplicate evidence and disputes", () => {
    seq = 0;
    const h = "a".repeat(64);
    const events = [
      ev({ meter: 70000, occurredAt: T0 }),
      ev({ meter: 65000, occurredAt: T0 + 86400 }),
      ev({ meter: 0, occurredAt: T0 + 10 * 86400, recordedAt: T0 }),
      ev({ meter: 0, occurredAt: Date.UTC(2010, 0, 1) / 1000 }),
      ev({ evidenceHash: h }),
      ev({ evidenceHash: h }),
      ev({ authorRole: "technician", reviewState: "disputed" }),
    ];
    const codes = new Set(detectAnomalies(asset(), events).map((f) => f.code));
    for (const c of ["DATE_CONFLICT", "FUTURE_DATE", "BEFORE_MODEL_YEAR", "DUPLICATE_EVIDENCE", "DISPUTED"] as const) expect(codes.has(c)).toBe(true);
  });
  it("reports nothing for a clean history", () => {
    seq = 0;
    const events = [ev({ type: "registered", meter: 50000, source: "system", reviewState: "not_applicable" }), ev({ meter: 51000 }), ev({ meter: 52000 })];
    expect(detectAnomalies(asset(), events)).toEqual([]);
  });
});

describe("proof labels and summary", () => {
  it("separates what is and is not established", () => {
    const pending = proofLabels(ev({ authorRole: "technician", reviewState: "pending", evidenceHash: "b".repeat(64) }), { sample: false });
    expect(pending.map((l) => l.text)).toEqual([
      "Recorded on-chain",
      "Submitted by authorized technician wallet",
      "Awaiting owner review",
      "Evidence digest recorded (not checked)",
    ]);
    const sample = proofLabels(ev({ source: "simulated" }), { sample: true, evidence: "mismatch" });
    expect(sample[0].key).toBe("sample");
    expect(sample.some((l) => l.text === "Evidence does not match")).toBe(true);
    expect(sample.some((l) => l.text === "Simulated data")).toBe(true);
  });
  it("summarises accepted history", () => {
    seq = 0;
    const events = [
      ev({ type: "registered", meter: 50000, source: "system", reviewState: "not_applicable" }),
      ev({ meter: 52000, occurredAt: T0 + 100 }),
      ev({ meter: 90000, authorRole: "technician", reviewState: "pending" }),
      ev({ type: "diagnostic", codes: ["P0420", "P1ABC"], serviceType: "" }),
    ];
    const s = summarizeAsset(asset(), events);
    expect(s.acceptedMeter).toBe(52000);
    expect(s.pendingReviews).toBe(1);
    expect(s.serviceRecords).toBe(1);
    expect(s.latestCodes).toEqual([
      { code: "P0420", known: true },
      { code: "P1ABC", known: false },
    ]);
  });
});

describe("gateway parity (files written by gateway/fixtrace_gateway.py)", () => {
  it("parses the Python-generated samples and hashes the same bytes", async () => {
    const { readFileSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const root = new URL("../../../samples/", import.meta.url);
    for (const name of ["vehicle-obd-simulated.json", "vehicle-obd-simulated.csv", "generator-j1939-simulated.json"]) {
      const bytes = new Uint8Array(readFileSync(new URL(name, root)));
      const r = await parseDiagnosticReport(bytes, { now: NOW });
      expect(r.report.simulated).toBe(true);
      expect(r.digest).toBe(createHash("sha256").update(bytes).digest("hex"));
    }
    const json = await parseDiagnosticReport(new Uint8Array(readFileSync(new URL("vehicle-obd-simulated.json", root))), { now: NOW });
    const csv = await parseDiagnosticReport(new Uint8Array(readFileSync(new URL("vehicle-obd-simulated.csv", root))), { now: NOW });
    expect(csv.report).toEqual(json.report);
  });
});
