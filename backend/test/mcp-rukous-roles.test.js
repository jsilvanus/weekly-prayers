import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import express from 'express';
import { SignJWT, importJWK, createLocalJWKSet } from 'jose';
import router, { setRemoteJWKS, rukousRoleFromGroups } from '../src/mcp/routes.js';
import { clearMemoryStores } from '../src/mcp/store.js';

const ISSUER = 'https://id.riihimaenseurakunta.fi/tunnus';

describe('Rukous MCP role comes from this app\'s groups only', () => {
  test('pure mapping: own rukous groups give the role', () => {
    assert.equal(rukousRoleFromGroups(['parish/riihimaki/rukous-admin']), 'admin');
    assert.equal(rukousRoleFromGroups(['parish/riihimaki/rukous-worker']), 'worker');
  });

  test('pure mapping: an admin of another app is not an admin here', () => {
    assert.equal(rukousRoleFromGroups(['parish/riihimaki/sissi-admin']), 'user');
    assert.equal(rukousRoleFromGroups(['parish/riihimaki/sissi-operate', 'parish/riihimaki/admin']), 'user');
  });

  test('pure mapping: no groups or missing groups give no staff role', () => {
    assert.equal(rukousRoleFromGroups([]), 'user');
    assert.equal(rukousRoleFromGroups(undefined), 'user');
    assert.equal(rukousRoleFromGroups('parish/riihimaki/rukous-admin'), 'user');
  });

  describe('POST /mcp with a Tunnus RS256 token', () => {
    let rsaPrivateKeyJwk;
    let localJWKS;
    let server;
    let serverUrl;
    let privateKeyObj;

    before(async () => {
      const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
      const pubJwk = publicKey.export({ format: 'jwk' });
      rsaPrivateKeyJwk = privateKey.export({ format: 'jwk' });
      rsaPrivateKeyJwk.kid = 'rukous-role-test-key';
      rsaPrivateKeyJwk.alg = 'RS256';
      localJWKS = createLocalJWKSet({ keys: [{ ...pubJwk, kid: 'rukous-role-test-key', alg: 'RS256', use: 'sig' }] });
      privateKeyObj = await importJWK(rsaPrivateKeyJwk, 'RS256');

      const app = express();
      app.use(express.json());
      app.use(router);
      await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', () => {
          serverUrl = `http://127.0.0.1:${server.address().port}`;
          resolve();
        });
      });
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    beforeEach(() => {
      clearMemoryStores();
      setRemoteJWKS(localJWKS, ISSUER);
      process.env.MCP_PUBLIC_URL = serverUrl;
    });

    async function mint(groups, extra = {}) {
      return new SignJWT({ email: 'x@example.invalid', name: 'Testi', groups, scope: 'mcp', ...extra })
        .setProtectedHeader({ alg: 'RS256', kid: 'rukous-role-test-key' })
        .setSubject(`sub-${Math.random().toString(36).slice(2)}`)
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

    // update_parish_settings is registered only for admins (see server.js).
    test('admin of another app gets no admin tools here', async () => {
      const text = await toolsList(await mint(['parish/riihimaki/sissi-admin', 'parish/riihimaki/admin']));
      assert.ok(!text.includes('update_parish_settings'));
      assert.ok(!text.includes('set_holy_day_override'));
    });

    test('own rukous admin gets admin tools', async () => {
      const text = await toolsList(await mint(['parish/riihimaki/rukous-admin']));
      assert.ok(text.includes('update_parish_settings'));
    });

    test('token with no groups but a role claim gets no staff rights', async () => {
      const text = await toolsList(await mint([], { role: 'admin' }));
      assert.ok(!text.includes('update_parish_settings'));
      assert.ok(!text.includes('get_pending_prayers'));
    });
  });
});
