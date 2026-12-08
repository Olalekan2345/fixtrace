/**
 * Minimal Ollama client (https://github.com/ollama/ollama/blob/main/docs/api.md).
 * Works from the browser (Ollama allows localhost origins by default) and Node.
 */
import type { CodeDiagnosis, DiagnosisContext } from "./rules-engine";
import type { Severity } from "./dtc-database";

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  timeoutMs?: number;
}

export const DEFAULT_OLLAMA: OllamaConfig = {
  baseUrl: "http://localhost:11434",
  model: "llama3.2",
  timeoutMs: 45_000,
};

export interface OllamaStatus {
  available: boolean;
  models: string[];
  modelInstalled: boolean;
  error?: string;
}

async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fn(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

export async function checkOllama(cfg: OllamaConfig = DEFAULT_OLLAMA): Promise<OllamaStatus> {
  try {
    const res = await withTimeout(3_000, (signal) => fetch(`${cfg.baseUrl.replace(/\/$/, "")}/api/tags`, { signal }));
    if (!res.ok) return { available: false, models: [], modelInstalled: false, error: `HTTP ${res.status}` };
    const body = (await res.json()) as { models?: { name: string }[] };
    const models = (body.models ?? []).map((m) => m.name);
    const modelInstalled = models.some((m) => m === cfg.model || m.split(":")[0] === cfg.model.split(":")[0]);
    return { available: true, models, modelInstalled };
  } catch (e) {
    return { available: false, models: [], modelInstalled: false, error: (e as Error).message };
  }
}

export const SYSTEM_PROMPT = `You are FIXTRACE's diagnostic assistant: an experienced, careful automotive and heavy-equipment technician.
Explain OBD-II diagnostic trouble codes (DTCs) to equipment owners in plain language and recommend concrete inspection steps.
Rules:
- Ground your answer in the reference data provided. Do not invent code definitions that contradict it.
- Order likely causes from most to least probable for the described equipment.
- Steps must be practical and safe; never suggest disabling emissions or safety systems.
- Severity must be one of: low, medium, high, critical.
- Respond ONLY with JSON matching the schema you are given.`;

const SCHEMA_HINT = `{
  "headline": string,
  "recommendations": string[],
  "codes": [{
    "code": string,
    "title": string,
    "system": string,
    "severity": "low"|"medium"|"high"|"critical",
    "summary": string,
    "causes": string[],
    "steps": string[],
    "safeToOperate": boolean
  }]
}`;

export function buildPrompt(codes: string[], reference: CodeDiagnosis[], ctx: DiagnosisContext): string {
  const lines = [
    `Trouble codes: ${codes.join(", ")}`,
    ctx.equipment ? `Equipment: ${ctx.equipment}` : "",
    ctx.mileage ? `Usage reading: ${ctx.mileage}` : "",
    ctx.symptoms ? `Reported symptoms: ${ctx.symptoms}` : "",
    "",
    "Reference data (from the FIXTRACE knowledge base / SAE code structure):",
    JSON.stringify(
      reference.map(({ code, title, system, severity, summary, causes, steps }) => ({
        code,
        title,
        system,
        severity,
        summary,
        causes,
        steps,
      })),
    ),
    "",
    `Return JSON with this shape:\n${SCHEMA_HINT}`,
    "Keep summaries under 60 words, 3-5 causes and 3-5 steps per code, and 2-4 overall recommendations.",
  ];
  return lines.filter((l) => l !== undefined).join("\n");
}

export interface OllamaDiagnosis {
  headline: string;
  recommendations: string[];
  codes: {
    code: string;
    title: string;
    system: string;
    severity: Severity;
    summary: string;
    causes: string[];
    steps: string[];
    safeToOperate: boolean;
  }[];
}

const SEVERITIES: Severity[] = ["low", "medium", "high", "critical"];

/** Defensive parse: models sometimes wrap JSON in prose or code fences. */
export function parseModelJson(text: string): OllamaDiagnosis {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("model did not return JSON");
  const raw = JSON.parse(text.slice(start, end + 1)) as Partial<OllamaDiagnosis>;
  const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : []);
  if (!Array.isArray(raw.codes) || raw.codes.length === 0) throw new Error("model JSON has no codes");
  return {
    headline: typeof raw.headline === "string" ? raw.headline : "",
    recommendations: strArr(raw.recommendations),
    codes: raw.codes.map((c) => ({
      code: String(c?.code ?? "").toUpperCase(),
      title: String(c?.title ?? ""),
      system: String(c?.system ?? ""),
      severity: SEVERITIES.includes(c?.severity as Severity) ? (c.severity as Severity) : "medium",
      summary: String(c?.summary ?? ""),
      causes: strArr(c?.causes),
      steps: strArr(c?.steps),
      safeToOperate: typeof c?.safeToOperate === "boolean" ? c.safeToOperate : true,
    })),
  };
}

export async function generateDiagnosis(
  codes: string[],
  reference: CodeDiagnosis[],
  ctx: DiagnosisContext,
  cfg: OllamaConfig = DEFAULT_OLLAMA,
): Promise<OllamaDiagnosis> {
  const res = await withTimeout(cfg.timeoutMs ?? 45_000, (signal) =>
    fetch(`${cfg.baseUrl.replace(/\/$/, "")}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model: cfg.model,
        system: SYSTEM_PROMPT,
        prompt: buildPrompt(codes, reference, ctx),
        format: "json",
        stream: false,
        options: { temperature: 0.2 },
      }),
    }),
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  const body = (await res.json()) as { response?: string };
  return parseModelJson(body.response ?? "");
}
