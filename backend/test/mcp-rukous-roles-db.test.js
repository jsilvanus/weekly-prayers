// Database-backed checks for the Rukous MCP role. Runs only when
// TEST_DATABASE_URL is set (a throwaway Postgres with the migrations applied).
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import express from 'express';
import { SignJWT, importJWK, createLocalJWKSet } from 'jose';

const DB_URL = process.env.TEST_DATABASE_URL;
const ISSUER = 'https://id.riihimaenseurakunta.fi/tunnus';

describe('Rukous MCP stored roles', { skip: !DB_URL && 'TEST_DATABASE_URL not set' }, () => {
  let router, setRemoteJWKS, pool, query;
  let privateKeyObj, localJWKS, server, serverUrl;

  before(async () => {
    process.env.DATABASE_URL = DB_URL;
    ({ default: pool, query } = await import('../src/config/database.js'));
    ({ default: router, setRemoteJWKS } = await import('../src/mcp/routes.js'));

    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = privateKey.export({ format: 'jwk' });
    privateKeyObj = await importJWK({ ...jwk, kid: 'db-test-key', alg: 'RS256' }, 'RS256');
    localJWKS = createLocalJWKSet({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'db-test-key', alg: 'RS256', use: 'sig' }] });

    const app = express();
    app.use(express.json());
    app.use(router);
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        serverUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
    process.env.MCP_PUBLIC_URL = serverUrl;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  beforeEach(async () => {
    setRemoteJWKS(localJWKS, ISSUER);
    await query('DELETE FROM users WHERE oidc_sub LIKE $1 OR email LIKE $2', ['roletest-%', '%@roletest.invalid']);
    await query(
      `INSERT INTO users (oidc_sub, email, name, role) VALUES
       ('roletest-admin', 'admin@roletest.invalid', 'Stored admin', 'admin'),
       ('roletest-worker', 'worker@roletest.invalid', 'Stored worker', 'worker')`
    );
  });

  async function mint(sub, groups, email) {
    const claims = { name: 'Testi', groups, scope: 'mcp' };
    if (email) claims.email = email;
    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'db-test-key' })
      .setSubject(sub)
      .setIssuer(ISSUER)
      .setAudience([`${serverUrl}/mcp`, serverUrl])
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(privateKeyObj);
  }

  async function toolsList(token) {
    const res = await fetch(`${serverUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 })
    });
    assert.equal(res.status, 200);
    return res.text();
  }

  async function storedRole(sub) {
    const r = await query('SELECT role, oidc_sub FROM users WHERE oidc_sub = $1', [sub]);
    return r.rows[0];
  }

  test('stored admin with no groups gets no admin tools, and the stored role stays admin', async () => {
    const text = await toolsList(await mint('roletest-admin', []));
    assert.ok(!text.includes('update_parish_settings'));
    assert.deepEqual(await storedRole('roletest-admin'), { role: 'admin', oidc_sub: 'roletest-admin' });
  });

  test('stored worker with a role claim and no groups gets no staff tools, and stored role is unchanged', async () => {
    const token = await new SignJWT({ name: 'Testi', role: 'admin', scope: 'mcp' })
      .setProtectedHeader({ alg: 'RS256', kid: 'db-test-key' })
      .setSubject('roletest-worker')
      .setIssuer(ISSUER)
      .setAudience([`${serverUrl}/mcp`, serverUrl])
      .setIssuedAt().setExpirationTime('1h')
      .sign(privateKeyObj);
    const text = await toolsList(token);
    assert.ok(!text.includes('get_pending_prayers'));
    assert.ok(!text.includes('update_parish_settings'));
    assert.equal((await storedRole('roletest-worker')).role, 'worker');
  });

  test('a caller whose rukous admin group is removed loses admin tools on the next call', async () => {
    const withGroup = await toolsList(await mint('roletest-worker', ['parish/riihimaki/rukous-admin']));
    assert.ok(withGroup.includes('update_parish_settings'));
    const without = await toolsList(await mint('roletest-worker', []));
    assert.ok(!without.includes('update_parish_settings'));
    assert.equal((await storedRole('roletest-worker')).role, 'worker');
  });

  test('an email match on a row with another oidc_sub is not used', async () => {
    const other = await query(
      `INSERT INTO users (oidc_sub, email, name, role) VALUES ('roletest-other', 'shared@roletest.invalid', 'Other', 'worker') RETURNING id`
    );
    const otherId = other.rows[0].id;
    // A UUID sub, so the id lookup runs and the email lookup is reached.
    const newSub = randomUUID();
    const res = await fetch(`${serverUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Authorization': `Bearer ${await mint(newSub, ['parish/riihimaki/rukous-admin'], 'shared@roletest.invalid')}`
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        id: 2,
        params: {
          name: 'submit_public_prayer',
          arguments: { content: 'Kiitos hyvästä viikosta ja rauhasta', startDate: '2026-12-28', endDate: '2027-01-03' }
        }
      })
    });
    assert.equal(res.status, 200);
    await res.text();
    // The call must not store anything under the other account's id.
    const stored = await query('SELECT COUNT(*)::int AS n FROM prayer_requests WHERE user_id = $1', [otherId]);
    assert.equal(stored.rows[0].n, 0);
    const other2 = await query('SELECT role, oidc_sub FROM users WHERE id = $1', [otherId]);
    assert.deepEqual(other2.rows, [{ role: 'worker', oidc_sub: 'roletest-other' }]);
  });
});
