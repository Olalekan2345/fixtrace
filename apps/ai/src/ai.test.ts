import { afterEach, describe, expect, it, vi } from "vitest";
import { DTC_DATABASE, decodeDtc, diagnose, diagnoseWithRules, interpretCode, parseModelJson } from "./index";

afterEach(() => vi.unstubAllGlobals());

describe("rules engine", () => {
  it("explains P0401 from the knowledge base", () => {
    const d = interpretCode("p0401");
    expect(d.basis).toBe("known");
    expect(d.title).toMatch(/Insufficient EGR flow/);
    expect(d.statusLabel).toBe("Inspection Required");
  });

  it("expands per-cylinder misfire codes", () => {
    expect(DTC_DATABASE.P0304.title).toBe("Cylinder 4 misfire detected");
  });

  it("decodes unknown codes from their structure", () => {
    const d = decodeDtc("P1234");
    expect(d.basis).toBe("decoded");
    expect(d.title).toMatch(/manufacturer-specific/);
    expect(d.system).toMatch(/injector/);
  });

  it("adds cross-code advice", () => {
    const r = diagnoseWithRules(["P0300", "P0171"]);
    expect(r.overallSeverity).toBe("high");
    expect(r.recommendations.join(" ")).toMatch(/vacuum leak/);
  });
});

describe("diagnose orchestrator", () => {
  it("falls back to rules when Ollama is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const r = await diagnose(["P0401"]);
    expect(r.source).toBe("rules");
    expect(r.fallbackReason).toBe("Ollama is not reachable");
  });

  it("merges Ollama output without downgrading severity", async () => {
    const response = JSON.stringify({
      headline: "EGR flow is low",
      recommendations: ["Clean the EGR valve"],
      codes: [{ code: "P0300", title: "x", system: "y", severity: "low", summary: "AI summary", causes: ["c"], steps: ["s"], safeToOperate: true }],
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ response }), { status: 200 })));
    const r = await diagnose(["P0300"]);
    expect(r.source).toBe("ollama");
    expect(r.codes[0].severity).toBe("high");
    expect(r.codes[0].summary).toBe("AI summary");
    expect(r.codes[0].safeToOperate).toBe(false);
  });

  it("parses JSON wrapped in prose", () => {
    const parsed = parseModelJson('Sure!\n```json\n{"codes":[{"code":"p0420","severity":"bogus"}]}\n```');
    expect(parsed.codes[0].code).toBe("P0420");
    expect(parsed.codes[0].severity).toBe("medium");
  });
});
