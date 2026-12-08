import { describe, expect, it } from "vitest";
import {
  DEMO_ACCOUNTS,
  addRecord,
  approveRecord,
  authorizeTechnician,
  buildSeedLedger,
  computeHealth,
  computeOpenFaults,
  createLedger,
  detectFraud,
  getRecords,
  isValidAddress,
  listEquipment,
  logTelemetry,
  parseDtcList,
  registerEquipment,
  rejectRecord,
  revokeTechnician,
  transferOwnership,
} from "./index";

const OWNER = DEMO_ACCOUNTS.owner.address;
const TECH = DEMO_ACCOUNTS.technician.address;
const BUYER = DEMO_ACCOUNTS.buyer.address;
const ROGUE = DEMO_ACCOUNTS.rogue.address;
const DAY = 86_400_000;

function fresh() {
  const s = createLedger();
  const id = registerEquipment(
    s,
    OWNER,
    {
      type: "vehicle",
      make: "Toyota",
      model: "Hilux",
      year: 2021,
      serial: "VIN1",
      specs: "",
      usageUnit: "km",
      odometer: 10_000,
    },
    1_000 * DAY,
  );
  return { s, id };
}

describe("validation", () => {
  it("accepts demo addresses and rejects junk", () => {
    for (const a of Object.values(DEMO_ACCOUNTS)) expect(isValidAddress(a.address)).toBe(true);
    expect(isValidAddress("g1short")).toBe(false);
    expect(isValidAddress("0xabc")).toBe(false);
  });
  it("normalizes DTC lists", () => {
    expect(parseDtcList("p0401, P0300 p0401 bogus")).toEqual(["P0401", "P0300"]);
  });
});

describe("ledger", () => {
  it("registers equipment with sequential IDs and a registration record", () => {
    const { s, id } = fresh();
    expect(id).toBe("FX-000001");
    expect(getRecords(s, id)).toHaveLength(1);
    expect(getRecords(s, id)[0].kind).toBe("registration");
  });

  it("technician records stay pending until the owner approves", () => {
    const { s, id } = fresh();
    authorizeTechnician(s, OWNER, TECH, "Shop", 1);
    const rid = addRecord(
      s,
      TECH,
      { equipmentId: id, kind: "maintenance", title: "Oil", description: "", odometer: 12_000, dtcs: [] },
      2,
    );
    expect(s.records[rid].status).toBe("pending");
    expect(s.records[rid].technicianAuthorized).toBe(true);
    expect(s.equipment[id].odometer).toBe(10_000);
    expect(() => approveRecord(s, TECH, rid, 3)).toThrow(/only the equipment owner/);
    approveRecord(s, OWNER, rid, 3);
    expect(s.records[rid].status).toBe("approved");
    expect(s.equipment[id].odometer).toBe(12_000);
    expect(() => approveRecord(s, OWNER, rid, 4)).toThrow(/not pending/);
  });

  it("flags rollback and unauthorized technicians at write time", () => {
    const { s, id } = fresh();
    const rid = addRecord(
      s,
      ROGUE,
      { equipmentId: id, kind: "repair", title: "Fake", description: "", odometer: 5_000, dtcs: [] },
      2,
    );
    expect(s.records[rid].flags).toEqual(["ODOMETER_ROLLBACK", "UNAUTHORIZED_TECHNICIAN"]);
    rejectRecord(s, OWNER, rid, "never happened", 3);
    expect(s.records[rid].status).toBe("rejected");
  });

  it("revoked technicians lose authorization", () => {
    const { s, id } = fresh();
    authorizeTechnician(s, OWNER, TECH, "Shop", 1);
    revokeTechnician(s, OWNER, TECH);
    const rid = addRecord(
      s,
      TECH,
      { equipmentId: id, kind: "inspection", title: "Check", description: "", odometer: 0, dtcs: [] },
      2,
    );
    expect(s.records[rid].technicianAuthorized).toBe(false);
  });

  it("transfers ownership and keeps the history", () => {
    const { s, id } = fresh();
    expect(() => transferOwnership(s, BUYER, id, BUYER, 1)).toThrow(/only the current owner/);
    expect(() => transferOwnership(s, OWNER, id, "nope", 1)).toThrow(/invalid new owner/);
    transferOwnership(s, OWNER, id, BUYER, 5);
    expect(s.equipment[id].owner).toBe(BUYER);
    expect(s.equipment[id].ownerHistory.map((h) => h.owner)).toEqual([OWNER, BUYER]);
    expect(listEquipment(s, OWNER)).toHaveLength(0);
    expect(listEquipment(s, BUYER)).toHaveLength(1);
  });

  it("only owner or authorized techs can log telemetry", () => {
    const { s, id } = fresh();
    expect(() =>
      logTelemetry(s, ROGUE, { equipmentId: id, odometer: 11_000, dtcs: [], summary: "" }, 1),
    ).toThrow(/only the owner/);
    logTelemetry(s, OWNER, { equipmentId: id, odometer: 11_000, dtcs: ["P0401"], summary: "ok" }, 1);
    expect(s.equipment[id].odometer).toBe(11_000);
  });

  it("rejects invalid input with realm-style messages", () => {
    const s = createLedger();
    expect(() =>
      registerEquipment(
        s,
        OWNER,
        { type: "vehicle", make: "", model: "X", year: 2020, serial: "1", specs: "", usageUnit: "km", odometer: 0 },
        1,
      ),
    ).toThrow("fixtrace: make is required");
  });
});

