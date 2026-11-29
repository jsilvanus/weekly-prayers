import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeYear } from '../src/services/prayerCountService.js';

describe('summarizeYear', () => {
  test('sums the year, zero-fills missing weeks and reports the current week', () => {
    const s = summarizeYear([{ week_number: 1, count: 4 }, { week_number: 3, count: '6' }], 3, 2026);
    assert.equal(s.weekCount, 6);
    assert.equal(s.yearCount, 10);
    assert.deepEqual(s.weeks, [
      { week: 1, count: 4 },
      { week: 2, count: 0 },
      { week: 3, count: 6 }
    ]);
  });

  test('a week without clicks counts 0 and the series still reaches the current week', () => {
    const s = summarizeYear([{ week_number: 1, count: 2 }], 4, 2026);
    assert.equal(s.weekCount, 0);
    assert.equal(s.yearCount, 2);
    assert.equal(s.weeks.length, 4);
  });

  test('no rows gives zeros', () => {
    const s = summarizeYear([], 1, 2026);
    assert.deepEqual({ w: s.weekCount, y: s.yearCount, n: s.weeks.length }, { w: 0, y: 0, n: 1 });
  });
});
