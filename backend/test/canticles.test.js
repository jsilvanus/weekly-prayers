import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  canticleKeyFromName,
  validateNotationInput,
  attachNotations
} from '../src/services/canticleService.js';

describe('canticleKeyFromName', () => {
  test('maps the liturgy names to keys', () => {
    assert.equal(canticleKeyFromName('Sakariaan kiitosvirsi (Benedictus)'), 'benedictus');
    assert.equal(canticleKeyFromName('Marian kiitoslaulu (Magnificat)'), 'magnificat');
    assert.equal(canticleKeyFromName('Simeonin kiitosvirsi (Nunc Dimittis)'), 'nunc_dimittis');
    assert.equal(canticleKeyFromName('Psalmi 141'), null);
    assert.equal(canticleKeyFromName(undefined), null);
  });
});

describe('validateNotationInput', () => {
  test('accepts inline ABC and defaults the tone', () => {
    const { errors, value } = validateNotationInput({ format: 'abc', content: 'X:1\nK:C\nCDEF|' });
    assert.deepEqual(errors, []);
    assert.equal(value.tone, 'default');
    assert.equal(value.isGenerated, false);
  });

  test('needs content or assetUrl, a known format, and an http(s) or site-path URL', () => {
    assert.ok(validateNotationInput({ format: 'abc' }).errors.some((e) => e.includes('content or assetUrl')));
    assert.ok(validateNotationInput({ format: 'midi', content: 'x' }).errors.some((e) => e.includes('format')));
    assert.ok(validateNotationInput({ format: 'svg', assetUrl: 'javascript:alert(1)' }).errors.some((e) => e.includes('assetUrl')));
    assert.deepEqual(validateNotationInput({ format: 'svg', assetUrl: '/media/benedictus.svg' }).errors, []);
    assert.deepEqual(validateNotationInput({ format: 'image', assetUrl: 'https://example.org/b.png' }).errors, []);
  });

  test('an image needs a URL and a generated notation needs a generator name', () => {
    assert.ok(validateNotationInput({ format: 'image', content: 'data' }).errors.some((e) => e.includes('image')));
    assert.ok(validateNotationInput({ format: 'gabc', content: 'x', isGenerated: true }).errors.some((e) => e.includes('generator')));
    assert.deepEqual(validateNotationInput({ format: 'gabc', content: 'x', isGenerated: true, generator: 'gabc-auto' }).errors, []);
  });
});

describe('attachNotations', () => {
  const hours = {
    morning: { canticle: { name: 'Sakariaan kiitosvirsi (Benedictus)', text: 'teksti', notation_abc: 'OLD' } },
    noon: { canticle: null },
    evening: { canticle: { name: 'Marian kiitosvirsi (Magnificat)', text: 'teksti' } }
  };
  const abc = (content, isDefault = false) => ({
    id: content, canticleKey: 'benedictus', tone: 'a', format: 'abc', content, isDefault
  });

  test('adds notations per canticle and prefers the default ABC for notation_abc', () => {
    const out = attachNotations(hours, [abc('FIRST'), abc('DEFAULT', true)]);
    assert.equal(out.morning.canticle.key, 'benedictus');
    assert.equal(out.morning.canticle.notations.length, 2);
    assert.equal(out.morning.canticle.notation_abc, 'DEFAULT');
    assert.deepEqual(out.evening.canticle.notations, []);
  });

  test('keeps existing fallback ABC when nothing is stored, and leaves other hours alone', () => {
    const out = attachNotations(hours, []);
    assert.equal(out.morning.canticle.notation_abc, 'OLD');
    assert.equal(out.noon.canticle, null);
  });
});
