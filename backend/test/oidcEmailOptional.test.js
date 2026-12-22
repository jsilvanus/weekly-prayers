import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { oidcIdentityFromClaims, DEFAULT_DISPLAY_NAME } from '../src/services/oidcIdentity.js';
import { shouldPromoteToAdmin } from '../src/services/userService.js';
import { DIGEST_SUBSCRIPTIONS_SQL } from '../src/services/moderationDigest.js';

// Database-free checks. The SQL against PostgreSQL (migration 034) was run in a scratch session.

describe('oidcIdentityFromClaims', () => {
  test('takes the address from email when the provider verified it or did not say', () => {
    assert.equal(oidcIdentityFromClaims({ email: 'a@seurakunta.fi', email_verified: true, name: 'Aino' }).email, 'a@seurakunta.fi');
    assert.equal(oidcIdentityFromClaims({ email: ' a@seurakunta.fi ', name: 'Aino' }).email, 'a@seurakunta.fi');
  });

  test('no address: email is null for undefined, null, blank and whitespace-only values', () => {
    for (const email of [undefined, null, '', '   ']) {
      assert.equal(oidcIdentityFromClaims({ sub: 'x', email, name: 'Aino' }).email, null, `email ${JSON.stringify(email)}`);
    }
  });

  test('an address marked unverified is treated as absent, and does not become the name', () => {
    const out = oidcIdentityFromClaims({ sub: 'x', email: 'secret@seurakunta.fi', email_verified: false });
    assert.equal(out.email, null);
    assert.equal(out.name, DEFAULT_DISPLAY_NAME);
  });

  test('never uses upn or preferred_username as the address', () => {
    const out = oidcIdentityFromClaims({ sub: 'x', upn: 'boss@seurakunta.fi', preferred_username: 'aino@seurakunta.fi' });
    assert.equal(out.email, null);
    assert.equal(out.name, 'aino@seurakunta.fi', 'preferred_username may still serve as a display name');
  });

  test('name: claim name, then given_name, then preferred_username, then the verified address, then a neutral default; never the sub', () => {
    assert.equal(oidcIdentityFromClaims({ sub: 'SUB-1', name: 'Mäkinen Aino', given_name: 'Aino' }).name, 'Mäkinen Aino');
    assert.equal(oidcIdentityFromClaims({ sub: 'SUB-1', given_name: 'Aino' }).name, 'Aino');
    assert.equal(oidcIdentityFromClaims({ sub: 'SUB-1', email: 'a@seurakunta.fi' }).name, 'a@seurakunta.fi');
    assert.equal(oidcIdentityFromClaims({ sub: 'SUB-1' }).name, DEFAULT_DISPLAY_NAME);
  });

  test('no made-up address is ever produced', () => {
    const out = oidcIdentityFromClaims({ sub: 'SUB-1' });
    assert.equal(out.email, null);
    assert.ok(!JSON.stringify(out).includes('@oidc.local'));
  });
});

describe('shouldPromoteToAdmin', () => {
  test('a user without an address is never promoted by the "no admins yet" rule (no database read needed)', async () => {
    assert.equal(await shouldPromoteToAdmin(null), false);
    assert.equal(await shouldPromoteToAdmin(undefined), false);
    assert.equal(await shouldPromoteToAdmin(''), false);
  });
});

describe('digest job selection', () => {
  test('selects only subscriptions of users who have an address', () => {
    assert.match(DIGEST_SUBSCRIPTIONS_SQL, /u\.email IS NOT NULL/);
    assert.match(DIGEST_SUBSCRIPTIONS_SQL, /s\.enabled AND s\.channel = 'email'/);
  });
});
