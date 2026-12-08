package fixtrace

import (
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	alice   = testutils.TestAddress("alice")   // owner
	bob     = testutils.TestAddress("bob")     // technician
	carol   = testutils.TestAddress("carol")   // buyer
	mallory = testutils.TestAddress("mallory") // unauthorised

	digestA = "1111111111111111111111111111111111111111111111111111111111111111"
	digestB = "2222222222222222222222222222222222222222222222222222222222222222"
	digestC = "3333333333333333333333333333333333333333333333333333333333333333"
)

// 2026-06-01 12:00:00 UTC
const baseTime = int64(1780315200)

// as sets block time and the signing user for the next call.
func as(user address, ts int64) {
	ctx := testing.GetContext()
	ctx.Time = time.Unix(ts, 0)
	ctx.Height = ctx.Height + 1
	ctx.CurrentRealm = testing.NewUserRealm(user)
	ctx.OriginCaller = user
	testing.SetContext(ctx)
	testing.SetRealm(testing.NewUserRealm(user))
}

func register(cur realm, id string, owner address, meter int64) {
	as(owner, baseTime)
	RegisterAsset(cross(cur), id, "vehicle", "Toyota", "Hilux", 2019, "km", meter, "")
}

func TestRegisterAsset(cur realm, t *testing.T) {
	as(alice, baseTime)
	id := RegisterAsset(cross(cur), "FX-0000000001", "vehicle", " Toyota ", "Hilux", 2019, "km", 84000, digestA)
	uassert.Equal(t, "FX-0000000001", id)

	js := GetAsset(id)
	uassert.True(t, strings.Contains(js, `"owner":"`+alice.String()+`"`), js)
	uassert.True(t, strings.Contains(js, `"make":"Toyota"`), "make must be trimmed")
	uassert.True(t, strings.Contains(js, `"identifierCommitment":"`+digestA+`"`), js)
	uassert.True(t, strings.Contains(js, `"eventCount":1`), js)
	uassert.True(t, strings.Contains(js, `"pendingTransfer":null`), js)

	ev := ListEvents(id, 0, 10)
	uassert.True(t, strings.Contains(ev, `"type":"registered"`), ev)
	uassert.True(t, strings.Contains(ev, `"meter":84000`), ev)
	uassert.True(t, strings.Contains(ev, `"reviewState":"not_applicable"`), ev)
	uassert.Equal(t, "null", GetAsset("FX-ZZZZZZZZZZ"))
}

func TestRegisterValidation(cur realm, t *testing.T) {
	as(alice, baseTime)
	cases := []struct {
		name, id, category, make_, model string
		year                             int
		unit                             string
		meter                            int64
		commitment, msg                  string
	}{
		{"bad id", "FX-123", "vehicle", "A", "B", 2019, "km", 0, "", "asset id must be"},
		{"lowercase id", "fx-0000000002", "vehicle", "A", "B", 2019, "km", 0, "", "asset id must be"},
		{"bad category", "FX-0000000002", "boat", "A", "B", 2019, "km", 0, "", "category"},
		{"bad unit", "FX-0000000002", "vehicle", "A", "B", 2019, "miles", 0, "", "meter unit"},
		{"empty make", "FX-0000000002", "vehicle", "  ", "B", 2019, "km", 0, "", "make: text is required"},
		{"long model", "FX-0000000002", "vehicle", "A", strings.Repeat("x", 41), 2019, "km", 0, "", "model: text is too long"},
		{"control chars", "FX-0000000002", "vehicle", "A\nB", "B", 2019, "km", 0, "", "control characters"},
		{"year low", "FX-0000000002", "vehicle", "A", "B", 1900, "km", 0, "", "year out of range"},
		{"year high", "FX-0000000002", "vehicle", "A", "B", 2099, "km", 0, "", "year out of range"},
		{"negative meter", "FX-0000000002", "vehicle", "A", "B", 2019, "km", -1, "", "meter out of range"},
		{"huge meter", "FX-0000000002", "vehicle", "A", "B", 2019, "km", 1000000001, "", "meter out of range"},
		{"bad commitment", "FX-0000000002", "vehicle", "A", "B", 2019, "km", 0, "ABC", "identifier commitment"},
	}
	for _, c := range cases {
		uassert.AbortsContains(t, cur, c.msg, func() {
			RegisterAsset(cross(cur), c.id, c.category, c.make_, c.model, c.year, c.unit, c.meter, c.commitment)
		}, c.name)
	}
	uassert.Equal(t, "null", GetAsset("FX-0000000002"))

	register(cur, "FX-0000000003", alice, 0)
	uassert.AbortsContains(t, cur, "already registered", func() {
		RegisterAsset(cross(cur), "FX-0000000003", "vehicle", "A", "B", 2019, "km", 0, "")
	})
}

