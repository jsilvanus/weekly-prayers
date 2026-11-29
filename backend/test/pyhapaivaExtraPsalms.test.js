import test from 'node:test';
import assert from 'node:assert';
import { buildFallbackHolyDayData, normalizePsalmsExtra } from '../src/services/pyhapaivaService.js';

test('Pyhapaiva extra psalms (slots 2 and 3)', async (t) => {
  await t.test('a day with no extra psalms keeps the existing slot 1 psalm data unchanged', () => {
    const day = buildFallbackHolyDayData('2026-11-29');
    assert.ok(day.psalm && day.psalm.reference, 'slot 1 psalm is still present');
    assert.strictEqual(typeof day.psalm.text, 'string');
    assert.ok(day.psalm.gloriaPatri, 'slot 1 keeps Gloria Patri');
    assert.deepStrictEqual(normalizePsalmsExtra(undefined), []);
    assert.deepStrictEqual(normalizePsalmsExtra([]), []);
    assert.deepStrictEqual(normalizePsalmsExtra([{ reference: '  ', text: '' }]), []);
  });

  await t.test('keeps at most two filled extra psalms and trims them', () => {
    const out = normalizePsalmsExtra([
      { reference: ' Ps. 1 ', text: 'a' },
      { reference: '', text: '' },
      { reference: 'Ps. 2', text: ' b ' },
      { reference: 'Ps. 3', text: 'c' }
    ]);
    assert.deepStrictEqual(out, [
      { reference: 'Ps. 1', text: 'a' },
      { reference: 'Ps. 2', text: 'b' }
    ]);
  });
});
