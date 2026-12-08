/**
 * Normalized diagnostic report ("fixtrace.diagnostic-report/v1") import.
 *
 * Accepts JSON or CSV produced by gateway/fixtrace_gateway.py (or any tool
 * following docs/api.md). Strict schema, size limits, timestamp/unit/range
 * validation. The UI shows the parsed preview and asks for confirmation;
 * the evidence digest is the SHA-256 of the exact file bytes.
 */
import { z } from "zod";
import { J1939_CODE_RE, LIMITS, OBD_CODE_RE } from "../constants";
import { sha256Hex } from "../hash";

export const REPORT_SCHEMA = "fixtrace.diagnostic-report/v1";

const isoTimestamp = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/, "Timestamps must be UTC ISO-8601, e.g. 2026-12-08T10:15:00Z")
  .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date");

const readingSchema = z
  .object({
    t: isoTimestamp,
    rpm: z.number().min(0).max(10000).optional(),
    coolantC: z.number().min(-40).max(150).optional(),
    batteryV: z.number().min(0).max(40).optional(),
    speedKph: z.number().min(0).max(300).optional(),
    loadPct: z.number().min(0).max(100).optional(),
    oilPressureKpa: z.number().min(0).max(1500).optional(),
  })
  .strict();

const codeEntrySchema = z
  .object({
    code: z.string().refine((c) => OBD_CODE_RE.test(c) || J1939_CODE_RE.test(c), "Invalid code"),
    status: z.enum(["stored", "pending", "permanent", "active", "previously_active"]),
  })
  .strict();

export const diagnosticReportSchema = z
  .object({
    schema: z.literal(REPORT_SCHEMA),
    simulated: z.boolean(),
    assetId: z.string().min(3).max(32),
    generatedAt: isoTimestamp,
    source: z
      .object({
        tool: z.string().min(1).max(64),
        version: z.string().min(1).max(32),
        protocol: z.enum(["OBD-II", "J1939"]),
      })
      .strict(),
    meter: z.object({ value: z.number().int().min(0).max(LIMITS.maxMeter), unit: z.enum(["km", "hours"]) }).strict(),
    codes: z.array(codeEntrySchema).max(LIMITS.maxCodes),
    readings: z.array(readingSchema).max(2000),
  })
  .strict();

export type DiagnosticReport = z.infer<typeof diagnosticReportSchema>;

export interface ParsedReport {
  report: DiagnosticReport;
  format: "json" | "csv";
  bytes: number;
  digest: string;
  warnings: string[];
}

export class ReportError extends Error {
  constructor(
    message: string,
    readonly issues: string[] = [],
  ) {
    super(message);
    this.name = "ReportError";
  }
}

const CSV_HEADER = [
  "schema",
  "simulated",
  "asset_id",
  "generated_at",
  "tool",
  "tool_version",
  "protocol",
  "meter",
  "meter_unit",
  "t",
  "rpm",
  "coolant_c",
  "battery_v",
  "speed_kph",
  "load_pct",
  "oil_pressure_kpa",
  "codes",
] as const;

export const CSV_COLUMNS = CSV_HEADER;

function zodIssues(err: z.ZodError): string[] {
  return err.issues.slice(0, 12).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
}