describe("fraud detection", () => {
  it("finds rollbacks, unauthorized techs and impossible usage", () => {
    const { s, id } = fresh();
    addRecord(s, OWNER, { equipmentId: id, kind: "maintenance", title: "A", description: "", odometer: 50_000, dtcs: [] }, 1_000 * DAY + 3_600_000);
    addRecord(s, ROGUE, { equipmentId: id, kind: "maintenance", title: "B", description: "", odometer: 40_000, dtcs: [] }, 1_010 * DAY);
    const report = detectFraud(s.equipment[id], getRecords(s, id));
    const codes = report.findings.map((f) => f.code);
    expect(codes).toContain("ODOMETER_ROLLBACK");
    expect(codes).toContain("UNAUTHORIZED_TECHNICIAN");
    expect(codes).toContain("IMPOSSIBLE_USAGE");
    expect(report.level).toBe("alert");
    expect(report.trustScore).toBeLessThan(50);
  });

  it("a clean history is verified", () => {
    const { s, id } = fresh();
    authorizeTechnician(s, OWNER, TECH, "Shop", 1);
    const r = addRecord(s, TECH, { equipmentId: id, kind: "maintenance", title: "Oil", description: "", odometer: 15_000, dtcs: [] }, 1_060 * DAY);
    approveRecord(s, OWNER, r, 1_060 * DAY);
    const report = detectFraud(s.equipment[id], getRecords(s, id));
    expect(report.level).toBe("verified");
    expect(report.trustScore).toBe(100);
  });
});

describe("health", () => {
  it("tracks open faults through diagnostics and repairs", () => {
    const { s, id } = fresh();
    addRecord(s, OWNER, { equipmentId: id, kind: "diagnostic", title: "Scan", description: "", odometer: 0, dtcs: ["P0401", "P0300"] }, 2);
    expect(computeOpenFaults(getRecords(s, id)).sort()).toEqual(["P0300", "P0401"]);
    addRecord(s, OWNER, { equipmentId: id, kind: "repair", title: "EGR clean", description: "", odometer: 0, dtcs: ["P0401"] }, 3);
    expect(computeOpenFaults(getRecords(s, id))).toEqual(["P0300"]);
  });

  it("seed ledger produces a varied, valid fleet", () => {
    const now = Date.now();
    const s = buildSeedLedger(now);
    const fleet = listEquipment(s, OWNER);
    expect(fleet).toHaveLength(6);
    expect(fleet[0].id).toBe("FX-000142");
    const statuses = fleet.map((e) => computeHealth(e, getRecords(s, e.id), now).status);
    expect(statuses).toContain("healthy");
    expect(statuses).toContain("critical");
    const isuzu = fleet.find((e) => e.make === "Isuzu")!;
    expect(detectFraud(isuzu, getRecords(s, isuzu.id)).level).toBe("alert");
    const ranger = fleet.find((e) => e.make === "Ford")!;
    expect(ranger.ownerHistory).toHaveLength(2);
  });
});
