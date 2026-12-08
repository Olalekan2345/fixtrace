/**
 * Deterministic diagnostic trouble code library (rule-based, not AI).
 *
 * Text is independently written by the FIXTRACE authors for generic SAE
 * J2012 OBD-II codes and standard SAE J1939 SPN/FMI identifiers. It is
 * guidance only: it never declares equipment safe, never prescribes a repair
 * as certain, and returns `unknown` for any code not in this library
 * (including all manufacturer-specific codes) rather than guessing.
 * License: same as the repository (MIT).
 */
import { J1939_CODE_RE, OBD_CODE_RE } from "../constants";

export interface DtcExplanation {
  code: string;
  status: "known" | "unknown";
  /** "OBD-II" or "J1939". */
  protocol: "OBD-II" | "J1939" | "invalid";
  title: string;
  system: string;
  meaning: string;
  possibleCauses: string[];
  inspection: string[];
  uncertainty: string;
  /** True when symptoms may affect safe operation, so a qualified inspection is advised. */
  safetyCritical: boolean;
  source: "rule-based";
}

interface Entry {
  title: string;
  system: string;
  meaning: string;
  causes: string[];
  inspection: string[];
  safetyCritical?: boolean;
}

const GENERIC_UNCERTAINTY =
  "A stored code shows what the control unit detected, not a confirmed root cause. Several faults can set the same code; confirm with testing before replacing parts.";

