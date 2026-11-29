import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  DEFAULT_PYHAPAIVA_ROLES,
  PYHAPAIVA_LIMITS,
  PyhapaivaValidationError,
  resolveTenantRoleNames,
  normalizeRoleNames,
  normalizeTime,
  normalizePlace,
  normalizeDayRoles,
  seedDayRoles
} from '../src/utils/pyhapaivaFields.js';

describe('Pyhäpäivä role list defaults', () => {
  test('defaults are the Finnish role list used when a tenant has none', () => {
    assert.deepStrictEqual([...DEFAULT_PYHAPAIVA_ROLES], ['Pappi', 'Lukija', 'Kanttori', 'Saarnaaja']);
    assert.strictEqual(Object.isFrozen(DEFAULT_PYHAPAIVA_ROLES), true);
  });

  test('NULL or missing tenant setting resolves to a copy of the defaults', () => {
    assert.deepStrictEqual(resolveTenantRoleNames(null), [...DEFAULT_PYHAPAIVA_ROLES]);
    assert.deepStrictEqual(resolveTenantRoleNames(undefined), [...DEFAULT_PYHAPAIVA_ROLES]);
    assert.deepStrictEqual(resolveTenantRoleNames('not json'), [...DEFAULT_PYHAPAIVA_ROLES]);
  });

  test('configured list is used as-is, and an empty list stays empty', () => {
    assert.deepStrictEqual(resolveTenantRoleNames(['Diakoni']), ['Diakoni']);
    assert.deepStrictEqual(resolveTenantRoleNames([]), []);
  });

  test('role names are trimmed, empties dropped and duplicates removed case-insensitively', () => {
    assert.deepStrictEqual(
      normalizeRoleNames(['  Pappi ', '', 'pappi', 'Lukija']),
      ['Pappi', 'Lukija']
    );
    assert.deepStrictEqual(normalizeRoleNames(JSON.stringify(['Kanttori'])), ['Kanttori']);
  });

  test('role list rejects malformed input and too many roles', () => {
    assert.throws(() => normalizeRoleNames('nope'), PyhapaivaValidationError);
    assert.throws(() => normalizeRoleNames([1, 2]), PyhapaivaValidationError);
    const tooMany = Array.from({ length: PYHAPAIVA_LIMITS.maxRoles + 1 }, (_, i) => `Rooli ${i}`);
    assert.throws(() => normalizeRoleNames(tooMany), PyhapaivaValidationError);
  });

  test('seeded day roles carry the tenant names with empty holders', () => {
    assert.deepStrictEqual(seedDayRoles(['Pappi']), [{ name: 'Pappi', holder: '' }]);
  });
});

describe('Pyhäpäivä time and place validation', () => {
  test('time accepts HH:MM in 24-hour form and empty input means no time', () => {
    assert.strictEqual(normalizeTime('10:00'), '10:00');
    assert.strictEqual(normalizeTime(' 09:30 '), '09:30');
    assert.strictEqual(normalizeTime(''), null);
    assert.strictEqual(normalizeTime(null), null);
  });

  test('time rejects other formats and out-of-range values', () => {
    for (const bad of ['10', '10.00', '24:00', '12:60', '9:00', '10:00pm']) {
      assert.throws(() => normalizeTime(bad), PyhapaivaValidationError, bad);
    }
  });

  test('place is trimmed free text, empty becomes null, overlong is rejected', () => {
    assert.strictEqual(normalizePlace('  Pääkirkko '), 'Pääkirkko');
    assert.strictEqual(normalizePlace('   '), null);
    assert.throws(
      () => normalizePlace('x'.repeat(PYHAPAIVA_LIMITS.maxPlaceLength + 1)),
      PyhapaivaValidationError
    );
  });

  test('validation errors carry HTTP status 400', () => {
    try {
      normalizeTime('25:00');
      assert.fail('expected a validation error');
    } catch (err) {
      assert.strictEqual(err.status, 400);
      assert.strictEqual(err.name, 'ValidationError');
    }
  });

  test('day roles keep rows with a name, trim holders and reject bad rows', () => {
    assert.deepStrictEqual(
      normalizeDayRoles([
        { name: ' Pappi ', holder: ' Matti Meikäläinen ' },
        { name: 'Lukija', holder: '' },
        { name: '  ', holder: 'Nobody' }
      ]),
      [
        { name: 'Pappi', holder: 'Matti Meikäläinen' },
        { name: 'Lukija', holder: '' }
      ]
    );
    assert.throws(() => normalizeDayRoles(['Pappi']), PyhapaivaValidationError);
  });
});
