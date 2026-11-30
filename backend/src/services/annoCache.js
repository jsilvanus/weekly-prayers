/**
 * In-memory cache for Anno API responses (kirkkovuosi calendar data).
 *
 * Responses change only when the church calendar changes, so they are kept for
 * one week by default. Only successful responses are stored. The cache is
 * cleared on restart and by the admin "clear cache" action.
 */

export const ANNO_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** @type {Map<string, { value: unknown, storedAt: number, expiresAt: number }>} */
const entries = new Map();

/**
 * Return the cached value for a URL, or undefined when missing or expired.
 * @param {string} key
 * @param {number} [now]
 */
export function getCachedAnno(key, now = Date.now()) {
  const entry = entries.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now) {
    entries.delete(key);
    return undefined;
  }
  return entry.value;
}

/**
 * Store a successful response.
 * @param {string} key
 * @param {unknown} value
 * @param {number} [now]
 * @param {number} [ttlMs]
 */
export function setCachedAnno(key, value, now = Date.now(), ttlMs = ANNO_CACHE_TTL_MS) {
  entries.set(key, { value, storedAt: now, expiresAt: now + ttlMs });
}

/** Remove all cached responses. Returns how many were removed. */
export function clearAnnoCache() {
  const count = entries.size;
  entries.clear();
  return count;
}

/**
 * Cache state for the admin view. Expired entries are not counted.
 * @param {number} [now]
 */
export function annoCacheStats(now = Date.now()) {
  let active = 0;
  let oldestStoredAt = null;
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) {
      entries.delete(key);
      continue;
    }
    active += 1;
    if (oldestStoredAt === null || entry.storedAt < oldestStoredAt) oldestStoredAt = entry.storedAt;
  }
  return { entries: active, oldestStoredAt, ttlMs: ANNO_CACHE_TTL_MS };
}
