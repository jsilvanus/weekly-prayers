import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRAYER_PORTAL_POSITIONS } from '../src/services/prayerService.js';

test('a prayer can be lifted above, below or into the carousel', () => {
  assert.deepEqual(PRAYER_PORTAL_POSITIONS, ['above', 'below', 'carousel']);
  assert.equal(PRAYER_PORTAL_POSITIONS.includes('sideways'), false);
});
