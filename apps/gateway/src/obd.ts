/**
 * OBD-II (SAE J1979) decoding helpers shared by the simulator, the ELM327
 * client and the web app. Pure functions, browser-safe.
 */

export interface ObdReading {
  timestamp: number;
  source: "simulator" | "elm327";
  scenario?: string;
  rpm: number;
  /** km/h */
  speed: number;
  /** °C */
  coolantTemp: number;
  /** °C */
  intakeTemp: number;
  /** % */
  engineLoad: number;
  /** % */
  throttle: number;
  /** g/s */
  maf: number;
  /** % */
  fuelLevel: number;
  /** volts */
  batteryVoltage: number;
  /** km for vehicles, engine hours for stationary/heavy equipment */
  odometer: number;
  usageUnit: "km" | "hours";
  dtcs: string[];
}

/** Mode 01 PIDs polled by the gateway, with decoders. */
export const PIDS = {
  "04": { name: "engineLoad", bytes: 1, decode: (b: number[]) => round((b[0] * 100) / 255, 1) },
  "05": { name: "coolantTemp", bytes: 1, decode: (b: number[]) => b[0] - 40 },
  "0C": { name: "rpm", bytes: 2, decode: (b: number[]) => Math.round((256 * b[0] + b[1]) / 4) },
  "0D": { name: "speed", bytes: 1, decode: (b: number[]) => b[0] },
  "0F": { name: "intakeTemp", bytes: 1, decode: (b: number[]) => b[0] - 40 },
  "10": { name: "maf", bytes: 2, decode: (b: number[]) => round((256 * b[0] + b[1]) / 100, 2) },
  "11": { name: "throttle", bytes: 1, decode: (b: number[]) => round((b[0] * 100) / 255, 1) },
  "2F": { name: "fuelLevel", bytes: 1, decode: (b: number[]) => round((b[0] * 100) / 255, 1) },
  "42": { name: "batteryVoltage", bytes: 2, decode: (b: number[]) => round((256 * b[0] + b[1]) / 1000, 2) },
  "A6": {
    name: "odometer",
    bytes: 4,
    decode: (b: number[]) => (b[0] * 2 ** 24 + (b[1] << 16) + (b[2] << 8) + b[3]) / 10,
  },
} as const;

export type PidCode = keyof typeof PIDS;

function round(n: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** "41 0C 1A F8\r\n>" -> [0x1A, 0xF8] for PID 0C. Returns null on NO DATA / errors. */
export function parsePidResponse(raw: string, pid: PidCode): number[] | null {
  const hex = raw.replace(/[^0-9A-Fa-f]/g, "").toUpperCase();
  const marker = `41${pid}`;
  const idx = hex.indexOf(marker);
  if (idx < 0) return null;
  const data = hex.slice(idx + marker.length, idx + marker.length + PIDS[pid].bytes * 2);
  if (data.length < PIDS[pid].bytes * 2) return null;
  return data.match(/../g)!.map((h) => parseInt(h, 16));
}

const DTC_LETTERS = ["P", "C", "B", "U"];

/** Decodes a 2-byte DTC (e.g. 0x01, 0x33 -> "P0133"). Returns null for 0000 padding. */
export function decodeDtcBytes(a: number, b: number): string | null {
  if (a === 0 && b === 0) return null;
  const letter = DTC_LETTERS[(a & 0xc0) >> 6];
  const d1 = (a & 0x30) >> 4;
  const d2 = (a & 0x0f).toString(16);
  const d3 = ((b & 0xf0) >> 4).toString(16);
  const d4 = (b & 0x0f).toString(16);
  return `${letter}${d1}${d2}${d3}${d4}`.toUpperCase();
}

/**
 * Parses a Mode 03 (stored DTCs) response. Handles both legacy protocols
 * ("43 01 33 00 00 00 00" per line, 3 codes/line) and CAN, where the first
 * byte after 43 is the DTC count (detected by an odd byte count).
 */
export function parseMode03Response(raw: string): string[] {
  const lines = raw
    .split(/[\r\n]+/)
    .map((l) => l.replace(/[^0-9A-Fa-f]/g, "").toUpperCase())
    .filter(Boolean);
  const codes: string[] = [];
  for (const line of lines) {
    const idx = line.indexOf("43");
    if (idx < 0) continue;
    let bytes = (line.slice(idx + 2).match(/../g) ?? []).map((h) => parseInt(h, 16));
    if (bytes.length % 2 === 1) bytes = bytes.slice(1); // CAN: leading count byte
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = decodeDtcBytes(bytes[i], bytes[i + 1]);
      if (code && !codes.includes(code)) codes.push(code);
    }
  }
  return codes;
}

/** Short human summary used when logging a snapshot on-chain. */
export function summarizeReading(r: ObdReading): string {
  const usage = r.usageUnit === "km" ? `${Math.round(r.odometer).toLocaleString("en-US")} km` : `${Math.round(r.odometer).toLocaleString("en-US")} h`;
  const parts = [
    `${r.usageUnit === "km" ? "Odometer" : "Hour meter"} ${usage}`,
    `RPM ${r.rpm}`,
    r.usageUnit === "km" ? `speed ${r.speed} km/h` : "",
    `coolant ${r.coolantTemp}°C`,
    `battery ${r.batteryVoltage.toFixed(1)} V`,
    `load ${Math.round(r.engineLoad)}%`,
    r.dtcs.length ? `DTCs ${r.dtcs.join(", ")}` : "no DTCs",
    `source ${r.source}`,
  ];
  return parts.filter(Boolean).join(" · ");
}
