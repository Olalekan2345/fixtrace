/**
 * Rule-based DTC interpreter. Always available (no network, no model), used
 * as the fallback when Ollama is unreachable and as grounding for the LLM.
 */
import { lookupDtc, type DtcEntry, type Severity } from "./dtc-database";

export type DiagnosisSource = "ollama" | "rules";

export interface CodeDiagnosis {
  code: string;
  title: string;
  system: string;
  severity: Severity;
  /** UI label like "Inspection Required". */
  statusLabel: string;
  summary: string;
  causes: string[];
  steps: string[];
  safeToOperate: boolean;
  /** "known" = from the curated database, "decoded" = derived from code structure. */
  basis: "known" | "decoded" | "ai";
}

export interface DiagnosisContext {
  /** e.g. "Toyota Hilux 2021 (2.8L Diesel)" */
  equipment?: string;
  mileage?: string;
  symptoms?: string;
}

export interface DiagnosisResult {
  codes: CodeDiagnosis[];
  overallSeverity: Severity;
  headline: string;
  recommendations: string[];
  source: DiagnosisSource;
  model?: string;
  /** Why the rules engine was used instead of AI, when applicable. */
  fallbackReason?: string;
  generatedAt: number;
}

const SEVERITY_ORDER: Severity[] = ["low", "medium", "high", "critical"];

export function maxSeverity(list: Severity[]): Severity {
  return list.reduce<Severity>(
    (acc, s) => (SEVERITY_ORDER.indexOf(s) > SEVERITY_ORDER.indexOf(acc) ? s : acc),
    "low",
  );
}

export function statusLabelFor(severity: Severity): string {
  switch (severity) {
    case "critical":
      return "Stop & Repair";
    case "high":
      return "Repair Soon";
    case "medium":
      return "Inspection Required";
    default:
      return "Monitor";
  }
}

const CATEGORY: Record<string, string> = {
  P: "Powertrain",
  B: "Body",
  C: "Chassis",
  U: "Network communication",
};

const P_SUBSYSTEM: Record<string, { system: string; severity: Severity; steps: string[]; causes: string[] }> = {
  "0": {
    system: "Fuel, air metering & auxiliary emission controls",
    severity: "medium",
    causes: ["Sensor or actuator circuit fault", "Wiring or connector damage"],
    steps: ["Check related sensor wiring and connectors", "Review freeze-frame and live data for the affected sensor"],
  },
  "1": {
    system: "Fuel & air metering",
    severity: "medium",
    causes: ["Air/fuel sensor fault (MAF, MAP, O2)", "Vacuum leak", "Fuel delivery problem"],
    steps: ["Inspect intake ducting for leaks", "Review fuel trims and air-flow sensor data", "Check fuel pressure"],
  },
  "2": {
    system: "Fuel & air metering (injector circuits)",
    severity: "high",
    causes: ["Injector circuit fault", "Fuel pressure regulation problem", "Turbo/boost control issue"],
    steps: ["Check injector wiring and resistance", "Verify fuel rail pressure", "Inspect boost control components"],
  },
  "3": {
    system: "Ignition system or misfire",
    severity: "high",
    causes: ["Ignition coil, plug or glow plug fault", "Crank/cam sensor issue", "Mechanical compression problem"],
    steps: ["Check misfire counters per cylinder", "Inspect ignition components", "Avoid heavy load until resolved"],
  },
  "4": {
    system: "Auxiliary emission controls",
    severity: "low",
    causes: ["EGR, EVAP, catalyst or secondary-air system fault"],
    steps: ["Inspect the emission component named in the code description", "Check vacuum lines and solenoids"],
  },
  "5": {
    system: "Vehicle speed, idle control & auxiliary inputs",
    severity: "medium",
    causes: ["Speed sensor fault", "Idle control issue", "Charging system voltage problem"],
    steps: ["Check speed sensors and idle control", "Test battery and charging voltage"],
  },
  "6": {
    system: "Computer & output circuits",
    severity: "high",
    causes: ["Control module internal fault", "Supply voltage or ground issue"],
    steps: ["Verify ECU power and grounds", "Check for software updates", "Inspect output circuit wiring"],
  },
  "7": {
    system: "Transmission",
    severity: "medium",
    causes: ["Transmission sensor or solenoid fault", "Fluid level/condition issue"],
    steps: ["Check transmission fluid level and condition", "Read codes from the transmission module"],
  },
  "8": {
    system: "Transmission",
    severity: "medium",
    causes: ["Transmission sensor or solenoid fault"],
    steps: ["Check transmission fluid", "Read transmission module data"],
  },
  "9": {
    system: "Transmission",
    severity: "medium",
    causes: ["Transmission control fault"],
    steps: ["Check transmission fluid", "Read transmission module data"],
  },
  A: {
    system: "Hybrid / electric propulsion",
    severity: "high",
    causes: ["High-voltage system fault"],
    steps: ["Have a high-voltage-qualified technician inspect the system"],
  },
};

