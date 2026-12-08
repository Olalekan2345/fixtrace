/**
 * Diagnose trouble codes: local Ollama first (if enabled), rule-based fallback.
 * The rules engine's output is always merged in, so severities never get
 * downgraded below the curated knowledge base by a model.
 */
import { DEFAULT_OLLAMA, generateDiagnosis, type OllamaConfig } from "./ollama";
import {
  diagnoseWithRules,
  maxSeverity,
  statusLabelFor,
  type CodeDiagnosis,
  type DiagnosisContext,
  type DiagnosisResult,
} from "./rules-engine";
import type { Severity } from "./dtc-database";

export interface DiagnoseOptions {
  useOllama?: boolean;
  ollama?: Partial<OllamaConfig>;
}

const ORDER: Severity[] = ["low", "medium", "high", "critical"];

export async function diagnose(
  codes: string[],
  context: DiagnosisContext = {},
  options: DiagnoseOptions = {},
): Promise<DiagnosisResult> {
  const rules = diagnoseWithRules(codes, context);
  if (!codes.length || options.useOllama === false) {
    return options.useOllama === false ? { ...rules, fallbackReason: "AI disabled in settings" } : rules;
  }
  const cfg: OllamaConfig = { ...DEFAULT_OLLAMA, ...options.ollama };
  try {
    const ai = await generateDiagnosis(codes, rules.codes, context, cfg);
    const merged: CodeDiagnosis[] = rules.codes.map((ref) => {
      const m = ai.codes.find((c) => c.code === ref.code);
      if (!m) return ref;
      const severity = ORDER.indexOf(m.severity) >= ORDER.indexOf(ref.severity) ? m.severity : ref.severity;
      return {
        code: ref.code,
        title: ref.basis === "known" ? ref.title : m.title || ref.title,
        system: ref.basis === "known" ? ref.system : m.system || ref.system,
        severity,
        statusLabel: statusLabelFor(severity),
        summary: m.summary || ref.summary,
        causes: m.causes.length ? m.causes : ref.causes,
        steps: m.steps.length ? m.steps : ref.steps,
        safeToOperate: ref.safeToOperate && m.safeToOperate,
        basis: "ai",
      };
    });
    return {
      codes: merged,
      overallSeverity: maxSeverity(merged.map((c) => c.severity)),
      headline: ai.headline || rules.headline,
      recommendations: ai.recommendations.length ? ai.recommendations : rules.recommendations,
      source: "ollama",
      model: cfg.model,
      generatedAt: Date.now(),
    };
  } catch (e) {
    const err = e as Error;
    const reason =
      err.name === "AbortError"
        ? "Ollama timed out"
        : /fetch|network|ECONNREFUSED/i.test(err.message)
          ? "Ollama is not reachable"
          : err.message;
    return { ...rules, fallbackReason: reason };
  }
}
