import { createHash } from "crypto";

/**
 * Computes a deterministic SHA-256 hex digest for strings, buffers, or canonicalized JSON.
 */
export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Recursively sorts object keys so equivalent JSON payloads always produce
 * the exact same SHA-256 fingerprint for AI response caching.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const entries = keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`);
  return `{${entries.join(",")}}`;
}

export function fingerprintPayload(payload: unknown): string {
  return sha256Hex(canonicalJson(payload));
}
