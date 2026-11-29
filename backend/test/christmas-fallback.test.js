import test from 'node:test';
import assert from 'node:assert';
import { buildFallbackHolyDayData, resolveHolyDayKeyForDate } from '../src/services/pyhapaivaService.js';

// Names agree with anno-api's church calendar (kirkkovuosi), which the
// anno-api test suite checks against the official perikooppikalenterit.
const BAD_NAME = 'Helluntain jälkeisen ajan sunnuntai';

const nameOf = (iso) => buildFallbackHolyDayData(iso).name;

test('fallback names for the Christmas season (2026–2027)', async (t) => {
  const expected = {
    '2026-12-24': 'Jouluaatto',
    '2026-12-25': 'Joulupäivä',
    '2026-12-26': 'Tapaninpäivä',
    '2026-12-27': 'Apostoli Johanneksen päivä', // Sunday; replaces 1. sunnuntai joulusta
    '2026-12-28': 'Viattomien lasten päivä',
    '2026-12-29': '1. sunnuntai joulusta', // weekday, material of the Sunday
    '2026-12-31': 'Uudenvuodenaatto',
    '2023-12-31': '1. sunnuntai joulusta', // Sunday; Uudenvuodenaatto is an additional service
    '2023-01-01': 'Uudenvuodenpäivä',
    '2027-01-01': 'Uudenvuodenpäivä',
    '2027-01-02': '1. sunnuntai joulusta',
    '2027-01-03': '2. sunnuntai joulusta', // Sunday
    '2027-01-06': 'Loppiainen',
    '2027-01-07': 'Loppiainen',
  };
  for (const [iso, name] of Object.entries(expected)) {
    await t.test(iso, () => assert.strictEqual(nameOf(iso), name));
  }
});

test('no date from Dec 24 to Jan 8 is labelled as an ordinary Sunday after Pentecost, 2021–2035', () => {
  for (let y = 2021; y <= 2035; y++) {
    for (let d = new Date(Date.UTC(y, 11, 24)); d <= new Date(Date.UTC(y + 1, 0, 8)); d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10);
      assert.notStrictEqual(nameOf(iso), BAD_NAME, `${iso} must not be "${BAD_NAME}"`);
    }
  }
});

test('the Christmas-season key is used only for Dec 26 – Jan 8 (Christmas Eve and Day keep their own keys)', () => {
  assert.strictEqual(resolveHolyDayKeyForDate('2026-12-25'), 'christmas_day');
  assert.strictEqual(resolveHolyDayKeyForDate('2026-12-26'), 'christmas_season');
  assert.strictEqual(resolveHolyDayKeyForDate('2027-01-08'), 'christmas_season');
  assert.notStrictEqual(resolveHolyDayKeyForDate('2027-01-09'), 'christmas_season');
});

test('Sunday after Christmas is labelled by its number, 2021–2030', () => {
  // Sundays on Jan 2–5 are the 2nd Sunday after Christmas, otherwise the 1st
  const cases = {
    '2021-01-03': '2. sunnuntai joulusta', // Sunday
    '2022-01-02': '2. sunnuntai joulusta', // Sunday
    '2025-01-05': '2. sunnuntai joulusta', // Sunday
    '2024-12-29': '1. sunnuntai joulusta', // Sunday
    '2023-12-31': '1. sunnuntai joulusta', // Sunday
  };
  for (const [iso, name] of Object.entries(cases)) assert.strictEqual(nameOf(iso), name, iso);
});

test('the shared catalog is not modified by building Christmas-season data', () => {
  buildFallbackHolyDayData('2026-12-24');
  buildFallbackHolyDayData('2026-12-26');
  assert.strictEqual(nameOf('2026-12-25'), 'Joulupäivä');
});
