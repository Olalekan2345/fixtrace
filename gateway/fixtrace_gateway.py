#!/usr/bin/env python3
"""FIXTRACE gateway: diagnostic report simulator, importer and validator.

Python 3.9+ standard library only. No hardware, no network, no CAN frames.

Commands
  simulate   Write a deterministic SIMULATED report (JSON or CSV).
  validate   Check a report file against fixtrace.diagnostic-report/v1 and
             print its SHA-256 evidence digest.
  hash       SHA-256 of a file's exact bytes (what the app records on-chain).
  canonical  Print fixtrace.cjson/v1 canonical JSON of a JSON file + digest.
  elm327     Convert a saved ELM327 "03" (stored DTC) response log into a
             report. Reads a text capture; never talks to an adapter.

Every simulated report carries "simulated": true. The web app labels such
records "Simulated data" everywhere they appear.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import io
import json
import math
import random
import re
import sys
from typing import Any, Dict, List, Optional, Tuple

REPORT_SCHEMA = "fixtrace.diagnostic-report/v1"
CANONICAL_VERSION = "fixtrace.cjson/v1"
TOOL = "fixtrace-gateway"
VERSION = "1.0.0"
MAX_IMPORT_BYTES = 256 * 1024
MAX_CODES = 20
MAX_READINGS = 2000
MAX_METER = 1_000_000_000

OBD_CODE_RE = re.compile(r"^[PCBU][0-3][0-9A-F]{3}$")
J1939_CODE_RE = re.compile(r"^SPN[0-9]{1,6}-FMI([0-9]|[12][0-9]|3[01])$")
ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$")
CODE_STATUSES = {"stored", "pending", "permanent", "active", "previously_active"}

CSV_COLUMNS = [
    "schema", "simulated", "asset_id", "generated_at", "tool", "tool_version", "protocol",
    "meter", "meter_unit", "t", "rpm", "coolant_c", "battery_v", "speed_kph", "load_pct",
    "oil_pressure_kpa", "codes",
]
READING_RANGES = {
    "rpm": (0, 10000), "coolantC": (-40, 150), "batteryV": (0, 40),
    "speedKph": (0, 300), "loadPct": (0, 100), "oilPressureKpa": (0, 1500),
}
CSV_TO_READING = {
    "rpm": "rpm", "coolant_c": "coolantC", "battery_v": "batteryV",
    "speed_kph": "speedKph", "load_pct": "loadPct", "oil_pressure_kpa": "oilPressureKpa",
}


class ReportError(Exception):
    def __init__(self, message: str, issues: Optional[List[str]] = None):
        super().__init__(message)
        self.issues = issues or []


# --------------------------------------------------------------- canonical JSON

class CanonicalizationError(ValueError):
    pass


def canonicalize(value: Any) -> str:
    """fixtrace.cjson/v1, identical to packages/shared/src/canonical.ts."""
    return _canon(value, "$")


def _canon(v: Any, path: str) -> str:
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, int):
        if abs(v) > 2**53 - 1:
            raise CanonicalizationError(f"{path}: integer outside +/-(2^53-1)")
        return str(v)
    if isinstance(v, float):
        if not math.isfinite(v):
            raise CanonicalizationError(f"{path}: non-finite number")
        if v.is_integer():
            return _canon(int(v), path)
        if not (1e-4 <= abs(v) < 1e16):
            raise CanonicalizationError(f"{path}: non-integer magnitude outside [1e-4, 1e16)")
        return repr(v)
    if isinstance(v, (list, tuple)):
        return "[" + ",".join(_canon(x, f"{path}[{i}]") for i, x in enumerate(v)) + "]"
    if isinstance(v, dict):
        parts = []
        for k in sorted(v.keys()):
            if not isinstance(k, str) or not re.fullmatch(r"[\x20-\x7e]*", k):
                raise CanonicalizationError(f"{path}: key {k!r} is not printable ASCII")
            parts.append(json.dumps(k) + ":" + _canon(v[k], f"{path}.{k}"))
        return "{" + ",".join(parts) + "}"
    raise CanonicalizationError(f"{path}: unsupported type {type(v).__name__}")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# --------------------------------------------------------------- validation

def _iso_ok(s: Any) -> bool:
    if not isinstance(s, str) or not ISO_RE.match(s):
        return False
    try:
        _parse_iso(s)
        return True
    except ValueError:
        return False


def _parse_iso(s: str) -> _dt.datetime:
    return _dt.datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=_dt.timezone.utc)


def _is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def validate_report(obj: Any) -> List[str]:
    """Returns a list of problems; empty means valid. Mirrors the strict zod schema."""
    issues: List[str] = []

    def strict(o: Any, allowed: set, where: str) -> bool:
        if not isinstance(o, dict):
            issues.append(f"{where}: must be an object")
            return False
        for k in o:
            if k not in allowed:
                issues.append(f"{where}: unexpected key {k!r}")
        return True

    top = {"schema", "simulated", "assetId", "generatedAt", "source", "meter", "codes", "readings"}
    if not strict(obj, top, "(root)"):
        return issues
    for k in top:
        if k not in obj:
            issues.append(f"{k}: required")
    if obj.get("schema") != REPORT_SCHEMA:
        issues.append(f"schema: must be {REPORT_SCHEMA}")
    if not isinstance(obj.get("simulated"), bool):
        issues.append("simulated: must be true or false")
    aid = obj.get("assetId")
    if not isinstance(aid, str) or not (3 <= len(aid) <= 32):
        issues.append("assetId: 3-32 characters")
    if not _iso_ok(obj.get("generatedAt")):
        issues.append("generatedAt: UTC ISO-8601 like 2026-12-08T10:15:00Z")
    src = obj.get("source")
    if strict(src, {"tool", "version", "protocol"}, "source"):
        if not isinstance(src.get("tool"), str) or not (1 <= len(src["tool"]) <= 64):
            issues.append("source.tool: 1-64 characters")
        if not isinstance(src.get("version"), str) or not (1 <= len(src["version"]) <= 32):
            issues.append("source.version: 1-32 characters")
        if src.get("protocol") not in ("OBD-II", "J1939"):
            issues.append("source.protocol: OBD-II or J1939")
    meter = obj.get("meter")
    if strict(meter, {"value", "unit"}, "meter"):
        v = meter.get("value")
        if not isinstance(v, int) or isinstance(v, bool) or not (0 <= v <= MAX_METER):
            issues.append("meter.value: whole number 0-1000000000")
        if meter.get("unit") not in ("km", "hours"):
            issues.append("meter.unit: km or hours")
    codes = obj.get("codes")
    if not isinstance(codes, list) or len(codes) > MAX_CODES:
        issues.append(f"codes: list of at most {MAX_CODES}")
    else:
        for i, c in enumerate(codes):
            if strict(c, {"code", "status"}, f"codes.{i}"):
                code = c.get("code")
                if not isinstance(code, str) or not (OBD_CODE_RE.match(code) or J1939_CODE_RE.match(code)):
                    issues.append(f"codes.{i}.code: invalid code")
                if c.get("status") not in CODE_STATUSES:
                    issues.append(f"codes.{i}.status: invalid status")
    readings = obj.get("readings")
    if not isinstance(readings, list) or len(readings) > MAX_READINGS:
        issues.append(f"readings: list of at most {MAX_READINGS}")
    else:
        for i, r in enumerate(readings):
            if strict(r, {"t", *READING_RANGES}, f"readings.{i}"):
                if not _iso_ok(r.get("t")):
                    issues.append(f"readings.{i}.t: UTC ISO-8601 timestamp")
                for k, (lo, hi) in READING_RANGES.items():
                    if k in r and (not _is_num(r[k]) or not (lo <= r[k] <= hi)):
                        issues.append(f"readings.{i}.{k}: number {lo}-{hi}")
    return issues[:12]


def report_warnings(obj: Dict[str, Any], now: Optional[_dt.datetime] = None) -> List[str]:
    now = now or _dt.datetime.now(_dt.timezone.utc)
    limit = now + _dt.timedelta(hours=1)
    warnings = []
    if _parse_iso(obj["generatedAt"]) > limit:
        warnings.append("The report's generatedAt is in the future.")
    times = [_parse_iso(r["t"]) for r in obj["readings"]]
    if any(t > limit for t in times):
        warnings.append("Some readings have timestamps in the future.")
    if any(b < a for a, b in zip(times, times[1:])):
        warnings.append("Readings are not in chronological order.")
    if obj["simulated"]:
        warnings.append("This report is SIMULATED. It will be recorded and displayed as simulated data.")
    protocols = {"OBD-II" if OBD_CODE_RE.match(c["code"]) else "J1939" for c in obj["codes"]}
    if protocols and obj["source"]["protocol"] not in protocols:
        warnings.append(f"Codes do not match the declared protocol {obj['source']['protocol']}.")
    return warnings


def parse_csv(text: str) -> Dict[str, Any]:
    lines = [l for l in text.replace("\r\n", "\n").split("\n") if l.strip()]
    if len(lines) < 2:
        raise ReportError("CSV must have a header row and at least one data row")
    header = [h.strip() for h in lines[0].split(",")]
    if header != CSV_COLUMNS:
        raise ReportError("Unexpected CSV header", ["Expected: " + ",".join(CSV_COLUMNS)])
    rows = []
    for n, line in enumerate(lines[1:], start=2):
        if '"' in line:
            raise ReportError(f"Row {n}: quoted fields are not supported")
        cells = line.split(",")
        if len(cells) != len(CSV_COLUMNS):
            raise ReportError(f"Row {n}: expected {len(CSV_COLUMNS)} columns, got {len(cells)}")
        rows.append(dict(zip(CSV_COLUMNS, (c.strip() for c in cells))))
    first = rows[0]
    for n, r in enumerate(rows, start=2):
        for k in CSV_COLUMNS[:9]:
            if r[k] != first[k]:
                raise ReportError(f"Row {n}: column {k} must be identical on every row")

    def num(v: str, label: str, row: int):
        if v == "":
            return None
        if not re.fullmatch(r"-?\d+(\.\d+)?", v):
            raise ReportError(f"Row {row}: {label} is not a number")
        f = float(v)
        return int(f) if f.is_integer() and "." not in v else f

    codes: List[str] = []
    for r in rows:
        for c in re.split(r"[;\s]+", r["codes"]):
            c = c.upper()
            if c and c not in codes:
                codes.append(c)
    readings = []
    for n, r in enumerate(rows, start=2):
        reading: Dict[str, Any] = {"t": r["t"]}
        for col, key in CSV_TO_READING.items():
            v = num(r[col], col, n)
            if v is not None:
                reading[key] = v
        readings.append(reading)
    sim = {"true": True, "false": False}.get(first["simulated"], first["simulated"])
    return {
        "schema": first["schema"], "simulated": sim, "assetId": first["asset_id"],
        "generatedAt": first["generated_at"],
        "source": {"tool": first["tool"], "version": first["tool_version"], "protocol": first["protocol"]},
        "meter": {"value": num(first["meter"], "meter", 2), "unit": first["meter_unit"]},
        "codes": [{"code": c, "status": "stored"} for c in codes],
        "readings": readings,
    }


def load_report(data: bytes) -> Tuple[Dict[str, Any], str]:
    if not data:
        raise ReportError("The file is empty")
    if len(data) > MAX_IMPORT_BYTES:
        raise ReportError(f"File is too large ({len(data)} bytes). Maximum is {MAX_IMPORT_BYTES} bytes.")
    try:
        text = data.decode("utf-8", errors="strict")
    except UnicodeDecodeError:
        raise ReportError("The file is not valid UTF-8 text")
    if text.startswith("﻿"):
        raise ReportError("Remove the UTF-8 byte-order mark")
    if text.lstrip().startswith("{"):
        try:
            obj = json.loads(text)
        except json.JSONDecodeError as e:
            raise ReportError("The file is not valid JSON", [str(e)])
        fmt = "json"
    else:
        obj = parse_csv(text)
        fmt = "csv"
    issues = validate_report(obj)
    if issues:
        raise ReportError(f"The report does not match {REPORT_SCHEMA}", issues)
    return obj, fmt


# --------------------------------------------------------------- simulator

PROFILES = {
    # Codes are drawn only from the rule library in packages/shared/src/diagnostics/dtc.ts.
    "vehicle": {"protocol": "OBD-II", "unit": "km", "codes": ["P0420", "P0171", "P0128", "P0442"]},
    "generator": {"protocol": "J1939", "unit": "hours", "codes": ["SPN110-FMI0", "SPN100-FMI1", "SPN168-FMI4"]},
}


def iso(t: _dt.datetime) -> str:
    return t.astimezone(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def simulate(profile: str, asset_id: str, meter: int, seed: int, generated_at: _dt.datetime,
             samples: int = 12, interval_s: int = 5) -> Dict[str, Any]:
    """Deterministic for a given (profile, asset_id, meter, seed, generated_at)."""
    if profile not in PROFILES:
        raise ValueError("profile must be vehicle or generator")
    p = PROFILES[profile]
    rng = random.Random(f"{profile}|{asset_id}|{meter}|{seed}")
    n_codes = rng.choice([0, 1, 1, 2])
    codes = sorted(rng.sample(p["codes"], n_codes))
    start = generated_at - _dt.timedelta(seconds=interval_s * (samples - 1))
    readings = []
    for i in range(samples):
        t = start + _dt.timedelta(seconds=interval_s * i)
        if profile == "vehicle":
            r = {
                "t": iso(t),
                "rpm": rng.randint(760, 820) if i < samples // 2 else rng.randint(1800, 2600),
                "coolantC": min(95, 70 + i * 2 + rng.randint(0, 2)),
                "batteryV": round(13.6 + rng.random() * 0.6, 2),
                "speedKph": 0 if i < samples // 2 else rng.randint(30, 70),
                "loadPct": rng.randint(15, 45),
            }
        else:
            r = {
                "t": iso(t),
                "rpm": 1500 + rng.randint(-6, 6),
                "coolantC": 82 + rng.randint(0, 6) + (14 if "SPN110-FMI0" in codes and i > samples // 2 else 0),
                "batteryV": round(26.8 + rng.random() * 1.2, 2),
                "loadPct": rng.randint(35, 80),
                "oilPressureKpa": 320 + rng.randint(-25, 25) - (150 if "SPN100-FMI1" in codes and i > samples // 2 else 0),
            }
        readings.append(r)
    report = {
        "schema": REPORT_SCHEMA,
        "simulated": True,
        "assetId": asset_id,
        "generatedAt": iso(generated_at),
        "source": {"tool": TOOL + "-sim", "version": VERSION, "protocol": p["protocol"]},
        "meter": {"value": meter, "unit": p["unit"]},
        "codes": [{"code": c, "status": "stored"} for c in codes],
        "readings": readings,
    }
    assert not validate_report(report), validate_report(report)
    return report


def to_json_bytes(report: Dict[str, Any]) -> bytes:
    return (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def to_csv_bytes(report: Dict[str, Any]) -> bytes:
    out = io.StringIO()
    out.write(",".join(CSV_COLUMNS) + "\n")
    codes = ";".join(c["code"] for c in report["codes"])
    src = report["source"]
    for r in report["readings"]:
        cells = [
            report["schema"], "true" if report["simulated"] else "false", report["assetId"],
            report["generatedAt"], src["tool"], src["version"], src["protocol"],
            str(report["meter"]["value"]), report["meter"]["unit"], r["t"],
        ]
        for col, key in CSV_TO_READING.items():
            cells.append("" if key not in r else _fmt_num(r[key]))
        cells.append(codes)
        for c in cells:
            if "," in c or "\n" in c or '"' in c:
                raise ValueError("CSV cells cannot contain commas, quotes or newlines")
        out.write(",".join(cells) + "\n")
    return out.getvalue().encode("utf-8")


def _fmt_num(v: Any) -> str:
    return str(v) if isinstance(v, int) else repr(float(v))


# --------------------------------------------------------------- ELM327 capture import

def decode_obd_dtc(b1: int, b2: int) -> Optional[str]:
    """SAE J1979 two-byte DTC encoding. 0x0000 means 'no code'."""
    if b1 == 0 and b2 == 0:
        return None
    letter = "PCBU"[(b1 >> 6) & 0x3]
    return f"{letter}{(b1 >> 4) & 0x3}{b1 & 0xF:X}{b2 >> 4:X}{b2 & 0xF:X}"


def _hex_bytes(s: str) -> Optional[List[int]]:
    compact = s.replace(" ", "")
    if not compact or len(compact) % 2 or not re.fullmatch(r"[0-9A-F]+", compact):
        return None
    return [int(compact[i:i + 2], 16) for i in range(0, len(compact), 2)]


def parse_elm327_mode03(text: str, frame: str = "can") -> List[str]:
    """Decode stored DTCs from a saved ELM327 response to the "03" request.

    frame="can"    ISO 15765 (CAN): "43 <count> <pairs...>", including
                   multi-frame responses printed as "0: ...", "1: ...".
    frame="legacy" ISO 9141 / KWP / J1850: "43 <3 pairs>" per line.
    Echo, prompts, SEARCHING..., NO DATA and unparseable lines are ignored.
    Returns codes in order, without duplicates or 0000 padding.
    """
    if frame not in ("can", "legacy"):
        raise ValueError("frame must be can or legacy")
    messages: List[List[int]] = []
    current: Optional[List[int]] = None
    for raw in text.splitlines():
        line = raw.strip().upper().strip(">").strip()
        if not line or line in ("03", "0300", "OK", "SEARCHING...", "?") or "NO DATA" in line or "ERROR" in line:
            continue
        m = re.match(r"^([0-9A-F]):\s*(.*)$", line)
        if m:
            body = _hex_bytes(m.group(2))
            if body is None:
                continue
            if m.group(1) == "0" or current is None:
                current = []
                messages.append(current)
            current.extend(body)
            continue
        if re.fullmatch(r"[0-9A-F]{3}", line):  # ISO-TP total length line
            continue
        b = _hex_bytes(line)
        if b is None:
            continue
        messages.append(b)
        current = None
    codes: List[str] = []
    for msg in messages:
        if not msg or msg[0] != 0x43:
            continue
        if frame == "can":
            count = msg[1] if len(msg) > 1 else 0
            pairs = msg[2:2 + 2 * count]
        else:
            pairs = msg[1:7]
        for j in range(0, len(pairs) - 1, 2):
            c = decode_obd_dtc(pairs[j], pairs[j + 1])
            if c and c not in codes:
                codes.append(c)
    return codes


# --------------------------------------------------------------- CLI

def _parse_time(s: Optional[str]) -> _dt.datetime:
    if not s:
        return _dt.datetime.now(_dt.timezone.utc).replace(microsecond=0)
    if not ISO_RE.match(s):
        raise SystemExit("--generated-at must look like 2026-12-08T10:15:00Z")
    return _parse_iso(s)


def _write(path: Optional[str], data: bytes) -> None:
    if path and path != "-":
        with open(path, "wb") as f:
            f.write(data)
    else:
        sys.stdout.buffer.write(data)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(prog="fixtrace_gateway", description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("simulate", help="write a deterministic SIMULATED report")
    s.add_argument("--profile", choices=sorted(PROFILES), required=True)
    s.add_argument("--asset-id", required=True, help="passport ID, e.g. FX-7K3M9Q2W8P")
    s.add_argument("--meter", type=int, required=True, help="odometer km (vehicle) or engine hours (generator)")
    s.add_argument("--seed", type=int, default=1)
    s.add_argument("--generated-at", help="UTC ISO time; default now")
    s.add_argument("--format", choices=["json", "csv"], default="json")
    s.add_argument("--out", help="output file (default stdout)")

    v = sub.add_parser("validate", help="validate a report and print its evidence digest")
    v.add_argument("file")

    h = sub.add_parser("hash", help="SHA-256 of a file's bytes")
    h.add_argument("file")

    c = sub.add_parser("canonical", help="canonical JSON and digest of a JSON file")
    c.add_argument("file")

    e = sub.add_parser("elm327", help="convert a saved ELM327 mode 03 capture into a report")
    e.add_argument("capture", help="text file with the adapter's responses")
    e.add_argument("--asset-id", required=True)
    e.add_argument("--meter", type=int, required=True)
    e.add_argument("--meter-unit", choices=["km", "hours"], default="km")
    e.add_argument("--frame", choices=["can", "legacy"], default="can", help="OBD transport of the capture")
    e.add_argument("--generated-at", help="UTC ISO time the capture was taken; default now")
    e.add_argument("--out")

    a = ap.parse_args(argv)
    try:
        if a.cmd == "simulate":
            if not 0 <= a.meter <= MAX_METER:
                raise SystemExit("--meter out of range")
            rep = simulate(a.profile, a.asset_id, a.meter, a.seed, _parse_time(a.generated_at))
            data = to_json_bytes(rep) if a.format == "json" else to_csv_bytes(rep)
            _write(a.out, data)
            if a.out:
                print(f"wrote {a.out} ({len(data)} bytes) sha256={sha256_hex(data)} SIMULATED", file=sys.stderr)
        elif a.cmd == "validate":
            data = open(a.file, "rb").read()
            rep, fmt = load_report(data)
            print(json.dumps({"valid": True, "format": fmt, "bytes": len(data), "sha256": sha256_hex(data),
                              "simulated": rep["simulated"], "codes": [x["code"] for x in rep["codes"]],
                              "warnings": report_warnings(rep)}, indent=2))
        elif a.cmd == "hash":
            print(sha256_hex(open(a.file, "rb").read()))
        elif a.cmd == "canonical":
            canon = canonicalize(json.loads(open(a.file, "rb").read().decode("utf-8")))
            print(canon)
            print(f"sha256={sha256_hex(canon.encode('utf-8'))}", file=sys.stderr)
        elif a.cmd == "elm327":
            codes = parse_elm327_mode03(open(a.capture, encoding="utf-8", errors="strict").read(), a.frame)
            rep = {
                "schema": REPORT_SCHEMA, "simulated": False, "assetId": a.asset_id,
                "generatedAt": iso(_parse_time(a.generated_at)),
                "source": {"tool": TOOL + "-elm327-import", "version": VERSION, "protocol": "OBD-II"},
                "meter": {"value": a.meter, "unit": a.meter_unit},
                "codes": [{"code": x, "status": "stored"} for x in codes[:MAX_CODES]],
                "readings": [],
            }
            issues = validate_report(rep)
            if issues:
                raise ReportError("capture produced an invalid report", issues)
            _write(a.out, to_json_bytes(rep))
    except ReportError as err:
        print(json.dumps({"valid": False, "error": str(err), "issues": err.issues}, indent=2))
        return 1
    except (OSError, CanonicalizationError, json.JSONDecodeError, UnicodeDecodeError) as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