func TestUnauthorisedWritesRejected(cur realm, t *testing.T) {
	register(cur, "FX-0000000010", alice, 1000)
	as(mallory, baseTime+60)
	uassert.AbortsContains(t, cur, "not the owner or an authorised technician", func() {
		SubmitService(cross(cur), "FX-0000000010", "EV-000000000001", "oil_change", 2000, baseTime, "Oil", "")
	})
	uassert.AbortsContains(t, cur, "not the owner or an authorised technician", func() {
		SubmitDiagnostic(cross(cur), "FX-0000000010", "EV-000000000002", 2000, "P0420", "", "manual")
	})
	uassert.AbortsContains(t, cur, "only the owner can grant", func() {
		GrantTechnician(cross(cur), "FX-0000000010", mallory.String())
	})
	uassert.AbortsContains(t, cur, "only the owner can transfer", func() {
		ProposeTransfer(cross(cur), "FX-0000000010", mallory.String())
	})
	uassert.AbortsContains(t, cur, "asset not found", func() {
		SubmitService(cross(cur), "FX-ZZZZZZZZZZ", "EV-000000000003", "oil_change", 2000, baseTime, "Oil", "")
	})
	uassert.Equal(t, "null", GetEvent("EV-000000000001"))
	uassert.True(t, strings.Contains(GetAsset("FX-0000000010"), `"eventCount":1`))
}

func TestCrossRealmCallRejected(cur realm, t *testing.T) {
	register(cur, "FX-0000000011", alice, 0)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/attacker/proxy"))
	uassert.AbortsContains(t, cur, "directly from a user account", func() {
		SubmitService(cross(cur), "FX-0000000011", "EV-000000000011", "oil_change", 10, baseTime, "x", "")
	})
}

