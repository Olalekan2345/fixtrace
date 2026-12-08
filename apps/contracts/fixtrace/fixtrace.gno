// Package fixtrace is the FIXTRACE realm: a tamper-proof digital passport for
// vehicles and equipment, with technician-signed / owner-approved maintenance
// records, on-chain ownership transfer and write-time fraud flags.
//
// State-changing functions are crossing functions (first parameter
// `cur realm`) and are called with MsgCall, e.g. from Adena:
//
//	RegisterEquipment("vehicle", "Toyota", "Hilux", 2021, "VIN", "2.8L Diesel", "km", 61200)
//
// Read functions return JSON for the web app (vm/qeval) and Render returns
// Markdown for gnoweb.
//
// The rules here are mirrored 1:1 by packages/shared/src/ledger.ts.
package fixtrace

import (
	"strings"
	"time"
)

const (
	maxShortText   = 64
	maxTitle       = 120
	maxSpecs       = 280
	maxDescription = 2000
	maxDtcs        = 16
	minYear        = 1950
	maxYear        = 2100
	maxOdometer    = 100000000
	maxListed      = 200

	flagRollback     = "ODOMETER_ROLLBACK"
	flagUnauthorized = "UNAUTHORIZED_TECHNICIAN"
)

type OwnershipEntry struct {
	Owner address
	Since int64
}

type Equipment struct {
	ID           string
	Type         string
	Make         string
	Model        string
	Year         int
	Serial       string
	Specs        string
	UsageUnit    string
	Owner        address
	RegisteredAt int64
	Odometer     int
	OwnerHistory []OwnershipEntry
	RecordIDs    []string
}

type Record struct {
	ID                   string
	EquipmentID          string
	Kind                 string
	Title                string
	Description          string
	Odometer             int
	DTCs                 []string
	Author               address
	AuthorRole           string
	TechnicianAuthorized bool
	Status               string
	ApprovedBy           address
	CreatedAt            int64
	ApprovedAt           int64
	Flags                []string
	Note                 string
}

type Technician struct {
	Address      address
	Name         string
	Owner        address
	AuthorizedAt int64
	Active       bool
}

var (
	equipmentSeq   int
	recordSeq      int
	equipment      = map[string]*Equipment{}
	equipmentOrder []string
	records        = map[string]*Record{}
	// owner address -> equipment IDs (registration order)
	byOwner = map[string][]string{}
	// author address -> record IDs
	byAuthor = map[string][]string{}
	// owner + "/" + technician -> technician
	technicians = map[string]*Technician{}
	// owner -> technician keys (insertion order)
	techsByOwner = map[string][]string{}
	// technician -> technician keys (insertion order)
	techsByTech = map[string][]string{}
)

// ------------------------------------------------------------- mutations

// RegisterEquipment creates a digital passport owned by the caller and
// returns its ID (FX-000001, ...).
func RegisterEquipment(cur realm, eqType, eqMake, eqModel string, year int, serial, specs, usageUnit string, odometer int) string {
	caller := cur.Previous().Address()
	if !validType(eqType) {
		panic("fixtrace: invalid equipment type")
	}
	if usageUnit != "km" && usageUnit != "hours" {
		panic("fixtrace: invalid usage unit")
	}
	eqMake = requireText("make", eqMake, maxShortText, true)
	eqModel = requireText("model", eqModel, maxShortText, true)
	serial = requireText("serial", serial, maxShortText, true)
	specs = requireText("specs", specs, maxSpecs, false)
	if year < minYear || year > maxYear {
		panic("fixtrace: year must be between 1950 and 2100")
	}
	checkOdometer(odometer)

	now := nowMs()
	equipmentSeq++
	id := "FX-" + pad(equipmentSeq, 6)
	eq := &Equipment{
		ID:           id,
		Type:         eqType,
		Make:         eqMake,
		Model:        eqModel,
		Year:         year,
		Serial:       serial,
		Specs:        specs,
		UsageUnit:    usageUnit,
		Owner:        caller,
		RegisteredAt: now,
		Odometer:     odometer,
		OwnerHistory: []OwnershipEntry{{Owner: caller, Since: now}},
	}
	equipment[id] = eq
	equipmentOrder = append(equipmentOrder, id)
	byOwner[caller.String()] = append(byOwner[caller.String()], id)

	pushRecord(&Record{
		EquipmentID:          id,
		Kind:                 "registration",
		Title:                "Digital passport registered",
		Description:          itoa(year) + " " + eqMake + " " + eqModel + " registered on FIXTRACE",
		Odometer:             odometer,
		Author:               caller,
		AuthorRole:           "owner",
		TechnicianAuthorized: true,
		Status:               "approved",
		ApprovedBy:           caller,
		CreatedAt:            now,
		ApprovedAt:           now,
	})
	return id
}