const OBD: Record<string, Entry> = {
  P0128: {
    title: "Coolant temperature below thermostat regulating temperature",
    system: "Cooling",
    meaning: "The engine took longer than expected to reach its normal operating temperature.",
    causes: ["Thermostat stuck partly open", "Coolant temperature sensor reading low", "Low coolant level", "Cooling fan running when it should not"],
    inspection: ["Check coolant level with the engine cold", "Compare the sensor's live reading with a thermometer at the thermostat housing", "Observe warm-up time and whether the upper hose heats up gradually"],
  },
  P0171: {
    title: "System too lean (bank 1)",
    system: "Fuel and air metering",
    meaning: "Fuel trim reached its limit adding fuel, so the engine is seeing more air or less fuel than expected.",
    causes: ["Unmetered air (vacuum or intake leak)", "Contaminated mass air flow sensor", "Low fuel pressure or restricted filter", "Exhaust leak ahead of the oxygen sensor"],
    inspection: ["Review short- and long-term fuel trims at idle and at higher speed", "Smoke-test the intake for leaks", "Measure fuel pressure against the specification"],
  },
  P0172: {
    title: "System too rich (bank 1)",
    system: "Fuel and air metering",
    meaning: "Fuel trim reached its limit removing fuel, so the engine is receiving more fuel than expected.",
    causes: ["Leaking injector", "Fuel pressure higher than specified", "Restricted air intake", "Faulty air flow or oxygen sensor signal"],
    inspection: ["Inspect the air filter and intake path", "Measure fuel pressure", "Review oxygen sensor and air flow live data"],
  },
  P0300: {
    title: "Random or multiple cylinder misfire detected",
    system: "Ignition and combustion",
    meaning: "The control unit detected misfires that are not limited to one cylinder.",
    causes: ["Worn spark plugs or ignition coils", "Air leak affecting several cylinders", "Low fuel pressure", "Injector problems", "Low compression"],
    inspection: ["Read per-cylinder misfire counters", "Inspect plugs, coils and wiring", "Check for intake leaks and fuel pressure", "Perform a compression test if misfires persist"],
    safetyCritical: true,
  },
  P0301: {
    title: "Cylinder 1 misfire detected",
    system: "Ignition and combustion",
    meaning: "The control unit detected misfires on cylinder 1.",
    causes: ["Spark plug or coil on cylinder 1", "Injector on cylinder 1", "Low compression on cylinder 1", "Wiring fault"],
    inspection: ["Swap the coil or injector with another cylinder and see if the misfire follows", "Inspect the spark plug", "Compression or leak-down test"],
    safetyCritical: true,
  },
  P0302: {
    title: "Cylinder 2 misfire detected",
    system: "Ignition and combustion",
    meaning: "The control unit detected misfires on cylinder 2.",
    causes: ["Spark plug or coil on cylinder 2", "Injector on cylinder 2", "Low compression on cylinder 2", "Wiring fault"],
    inspection: ["Swap the coil or injector with another cylinder and see if the misfire follows", "Inspect the spark plug", "Compression or leak-down test"],
    safetyCritical: true,
  },
  P0335: {
    title: "Crankshaft position sensor circuit",
    system: "Engine position sensing",
    meaning: "The crankshaft position signal is missing or implausible. Engines may stall or fail to start.",
    causes: ["Failed sensor", "Damaged wiring or connector", "Damaged reluctor ring", "Incorrect sensor air gap"],
    inspection: ["Inspect wiring and connector", "Check the sensor signal with an oscilloscope or scan tool", "Inspect the reluctor ring"],
    safetyCritical: true,
  },
  P0401: {
    title: "Exhaust gas recirculation (EGR) flow insufficient",
    system: "Emissions (EGR)",
    meaning: "The control unit measured less exhaust gas recirculation flow than it commanded.",
    causes: ["Carbon deposits in the EGR valve or passages", "EGR valve not opening", "Blocked EGR cooler", "Vacuum or electrical fault in EGR control", "Faulty EGR flow or pressure sensor"],
    inspection: ["Inspect the EGR valve and passages for carbon", "Command the valve with a scan tool and watch its response", "Check vacuum supply or actuator wiring", "Verify the related sensor readings"],
  },
  P0420: {
    title: "Catalyst efficiency below threshold (bank 1)",
    system: "Emissions (catalyst)",
    meaning: "The downstream oxygen sensor indicates the catalytic converter is storing less oxygen than required.",
    causes: ["Aged or damaged catalytic converter", "Exhaust leak near the oxygen sensors", "Faulty downstream oxygen sensor", "Earlier misfires or oil consumption damaging the catalyst"],
    inspection: ["Resolve any misfire or fuel-trim codes first", "Check for exhaust leaks", "Compare upstream and downstream oxygen sensor activity"],
  },
  P0442: {
    title: "Evaporative emission system small leak",
    system: "Emissions (EVAP)",
    meaning: "A small leak was detected in the fuel vapour system.",
    causes: ["Fuel cap seal worn or loose", "Cracked EVAP hose", "Purge or vent valve not sealing"],
    inspection: ["Inspect and reseat the fuel cap", "Smoke-test the EVAP system", "Test purge and vent valve operation"],
  },
  P0455: {
    title: "Evaporative emission system large leak",
    system: "Emissions (EVAP)",
    meaning: "A large leak or no flow was detected in the fuel vapour system.",
    causes: ["Fuel cap missing or not sealed", "Disconnected EVAP hose", "Vent valve stuck open"],
    inspection: ["Check the fuel cap", "Inspect EVAP hoses and canister connections", "Smoke-test the system"],
  },
  P0562: {
    title: "System voltage low",
    system: "Charging and electrical",
    meaning: "The control unit measured supply voltage below its expected range.",
    causes: ["Weak or discharged battery", "Charging system output low", "Corroded or loose battery connections", "High electrical load or parasitic drain"],
    inspection: ["Measure battery voltage at rest and charging voltage with the engine running", "Clean and tighten battery terminals and grounds", "Load-test the battery"],
  },
  P0700: {
    title: "Transmission control system malfunction",
    system: "Transmission",
    meaning: "The transmission control unit has stored its own fault code and requested the warning light.",
    causes: ["Any fault stored in the transmission control unit"],
    inspection: ["Read codes directly from the transmission control unit", "Check transmission fluid level and condition"],
  },
  U0100: {
    title: "Lost communication with engine control module",
    system: "Network communication",
    meaning: "Another module stopped receiving messages from the engine control module on the network.",
    causes: ["Engine control module power or ground loss", "Network wiring fault", "Engine control module fault"],
    inspection: ["Check engine control module fuses, power and grounds", "Measure network termination resistance", "Inspect network wiring and connectors"],
    safetyCritical: true,
  },
};

/** SAE J1939-73 failure mode identifiers (standardized descriptions, paraphrased). */
const FMI: Record<number, string> = {
  0: "Data valid but above normal operating range (most severe level)",
  1: "Data valid but below normal operating range (most severe level)",
  2: "Data erratic, intermittent or incorrect",
  3: "Voltage above normal or shorted to high source",
  4: "Voltage below normal or shorted to low source",
  5: "Current below normal or open circuit",
  6: "Current above normal or grounded circuit",
  7: "Mechanical system not responding or out of adjustment",
  8: "Abnormal frequency, pulse width or period",
  9: "Abnormal update rate",
  10: "Abnormal rate of change",
  11: "Root cause not known",
  12: "Bad intelligent device or component",
  13: "Out of calibration",
  14: "Special instructions",
  15: "Data valid but above normal operating range (least severe level)",
  16: "Data valid but above normal operating range (moderately severe level)",
  17: "Data valid but below normal operating range (least severe level)",
  18: "Data valid but below normal operating range (moderately severe level)",
  19: "Received network data in error",
  20: "Data drifted high",
  21: "Data drifted low",
  31: "Condition exists",
};

