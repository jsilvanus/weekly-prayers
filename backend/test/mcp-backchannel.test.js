import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import express from 'express';
import { SignJWT, importJWK, createLocalJWKSet } from 'jose';
import router, { setRemoteJWKS } from '../src/mcp/routes.js';
import { clearMemoryStores } from '../src/mcp/store.js';

const ISSUER = 'https://id.riihimaenseurakunta.fi/tunnus';
const CLIENT = 'test-client';
process.env.OIDC_CLIENT_ID = CLIENT;
const EVENT = 'http://schemas.openid.net/event/backchannel-logout';

describe('backchannel logout token checks', () => {
  let server;
  let base;
  let key;

  before(async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pub = publicKey.export({ format: 'jwk' });
    const jwk = privateKey.export({ format: 'jwk' });
    jwk.kid = 'bc-test-key';
    jwk.alg = 'RS256';
    setRemoteJWKS(createLocalJWKSet({ keys: [{ ...pub, kid: 'bc-test-key', alg: 'RS256', use: 'sig' }] }), ISSUER);
    key = await importJWK(jwk, 'RS256');

    const app = express();
    app.use(express.json());
    app.use(router);
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        base = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const post = (logout_token) => fetch(`${base}/mcp/backchannel`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ logout_token })
  });

  const token = (claims) => new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'bc-test-key' })
    .setIssuer(ISSUER)
    .setAudience(CLIENT)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);

  test('a proper logout token is accepted', async () => {
    clearMemoryStores();
    const res = await post(await token({ sub: 'user-logout-1', events: { [EVENT]: {} } }));
    assert.equal(res.status, 200);
  });

  test('a token without the logout event is refused', async () => {
    const res = await post(await token({ sub: 'user-logout-2' }));
    assert.equal(res.status, 400);
  });

  test('a token for another audience is refused', async () => {
    clearMemoryStores();
    const res = await fetch(`${base}/mcp/backchannel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ logout_token: await new SignJWT({ sub: 'user-logout-aud', events: { [EVENT]: {} } })
        .setProtectedHeader({ alg: 'RS256', kid: 'bc-test-key' })
        .setIssuer(ISSUER).setAudience('some-other-client').setIssuedAt().setExpirationTime('5m').sign(key) })
    });
    assert.equal(res.status, 400);
  });

  test('a token with a nonce is refused', async () => {
    const res = await post(await token({ sub: 'user-logout-3', nonce: 'n', events: { [EVENT]: {} } }));
    assert.equal(res.status, 400);
  });
});
