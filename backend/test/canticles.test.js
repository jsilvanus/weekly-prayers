import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import {
  listCanticles,
  getCanticle,
  registerNotation,
  notationsFor,
  normaliseTone,
  _resetNotationsForTests,
} from '../src/services/canticleService.js';
import { GOSPEL_CANTICLES, DOXOLOGY } from '../src/data/canticles.js';

describe('gospel canticles', () => {
  beforeEach(() => _resetNotationsForTests());

  test('lists the three gospel canticles with their hours', () => {
    const list = listCanticles();
    assert.deepStrictEqual(
      list.map((c) => [c.id, c.hour]),
      [['benedictus', 'morning'], ['magnificat', 'evening'], ['nunc_dimittis', 'compline']],
    );
  });

  test('text is complete: every canticle has verses, an antiphon and the doxology', () => {
    for (const c of Object.values(GOSPEL_CANTICLES)) {
      assert.ok(c.verses.length >= 2, `${c.id} has verses`);
      assert.ok(c.antiphon, `${c.id} has antiphon`);
      assert.strictEqual(c.doxology, true);
    }
    assert.strictEqual(DOXOLOGY[0], 'Kunnia Isälle ja Pojalle');
  });

  test('Benedictus text keeps the printed wording', () => {
    const c = getCanticle('benedictus');
    assert.strictEqual(c.verses[0], 'Ylistetty olkoon Herra, Israelin Jumala!');
    assert.strictEqual(c.verses.length, 11);
  });

  test('without a tone the notation status is not_requested and nothing is generated', () => {
    const c = getCanticle('magnificat');
    assert.strictEqual(c.gregorian.status, 'not_requested');
    assert.deepStrictEqual(c.gregorian.notations, []);
  });

  test('a requested tone with no notation is reported as missing', () => {
    const c = getCanticle('nunc_dimittis', { tone: '4' });
    assert.strictEqual(c.gregorian.status, 'missing');
    assert.strictEqual(c.gregorian.tone, '4');
  });

  test('registered notation is returned for its canticle and tone only', () => {
    registerNotation({ canticleId: 'benedictus', tone: '8', format: 'abc', source: 'test', data: 'X:1' });
    assert.strictEqual(getCanticle('benedictus', { tone: '8' }).gregorian.status, 'available');
    assert.strictEqual(getCanticle('benedictus', { tone: '1' }).gregorian.status, 'missing');
    assert.deepStrictEqual(notationsFor('benedictus'), [{ tone: '8', format: 'abc', source: 'test' }]);
  });

  test('registering the same canticle, tone and format replaces the entry', () => {
    registerNotation({ canticleId: 'magnificat', tone: 'pe', format: 'gabc', data: 'a' });
    registerNotation({ canticleId: 'magnificat', tone: 'pe', format: 'gabc', data: 'b' });
    assert.strictEqual(notationsFor('magnificat').length, 1);
  });

  test('rejects an unknown tone, unknown canticle and unknown format', () => {
    assert.throws(() => normaliseTone('9'), /Unknown tone/);
    assert.throws(() => getCanticle('nope'), /Unknown canticle/);
    assert.throws(() => registerNotation({ canticleId: 'benedictus', tone: '1', format: 'pdf', data: '' }), /Unsupported/);
  });

  test('tone is case-insensitive and PE is accepted as peregrinus', () => {
    assert.strictEqual(normaliseTone(' PE '), 'pe');
  });
});