func TestTechnicianFlowAndReviews(cur realm, t *testing.T) {
	id := "FX-0000000020"
	register(cur, id, alice, 1000)
	as(alice, baseTime+10)
	GrantTechnician(cross(cur), id, bob.String())
	uassert.AbortsContains(t, cur, "already authorised", func() { GrantTechnician(cross(cur), id, bob.String()) })
	uassert.AbortsContains(t, cur, "owner already has write access", func() { GrantTechnician(cross(cur), id, alice.String()) })
	uassert.AbortsContains(t, cur, "not a valid address", func() { GrantTechnician(cross(cur), id, "g1notanaddress") })

	perm := GetPermissions(id)
	uassert.True(t, strings.Contains(perm, `"technician":"`+bob.String()+`"`), perm)
	uassert.True(t, strings.Contains(perm, `"active":true`), perm)
	uassert.True(t, strings.Contains(ListAssetsByTechnician(bob.String(), 0, 10), id))

	as(bob, baseTime+20)
	SubmitService(cross(cur), id, "EV-000000000020", "oil_change", 5000, baseTime, "Changed oil and filter", digestA)
	e := GetEvent("EV-000000000020")
	uassert.True(t, strings.Contains(e, `"authorRole":"technician"`), e)
	uassert.True(t, strings.Contains(e, `"reviewState":"pending"`), e)
	uassert.True(t, strings.Contains(e, `"evidenceHash":"`+digestA+`"`), e)

	// The technician cannot review their own work.
	uassert.AbortsContains(t, cur, "only the owner can review", func() {
		ReviewService(cross(cur), id, "EV-000000000020", "confirmed", "")
	})

	as(alice, baseTime+30)
	uassert.AbortsContains(t, cur, "reason: text is required", func() {
		ReviewService(cross(cur), id, "EV-000000000020", "disputed", "")
	})
	uassert.AbortsContains(t, cur, "decision must be", func() {
		ReviewService(cross(cur), id, "EV-000000000020", "maybe", "")
	})
	r1 := ReviewService(cross(cur), id, "EV-000000000020", "disputed", "Odometer photo does not match")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000020"), `"reviewState":"disputed"`))
	// Append-only: a later review changes the effective state, the earlier review stays.
	r2 := ReviewService(cross(cur), id, "EV-000000000020", "confirmed", "Workshop sent the right photo")
	e = GetEvent("EV-000000000020")
	uassert.True(t, strings.Contains(e, `"reviewState":"confirmed"`), e)
	uassert.True(t, strings.Contains(e, `"latestReviewId":"`+r2+`"`), e)
	uassert.True(t, strings.Contains(GetEvent(r1), `"decision":"disputed"`))
	uassert.True(t, strings.Contains(GetEvent(r1), `"refEventId":"EV-000000000020"`))

	// Owner-authored records need no review.
	SubmitService(cross(cur), id, "EV-000000000021", "inspection", 5100, baseTime+30, "Visual inspection", "")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000021"), `"reviewState":"owner_authored"`))
	uassert.AbortsContains(t, cur, "do not need review", func() {
		ReviewService(cross(cur), id, "EV-000000000021", "confirmed", "")
	})
	uassert.AbortsContains(t, cur, "can be reviewed", func() {
		ReviewService(cross(cur), id, r1, "confirmed", "")
	})

	// Revoke: history stays, writes stop.
	RevokeTechnician(cross(cur), id, bob.String(), "Contract ended")
	perm = GetPermissions(id)
	uassert.True(t, strings.Contains(perm, `"active":false`), perm)
	uassert.True(t, strings.Contains(perm, `"revokeReason":"Contract ended"`), perm)
	uassert.False(t, strings.Contains(ListAssetsByTechnician(bob.String(), 0, 10), id))
	as(bob, baseTime+40)
	uassert.AbortsContains(t, cur, "not the owner or an authorised technician", func() {
		SubmitService(cross(cur), id, "EV-000000000022", "repair", 5200, baseTime+40, "x", "")
	})
	uassert.True(t, strings.Contains(GetEvent("EV-000000000020"), `"reviewState":"confirmed"`))
}

func TestReplayAndDuplicateEventIDs(cur realm, t *testing.T) {
	id := "FX-0000000030"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	SubmitService(cross(cur), id, "EV-000000000030", "oil_change", 100, baseTime, "Oil", "")
	uassert.AbortsContains(t, cur, "event id already used", func() {
		SubmitService(cross(cur), id, "EV-000000000030", "oil_change", 100, baseTime, "Oil", "")
	})
	uassert.AbortsContains(t, cur, "event id must be", func() {
		SubmitService(cross(cur), id, "EV-1", "oil_change", 100, baseTime, "Oil", "")
	})
	other := "FX-0000000031"
	register(cur, other, alice, 0)
	as(alice, baseTime+20)
	uassert.AbortsContains(t, cur, "event id already used", func() {
		SubmitDiagnostic(cross(cur), other, "EV-000000000030", 100, "", "", "manual")
	})
	uassert.True(t, strings.Contains(GetAsset(id), `"eventCount":2`))
}

