/**
 * Sample data for demo mode and the seed script.
 *
 * The seed is built by replaying real ledger operations with back-dated
 * timestamps, so it obeys exactly the same rules as live usage.
 */
import {
  addRecord,
  approveRecord,
  authorizeTechnician,
  createLedger,
  logTelemetry,
  registerEquipment,
  rejectRecord,
  transferOwnership,
  type LedgerState,
} from "./ledger";

export interface DemoAccount {
  address: string;
  name: string;
  role: "owner" | "technician" | "buyer";
  description: string;
}

/** Fictional demo identities (valid address format, no real keys). */
export const DEMO_ACCOUNTS = {
  owner: {
    address: "g1rkae0zxqwe2ty8m8jrlen73ckddsusux4rht9q",
    name: "Northwind Logistics",
    role: "owner",
    description: "Fleet owner",
  },
  technician: {
    address: "g124pj96eyz9xm96wq82622dypvwze8e28g98jhq",
    name: "AutoCare Workshop",
    role: "technician",
    description: "Authorized technician",
  },
  buyer: {
    address: "g1saqwjshmwglr8uc6062h0uwd42p84yu5y9lmp4",
    name: "Bright Motors",
    role: "buyer",
    description: "Prospective buyer",
  },
  rogue: {
    address: "g1purwdajl63gnd7y68w26lpgnkenncrj8tzntcq",
    name: "QuickFix Garage",
    role: "technician",
    description: "Unauthorized workshop",
  },
} as const satisfies Record<string, DemoAccount>;

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** First demo equipment gets FX-000142 so screenshots match the design. */
const DEMO_SEQ_START = 141;

