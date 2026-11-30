import test from 'node:test';
import assert from 'node:assert';
import { buildFallbackHolyDayData } from '../src/services/pyhapaivaService.js';

// Vuosikerta (year cycle) per church year, as anno-api and the ELCF pericope calendars give it:
// 2021–2022 → 1, 2022–2023 → 2, 2023–2024 → 3, 2024–2025 → 1, 2025–2026 → 2, 2026–2027 → 3, 2027–2028 → 1
const EXPECTED = { 2021: 1, 2022: 2, 2023: 3, 2024: 1, 2025: 2, 2026: 3, 2027: 1 };

test('fallback lectionaryYear matches the church year (1st Advent to Saturday before next Advent)', async (t) => {
  for (const [year, cycle] of Object.entries(EXPECTED)) {
    await t.test(`church year ${year}–${Number(year) + 1}`, () => {
      assert.strictEqual(buildFallbackHolyDayData(`${year}-12-07`).lectionaryYear, cycle);
      assert.strictEqual(buildFallbackHolyDayData(`${Number(year) + 1}-03-01`).lectionaryYear, cycle);
    });
  }
});