func TestServiceAndDiagnosticValidation(cur realm, t *testing.T) {
	id := "FX-0000000040"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	uassert.AbortsContains(t, cur, "unknown service type", func() {
		SubmitService(cross(cur), id, "EV-000000000040", "detailing", 10, baseTime, "x", "")
	})
	uassert.AbortsContains(t, cur, "service date is required", func() {
		SubmitService(cross(cur), id, "EV-000000000040", "repair", 10, 0, "x", "")
	})
	uassert.AbortsContains(t, cur, "too far in the future", func() {
		SubmitService(cross(cur), id, "EV-000000000040", "repair", 10, baseTime+400*24*3600, "x", "")
	})
	uassert.AbortsContains(t, cur, "summary: text is too long", func() {
		SubmitService(cross(cur), id, "EV-000000000040", "repair", 10, baseTime, strings.Repeat("a", 281), "")
	})
	uassert.AbortsContains(t, cur, "evidence hash", func() {
		SubmitService(cross(cur), id, "EV-000000000040", "repair", 10, baseTime, "x", "not-a-digest")
	})
	uassert.AbortsContains(t, cur, "invalid diagnostic code", func() {
		SubmitDiagnostic(cross(cur), id, "EV-000000000041", 10, "P0420,XYZ", "", "manual")
	})
	uassert.AbortsContains(t, cur, "need an evidence hash", func() {
		SubmitDiagnostic(cross(cur), id, "EV-000000000041", 10, "P0420", "", "import")
	})
	uassert.AbortsContains(t, cur, "source type", func() {
		SubmitDiagnostic(cross(cur), id, "EV-000000000041", 10, "P0420", "", "ai")
	})
	SubmitDiagnostic(cross(cur), id, "EV-000000000041", 10, "p0420, SPN110-FMI0,P0420", digestB, "simulated")
	e := GetEvent("EV-000000000041")
	uassert.True(t, strings.Contains(e, `"codes":["P0420","SPN110-FMI0"]`), e)
	uassert.True(t, strings.Contains(e, `"source":"simulated"`), e)
	SubmitDiagnostic(cross(cur), id, "EV-000000000042", 0, "", "", "manual")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000042"), `"codes":[]`))
}

func TestWriteFlags(cur realm, t *testing.T) {
	id := "FX-0000000050"
	register(cur, id, alice, 50000)
	as(alice, baseTime+10)
	SubmitService(cross(cur), id, "EV-000000000050", "oil_change", 60000, baseTime, "Oil", digestA)
	uassert.True(t, strings.Contains(GetEvent("EV-000000000050"), `"flags":[]`))

	SubmitService(cross(cur), id, "EV-000000000051", "brakes", 40000, baseTime, "Pads", digestA)
	e := GetEvent("EV-000000000051")
	uassert.True(t, strings.Contains(e, "METER_DECREASE"), e)
	uassert.True(t, strings.Contains(e, "DUPLICATE_EVIDENCE"), e)

	SubmitService(cross(cur), id, "EV-000000000052", "tyres", 61000, baseTime+7200, "Tyres", "")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000052"), "FUTURE_DATE"))

	old := time.Date(2010, time.March, 1, 0, 0, 0, 0, time.UTC).Unix()
	SubmitService(cross(cur), id, "EV-000000000053", "repair", 62000, old, "Old repair", "")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000053"), "BEFORE_MODEL_YEAR"))

	// A documented meter replacement starts a new baseline.
	SubmitCorrection(cross(cur), id, "EV-000000000054", "meter_replacement", "", 100, "Cluster replaced after fault", digestC)
	SubmitService(cross(cur), id, "EV-000000000055", "oil_change", 900, baseTime, "Oil", "")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000055"), `"flags":[]`))
}

