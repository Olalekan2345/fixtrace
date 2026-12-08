/**
 * FIXTRACE canonical JSON, version 1 ("fixtrace.cjson/v1").
 *
 * Used when the app or the Python gateway builds structured evidence, so the
 * same data always hashes to the same digest in every implementation.
 *
 * Rules:
 *  1. Objects: keys sorted by code point; keys must be ASCII.
 *  2. No insignificant whitespace; UTF-8 output; strings escaped as JSON
 *     requires (", \\, control chars), non-ASCII left as-is.
 *  3. Numbers: finite only. Integers in ±(2^53-1) are written as integers.
 *     Non-integers are written in the shortest round-trip decimal form and
 *     must have magnitude in [1e-4, 1e16), the range where JS String() and
 *     Python repr() both use plain decimal notation. Integral
 *     floats (e.g. 13.0) are written as integers (13).
 *  4. undefined values / functions are rejected; null, true, false allowed.
 *
 * Test vectors: packages/shared/fixtures/hash-vectors.json (also checked by
 * gateway/tests in Python).
 */
export const CANONICAL_VERSION = "fixtrace.cjson/v1";

export class CanonicalizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CanonicalizationError";
  }
}

export function canonicalize(value: unknown): string {
  return write(value, "$");
}

function write(v: unknown, path: string): string {
  if (v === null) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return number(v, path);
  if (Array.isArray(v)) return `[${v.map((x, i) => write(x, `${path}[${i}]`)).join(",")}]`;
  if (typeof v === "object") {
    const obj = v as Record<string, unknown>;
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const parts: string[] = [];
    for (const k of keys) {
      if (!/^[\x20-\x7e]*$/.test(k)) throw new CanonicalizationError(`${path}: key "${k}" is not printable ASCII`);
      if (obj[k] === undefined) throw new CanonicalizationError(`${path}.${k}: undefined is not allowed`);
      parts.push(`${JSON.stringify(k)}:${write(obj[k], `${path}.${k}`)}`);
    }
    return `{${parts.join(",")}}`;
  }
  throw new CanonicalizationError(`${path}: unsupported type ${typeof v}`);
}

function number(n: number, path: string): string {
  if (!Number.isFinite(n)) throw new CanonicalizationError(`${path}: non-finite number`);
  if (Number.isInteger(n)) {
    if (!Number.isSafeInteger(n)) throw new CanonicalizationError(`${path}: integer outside ±(2^53-1)`);
    return Object.is(n, -0) ? "0" : String(n);
  }
  const abs = Math.abs(n);
  if (abs < 1e-4 || abs >= 1e16) throw new CanonicalizationError(`${path}: non-integer magnitude outside [1e-4, 1e16)`);
  return String(n);
}
