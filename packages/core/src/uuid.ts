interface CryptoLike {
  randomUUID?: () => string;
}

/**
 * Generates a UUID (v4 when falling back to Math.random) for use as an
 * event's `event_id`.
 *
 * Prefers `crypto.randomUUID()` where available (every modern browser,
 * Node, and React Native since 0.73+); falls back to a Math.random-based
 * generator otherwise. `event_id` is an opaque dedupe key, not a security
 * token, so the weaker fallback is fine.
 *
 * @returns A UUID v4 string.
 */
export function generateId(): string {
  const cryptoObj = (globalThis as { crypto?: CryptoLike }).crypto;
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