// AddRecord submits a maintenance, repair, inspection or diagnostic record.
// dtcs is a comma-separated list of OBD-II codes (may be empty).
// Records by the owner are approved immediately (owner-reported); records by
// anyone else are pending until the owner approves them, and are flagged when
// the author is not an authorized technician of the owner.
func AddRecord(cur realm, equipmentID, kind, title, description string, odometer int, dtcs string) string {
	caller := cur.Previous().Address()
	eq := mustEquipment(equipmentID)
	if kind != "maintenance" && kind != "repair" && kind != "inspection" && kind != "diagnostic" {
		panic("fixtrace: invalid record kind")
	}
	title = requireText("title", title, maxTitle, true)
	description = requireText("description", description, maxDescription, false)
	checkOdometer(odometer)
	codes := parseDtcs(dtcs)

	isOwner := eq.Owner == caller
	authorized := isOwner || isAuthorized(eq.Owner, caller)
	flags := []string{}
	if odometer > 0 && odometer < eq.Odometer {
		flags = append(flags, flagRollback)
	}
	if !authorized {
		flags = append(flags, flagUnauthorized)
	}

	now := nowMs()
	rec := &Record{
		EquipmentID:          eq.ID,
		Kind:                 kind,
		Title:                title,
		Description:          description,
		Odometer:             odometer,
		DTCs:                 codes,
		Author:               caller,
		AuthorRole:           "technician",
		TechnicianAuthorized: authorized,
		Status:               "pending",
		CreatedAt:            now,
		Flags:                flags,
	}
	if isOwner {
		rec.AuthorRole = "owner"
		rec.Status = "approved"
		rec.ApprovedBy = caller
		rec.ApprovedAt = now
		if odometer > eq.Odometer {
			eq.Odometer = odometer
		}
	}
	return pushRecord(rec)
}

// ApproveRecord lets the equipment owner co-sign a technician's record.
func ApproveRecord(cur realm, recordID string) {
	caller := cur.Previous().Address()
	rec := mustRecord(recordID)
	eq := mustEquipment(rec.EquipmentID)
	if eq.Owner != caller {
		panic("fixtrace: only the equipment owner can approve records")
	}
	if rec.Status != "pending" {
		panic("fixtrace: record is not pending")
	}
	rec.Status = "approved"
	rec.ApprovedBy = caller
	rec.ApprovedAt = nowMs()
	if rec.Odometer > eq.Odometer {
		eq.Odometer = rec.Odometer
	}
}

// RejectRecord lets the owner reject a pending record. It stays on-chain
// (immutable history) but is excluded from the verified history.
func RejectRecord(cur realm, recordID, reason string) {
	caller := cur.Previous().Address()
	rec := mustRecord(recordID)
	eq := mustEquipment(rec.EquipmentID)
	if eq.Owner != caller {
		panic("fixtrace: only the equipment owner can reject records")
	}
	if rec.Status != "pending" {
		panic("fixtrace: record is not pending")
	}
	reason = strings.TrimSpace(reason)
	if len(reason) > maxTitle {
		panic("fixtrace: reason must be at most 120 characters")
	}
	rec.Status = "rejected"
	rec.ApprovedBy = caller
	rec.ApprovedAt = nowMs()
	rec.Note = reason
}

// TransferOwnership moves the passport to a new owner, preserving history.
func TransferOwnership(cur realm, equipmentID, newOwner string) {
	caller := cur.Previous().Address()
	eq := mustEquipment(equipmentID)
	if eq.Owner != caller {
		panic("fixtrace: only the current owner can transfer")
	}
	newOwner = strings.TrimSpace(newOwner)
	if !isValidAddress(newOwner) {
		panic("fixtrace: invalid new owner address")
	}
	to := address(newOwner)
	if to == caller {
		panic("fixtrace: new owner must be different from current owner")
	}

	now := nowMs()
	byOwner[caller.String()] = removeID(byOwner[caller.String()], eq.ID)
	byOwner[newOwner] = append(byOwner[newOwner], eq.ID)
	eq.Owner = to
	eq.OwnerHistory = append(eq.OwnerHistory, OwnershipEntry{Owner: to, Since: now})

	pushRecord(&Record{
		EquipmentID:          eq.ID,
		Kind:                 "transfer",
		Title:                "Ownership transferred",
		Description:          "Ownership transferred from " + caller.String() + " to " + newOwner,
		Odometer:             eq.Odometer,
		Author:               caller,
		AuthorRole:           "owner",
		TechnicianAuthorized: true,
		Status:               "approved",
		ApprovedBy:           caller,
		CreatedAt:            now,
		ApprovedAt:           now,
	})
}