func TestCorrections(cur realm, t *testing.T) {
	id := "FX-0000000060"
	register(cur, id, alice, 1000)
	as(alice, baseTime+10)
	GrantTechnician(cross(cur), id, bob.String())
	as(bob, baseTime+20)
	SubmitService(cross(cur), id, "EV-000000000060", "repair", 900000, baseTime, "Typo meter", "")
	uassert.AbortsContains(t, cur, "only the owner can record a meter replacement", func() {
		SubmitCorrection(cross(cur), id, "EV-000000000061", "meter_replacement", "", 1, "x", "")
	})
	// A technician supersedes their own typo; no false METER_DECREASE.
	SubmitCorrection(cross(cur), id, "EV-000000000061", "supersede", "EV-000000000060", 9000, "Correct reading is 9000", "")
	orig := GetEvent("EV-000000000060")
	uassert.True(t, strings.Contains(orig, `"supersededBy":"EV-000000000061"`), orig)
	fix := GetEvent("EV-000000000061")
	uassert.True(t, strings.Contains(fix, `"refEventId":"EV-000000000060"`), fix)
	uassert.True(t, strings.Contains(fix, `"flags":[]`), fix)
	uassert.True(t, strings.Contains(fix, `"reviewState":"pending"`), fix)
	uassert.AbortsContains(t, cur, "already superseded", func() {
		SubmitCorrection(cross(cur), id, "EV-000000000062", "supersede", "EV-000000000060", 1, "x", "")
	})

	as(alice, baseTime+30)
	SubmitService(cross(cur), id, "EV-000000000063", "oil_change", 9500, baseTime, "Oil", "")
	uassert.True(t, strings.Contains(GetEvent("EV-000000000063"), `"flags":[]`), "baseline must ignore the superseded typo")
	uassert.AbortsContains(t, cur, "correction type", func() {
		SubmitCorrection(cross(cur), id, "EV-000000000064", "delete", "", 1, "x", "")
	})
	uassert.AbortsContains(t, cur, "can be superseded", func() {
		SubmitCorrection(cross(cur), id, "EV-000000000064", "supersede", "SY-0000000060-0000", 1, "x", "")
	})

	as(bob, baseTime+40)
	uassert.AbortsContains(t, cur, "only supersede their own", func() {
		SubmitCorrection(cross(cur), id, "EV-000000000064", "supersede", "EV-000000000063", 1, "x", "")
	})
}

func TestTransferResetsPermissions(cur realm, t *testing.T) {
	id := "FX-0000000070"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	GrantTechnician(cross(cur), id, bob.String())
	uassert.AbortsContains(t, cur, "already the owner", func() { ProposeTransfer(cross(cur), id, alice.String()) })
	ProposeTransfer(cross(cur), id, carol.String())
	uassert.AbortsContains(t, cur, "already pending", func() { ProposeTransfer(cross(cur), id, mallory.String()) })
	uassert.True(t, strings.Contains(GetTransfer(id), carol.String()))
	uassert.True(t, strings.Contains(ListIncomingTransfers(carol.String(), 0, 10), id))

	as(mallory, baseTime+20)
	uassert.AbortsContains(t, cur, "no pending transfer to the caller", func() { AcceptTransfer(cross(cur), id) })
	uassert.AbortsContains(t, cur, "only the owner or the recipient", func() { CancelTransfer(cross(cur), id) })

	as(carol, baseTime+30)
	AcceptTransfer(cross(cur), id)
	a := GetAsset(id)
	uassert.True(t, strings.Contains(a, `"owner":"`+carol.String()+`"`), a)
	uassert.True(t, strings.Contains(a, `"pendingTransfer":null`), a)
	uassert.True(t, strings.Contains(a, alice.String()), "owner history keeps the previous owner")
	perm := GetPermissions(id)
	uassert.False(t, strings.Contains(perm, `"active":true`), perm)
	uassert.True(t, strings.Contains(perm, `"revokeReason":"ownership_transferred"`), perm)
	uassert.True(t, strings.Contains(ListAssetsByOwner(carol.String(), 0, 10), id))
	uassert.False(t, strings.Contains(ListAssetsByOwner(alice.String(), 0, 50), id))
	uassert.False(t, strings.Contains(ListIncomingTransfers(carol.String(), 0, 10), id))

	as(bob, baseTime+40)
	uassert.AbortsContains(t, cur, "not the owner or an authorised technician", func() {
		SubmitService(cross(cur), id, "EV-000000000070", "repair", 10, baseTime, "x", "")
	})
	as(alice, baseTime+50)
	uassert.AbortsContains(t, cur, "not the owner or an authorised technician", func() {
		SubmitService(cross(cur), id, "EV-000000000071", "repair", 10, baseTime, "x", "")
	})
	uassert.AbortsContains(t, cur, "no pending transfer", func() { CancelTransfer(cross(cur), id) })
}

