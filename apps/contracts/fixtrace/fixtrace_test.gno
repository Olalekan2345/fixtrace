package fixtrace

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
)

var (
	owner = testutils.TestAddress("owner")
	tech  = testutils.TestAddress("tech")
	buyer = testutils.TestAddress("buyer")
	rogue = testutils.TestAddress("rogue")
)

func TestPassportLifecycle(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := RegisterEquipment(cross(cur), "vehicle", "Toyota", "Hilux", 2021, "VIN123", "2.8L Diesel", "km", 61200)
	if id != "FX-000001" {
		t.Fatalf("unexpected id %s", id)
	}
	AuthorizeTechnician(cross(cur), tech.String(), "AutoCare")

	// Authorized technician submits, owner approves.
	testing.SetRealm(testing.NewUserRealm(tech))
	rid := AddRecord(cross(cur), id, "maintenance", "Oil change", "5W-30", 68900, "")
	if !strings.Contains(GetRecords(id), `"status":"pending"`) {
		t.Fatalf("record should be pending")
	}
	testing.SetRealm(testing.NewUserRealm(owner))
	ApproveRecord(cross(cur), rid)
	if !strings.Contains(GetEquipment(id), `"odometer":68900`) {
		t.Fatalf("odometer not updated: %s", GetEquipment(id))
	}

	// Unauthorized rollback attempt is flagged.
	testing.SetRealm(testing.NewUserRealm(rogue))
	AddRecord(cross(cur), id, "repair", "Fake repair", "", 50000, "p0401")
	recs := GetRecords(id)
	if !strings.Contains(recs, "ODOMETER_ROLLBACK") || !strings.Contains(recs, "UNAUTHORIZED_TECHNICIAN") {
		t.Fatalf("expected fraud flags: %s", recs)
	}
	if !strings.Contains(recs, `"dtcs":["P0401"]`) {
		t.Fatalf("expected normalized DTC: %s", recs)
	}

	// Transfer keeps history.
	testing.SetRealm(testing.NewUserRealm(owner))
	TransferOwnership(cross(cur), id, buyer.String())
	if LatestEquipmentID(buyer.String()) != id || ListEquipment(owner.String()) != "[]" {
		t.Fatalf("transfer did not move ownership")
	}
	if !strings.Contains(Render(id), "Ownership transferred") {
		t.Fatalf("render missing transfer")
	}
}
