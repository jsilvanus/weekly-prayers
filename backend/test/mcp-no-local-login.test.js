import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import express from 'express';
import router from '../src/mcp/routes.js';
import { clearMemoryStores, saveRefreshToken, saveAuthorizationCode } from '../src/mcp/store.js';
import { issueAccessToken } from '../src/mcp/jwt.js';

const ACCEPT = 'application/json, text/event-stream';
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const CLIENT_ID = 'rukous-test-client';
const REDIRECT = 'http://localhost:8123/callback';

function oauthField(extra = {}) {
  const q = {
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    state: 'st',
    ...extra
  };
  return Buffer.from(new URLSearchParams(q).toString()).toString('base64url');
}

describe('Rukous MCP: no password or email sign-in, staff only through Tunnus', () => {
  let server;
  let base;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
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

  beforeEach(() => {
    clearMemoryStores();
  });

  const authorizeGet = () => fetch(
    `${base}/oauth/authorize?` + new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT,
      code_challenge: CHALLENGE,
      code_challenge_method: 'S256',
      state: 'st'
    }),
    { redirect: 'manual' }
  );

  const authorizePost = (fields) => fetch(`${base}/oauth/authorize`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString()
  });

  // Point 1: the local sign-in form is gone.
  test('1. authorize page has no email or password login form', async () => {
    const res = await authorizeGet();
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(!html.includes('name="password"'), 'no password field');
    assert.ok(!html.includes('name="email"'), 'no email field');
    assert.ok(!html.includes('value="login"'), 'no login action');
    assert.ok(html.includes('value="anonymous"'), 'anonymous still offered');
    assert.ok(html.includes('value="oidc"'), 'Tunnus sign-in still offered');
  });

  test('1. posting action=login with a known email issues no consent ticket and no code', async () => {
    const res = await authorizePost({ oauth: oauthField(), action: 'login', email: 'admin@example.org', password: 'anything' });
    assert.equal(res.status, 400);
    const html = await res.text();
    assert.ok(!html.includes('name="ticket"'), 'no ticket form');
    assert.ok(!html.includes('Vahvista käyttöoikeus'), 'no consent page');
    assert.equal(res.headers.get('location'), null, 'no redirect with a code');
  });

  // Point 2: approve and deny cannot be reached without a ticket from a real Tunnus sign-in.
  test('2. approve with a forged or missing ticket is refused', async () => {
    const withForged = await authorizePost({ oauth: oauthField(), action: 'approve', ticket: 'eyJhbGciOiJIUzI1NiJ9.e30.x' });
    assert.equal(withForged.status, 400);
    assert.equal(withForged.headers.get('location'), null);

    const withoutTicket = await authorizePost({ oauth: oauthField(), action: 'approve' });
    assert.equal(withoutTicket.status, 400);
    assert.equal(withoutTicket.headers.get('location'), null);
  });

  test('2. deny cannot be used to bypass the flow either', async () => {
    const res = await authorizePost({ oauth: oauthField(), action: 'deny', ticket: 'x' });
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('location'), null);
  });

  // Point 3: staff HS256 tokens are refused at /mcp and at refresh.
  test('3. an HS256 token for a staff subject is refused at /mcp', async () => {
    const token = await issueAccessToken(base, `${base}/mcp`, 'staff-user-id', CLIENT_ID, 'mcp');
    const res = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: ACCEPT, authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    });
    assert.equal(res.status, 401);
    assert.match(res.headers.get('www-authenticate') || '', /invalid_token/);
  });

  test('3. an HS256 anonymous token is still accepted by /mcp', async () => {
    const token = await issueAccessToken(base, `${base}/mcp`, 'anonymous', CLIENT_ID, 'mcp');
    const res = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: ACCEPT, authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    });
    assert.notEqual(res.status, 401);
  });

  test('3. a refresh token issued to a staff subject is refused', async () => {
    await saveRefreshToken({
      token: 'staff-refresh-token',
      clientId: CLIENT_ID,
      subject: 'staff-user-id',
      scope: 'mcp',
      expires: Date.now() + 60_000
    });
    const res = await fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: 'staff-refresh-token', client_id: CLIENT_ID }).toString()
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'invalid_grant');
    assert.equal(body.access_token, undefined);
  });

  test('3. an authorization code for a staff subject cannot be exchanged for a token', async () => {
    await saveAuthorizationCode({
      code: 'staff-code',
      clientId: CLIENT_ID,
      redirectUri: REDIRECT,
      challenge: CHALLENGE,
      subject: 'staff-user-id',
      scope: 'mcp',
      expires: Date.now() + 60_000
    });
    const res = await fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: 'staff-code',
        code_verifier: VERIFIER,
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT
      }).toString()
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'invalid_grant');
    assert.equal(body.access_token, undefined);
  });
});
