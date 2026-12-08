package fixtrace

import (
	"strconv"
	"strings"
)

// Hand-rolled JSON encoding keeps the realm dependency-free. Field names
// match packages/shared/src/types.ts.

func equipmentJSON(eq *Equipment) string {
	hist := []string{}
	for _, h := range eq.OwnerHistory {
		hist = append(hist, `{"owner":`+jstr(h.Owner.String())+`,"since":`+i64(h.Since)+`}`)
	}
	return `{"id":` + jstr(eq.ID) +
		`,"type":` + jstr(eq.Type) +
		`,"make":` + jstr(eq.Make) +
		`,"model":` + jstr(eq.Model) +
		`,"year":` + itoa(eq.Year) +
		`,"serial":` + jstr(eq.Serial) +
		`,"specs":` + jstr(eq.Specs) +
		`,"usageUnit":` + jstr(eq.UsageUnit) +
		`,"owner":` + jstr(eq.Owner.String()) +
		`,"registeredAt":` + i64(eq.RegisteredAt) +
		`,"odometer":` + itoa(eq.Odometer) +
		`,"ownerHistory":[` + strings.Join(hist, ",") + `]` +
		`,"recordCount":` + itoa(len(eq.RecordIDs)) +
		`}`
}

func recordJSON(r *Record) string {
	return `{"id":` + jstr(r.ID) +
		`,"equipmentId":` + jstr(r.EquipmentID) +
		`,"kind":` + jstr(r.Kind) +
		`,"title":` + jstr(r.Title) +
		`,"description":` + jstr(r.Description) +
		`,"odometer":` + itoa(r.Odometer) +
		`,"dtcs":` + jarr(r.DTCs) +
		`,"author":` + jstr(r.Author.String()) +
		`,"authorRole":` + jstr(r.AuthorRole) +
		`,"technicianAuthorized":` + jbool(r.TechnicianAuthorized) +
		`,"status":` + jstr(r.Status) +
		`,"approvedBy":` + jstr(r.ApprovedBy.String()) +
		`,"createdAt":` + i64(r.CreatedAt) +
		`,"approvedAt":` + i64(r.ApprovedAt) +
		`,"flags":` + jarr(r.Flags) +
		`,"note":` + jstr(r.Note) +
		`}`
}

func technicianJSON(t *Technician) string {
	return `{"address":` + jstr(t.Address.String()) +
		`,"name":` + jstr(t.Name) +
		`,"owner":` + jstr(t.Owner.String()) +
		`,"authorizedAt":` + i64(t.AuthorizedAt) +
		`,"active":` + jbool(t.Active) +
		`}`
}

func jstr(s string) string {
	const hex = "0123456789abcdef"
	var b strings.Builder
	b.WriteByte('"')
	for _, r := range s {
		switch {
		case r == '"':
			b.WriteString(`\"`)
		case r == '\\':
			b.WriteString(`\\`)
		case r == '\n':
			b.WriteString(`\n`)
		case r == '\r':
			b.WriteString(`\r`)
		case r == '\t':
			b.WriteString(`\t`)
		case r < 0x20:
			b.WriteString(`\u00`)
			b.WriteByte(hex[r>>4])
			b.WriteByte(hex[r&0xf])
		default:
			b.WriteRune(r)
		}
	}
	b.WriteByte('"')
	return b.String()
}

func jarr(items []string) string {
	parts := []string{}
	for _, it := range items {
		parts = append(parts, jstr(it))
	}
	return "[" + strings.Join(parts, ",") + "]"
}

func jbool(v bool) string {
	if v {
		return "true"
	}
	return "false"
}

func itoa(n int) string {
	return strconv.Itoa(n)
}

func i64(n int64) string {
	return strconv.FormatInt(n, 10)
}

func pad(n, width int) string {
	s := strconv.Itoa(n)
	for len(s) < width {
		s = "0" + s
	}
	return s
}
