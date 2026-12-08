package fxproof

import "testing"

func expect(t *testing.T, name string, got, want bool) {
	t.Helper()
	if got != want {
		t.Errorf("%s: got %v, want %v", name, got, want)
	}
}

func TestIDs(t *testing.T) {
	expect(t, "asset ok", IsAssetID("FX-0123456789"), true)
	expect(t, "asset crockford", IsAssetID("FX-ABCDEFGHJK"), true)
	expect(t, "asset has I", IsAssetID("FX-ABCDEFGHIK"), false)
	expect(t, "asset has O", IsAssetID("FX-ABCDEFGHOK"), false)
	expect(t, "asset lowercase", IsAssetID("FX-abcdefghjk"), false)
	expect(t, "asset short", IsAssetID("FX-012345678"), false)
	expect(t, "asset long", IsAssetID("FX-01234567890"), false)
	expect(t, "asset prefix", IsAssetID("EV-0123456789"), false)
	expect(t, "event ok", IsEventID("EV-0123456789AB"), true)
	expect(t, "event short", IsEventID("EV-0123456789A"), false)
	expect(t, "event U", IsEventID("EV-0123456789AU"), false)
}

func TestDigest(t *testing.T) {
	ok := "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
	expect(t, "digest ok", IsDigest(ok), true)
	expect(t, "digest upper", IsDigest("E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855"), false)
	expect(t, "digest short", IsDigest(ok[:63]), false)
	expect(t, "digest non-hex", IsDigest(ok[:63]+"g"), false)
}

func TestCodes(t *testing.T) {
	expect(t, "P0420", IsDiagnosticCode("P0420"), true)
	expect(t, "U0100", IsDiagnosticCode("U0100"), true)
	expect(t, "P1ABC", IsDiagnosticCode("P1ABC"), true)
	expect(t, "P4000", IsDiagnosticCode("P4000"), false)
	expect(t, "X0420", IsDiagnosticCode("X0420"), false)
	expect(t, "p0420", IsDiagnosticCode("p0420"), false)
	expect(t, "SPN110-FMI0", IsDiagnosticCode("SPN110-FMI0"), true)
	expect(t, "SPN190-FMI31", IsDiagnosticCode("SPN190-FMI31"), true)
	expect(t, "SPN190-FMI32", IsDiagnosticCode("SPN190-FMI32"), false)
	expect(t, "SPN190-FMI05", IsDiagnosticCode("SPN190-FMI05"), false)
	expect(t, "SPN1234567-FMI1", IsDiagnosticCode("SPN1234567-FMI1"), false)
	expect(t, "SPN-FMI1", IsDiagnosticCode("SPN-FMI1"), false)

	codes, err := ParseCodes(" p0420, P0420 ,spn110-fmi0,", 20)
	if err != "" || len(codes) != 2 || codes[0] != "P0420" || codes[1] != "SPN110-FMI0" {
		t.Errorf("ParseCodes normalise/dedupe failed: %v %q", codes, err)
	}
	if _, err := ParseCodes("P0420,BADCODE", 20); err == "" {
		t.Errorf("ParseCodes should reject invalid code")
	}
	if c, err := ParseCodes("", 20); err != "" || len(c) != 0 {
		t.Errorf("empty list should be valid")
	}
	if _, err := ParseCodes("P0001,P0002,P0003", 2); err == "" {
		t.Errorf("ParseCodes should enforce the maximum")
	}
}

func TestCleanText(t *testing.T) {
	if s, err := CleanText("  Toyota  ", 40, true); err != "" || s != "Toyota" {
		t.Errorf("trim failed: %q %q", s, err)
	}
	if _, err := CleanText("   ", 40, true); err == "" {
		t.Errorf("required text should reject blank")
	}
	if s, err := CleanText("", 40, false); err != "" || s != "" {
		t.Errorf("optional blank should pass")
	}
	if _, err := CleanText("bad\nline", 40, true); err == "" {
		t.Errorf("control characters should be rejected")
	}
	if _, err := CleanText("abcdef", 5, true); err == "" {
		t.Errorf("length limit should apply")
	}
	if s, err := CleanText("ÄÖÜäö", 5, true); err != "" || s != "ÄÖÜäö" {
		t.Errorf("limit must count runes, not bytes: %q", err)
	}
	if _, err := CleanText(string([]byte{0xff, 0xfe}), 5, true); err == "" {
		t.Errorf("invalid UTF-8 should be rejected")
	}
}

func TestJSONString(t *testing.T) {
	cases := [][2]string{
		{"plain", `"plain"`},
		{`quote " and \ slash`, `"quote \" and \\ slash"`},
		{"line\nbreak\ttab", `"line\nbreak\ttab"`},
		{"\x01", `"\u0001"`},
		{"é", `"é"`},
		{"</script>", `"</script>"`},
	}
	for _, c := range cases {
		if got := JSONString(c[0]); got != c[1] {
			t.Errorf("JSONString(%q) = %s, want %s", c[0], got, c[1])
		}
	}
	if got := JSONStrings([]string{"a", "b"}); got != `["a","b"]` {
		t.Errorf("JSONStrings = %s", got)
	}
	if got := JSONStrings(nil); got != `[]` {
		t.Errorf("JSONStrings(nil) = %s", got)
	}
}

func TestEscapeMarkdown(t *testing.T) {
	got := EscapeMarkdown(`<img src=x onerror=alert(1)> [click](https://evil)`)
	want := `&lt;img src=x onerror=alert\(1\)&gt; \[click\]\(https\://evil\)`
	if got != want {
		t.Errorf("EscapeMarkdown = %s\nwant %s", got, want)
	}
	if EscapeMarkdown("a\nb") != "a b" {
		t.Errorf("newlines should be flattened")
	}
}

func TestPadInt(t *testing.T) {
	if PadInt(7, 6) != "000007" || PadInt(123456, 3) != "123456" || PadInt(0, 2) != "00" {
		t.Errorf("PadInt failed")
	}
}
