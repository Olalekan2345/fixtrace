"""Stdlib unittest checks for the FIXTRACE gateway.

Run: python -m unittest discover -s gateway -v
"""
import datetime as dt
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import fixtrace_gateway as gw  # noqa: E402

VECTORS = os.path.join(HERE, "..", "packages", "shared", "fixtures", "hash-vectors.json")
T = dt.datetime(2026, 12, 8, 10, 0, 0, tzinfo=dt.timezone.utc)


class CanonicalVectors(unittest.TestCase):
    """Same vectors the TypeScript tests use, so both languages agree."""

    def test_vectors(self):
        with open(VECTORS, encoding="utf-8") as f:
            data = json.load(f)
        self.assertEqual(data["version"], gw.CANONICAL_VERSION)
        for v in data["vectors"]:
            with self.subTest(v["name"]):
                c = gw.canonicalize(v["input"])
                self.assertEqual(c, v["canonical"])
                self.assertEqual(gw.sha256_hex(c.encode("utf-8")), v["sha256"])
        for c in data["identifierCommitments"]:
            norm = c["identifier"].upper().replace(" ", "").replace("-", "")
            self.assertEqual(norm, c["normalized"])
            got = hashlib.sha256(f"fixtrace.idc/v1|{norm}|{c['salt']}".encode()).hexdigest()
            self.assertEqual(got, c["commitment"])

    def test_rejects_non_portable_values(self):
        for bad in ({"a": float("nan")}, {"a": 1e-7}, {"a": 2**60}, {"ключ": 1}, {"a": object()}):
            with self.assertRaises(gw.CanonicalizationError):
                gw.canonicalize(bad)
        self.assertEqual(gw.canonicalize({"a": 13.0}), '{"a":13}')


class Simulator(unittest.TestCase):
    def test_deterministic_and_valid(self):
        a = gw.simulate("vehicle", "FX-7K3M9Q2W8P", 84210, 7, T)
        b = gw.simulate("vehicle", "FX-7K3M9Q2W8P", 84210, 7, T)
        self.assertEqual(gw.to_json_bytes(a), gw.to_json_bytes(b))
        self.assertTrue(a["simulated"])
        self.assertEqual(gw.validate_report(a), [])
        self.assertEqual(a["source"]["protocol"], "OBD-II")
        self.assertEqual(a["generatedAt"], "2026-12-08T10:00:00Z")

    def test_generator_profile_uses_j1939_hours(self):
        g = gw.simulate("generator", "FX-0000000001", 1200, 3, T)
        self.assertEqual(g["meter"]["unit"], "hours")
        for c in g["codes"]:
            self.assertRegex(c["code"], gw.J1939_CODE_RE)

    def test_seed_changes_output(self):
        outs = {gw.to_json_bytes(gw.simulate("vehicle", "FX-0000000001", 1, s, T)) for s in range(6)}
        self.assertGreater(len(outs), 1)

    def test_csv_round_trip(self):
        rep = gw.simulate("generator", "FX-0000000001", 1200, 3, T)
        parsed, fmt = gw.load_report(gw.to_csv_bytes(rep))
        self.assertEqual(fmt, "csv")
        self.assertEqual([c["code"] for c in parsed["codes"]], [c["code"] for c in rep["codes"]])
        self.assertEqual(len(parsed["readings"]), len(rep["readings"]))
        self.assertEqual(parsed["readings"][0], rep["readings"][0])


