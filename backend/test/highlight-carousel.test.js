import { test, describe } from 'node:test';
import assert from 'node:assert';
import { resolveShowInCarousel } from '../src/services/prayerService.js';

describe('Highlight carousel flag', () => {
  test('removing a highlight always clears the carousel flag', () => {
    assert.strictEqual(resolveShowInCarousel(0, true), false);
    assert.strictEqual(resolveShowInCarousel(0, undefined), false);
  });

  test('a highlighted item stores the requested boolean', () => {
    assert.strictEqual(resolveShowInCarousel(10, true), true);
    assert.strictEqual(resolveShowInCarousel(10, false), false);
  });

  test('an omitted or non-boolean value leaves the stored flag unchanged', () => {
    assert.strictEqual(resolveShowInCarousel(10, undefined), undefined);
    assert.strictEqual(resolveShowInCarousel(10, 'true'), undefined);
  });
});