func TestTransferCancelAndDecline(cur realm, t *testing.T) {
	id := "FX-0000000080"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	ProposeTransfer(cross(cur), id, carol.String())
	CancelTransfer(cross(cur), id)
	uassert.Equal(t, "null", GetTransfer(id))
	ProposeTransfer(cross(cur), id, carol.String())
	as(carol, baseTime+20)
	CancelTransfer(cross(cur), id)
	uassert.Equal(t, "null", GetTransfer(id))
	ev := ListEvents(id, 0, 50)
	uassert.True(t, strings.Contains(ev, `"authorRole":"recipient"`), ev)
	uassert.True(t, strings.Contains(GetAsset(id), `"owner":"`+alice.String()+`"`))
}

func TestVerifyRecord(cur realm, t *testing.T) {
	id := "FX-0000000090"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	SubmitService(cross(cur), id, "EV-000000000090", "inspection", 10, baseTime, "Inspection", digestB)
	ok := VerifyRecord(id, "EV-000000000090", strings.ToUpper(digestB))
	uassert.True(t, strings.Contains(ok, `"found":true`), ok)
	uassert.True(t, strings.Contains(ok, `"evidenceMatches":true`), ok)
	bad := VerifyRecord(id, "EV-000000000090", digestA)
	uassert.True(t, strings.Contains(bad, `"evidenceRecorded":true`), bad)
	uassert.True(t, strings.Contains(bad, `"evidenceMatches":false`), bad)
	wrongAsset := VerifyRecord("FX-0000000001", "EV-000000000090", digestB)
	uassert.True(t, strings.Contains(wrongAsset, `"found":false`), wrongAsset)
	missing := VerifyRecord(id, "EV-ZZZZZZZZZZZZ", "")
	uassert.True(t, strings.Contains(missing, `"found":false`), missing)
}

func TestPaginationBounds(cur realm, t *testing.T) {
	id := "FX-00000000A0"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	for i := 0; i < 55; i++ {
		ProposeTransfer(cross(cur), id, carol.String())
		CancelTransfer(cross(cur), id)
	}
	p := ListEvents(id, 0, 1000)
	uassert.True(t, strings.HasPrefix(p, `{"total":111,"offset":0,`), p[:40])
	uassert.Equal(t, 50, strings.Count(p, `"assetId"`))
	p = ListEvents(id, 100, 50)
	uassert.Equal(t, 11, strings.Count(p, `"assetId"`))
	p = ListEvents(id, -5, 0)
	uassert.True(t, strings.Contains(p, `"offset":0`))
	uassert.True(t, strings.HasPrefix(ListEvents("FX-NOPE", 0, 10), `{"total":0`))
	all := ListAssets(0, 1000)
	uassert.True(t, strings.Count(all, `"eventCount"`) <= 50)
}

func TestJSONAndRenderEscaping(cur realm, t *testing.T) {
	id := "FX-00000000B0"
	as(alice, baseTime)
	RegisterAsset(cross(cur), id, "generator", `Gen"<b>`, "[x](javascript:1)", 2020, "hours", 12, "")
	a := GetAsset(id)
	uassert.True(t, strings.Contains(a, `"make":"Gen\"<b>"`), a)
	uassert.True(t, strings.Contains(a, `"meterUnit":"hours"`), a)
	r := Render(id)
	uassert.False(t, strings.Contains(r, "<b>"), r)
	uassert.False(t, strings.Contains(r, "[x](javascript"), r)
	uassert.True(t, strings.Contains(r, "&lt;b&gt;"), r)
	uassert.True(t, strings.Contains(Render(""), "Passports: "), "home render")
	uassert.True(t, strings.Contains(Render("FX-ZZZZZZZZZZ"), "Not found"))
	uassert.True(t, strings.Contains(Render("<script>"), "Not found"))
	uassert.True(t, strings.Contains(Stats(), `"assets":`))
}

func TestActiveTechnicianLimit(cur realm, t *testing.T) {
	id := "FX-00000000C0"
	register(cur, id, alice, 0)
	as(alice, baseTime+10)
	for i := 0; i < 20; i++ {
		GrantTechnician(cross(cur), id, testutils.TestAddress("tech"+string(rune('a'+i))).String())
	}
	uassert.AbortsContains(t, cur, "too many active technicians", func() {
		GrantTechnician(cross(cur), id, testutils.TestAddress("tech-overflow").String())
	})
}