class Validation(unittest.TestCase):
    def setUp(self):
        self.rep = gw.simulate("vehicle", "FX-0000000001", 100, 1, T)

    def bad(self, **changes):
        r = json.loads(json.dumps(self.rep))
        r.update(changes)
        return gw.validate_report(r)

    def test_rejects_bad_reports(self):
        self.assertTrue(self.bad(schema="other"))
        self.assertTrue(self.bad(simulated="yes"))
        self.assertTrue(self.bad(generatedAt="08/12/2026"))
        self.assertTrue(self.bad(extra=1))
        self.assertTrue(self.bad(codes=[{"code": "P9ZZZ", "status": "stored"}]))
        self.assertTrue(self.bad(meter={"value": -1, "unit": "km"}))
        self.assertTrue(self.bad(readings=[{"t": "2026-12-08T10:00:00Z", "rpm": 99999}]))

    def test_load_report_limits(self):
        with self.assertRaises(gw.ReportError):
            gw.load_report(b"")
        with self.assertRaises(gw.ReportError):
            gw.load_report(b"\xff\xfe")
        with self.assertRaises(gw.ReportError):
            gw.load_report(b" " * (gw.MAX_IMPORT_BYTES + 1))
        with self.assertRaises(gw.ReportError):
            gw.load_report(b"{not json")

    def test_warnings(self):
        r = json.loads(json.dumps(self.rep))
        r["generatedAt"] = "2030-01-01T00:00:00Z"
        r["codes"] = [{"code": "SPN110-FMI0", "status": "active"}]
        w = gw.report_warnings(r, now=T)
        self.assertTrue(any("future" in x for x in w))
        self.assertTrue(any("protocol" in x for x in w))
        self.assertTrue(any("SIMULATED" in x for x in w))


class Elm327(unittest.TestCase):
    def test_decode(self):
        self.assertEqual(gw.decode_obd_dtc(0x01, 0x33), "P0133")
        self.assertEqual(gw.decode_obd_dtc(0x04, 0x20), "P0420")
        self.assertEqual(gw.decode_obd_dtc(0xC1, 0x00), "U0100")
        self.assertEqual(gw.decode_obd_dtc(0x41, 0x23), "C0123")
        self.assertIsNone(gw.decode_obd_dtc(0, 0))

    def test_can_single_frame_multiple_ecus(self):
        cap = "03\nSEARCHING...\n43 02 01 33 04 20\n43 01 C1 00\n\n>"
        self.assertEqual(gw.parse_elm327_mode03(cap), ["P0133", "P0420", "U0100"])

    def test_can_multi_frame(self):
        cap = "00A\n0: 43 04 01 71 01 72\n1: 03 00 04 20 00 00 00\n>"
        self.assertEqual(gw.parse_elm327_mode03(cap), ["P0171", "P0172", "P0300", "P0420"])

    def test_legacy_and_no_data(self):
        self.assertEqual(gw.parse_elm327_mode03("43 01 33 00 00 00 00", "legacy"), ["P0133"])
        self.assertEqual(gw.parse_elm327_mode03("03\nNO DATA\n>"), [])
        self.assertEqual(gw.parse_elm327_mode03("43 00"), [])


class Cli(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run([sys.executable, "-I", os.path.join(HERE, "fixtrace_gateway.py"), *args],
                              capture_output=True, text=True)

    def test_simulate_validate_hash(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "r.json")
            p = self.run_cli("simulate", "--profile", "vehicle", "--asset-id", "FX-7K3M9Q2W8P", "--meter", "84210",
                             "--seed", "2", "--generated-at", "2026-12-08T10:00:00Z", "--out", out)
            self.assertEqual(p.returncode, 0, p.stderr)
            v = self.run_cli("validate", out)
            self.assertEqual(v.returncode, 0, v.stdout)
            res = json.loads(v.stdout)
            self.assertTrue(res["valid"])
            self.assertTrue(res["simulated"])
            h = self.run_cli("hash", out)
            self.assertEqual(h.stdout.strip(), res["sha256"])
            with open(out, "rb") as f:
                self.assertEqual(hashlib.sha256(f.read()).hexdigest(), res["sha256"])

    def test_validate_reports_errors(self):
        with tempfile.TemporaryDirectory() as d:
            bad = os.path.join(d, "bad.json")
            with open(bad, "w", encoding="utf-8") as f:
                f.write('{"schema":"nope"}')
            v = self.run_cli("validate", bad)
            self.assertEqual(v.returncode, 1)
            self.assertFalse(json.loads(v.stdout)["valid"])


if __name__ == "__main__":
    unittest.main()