/** Explains any syntactically valid code from its structure (SAE J2012). */
export function decodeDtc(code: string): CodeDiagnosis {
  const c = code.toUpperCase();
  const category = CATEGORY[c[0]] ?? "Unknown";
  const generic = c[1] === "0" || c[1] === "2" || (c[0] === "P" && c[1] === "3" && c[2] >= "4");
  const scope = generic ? "generic (SAE)" : "manufacturer-specific";
  let system = category;
  let severity: Severity = "medium";
  let causes = ["Sensor, actuator or wiring fault in the affected system"];
  let steps = ["Read freeze-frame data to see conditions when the fault was set"];
  if (c[0] === "P") {
    const sub = P_SUBSYSTEM[c[2]];
    if (sub) {
      system = sub.system;
      severity = sub.severity;
      causes = sub.causes;
      steps = [...steps, ...sub.steps];
    }
  } else if (c[0] === "U") {
    severity = "high";
    causes = ["Lost communication between control modules", "CAN bus wiring, power or ground fault"];
    steps = [...steps, "Check module power and grounds", "Measure CAN bus termination resistance (~60 Ω)"];
  } else if (c[0] === "C") {
    causes = ["ABS, steering or suspension sensor fault"];
    steps = [...steps, "Scan the ABS/chassis module", "Inspect wheel speed sensors and wiring"];
  } else if (c[0] === "B") {
    severity = "low";
    causes = ["Body electronics fault (lighting, airbags, climate, locks)"];
    steps = [...steps, "Scan the body control / SRS module for details"];
  }
  steps.push(
    generic
      ? "Clear the code after repair and confirm it does not return"
      : "Look up the manufacturer service information for this code",
  );
  return {
    code: c,
    title: `${category} code (${scope})`,
    system,
    severity,
    statusLabel: statusLabelFor(severity),
    summary: `${c} is a ${scope} ${category.toLowerCase()} code in the ${system.toLowerCase()} group. It is not in the FIXTRACE knowledge base, so this guidance is derived from the code structure.`,
    causes,
    steps,
    safeToOperate: severity !== "critical" && severity !== "high",
    basis: "decoded",
  };
}

export function fromEntry(e: DtcEntry): CodeDiagnosis {
  return {
    code: e.code,
    title: e.title,
    system: e.system,
    severity: e.severity,
    statusLabel: statusLabelFor(e.severity),
    summary: e.description,
    causes: e.causes,
    steps: e.steps,
    safeToOperate: e.safeToOperate,
    basis: "known",
  };
}

export function interpretCode(code: string): CodeDiagnosis {
  const entry = lookupDtc(code);
  return entry ? fromEntry(entry) : decodeDtc(code);
}

/** Cross-code patterns that point to a shared root cause. */
const COMBINATIONS: { when: (codes: string[]) => boolean; advice: string }[] = [
  {
    when: (c) => c.some((x) => /^P030[0-8]$/.test(x)) && c.some((x) => ["P0171", "P0174"].includes(x)),
    advice: "Misfire together with lean codes strongly suggests a vacuum leak or low fuel pressure: test those first.",
  },
  {
    when: (c) => c.includes("P0420") && c.some((x) => /^P030[0-8]$/.test(x)),
    advice: "Repair the misfire before replacing the catalytic converter; misfires overheat and damage the catalyst.",
  },
  {
    when: (c) => c.includes("P0401") && c.some((x) => x === "P2463" || x === "P2002"),
    advice: "EGR and DPF codes together: carbon buildup is likely. Clean the EGR system then run a forced DPF regeneration.",
  },
  {
    when: (c) => c.filter((x) => x.startsWith("U")).length >= 2,
    advice: "Multiple communication codes usually share a single power, ground or CAN wiring fault: check those before replacing modules.",
  },
  {
    when: (c) => c.includes("P0562") && c.length > 1,
    advice: "Low system voltage can trigger false codes in other modules: fix the battery/charging issue first, then rescan.",
  },
];

export function diagnoseWithRules(codes: string[], context: DiagnosisContext = {}): DiagnosisResult {
  const diagnoses = codes.map(interpretCode);
  const overall = diagnoses.length ? maxSeverity(diagnoses.map((d) => d.severity)) : "low";
  const recommendations: string[] = [];
  for (const combo of COMBINATIONS) if (combo.when(codes)) recommendations.push(combo.advice);
  if (diagnoses.some((d) => !d.safeToOperate))
    recommendations.push("Limit use of the equipment until the high-severity faults are repaired.");
  if (context.symptoms?.trim())
    recommendations.push(`Reported symptoms ("${context.symptoms.trim()}") should be confirmed during a road or load test.`);
  recommendations.push("Record the repair on FIXTRACE so the fault is closed in the equipment passport.");

  const headline = !diagnoses.length
    ? "No trouble codes to analyze"
    : diagnoses.length === 1
      ? diagnoses[0].title
      : `${diagnoses.length} faults · highest severity ${overall}`;

  return {
    codes: diagnoses,
    overallSeverity: overall,
    headline,
    recommendations,
    source: "rules",
    generatedAt: Date.now(),
  };
}
