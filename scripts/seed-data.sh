#!/usr/bin/env bash
# Seed a deployed FIXTRACE realm with sample equipment and records.
#
#   GNO_KEY=mykey ./scripts/seed-data.sh
#
# Optional: TECH_KEY=<second gnokey key> to sign records as an authorized
# technician (otherwise records are owner-reported).
# Demo mode needs no seeding; it ships with a sample fleet built in.
source "$(dirname "${BASH_SOURCE[0]}")/_gno-common.sh"

latest_id() {
  realm_query "LatestEquipmentID(\"$GNO_ADDRESS\")" | sed -n 's/.*("\(FX-[0-9]*\)" string).*/\1/p' | tail -1
}

register() {
  realm_call RegisterEquipment "$@" >/dev/null
  latest_id
}

echo "Seeding $FIXTRACE_PKG_PATH as $GNO_ADDRESS"

HILUX=$(register vehicle Toyota Hilux 2021 MR0HA3CD100123456 "2.8L Diesel · Fleet vehicle" km 61200)
echo "  registered $HILUX (Toyota Hilux)"
GEN=$(register generator Perkins "1104A-44TG2 100 kVA" 2022 PK1104A22GN00987 "100 kVA standby genset" hours 300)
echo "  registered $GEN (Perkins generator)"
CAT=$(register heavy_equipment Caterpillar "320 GC" 2020 CAT0320GKDXH01234 "Hydraulic excavator · 20t" hours 4200)
echo "  registered $CAT (Caterpillar 320 GC)"

if [ -n "${TECH_KEY:-}" ]; then
  TECH_ADDRESS=$(gnokey list | grep -E "[0-9]+\. ${TECH_KEY} " | sed -n 's/.*addr: \(g1[0-9a-z]*\).*/\1/p' | head -1)
  [ -n "$TECH_ADDRESS" ] || die "could not resolve TECH_KEY address"
  realm_call AuthorizeTechnician "$TECH_ADDRESS" "AutoCare Workshop" >/dev/null
  echo "  authorized technician $TECH_ADDRESS"
  GNO_KEY="$TECH_KEY" realm_call AddRecord "$HILUX" maintenance "Engine oil and filter replacement" "5W-30 synthetic, OEM filter" 68900 "" >/dev/null
  GNO_KEY="$TECH_KEY" realm_call AddRecord "$HILUX" diagnostic "Diagnostic scan (P0401)" "EGR flow insufficient" 81300 "P0401" >/dev/null
  echo "  technician submitted 2 records (approve them in the app)"
else
  realm_call AddRecord "$HILUX" maintenance "Engine oil and filter replacement" "5W-30 synthetic, OEM filter" 68900 "" >/dev/null
  realm_call AddRecord "$HILUX" diagnostic "Diagnostic scan (P0401)" "EGR flow insufficient" 81300 "P0401" >/dev/null
fi
realm_call LogTelemetry "$GEN" 1265 "" "Hour meter 1,265 h · battery 13.4 V · coolant 81°C" >/dev/null
realm_call AddRecord "$CAT" maintenance "500-hour service" "Engine oil, hydraulic return filter" 4620 "" >/dev/null

echo "✅ Seeded. View: $FIXTRACE_PKG_PATH (Render) or open the web app in Gno.land mode."
