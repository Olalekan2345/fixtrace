import { ADDRESS_RE, ASSET_ID_RE, EVENT_ID_RE, ID_ALPHABET, SAMPLE_ID_RE } from "./constants";

/** Cryptographically random Crockford-base32 string (rejection sampling, no modulo bias). */
export function randomBase32(length: number, rng: (n: number) => Uint8Array = defaultRng): string {
  let out = "";
  while (out.length < length) {
    for (const b of rng(length * 2)) {
      if (b >= 256 - (256 % 32)) continue;
      out += ID_ALPHABET[b % 32];
      if (out.length === length) break;
    }
  }
  return out;
}

function defaultRng(n: number): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

/** Random public passport ID, e.g. FX-7K3M9Q2W8P (50 bits of entropy). */
export function newAssetId(): string {
  return `FX-${randomBase32(10)}`;
}

/** Random event ID chosen by the client so the app can confirm the write by querying it. */
export function newEventId(): string {
  return `EV-${randomBase32(12)}`;
}

export const isAssetId = (v: string) => ASSET_ID_RE.test(v);
export const isSampleId = (v: string) => SAMPLE_ID_RE.test(v);
export const isEventId = (v: string) => EVENT_ID_RE.test(v);
export const isAddress = (v: string) => ADDRESS_RE.test(v.trim());

/** Uppercases and fixes common confusions (O→0, I/L→1) in a typed passport ID. */
export function normalizeAssetId(input: string): string {
  const v = input.trim().toUpperCase();
  if (v.startsWith("SAMPLE-")) return v;
  const m = v.match(/^FX-?(.*)$/);
  if (!m) return v;
  return `FX-${m[1].replace(/O/g, "0").replace(/[IL]/g, "1")}`;
}
