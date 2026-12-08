/**
 * Optional local paraphrase of rule-based diagnostic text with Ollama.
 *
 * - Off by default; the user must opt in under Settings and pick a model.
 * - Talks only to the Ollama URL the user configured (default localhost).
 * - Only *known* rule-based explanations are sent. Unknown codes are never
 *   sent and never "explained".
 * - The model is asked to rephrase, not to diagnose. Output is validated and
 *   discarded if it adds codes, numbers, links, certainty or safety claims.
 * - The rule-based text is always shown next to the paraphrase.
 */
import type { DtcExplanation } from "@fixtrace/shared";

export interface ParaphraseResult {
  ok: boolean;
  text?: string;
  reason?: string;
}

const BANNED = [
  /\bsafe to (drive|operate|use|run)\b/i,
  /\b(is|are|it's|it is) (completely |totally |perfectly )?safe\b/i,
  /\bnot dangerous\b/i,
  /\b(definitely|certainly|guaranteed|for sure|always fixes|will fix|100%)\b/i,
  /\bno need (to|for) (a )?(mechanic|technician|inspection)\b/i,
  /\byou (must|should) replace\b/i,
  /https?:\/\//i,
  /\bwww\./i,
];
const CODE_RE = /\b([PCBU][0-3][0-9A-F]{3}|SPN\d{1,6}-FMI\d{1,2})\b/gi;

export function sourceText(e: DtcExplanation): string {
  return [
    `Code: ${e.code}`,
    `Title: ${e.title}`,
    `System: ${e.system}`,
    `Meaning: ${e.meaning}`,
    `Possible causes: ${e.possibleCauses.join("; ")}`,
    `Suggested inspection: ${e.inspection.join("; ")}`,
    `Uncertainty: ${e.uncertainty}`,
  ].join("\n");
}

export function buildPrompt(e: DtcExplanation): string {
  return [
    "Rewrite the following rule-based vehicle/generator diagnostic note in plain language for an equipment owner.",
    "Rules: use only the information given; do not add causes, numbers, codes, prices, links or brand names;",
    "do not say the equipment is safe or that any repair is certain; keep the uncertainty statement;",
    "at most 90 words; plain prose, no headings.",
    "",
    sourceText(e),
  ].join("\n");
}

/** Rejects output that goes beyond the source text. */
export function validateParaphrase(e: DtcExplanation, output: string): ParaphraseResult {
  const text = output.trim();
  if (!text) return { ok: false, reason: "empty response" };
  if (text.length > 900) return { ok: false, reason: "response too long" };
  for (const re of BANNED) if (re.test(text)) return { ok: false, reason: "response made a claim the rules do not allow" };
  const src = sourceText(e).toUpperCase();
  for (const m of text.matchAll(CODE_RE)) {
    if (!src.includes(m[1].toUpperCase())) return { ok: false, reason: `response mentioned a code not in the source (${m[1]})` };
  }
  const srcNums = new Set(sourceText(e).match(/\d+(\.\d+)?/g) ?? []);
  for (const n of text.match(/\d+(\.\d+)?/g) ?? []) {
    if (!srcNums.has(n)) return { ok: false, reason: `response introduced a number not in the source (${n})` };
  }
  return { ok: true, text };
}

export async function paraphrase(
  e: DtcExplanation,
  opts: { url: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<ParaphraseResult> {
  if (e.status !== "known") return { ok: false, reason: "unknown codes are not sent for paraphrase" };
  if (!opts.model) return { ok: false, reason: "no model selected" };
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 60000);
  try {
    const res = await f(`${opts.url.replace(/\/+$/, "")}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: opts.model, prompt: buildPrompt(e), stream: false, options: { temperature: 0 } }),
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, reason: `Ollama returned HTTP ${res.status}` };
    const body = (await res.json()) as { response?: unknown };
    if (typeof body.response !== "string") return { ok: false, reason: "unexpected Ollama response" };
    return validateParaphrase(e, body.response);
  } catch (err) {
    return { ok: false, reason: (err as Error).name === "AbortError" ? "Ollama timed out" : "Ollama is not reachable from this page" };
  } finally {
    clearTimeout(t);
  }
}

/** Lists installed models (GET /api/tags) so the user picks one that exists. */
export async function listModels(url: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const res = await fetchImpl(`${url.replace(/\/+$/, "")}/api/tags`);
  if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
  const body = (await res.json()) as { models?: { name?: unknown }[] };
  return (body.models ?? []).map((m) => m.name).filter((n): n is string => typeof n === "string");
}
