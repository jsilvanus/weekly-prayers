import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { safeReturnUrl } from '../src/services/returnUrl.js';
import { oidcIdentityFromClaims } from '../src/services/oidcIdentity.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

describe('returnUrl after sign-in', () => {
  test('same-site paths are kept', () => {
    assert.equal(safeReturnUrl('/'), '/');
    assert.equal(safeReturnUrl('/rukous/admin?tab=2'), '/rukous/admin?tab=2');
  });
  test('absolute, protocol-relative, backslash, fragment and whitespace values fall back to /', () => {
    for (const bad of ['https://evil.example/', '//evil.example', '/\\evil.example', '/a#x', '/a b', 'javascript:alert(1)', '/a\nb', '', undefined, 42]) {
      assert.equal(safeReturnUrl(bad), '/', `refused: ${String(bad)}`);
    }
  });
});

describe('identity: only a verified address links or grants admin', () => {
  test('missing or false email_verified is not verified', () => {
    assert.equal(oidcIdentityFromClaims({ email: 'a@seurakunta.fi' }).emailVerified, false);
    assert.equal(oidcIdentityFromClaims({ email: 'a@seurakunta.fi', email_verified: false }).emailVerified, false);
  });
  test('email_verified === true is verified', () => {
    const id = oidcIdentityFromClaims({ email: 'a@seurakunta.fi', email_verified: true });
    assert.equal(id.email, 'a@seurakunta.fi');
    assert.equal(id.emailVerified, true);
  });
});

describe('JWT secret is required outside development and test', () => {
  const run = (env) => spawnSync(process.execPath, ['-e', "import('./src/config/auth.js').then(()=>console.log('started'), e=>{console.error(e.message); process.exit(3);})"], {
    cwd: root, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8'
  });
  test('production without JWT_SECRET refuses to start', () => {
    const r = run({ NODE_ENV: 'production' });
    assert.equal(r.status, 3);
    assert.match(r.stderr, /JWT_SECRET must be set/);
  });
  test('production with a short secret refuses to start', () => {
    const r = run({ NODE_ENV: 'production', JWT_SECRET: 'short' });
    assert.equal(r.status, 3);
  });
  test('production with a real secret starts', () => {
    const r = run({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) });
    assert.equal(r.status, 0, r.stderr);
  });
});