// AuthorizeTechnician allows `tech` to submit trusted records for all of the
// caller's equipment. Calling it again re-activates / renames.
func AuthorizeTechnician(cur realm, tech, name string) {
	caller := cur.Previous().Address()
	tech = strings.TrimSpace(tech)
	if !isValidAddress(tech) {
		panic("fixtrace: invalid technician address")
	}
	if address(tech) == caller {
		panic("fixtrace: you cannot authorize yourself")
	}
	name = requireText("technician name", name, maxShortText, true)
	key := caller.String() + "/" + tech
	if _, exists := technicians[key]; !exists {
		techsByOwner[caller.String()] = append(techsByOwner[caller.String()], key)
		techsByTech[tech] = append(techsByTech[tech], key)
	}
	technicians[key] = &Technician{
		Address:      address(tech),
		Name:         name,
		Owner:        caller,
		AuthorizedAt: nowMs(),
		Active:       true,
	}
}

// RevokeTechnician removes a technician's authorization.
func RevokeTechnician(cur realm, tech string) {
	caller := cur.Previous().Address()
	t, ok := technicians[caller.String()+"/"+strings.TrimSpace(tech)]
	if !ok || !t.Active {
		panic("fixtrace: technician not authorized")
	}
	t.Active = false
}

// LogTelemetry is the machine-to-blockchain gateway entry point: the owner or
// an authorized technician anchors a CAN/OBD-II snapshot on-chain.
func LogTelemetry(cur realm, equipmentID string, odometer int, dtcs, summary string) string {
	caller := cur.Previous().Address()
	eq := mustEquipment(equipmentID)
	if eq.Owner != caller && !isAuthorized(eq.Owner, caller) {
		panic("fixtrace: only the owner or an authorized technician can log telemetry")
	}
	checkOdometer(odometer)
	codes := parseDtcs(dtcs)
	summary = requireText("summary", summary, maxDescription, false)

	flags := []string{}
	if odometer > 0 && odometer < eq.Odometer {
		flags = append(flags, flagRollback)
	}
	title := "Gateway snapshot · no faults"
	if len(codes) > 0 {
		title = "Gateway snapshot · " + itoa(len(codes)) + " fault code(s)"
	}
	now := nowMs()
	id := pushRecord(&Record{
		EquipmentID:          eq.ID,
		Kind:                 "telemetry",
		Title:                title,
		Description:          summary,
		Odometer:             odometer,
		DTCs:                 codes,
		Author:               caller,
		AuthorRole:           "gateway",
		TechnicianAuthorized: true,
		Status:               "approved",
		ApprovedBy:           caller,
		CreatedAt:            now,
		ApprovedAt:           now,
		Flags:                flags,
	})
	if odometer > eq.Odometer {
		eq.Odometer = odometer
	}
	return id
}

// ------------------------------------------------------------- read API (JSON)

// GetEquipment returns one passport as JSON, or "null".
func GetEquipment(id string) string {
	eq, ok := equipment[id]
	if !ok {
		return "null"
	}
	return equipmentJSON(eq)
}

