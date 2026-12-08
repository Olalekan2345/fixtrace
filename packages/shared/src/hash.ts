/**
 * SHA-256 via Web Crypto (browser and Node 20+). Evidence files are hashed
 * over their exact bytes, locally; only the digest goes on-chain.
 */
import { canonicalize } from "./canonical";

export async function sha256Hex(data: Uint8Array | ArrayBuffer | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashCanonical(value: unknown): Promise<string> {
  return sha256Hex(canonicalize(value));
}

export function randomSaltHex(bytes = 16): string {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Normalizes a VIN / serial: uppercase, strip spaces and dashes. */
export function normalizeIdentifier(id: string): string {
  return id.toUpperCase().replace(/[\s-]/g, "");
}

/**
 * Salted identifier commitment ("fixtrace.idc/v1"). The VIN/serial never goes
 * on-chain; the owner keeps the salt and can selectively disclose VIN + salt
 * to a buyer, who recomputes this digest. Without a random salt, VINs are
 * low-entropy and could be brute-forced, so the salt is mandatory.
 */
export async function identifierCommitment(identifier: string, saltHex: string): Promise<string> {
  if (!/^[0-9a-f]{32,64}$/.test(saltHex)) throw new Error("Salt must be 32–64 lowercase hex characters");
  const id = normalizeIdentifier(identifier);
  if (id.length < 4) throw new Error("Identifier is too short");
  return sha256Hex(`fixtrace.idc/v1|${id}|${saltHex}`);
}
