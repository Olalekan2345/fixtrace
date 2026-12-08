import { describe, expect, it } from "vitest";
import { ObdSimulator, PIDS, decodeDtcBytes, parseMode03Response, parsePidResponse } from "./browser";

describe("OBD decoding", () => {
  it("decodes RPM from an ELM327 reply", () => {
    const bytes = parsePidResponse("41 0C 1A F8\r\n", "0C")!;
    expect(PIDS["0C"].decode(bytes)).toBe(1726);
  });

  it("decodes coolant temperature and odometer", () => {
    expect(PIDS["05"].decode(parsePidResponse("41057B", "05")!)).toBe(83);
    expect(PIDS.A6.decode(parsePidResponse("41A6000CE594", "A6")!)).toBe(84520.4);
  });

  it("returns null for NO DATA", () => {
    expect(parsePidResponse("NO DATA", "0D")).toBeNull();
  });

  it("decodes DTC bytes", () => {
    expect(decodeDtcBytes(0x01, 0x33)).toBe("P0133");
    expect(decodeDtcBytes(0x04, 0x01)).toBe("P0401");
    expect(decodeDtcBytes(0xc1, 0x00)).toBe("U0100");
    expect(decodeDtcBytes(0, 0)).toBeNull();
  });

  it("parses legacy and CAN mode 03 responses", () => {
    expect(parseMode03Response("43 04 01 03 00 00 00")).toEqual(["P0401", "P0300"]);
    expect(parseMode03Response("43 02 04 01 03 02")).toEqual(["P0401", "P0302"]);
  });
});

describe("simulator", () => {
  it("is deterministic per seed and accumulates distance", () => {
    const a = new ObdSimulator({ seed: 7, odometer: 1000 });
    const b = new ObdSimulator({ seed: 7, odometer: 1000 });
    let ra = a.tick(1, 0);
    let rb = b.tick(1, 0);
    for (let i = 0; i < 40; i++) {
      ra = a.tick(1, 0);
      rb = b.tick(1, 0);
    }
    expect(ra).toEqual(rb);
    expect(ra.odometer).toBeGreaterThan(1000);
  });

  it("raises scenario fault codes after warm-up", () => {
    const sim = new ObdSimulator({ scenario: "egr_fault" });
    let r = sim.tick();
    expect(r.dtcs).toEqual([]);
    for (let i = 0; i < 8; i++) r = sim.tick();
    expect(r.dtcs).toEqual(["P0401"]);
  });

  it("stationary equipment accumulates engine hours", () => {
    const sim = new ObdSimulator({ usageUnit: "hours", odometer: 100, timeScale: 3600 });
    const r = sim.tick(1);
    expect(r.speed).toBe(0);
    expect(r.odometer).toBeCloseTo(101, 5);
  });
});