// ListEquipment returns the passports owned by `owner` (all, newest last,
// capped at 200, when owner is empty) as a JSON array.
func ListEquipment(owner string) string {
	ids := equipmentOrder
	if owner != "" {
		ids = byOwner[owner]
	}
	start := 0
	if len(ids) > maxListed {
		start = len(ids) - maxListed
	}
	parts := []string{}
	for _, id := range ids[start:] {
		parts = append(parts, equipmentJSON(equipment[id]))
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// LatestEquipmentID returns the most recently registered ID owned by owner.
func LatestEquipmentID(owner string) string {
	ids := byOwner[owner]
	if len(ids) == 0 {
		return ""
	}
	return ids[len(ids)-1]
}

// GetRecords returns the full record history of an equipment as JSON.
func GetRecords(equipmentID string) string {
	eq, ok := equipment[equipmentID]
	if !ok {
		return "[]"
	}
	parts := []string{}
	for _, rid := range eq.RecordIDs {
		parts = append(parts, recordJSON(records[rid]))
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// ListRecordsByAuthor returns the records submitted by an address as JSON.
func ListRecordsByAuthor(author string) string {
	ids := byAuthor[author]
	start := 0
	if len(ids) > maxListed {
		start = len(ids) - maxListed
	}
	parts := []string{}
	for _, rid := range ids[start:] {
		parts = append(parts, recordJSON(records[rid]))
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// ListTechnicians returns the technicians an owner has authorized (incl. revoked).
func ListTechnicians(owner string) string {
	parts := []string{}
	for _, key := range techsByOwner[owner] {
		parts = append(parts, technicianJSON(technicians[key]))
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// ListEmployers returns the active authorizations granted to a technician.
func ListEmployers(tech string) string {
	parts := []string{}
	for _, key := range techsByTech[tech] {
		t := technicians[key]
		if t.Active {
			parts = append(parts, technicianJSON(t))
		}
	}
	return "[" + strings.Join(parts, ",") + "]"
}

// Stats returns realm-wide counters as JSON.
func Stats() string {
	return `{"equipment":` + itoa(equipmentSeq) + `,"records":` + itoa(recordSeq) + `}`
}

// ------------------------------------------------------------- helpers

func nowMs() int64 {
	return time.Now().Unix() * 1000
}

func pushRecord(rec *Record) string {
	recordSeq++
	rec.ID = "R-" + pad(recordSeq, 6)
	if rec.DTCs == nil {
		rec.DTCs = []string{}
	}
	if rec.Flags == nil {
		rec.Flags = []string{}
	}
	records[rec.ID] = rec
	eq := equipment[rec.EquipmentID]
	eq.RecordIDs = append(eq.RecordIDs, rec.ID)
	byAuthor[rec.Author.String()] = append(byAuthor[rec.Author.String()], rec.ID)
	return rec.ID
}

func mustEquipment(id string) *Equipment {
	eq, ok := equipment[strings.TrimSpace(id)]
	if !ok {
		panic("fixtrace: equipment not found")
	}
	return eq
}

func mustRecord(id string) *Record {
	rec, ok := records[strings.TrimSpace(id)]
	if !ok {
		panic("fixtrace: record not found")
	}
	return rec
}

func isAuthorized(owner, tech address) bool {
	t, ok := technicians[owner.String()+"/"+tech.String()]
	return ok && t.Active
}

func validType(t string) bool {
	switch t {
	case "vehicle", "truck", "generator", "heavy_equipment", "industrial", "other":
		return true
	}
	return false
}

func requireText(label, value string, limit int, required bool) string {
	v := strings.TrimSpace(value)
	if required && v == "" {
		panic("fixtrace: " + label + " is required")
	}
	if len(v) > limit {
		panic("fixtrace: " + label + " must be at most " + itoa(limit) + " characters")
	}
	return v
}

func checkOdometer(v int) {
	if v < 0 || v > maxOdometer {
		panic("fixtrace: odometer must be a whole number between 0 and 100,000,000")
	}
}

// isValidAddress checks the bech32 shape of a g1 address.
func isValidAddress(s string) bool {
	if len(s) != 40 || !strings.HasPrefix(s, "g1") {
		return false
	}
	const charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
	for i := 2; i < len(s); i++ {
		if !strings.ContainsRune(charset, rune(s[i])) {
			return false
		}
	}
	return true
}

// parseDtcs splits "P0401, p0300" into unique, validated upper-case codes.
func parseDtcs(s string) []string {
	out := []string{}
	fields := strings.FieldsFunc(s, func(r rune) bool {
		return r == ',' || r == ' ' || r == ';' || r == '\n' || r == '\t'
	})
	for _, f := range fields {
		code := strings.ToUpper(strings.TrimSpace(f))
		if !validDtc(code) {
			panic("fixtrace: invalid trouble code: " + f)
		}
		dup := false
		for _, c := range out {
			if c == code {
				dup = true
				break
			}
		}
		if !dup {
			out = append(out, code)
		}
	}
	if len(out) > maxDtcs {
		panic("fixtrace: at most 16 trouble codes")
	}
	return out
}

func validDtc(c string) bool {
	if len(c) != 5 {
		return false
	}
	if !strings.ContainsRune("PBCU", rune(c[0])) || c[1] < '0' || c[1] > '3' {
		return false
	}
	for i := 2; i < 5; i++ {
		if !strings.ContainsRune("0123456789ABCDEF", rune(c[i])) {
			return false
		}
	}
	return true
}

func removeID(ids []string, id string) []string {
	out := []string{}
	for _, x := range ids {
		if x != id {
			out = append(out, x)
		}
	}
	return out
}