function parseCsv(text: string): unknown {
  const lines = text.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim() !== "");
  if (lines.length < 2) throw new ReportError("CSV must have a header row and at least one data row");
  const header = lines[0].split(",").map((h) => h.trim());
  if (header.join(",") !== CSV_HEADER.join(","))
    throw new ReportError("Unexpected CSV header", [`Expected: ${CSV_HEADER.join(",")}`]);
  const rows = lines.slice(1).map((l, idx) => {
    if (l.includes('"')) throw new ReportError(`Row ${idx + 2}: quoted fields are not supported`);
    const cells = l.split(",");
    if (cells.length !== CSV_HEADER.length) throw new ReportError(`Row ${idx + 2}: expected ${CSV_HEADER.length} columns, got ${cells.length}`);
    return Object.fromEntries(CSV_HEADER.map((h, i) => [h, cells[i].trim()]));
  });
  const first = rows[0];
  for (const [i, r] of rows.entries()) {
    for (const k of ["schema", "simulated", "asset_id", "generated_at", "tool", "tool_version", "protocol", "meter", "meter_unit"] as const) {
      if (r[k] !== first[k]) throw new ReportError(`Row ${i + 2}: column ${k} must be identical on every row`);
    }
  }
  const num = (v: string, label: string, row: number) => {
    if (v === "") return undefined;
    if (!/^-?\d+(\.\d+)?$/.test(v)) throw new ReportError(`Row ${row}: ${label} is not a number`);
    return Number(v);
  };
  const codes = new Set<string>();
  rows.forEach((r) => r.codes.split(/[;\s]+/).filter(Boolean).forEach((c) => codes.add(c.toUpperCase())));
  return {
    schema: first.schema,
    simulated: first.simulated === "true" ? true : first.simulated === "false" ? false : first.simulated,
    assetId: first.asset_id,
    generatedAt: first.generated_at,
    source: { tool: first.tool, version: first.tool_version, protocol: first.protocol },
    meter: { value: num(first.meter, "meter", 2), unit: first.meter_unit },
    codes: [...codes].map((code) => ({ code, status: "stored" })),
    readings: rows.map((r, i) =>
      Object.fromEntries(
        Object.entries({
          t: r.t,
          rpm: num(r.rpm, "rpm", i + 2),
          coolantC: num(r.coolant_c, "coolant_c", i + 2),
          batteryV: num(r.battery_v, "battery_v", i + 2),
          speedKph: num(r.speed_kph, "speed_kph", i + 2),
          loadPct: num(r.load_pct, "load_pct", i + 2),
          oilPressureKpa: num(r.oil_pressure_kpa, "oil_pressure_kpa", i + 2),
        }).filter(([, v]) => v !== undefined),
      ),
    ),
  };
}

/** Parses and validates a report file. Throws ReportError with user-readable issues. */
export async function parseDiagnosticReport(
  bytes: Uint8Array,
  opts: { fileName?: string; now?: number } = {},
): Promise<ParsedReport> {
  if (bytes.byteLength === 0) throw new ReportError("The file is empty");
  if (bytes.byteLength > LIMITS.maxImportBytes)
    throw new ReportError(`File is too large (${bytes.byteLength} bytes). Maximum is ${LIMITS.maxImportBytes} bytes.`);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ReportError("The file is not valid UTF-8 text");
  }
  const trimmed = text.trimStart();
  const format: "json" | "csv" = trimmed.startsWith("{") ? "json" : "csv";
  let raw: unknown;
  if (format === "json") {
    try {
      raw = JSON.parse(text);
    } catch (e) {
      throw new ReportError("The file is not valid JSON", [(e as Error).message]);
    }
  } else {
    raw = parseCsv(text);
  }
  const parsed = diagnosticReportSchema.safeParse(raw);
  if (!parsed.success) throw new ReportError("The report does not match fixtrace.diagnostic-report/v1", zodIssues(parsed.error));
  const report = parsed.data;

  const warnings: string[] = [];
  const now = opts.now ?? Date.now();
  const gen = Date.parse(report.generatedAt);
  if (gen > now + LIMITS.futureToleranceSec * 1000) warnings.push("The report's generatedAt is in the future.");
  for (const r of report.readings) {
    if (Date.parse(r.t) > now + LIMITS.futureToleranceSec * 1000) {
      warnings.push("Some readings have timestamps in the future.");
      break;
    }
  }
  const times = report.readings.map((r) => Date.parse(r.t));
  if (times.some((t, i) => i > 0 && t < times[i - 1])) warnings.push("Readings are not in chronological order.");
  if (report.simulated) warnings.push("This report is SIMULATED. It will be recorded and displayed as simulated data.");
  const protocols = new Set(report.codes.map((c) => (OBD_CODE_RE.test(c.code) ? "OBD-II" : "J1939")));
  if (protocols.size && !protocols.has(report.source.protocol)) warnings.push(`Codes do not match the declared protocol ${report.source.protocol}.`);

  return { report, format, bytes: bytes.byteLength, digest: await sha256Hex(bytes), warnings };
}