/** A few standard SAE J1939-71 suspect parameter numbers common on generators and engines. */
const SPN: Record<number, { name: string; system: string; inspection: string[]; safetyCritical?: boolean }> = {
  100: { name: "Engine oil pressure", system: "Lubrication", inspection: ["Check oil level and condition", "Verify pressure with a mechanical gauge", "Inspect the sender and wiring"], safetyCritical: true },
  110: { name: "Engine coolant temperature", system: "Cooling", inspection: ["Check coolant level with the engine cold", "Inspect radiator, fan and belt", "Compare the sensor reading with a thermometer"], safetyCritical: true },
  168: { name: "Battery potential / power input", system: "Electrical", inspection: ["Measure battery and charging voltage", "Inspect terminals and grounds", "Load-test the battery"] },
  190: { name: "Engine speed", system: "Engine speed sensing", inspection: ["Inspect the speed sensor and wiring", "Compare with an independent tachometer"] },
  247: { name: "Engine total hours of operation", system: "Hour meter", inspection: ["Compare with the physical hour meter", "Check controller configuration"] },
};

const SAFETY_NOTE = "This code can relate to safe operation. Have the equipment inspected by a qualified technician before relying on it.";

export function explainCode(rawCode: string): DtcExplanation {
  const code = rawCode.trim().toUpperCase();
  const base = { code, source: "rule-based" as const, uncertainty: GENERIC_UNCERTAINTY };
  if (OBD_CODE_RE.test(code)) {
    const e = OBD[code];
    if (!e) return unknown(code, "OBD-II");
    return {
      ...base,
      status: "known",
      protocol: "OBD-II",
      title: e.title,
      system: e.system,
      meaning: e.meaning,
      possibleCauses: e.causes,
      inspection: e.inspection,
      safetyCritical: !!e.safetyCritical,
    };
  }
  const m = code.match(J1939_CODE_RE) && code.match(/^SPN(\d+)-FMI(\d+)$/);
  if (m) {
    const spn = SPN[Number(m[1])];
    const fmi = FMI[Number(m[2])];
    if (!spn || !fmi) return unknown(code, "J1939");
    return {
      ...base,
      status: "known",
      protocol: "J1939",
      title: `${spn.name}: ${fmi}`,
      system: spn.system,
      meaning: `The controller reports SPN ${m[1]} (${spn.name.toLowerCase()}) with failure mode ${m[2]}: ${fmi.toLowerCase()}.`,
      possibleCauses: ["The monitored condition itself", "Sensor or sender fault", "Wiring or connector fault"],
      inspection: spn.inspection,
      safetyCritical: !!spn.safetyCritical,
    };
  }
  return { ...unknown(code, "invalid"), title: "Not a valid trouble code", meaning: "Use OBD-II format (e.g. P0401) or J1939 format (e.g. SPN110-FMI0)." };
}

function unknown(code: string, protocol: DtcExplanation["protocol"]): DtcExplanation {
  const manufacturer = protocol === "OBD-II" && (code[1] === "1" || code[1] === "3");
  return {
    code,
    status: "unknown",
    protocol,
    title: "Unknown code",
    system: "",
    meaning: manufacturer
      ? "This appears to be a manufacturer-specific code. FIXTRACE does not interpret it; consult the manufacturer's service information."
      : "This code is not in the FIXTRACE rule library, so it is not interpreted. Consult the manufacturer's service information.",
    possibleCauses: [],
    inspection: [],
    uncertainty: "No interpretation is given for codes outside the library.",
    safetyCritical: false,
    source: "rule-based",
  };
}

export function explainCodes(codes: string[]): DtcExplanation[] {
  return codes.map(explainCode);
}

/** Codes covered by the library (for docs and tests). */
export const KNOWN_OBD_CODES = Object.keys(OBD);
export { SAFETY_NOTE };
