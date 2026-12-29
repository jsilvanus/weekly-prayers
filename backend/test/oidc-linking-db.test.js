// Account linking against a real database. Runs only when TEST_DATABASE_URL is set
// (a throwaway Postgres with the migrations applied).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const DB_URL = process.env.TEST_DATABASE_URL;

describe('OIDC account linking (database)', { skip: !DB_URL && 'TEST_DATABASE_URL not set' }, () => {
  let syncOidcUser, createUser, findUserByOidcSub, query, pool;
  const savedAdmins = process.env.ADMIN_EMAILS;

  before(async () => {
    process.env.DATABASE_URL = DB_URL;
    ({ default: pool, query } = await import('../src/config/database.js'));
    ({ syncOidcUser, createUser, findUserByOidcSub } = await import('../src/services/userService.js'));
  });

  after(async () => {
    if (savedAdmins === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = savedAdmins;
    await pool.end();
  });

  const uniq = (p) => `${p}-${randomUUID().slice(0, 8)}`;
  const addr = (p) => `${uniq(p)}@example.org`;
  const rowBySub = async (sub) => (await query('SELECT * FROM users WHERE oidc_sub = $1', [sub])).rows[0];
  const rowById = async (id) => (await query('SELECT * FROM users WHERE id = $1', [id])).rows[0];

  test('known subject: the same account is found and its address updated', async () => {
    const sub = uniq('sub-known');
    const first = await syncOidcUser({ oidcSub: sub, email: addr('k'), emailVerified: true, name: 'K', role: 'user' });
    const again = await syncOidcUser({ oidcSub: sub, email: addr('k2'), emailVerified: true, name: 'K', role: 'user' });
    assert.equal(again.id, first.id);
    assert.equal((await rowBySub(sub)).id, first.id);
  });

  test('unlinked row with a verified email is linked to the signing-in subject', async () => {
    const email = addr('legacy');
    const legacy = await createUser({ email, name: 'Legacy', role: 'user' });
    assert.equal(legacy.oidc_sub ?? null, null);
    const sub = uniq('sub-link');
    const user = await syncOidcUser({ oidcSub: sub, email, emailVerified: true, name: 'Legacy', role: 'user' });
    assert.equal(user.id, legacy.id, 'same account, not a new one');
    assert.equal((await rowById(legacy.id)).oidc_sub, sub);
  });

  test('unlinked row with an unverified email is not linked: a new account is made', async () => {
    const email = addr('unver');
    const legacy = await createUser({ email, name: 'Unver', role: 'user' });
    const sub = uniq('sub-unver');
    const user = await syncOidcUser({ oidcSub: sub, email, emailVerified: false, name: 'Unver', role: 'user' });
    assert.notEqual(user.id, legacy.id);
    assert.equal(user.email, null, 'the new account stores no duplicate address');
    assert.equal((await rowById(legacy.id)).oidc_sub ?? null, null, 'legacy row untouched');
  });

  test('a row already linked to another subject is never taken over by email', async () => {
    const email = addr('owned');
    const owner = await syncOidcUser({ oidcSub: uniq('sub-owner'), email, emailVerified: true, name: 'Owner', role: 'user' });
    const intruder = uniq('sub-intruder');
    const user = await syncOidcUser({ oidcSub: intruder, email, emailVerified: true, name: 'Intruder', role: 'user' });
    assert.notEqual(user.id, owner.id);
    assert.equal(user.email, null, 'the new account stores no duplicate address');
    assert.equal((await rowById(owner.id)).oidc_sub !== intruder, true, 'owner keeps its own subject');
    assert.equal((await rowById(owner.id)).email, email, 'owner keeps its address');
  });

  test('a second sign-in still works when the address is held by an account linked to another subject', async () => {
    const email = addr('moved');
    await syncOidcUser({ oidcSub: uniq('sub-holder'), email, emailVerified: true, name: 'Holder', role: 'user' });
    const sub = uniq('sub-second');
    const first = await syncOidcUser({ oidcSub: sub, email, emailVerified: true, name: 'Second', role: 'user' });
    assert.equal(first.email, null, 'address already held elsewhere, not stored twice');
    const second = await syncOidcUser({ oidcSub: sub, email, emailVerified: true, name: 'Second', role: 'user' });
    assert.equal(second.id, first.id);
  });

  test('email lookup and linking ignore letter case', async () => {
    const base = addr('Mixed');
    const legacy = await createUser({ email: base, name: 'Mixed', role: 'user' });
    const user = await syncOidcUser({ oidcSub: uniq('sub-case'), email: base.toUpperCase(), emailVerified: true, name: 'Mixed', role: 'user' });
    assert.equal(user.id, legacy.id);
  });

  test('ADMIN_EMAILS with a verified address gives admin', async () => {
    process.env.ADMIN_EMAILS = 'boss@example.org';
    const user = await syncOidcUser({ oidcSub: uniq('sub-admin'), email: 'boss@example.org', emailVerified: true, name: 'Boss', role: 'user' });
    assert.equal(user.role, 'admin');
  });

  test('ADMIN_EMAILS with an unverified address does not give admin', async () => {
    process.env.ADMIN_EMAILS = 'boss2@example.org';
    const user = await syncOidcUser({ oidcSub: uniq('sub-fake'), email: 'boss2@example.org', emailVerified: false, name: 'Fake', role: 'user' });
    assert.notEqual(user.role, 'admin');
  });

  test('the subject lookup is unaffected by the email rules', async () => {
    const sub = uniq('sub-lookup');
    const created = await syncOidcUser({ oidcSub: sub, email: null, emailVerified: false, name: 'NoMail', role: 'user' });
    assert.equal((await findUserByOidcSub(sub)).id, created.id);
  });
});
