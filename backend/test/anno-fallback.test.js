import test from 'node:test';
import assert from 'node:assert';
import { fetchDayFromAnno } from '../src/services/annoService.js';

// Port 9 (discard) refuses connections, so the request fails at once and
// the built-in calendar is used.
test('when anno-api is unreachable the day comes from the built-in calendar', async () => {
  process.env.ANNO_API_URL = 'http://127.0.0.1:9';
  const r = await fetchDayFromAnno('2027-01-10');
  assert.strictEqual(r.source, 'fallback');
  assert.strictEqual(r.holyDay.name, '1. sunnuntai loppiaisesta');
  assert.strictEqual(r.holyDay.season, 'Loppiaisaika');
  const pentecost = await fetchDayFromAnno('2027-10-03');
  assert.strictEqual(pentecost.holyDay.name, '20. sunnuntai helluntaista');
  assert.notStrictEqual(pentecost.holyDay.name, '24. sunnuntai helluntaista');
});
