/**
 * Realistic CAN/OBD-II data simulator. Browser-safe and deterministic for a
 * given seed, so it powers both the web app's in-browser gateway and the
 * Node gateway server.
 */
import type { ObdReading } from "./obd";

export const SCENARIOS = {
  healthy: { label: "Healthy", description: "Normal operation, no faults" },
  egr_fault: { label: "EGR fault", description: "Insufficient EGR flow (P0401) appears after warm-up" },
  misfire: { label: "Misfire", description: "Random + cylinder 2 misfire (P0300, P0302), rough RPM" },
  overheating: { label: "Overheating", description: "Coolant climbs past 110 °C (P0217)" },
  lean: { label: "Lean mixture", description: "Vacuum leak, system too lean (P0171)" },
  low_battery: { label: "Weak battery", description: "Charging fault, system voltage low (P0562)" },
} as const;

export type Scenario = keyof typeof SCENARIOS;

export interface SimulatorOptions {
  odometer?: number;
  usageUnit?: "km" | "hours";
  scenario?: Scenario;
  seed?: number;
  /** Multiplies elapsed time for odometer/hour accumulation (demo speed-up). */
  timeScale?: number;
}

/** mulberry32 PRNG */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class ObdSimulator {
  private rand: () => number;
  private t = 0;
  private ticks = 0;
  private speed = 0;
  private coolant = 24;
  private fuel = 72;
  private odometer: number;
  readonly usageUnit: "km" | "hours";
  scenario: Scenario;
  private timeScale: number;

  constructor(opts: SimulatorOptions = {}) {
    this.rand = prng(opts.seed ?? 42);
    this.odometer = opts.odometer ?? 84_520;
    this.usageUnit = opts.usageUnit ?? "km";
    this.scenario = opts.scenario ?? "healthy";
    this.timeScale = opts.timeScale ?? 1;
  }

  setScenario(s: Scenario) {
    this.scenario = s;
    this.ticks = 0;
  }

  private noise(amount: number) {
    return (this.rand() - 0.5) * 2 * amount;
  }

  /** Advances the simulation by `dt` seconds and returns a reading. */
  tick(dt = 1, now = Date.now()): ObdReading {
    this.t += dt;
    this.ticks += 1;
    const stationary = this.usageUnit === "hours";
    const s = this.scenario;

    // Drive cycle: 60 s loop of idle -> accelerate -> cruise -> brake.
    const phase = this.t % 60;
    let target = 0;
    if (!stationary) {
      if (phase < 8) target = 0;
      else if (phase < 20) target = 20 + (phase - 8) * 5;
      else if (phase < 48) target = 80 + Math.sin(this.t / 5) * 8;
      else target = Math.max(0, 80 - (phase - 48) * 8);
    }
    this.speed = clamp(this.speed + (target - this.speed) * 0.35 + this.noise(1.5), 0, 160);
    const speed = Math.round(this.speed);

    let rpm = stationary
      ? 1500 + this.noise(15) // governed genset / excavator engine speed
      : speed < 3
        ? 750 + this.noise(20)
        : 1100 + speed * 18 + this.noise(60);
    if (s === "misfire") rpm += this.noise(180);
    rpm = Math.round(clamp(rpm, 0, 6000));

    const load = clamp(stationary ? 55 + this.noise(10) : 18 + (target > this.speed ? 45 : 22) + this.noise(6), 0, 100);
    const throttle = clamp(stationary ? 35 + this.noise(4) : load * 0.8 + this.noise(3), 0, 100);

    const coolantTarget = s === "overheating" ? 118 : 89;
    this.coolant = clamp(this.coolant + (coolantTarget - this.coolant) * (s === "overheating" ? 0.04 : 0.08) + this.noise(0.3), -40, 130);
    const coolant = Math.round(this.coolant);

    const batteryVoltage = Math.round((s === "low_battery" ? 11.7 + this.noise(0.15) : (stationary ? 13.5 : 14.1) + this.noise(0.1)) * 100) / 100;
    let maf = rpm * load * 0.00045 + this.noise(0.4);
    if (s === "lean") maf *= 0.82;
    this.fuel = clamp(this.fuel - dt * 0.002, 0, 100);

    if (stationary) this.odometer += (dt * this.timeScale) / 3600;
    else this.odometer += (speed * dt * this.timeScale) / 3600;

    const dtcs: string[] = [];
    const warmed = this.ticks > 6;
    if (warmed && s === "egr_fault") dtcs.push("P0401");
    if (warmed && s === "misfire") dtcs.push("P0300", "P0302");
    if (s === "overheating" && coolant >= 110) dtcs.push("P0217");
    if (warmed && s === "lean") dtcs.push("P0171");
    if (warmed && s === "low_battery") dtcs.push("P0562");

    return {
      timestamp: now,
      source: "simulator",
      scenario: s,
      rpm,
      speed,
      coolantTemp: coolant,
      intakeTemp: Math.round(28 + this.noise(1.5)),
      engineLoad: Math.round(load * 10) / 10,
      throttle: Math.round(throttle * 10) / 10,
      maf: Math.round(Math.max(0, maf) * 100) / 100,
      fuelLevel: Math.round(this.fuel * 10) / 10,
      batteryVoltage,
      odometer: Math.round(this.odometer * 10) / 10,
      usageUnit: this.usageUnit,
      dtcs,
    };
  }
}