export function buildSeedLedger(now = Date.now()): LedgerState {
  const s = createLedger();
  s.equipmentSeq = DEMO_SEQ_START;
  const { owner, technician, buyer, rogue } = DEMO_ACCOUNTS;
  const O = owner.address;
  const T = technician.address;
  const ago = (days: number, hours = 0) => now - days * DAY - hours * HOUR;

  authorizeTechnician(s, O, T, technician.name, ago(420));

  // --- FX-000142 Toyota Hilux: the hero asset (open EGR fault, pending record)
  const hilux = registerEquipment(
    s,
    O,
    {
      type: "vehicle",
      make: "Toyota",
      model: "Hilux",
      year: 2021,
      serial: "MR0HA3CD100123456",
      specs: "2.8L Diesel · Fleet vehicle · Double cab",
      usageUnit: "km",
      odometer: 61_200,
    },
    ago(400),
  );
  const techRecord = (
    equipmentId: string,
    kind: "maintenance" | "repair" | "inspection" | "diagnostic",
    title: string,
    description: string,
    odometer: number,
    at: number,
    dtcs: string[] = [],
    approve = true,
  ) => {
    const id = addRecord(s, T, { equipmentId, kind, title, description, odometer, dtcs }, at);
    if (approve) approveRecord(s, O, id, at + 2 * HOUR);
    return id;
  };
  techRecord(hilux, "maintenance", "Engine oil and filter replacement", "5W-30 synthetic, OEM filter 90915-YZZD2.", 68_900, ago(300));
  techRecord(hilux, "inspection", "Tyre rotation and safety inspection", "All four tyres rotated; tread depth 6mm.", 75_400, ago(180));
  techRecord(
    hilux,
    "diagnostic",
    "Diagnostic scan (P0401)",
    "Check-engine light reported by driver. EGR flow insufficient.",
    81_300,
    ago(20),
    ["P0401"],
  );
  techRecord(hilux, "inspection", "Brake system inspection", "Front pads at 40%, discs within spec, fluid replaced.", 82_100, ago(13));
  techRecord(hilux, "maintenance", "Engine oil and filter replacement", "Scheduled 10,000 km service.", 84_520, ago(0, 2));
  techRecord(hilux, "repair", "Wheel alignment", "Four-wheel alignment after pothole impact.", 84_520, ago(0, 1), [], false);

  // --- FX-000143 Isuzu NPR: fraud showcase (rollback from unauthorized garage)
  const isuzu = registerEquipment(
    s,
    O,
    {
      type: "truck",
      make: "Isuzu",
      model: "NPR 400",
      year: 2019,
      serial: "JALC4W167K7000321",
      specs: "5.2L Turbo diesel · 4.5t payload · Box body",
      usageUnit: "km",
      odometer: 104_000,
    },
    ago(380),
  );
  techRecord(isuzu, "maintenance", "Full service and DPF regeneration", "Oil, fuel filter, air filter; forced DPF regen.", 112_300, ago(200));
  techRecord(isuzu, "repair", "Clutch replacement", "Clutch kit and release bearing replaced.", 120_400, ago(60));
  const rogueRec = addRecord(
    s,
    rogue.address,
    {
      equipmentId: isuzu,
      kind: "maintenance",
      title: "Full service",
      description: "General service, all fluids topped up.",
      odometer: 98_000,
      dtcs: [],
    },
    ago(5),
  );
  void rogueRec; // left pending so the owner can reject it in the demo

  // --- FX-000144 Caterpillar 320 GC excavator: service due soon (hours)
  const cat = registerEquipment(
    s,
    O,
    {
      type: "heavy_equipment",
      make: "Caterpillar",
      model: "320 GC",
      year: 2020,
      serial: "CAT0320GKDXH01234",
      specs: "Hydraulic excavator · 20t class · C4.4 engine",
      usageUnit: "hours",
      odometer: 4_200,
    },
    ago(360),
  );
  techRecord(cat, "maintenance", "500-hour service", "Engine oil, hydraulic return filter, fuel water separator.", 4_620, ago(120));
  logTelemetry(
    s,
    O,
    { equipmentId: cat, odometer: 4_850, dtcs: [], summary: "Hour meter 4,850 h · coolant 86°C · battery 27.6 V" },
    ago(2),
  );

  // --- FX-000145 Perkins generator: healthy, gateway telemetry
  const gen = registerEquipment(
    s,
    O,
    {
      type: "generator",
      make: "Perkins",
      model: "1104A-44TG2 100 kVA",
      year: 2022,
      serial: "PK1104A22GN00987",
      specs: "100 kVA standby genset · 3-phase · Site B",
      usageUnit: "hours",
      odometer: 300,
    },
    ago(330),
  );
  techRecord(gen, "maintenance", "250-hour generator service", "Oil, filters, load bank test 75% for 2h.", 1_210, ago(40));
  logTelemetry(
    s,
    O,
    { equipmentId: gen, odometer: 1_265, dtcs: [], summary: "Hour meter 1,265 h · battery 13.4 V · coolant 81°C" },
    ago(1),
  );

  // --- FX-000146 Toyota Hiace: overdue service + misfire (critical)
  const hiace = registerEquipment(
    s,
    O,
    {
      type: "vehicle",
      make: "Toyota",
      model: "Hiace",
      year: 2018,
      serial: "JTFSS22P400045678",
      specs: "2.5L Diesel · 14-seat staff shuttle",
      usageUnit: "km",
      odometer: 158_000,
    },
    ago(390),
  );
  techRecord(hiace, "maintenance", "Engine oil and filter replacement", "Scheduled service.", 163_000, ago(210));
  techRecord(
    hiace,
    "diagnostic",
    "Diagnostic scan (P0300, P0302)",
    "Rough idle and power loss under load.",
    174_800,
    ago(6),
    ["P0300", "P0302"],
  );

  // --- FX-000147 Ford Ranger: bought from Bright Motors (ownership history)
  const ranger = registerEquipment(
    s,
    buyer.address,
    {
      type: "vehicle",
      make: "Ford",
      model: "Ranger XLT",
      year: 2023,
      serial: "MNCLSFE40PW123987",
      specs: "2.0L Bi-turbo diesel · 10-speed auto",
      usageUnit: "km",
      odometer: 12,
    },
    ago(280),
  );
  addRecord(
    s,
    buyer.address,
    {
      equipmentId: ranger,
      kind: "maintenance",
      title: "First service (1,000 km)",
      description: "Dealer first service.",
      odometer: 1_050,
      dtcs: [],
    },
    ago(250),
  );
  transferOwnership(s, buyer.address, ranger, O, ago(70));
  techRecord(ranger, "maintenance", "15,000 km service", "Oil, filters, software update.", 15_200, ago(30));

  // A previously rejected bogus submission, to show the review trail.
  const bogus = addRecord(
    s,
    rogue.address,
    {
      equipmentId: hilux,
      kind: "repair",
      title: "Turbo replacement",
      description: "Turbocharger replaced.",
      odometer: 70_000,
      dtcs: [],
    },
    ago(90),
  );
  rejectRecord(s, O, bogus, "Work was never performed - unknown workshop", ago(89));

  return s;
}
