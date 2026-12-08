package fixtrace

import (
	"strings"
	"time"
)

// Render serves human-readable pages on gnoweb:
//
//	/r/<namespace>/fixtrace              realm overview + latest passports
//	/r/<namespace>/fixtrace:FX-000001    a single equipment passport
//
// Links are relative ("./fixtrace:ID"), so the package must be deployed at a
// path ending in "/fixtrace".
func Render(path string) string {
	path = strings.TrimSpace(path)
	if path == "" {
		return renderHome()
	}
	return renderPassport(path)
}

func renderHome() string {
	var b strings.Builder
	b.WriteString("# FIXTRACE\n\n")
	b.WriteString("*Every machine has a story. Make it verifiable.*\n\n")
	b.WriteString("Tamper-proof digital passports for vehicles and equipment: technician-signed, owner-approved maintenance records, on-chain ownership transfer and fraud flags.\n\n")
	b.WriteString("**" + itoa(equipmentSeq) + "** passports · **" + itoa(recordSeq) + "** records\n\n")
	if len(equipmentOrder) == 0 {
		b.WriteString("_No equipment registered yet._\n")
		return b.String()
	}
	b.WriteString("## Latest passports\n\n")
	b.WriteString("| ID | Equipment | Usage | Records |\n|---|---|---|---|\n")
	start := 0
	if len(equipmentOrder) > 20 {
		start = len(equipmentOrder) - 20
	}
	for i := len(equipmentOrder) - 1; i >= start; i-- {
		eq := equipment[equipmentOrder[i]]
		b.WriteString("| [" + eq.ID + "](./fixtrace:" + eq.ID + ") | " + md(itoa(eq.Year)+" "+eq.Make+" "+eq.Model) +
			" | " + usage(eq) + " | " + itoa(len(eq.RecordIDs)) + " |\n")
	}
	return b.String()
}

func renderPassport(id string) string {
	eq, ok := equipment[id]
	if !ok {
		return "# Not found\n\nNo equipment passport with ID `" + md(id) + "`.\n\n[Back](./fixtrace)"
	}
	var b strings.Builder
	b.WriteString("# " + md(eq.Make+" "+eq.Model+" "+itoa(eq.Year)) + "\n\n")
	b.WriteString("**Passport** `" + eq.ID + "` · " + md(eq.Type) + " · " + md(eq.Specs) + "\n\n")
	b.WriteString("| | |\n|---|---|\n")
	b.WriteString("| Serial / VIN | `" + md(eq.Serial) + "` |\n")
	b.WriteString("| Current owner | `" + eq.Owner.String() + "` |\n")
	b.WriteString("| Verified usage | " + usage(eq) + " |\n")
	b.WriteString("| Registered | " + date(eq.RegisteredAt) + " |\n")
	b.WriteString("| Owners | " + itoa(len(eq.OwnerHistory)) + " |\n\n")

	flagged := 0
	for _, rid := range eq.RecordIDs {
		if len(records[rid].Flags) > 0 && records[rid].Status != "rejected" {
			flagged++
		}
	}
	if flagged > 0 {
		b.WriteString("> **Warning:** " + itoa(flagged) + " record(s) carry fraud flags (odometer rollback or unauthorized technician).\n\n")
	}

	b.WriteString("## History\n\n")
	for i := len(eq.RecordIDs) - 1; i >= 0; i-- {
		r := records[eq.RecordIDs[i]]
		status := "✅ approved"
		if r.Status == "pending" {
			status = "⏳ pending owner approval"
		} else if r.Status == "rejected" {
			status = "❌ rejected"
		}
		b.WriteString("### " + md(r.Title) + "\n\n")
		b.WriteString("`" + r.ID + "` · " + r.Kind + " · " + date(r.CreatedAt) + " · " + status + "\n\n")
		if r.Description != "" {
			b.WriteString(md(r.Description) + "\n\n")
		}
		line := "Reading: " + itoa(r.Odometer) + " " + eq.UsageUnit + " · by `" + r.Author.String() + "` (" + r.AuthorRole + ")"
		if len(r.DTCs) > 0 {
			line += " · DTCs: " + strings.Join(r.DTCs, ", ")
		}
		b.WriteString(line + "\n\n")
		if len(r.Flags) > 0 {
			b.WriteString("⚠️ Flags: " + strings.Join(r.Flags, ", ") + "\n\n")
		}
		if r.Note != "" {
			b.WriteString("Note: " + md(r.Note) + "\n\n")
		}
	}
	b.WriteString("[← All passports](./fixtrace)\n")
	return b.String()
}

func usage(eq *Equipment) string {
	if eq.UsageUnit == "hours" {
		return itoa(eq.Odometer) + " h"
	}
	return itoa(eq.Odometer) + " km"
}

func date(ms int64) string {
	return time.Unix(ms/1000, 0).UTC().Format("02 Jan 2006")
}

// md neutralizes characters that would break Markdown tables or inject links.
func md(s string) string {
	r := strings.NewReplacer("|", "\\|", "[", "\\[", "]", "\\]", "<", "&lt;", ">", "&gt;", "\n", " ")
	return r.Replace(s)
}
