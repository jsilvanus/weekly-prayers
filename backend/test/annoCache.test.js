import test from 'node:test';
import assert from 'node:assert';
import {
  ANNO_CACHE_TTL_MS, getCachedAnno, setCachedAnno, clearAnnoCache, annoCacheStats,
} from '../src/services/annoCache.js';

test('Anno cache: entries live for one week', () => {
  clearAnnoCache();
  const t0 = 1_000_000;
  setCachedAnno('http://anno/api/v1/today', { ok: 1 }, t0);
  assert.deepStrictEqual(getCachedAnno('http://anno/api/v1/today', t0 + ANNO_CACHE_TTL_MS - 1), { ok: 1 });
  assert.strictEqual(getCachedAnno('http://anno/api/v1/today', t0 + ANNO_CACHE_TTL_MS), undefined);
  assert.strictEqual(ANNO_CACHE_TTL_MS, 7 * 24 * 60 * 60 * 1000);
});

test('Anno cache: stats skip expired entries and clear removes everything', () => {
  clearAnnoCache();
  setCachedAnno('a', 1, 0);
  setCachedAnno('b', 2, 10);
  const stats = annoCacheStats(ANNO_CACHE_TTL_MS + 5);
  assert.strictEqual(stats.entries, 1);
  assert.strictEqual(stats.oldestStoredAt, 10);
  assert.strictEqual(clearAnnoCache(), 1);
  assert.strictEqual(annoCacheStats().entries, 0);
});
