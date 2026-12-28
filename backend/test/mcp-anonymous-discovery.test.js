import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import router, { isAnonymousDiscoveryRequest, ANONYMOUS_DISCOVERY_METHODS } from '../src/mcp/routes.js';
import { clearMemoryStores } from '../src/mcp/store.js';
import { issueAccessToken } from '../src/mcp/jwt.js';

const ACCEPT = 'application/json, text/event-stream';

describe('MCP anonymous discovery (no token)', () => {
  let app;
  let server;
  let serverUrl;

  before(async () => {
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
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
    process.env.MCP_PUBLIC_URL = serverUrl;
  });

  const post = (body, headers = {}) => fetch(`${serverUrl}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: ACCEPT, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });

  // Parse a JSON or SSE response body into the JSON-RPC message(s).
  async function readRpc(res) {
    const text = await res.text();
    const dataLines = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
    if (dataLines.length) return JSON.parse(dataLines[0]);
    return JSON.parse(text);
  }

  const tokenFor = (sub) => issueAccessToken(serverUrl, `${serverUrl}/mcp`, sub, 'test-client', 'mcp');

  test('classifier accepts only the allowed discovery methods', () => {
    assert.deepEqual([...ANONYMOUS_DISCOVERY_METHODS].sort(), [
      'initialize', 'notifications/initialized', 'ping', 'server/discover', 'tools/list'
    ]);
    assert.equal(isAnonymousDiscoveryRequest({ jsonrpc: '2.0', method: 'tools/list', id: 1 }), true);
    assert.equal(isAnonymousDiscoveryRequest({ jsonrpc: '2.0', method: 'tools/call', id: 1 }), false);
    assert.equal(isAnonymousDiscoveryRequest({ jsonrpc: '2.0', method: 'resources/list', id: 1 }), false);
    assert.equal(isAnonymousDiscoveryRequest({ jsonrpc: '2.0', method: 'prompts/get', id: 1 }), false);
    assert.equal(isAnonymousDiscoveryRequest({ jsonrpc: '2.0', id: 1 }), false);
    assert.equal(isAnonymousDiscoveryRequest(null), false);
    assert.equal(isAnonymousDiscoveryRequest('tools/list'), false);
    assert.equal(isAnonymousDiscoveryRequest([]), false);
    assert.equal(isAnonymousDiscoveryRequest([
      { jsonrpc: '2.0', method: 'tools/list', id: 1 },
      { jsonrpc: '2.0', method: 'ping', id: 2 }
    ]), true);
    assert.equal(isAnonymousDiscoveryRequest([
      { jsonrpc: '2.0', method: 'tools/list', id: 1 },
      { jsonrpc: '2.0', method: 'tools/call', id: 2, params: { name: 'get_current_prayers' } }
    ]), false);
  });

  test('anonymous tools/list works and returns names, descriptions and schemas only', async () => {
    const res = await post({ jsonrpc: '2.0', method: 'tools/list', id: 1 });
    assert.equal(res.status, 200);
    const rpc = await readRpc(res);
    assert.equal(rpc.id, 1);
    const tools = rpc.result.tools;
    const names = tools.map((t) => t.name);
    assert.ok(names.includes('get_current_prayers'));
    assert.ok(names.includes('get_daily_word'));
    // Role-gated tools ARE listed anonymously (aggregator catalogue); handlers still refuse anonymous calls.
    assert.ok(names.includes('get_pending_prayers'));
    assert.ok(names.includes('update_parish_settings'));
    for (const tool of tools) {
      assert.deepEqual(Object.keys(tool).filter((k) => !['name', 'title', 'description', 'inputSchema', 'outputSchema', 'annotations', '_meta', 'icons', 'execution'].includes(k)), []);
    }
    // No identity or session is exposed.
    assert.equal(res.headers.get('mcp-session-id'), null);
  });

  test('anonymous tools/call is rejected with 401 and the sign-in challenge', async () => {
    const res = await post({
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { name: 'get_current_prayers', arguments: {} },
      id: 2
    });
    assert.equal(res.status, 401);
    const challenge = res.headers.get('www-authenticate');
    assert.ok(challenge.includes(`resource_metadata="${serverUrl}/.well-known/oauth-protected-resource/mcp"`));
    assert.ok(challenge.includes('scope="mcp groups"'));
    assert.ok(!challenge.includes('error='));
  });

  test('non-discovery methods are rejected anonymously with 401', async () => {
    for (const method of ['resources/list', 'prompts/list', 'unknown/method']) {
      const res = await post({ jsonrpc: '2.0', method, id: 3 });
      assert.equal(res.status, 401, method);
    }
  });

  test('mixed batch (discovery + tools/call) is rejected with 401', async () => {
    const res = await post([
      { jsonrpc: '2.0', method: 'tools/list', id: 4 },
      { jsonrpc: '2.0', method: 'tools/call', params: { name: 'get_current_prayers', arguments: {} }, id: 5 }
    ]);
    assert.equal(res.status, 401);
  });

  test('all-discovery batch is answered anonymously', async () => {
    const res = await post([
      { jsonrpc: '2.0', method: 'ping', id: 6 },
      { jsonrpc: '2.0', method: 'tools/list', id: 7 }
    ]);
    assert.equal(res.status, 200);
  });

  test('server/discover gets a non-401 answer (JSON-RPC response, method-not-found is fine)', async () => {
    const res = await post({ jsonrpc: '2.0', method: 'server/discover', id: 8 });
    assert.notEqual(res.status, 401);
    const rpc = await readRpc(res);
    assert.equal(rpc.id, 8);
  });

  test('ping answers anonymously', async () => {
    const res = await post({ jsonrpc: '2.0', method: 'ping', id: 9 });
    assert.equal(res.status, 200);
    const rpc = await readRpc(res);
    assert.deepEqual(rpc.result, {});
  });

  test('a bad token is rejected even for tools/list (never treated as anonymous)', async () => {
    const res = await post({ jsonrpc: '2.0', method: 'tools/list', id: 10 }, { Authorization: 'Bearer bad.token.here' });
    assert.equal(res.status, 401);
    assert.ok(res.headers.get('www-authenticate').includes('error="invalid_token"'));
  });

  test('a valid token still gets the normal (authenticated) tools/list', async () => {
    const token = await tokenFor('anonymous');
    const res = await post({ jsonrpc: '2.0', method: 'tools/list', id: 12 }, { Authorization: `Bearer ${token}` });
    assert.equal(res.status, 200);
  });

  test('GET to /mcp is not answered anonymously', async () => {
    const res = await fetch(`${serverUrl}/mcp`, { method: 'GET', headers: { Accept: 'text/event-stream' } });
    assert.notEqual(res.status, 200);
  });

  test('anonymous request without a body is rejected', async () => {
    const res = await post('');
    assert.equal(res.status, 401);
  });
});

describe('createMcpServer tool registration by role', () => {
  const names = (server) => Object.keys(server._registeredTools).sort();
  const PUBLIC_ONLY = { id: 'u1', name: 'n', role: 'user', isAnonymous: false };

  test('anonymous discovery catalogue (listAll) contains staff and admin tools', async () => {
    const { createMcpServer } = await import('../src/mcp/server.js');
    const all = names(createMcpServer({ publicUrl: 'http://x', user: { id: null, role: 'public', isAnonymous: true }, listAll: true }));
    for (const tool of ['get_pending_prayers', 'approve_prayer', 'get_parish_settings', 'update_parish_settings', 'create_bishop_prayer']) {
      assert.ok(all.includes(tool), `missing ${tool}`);
    }
  });

  test('signed-in non-staff user list is unchanged (no staff tools, listAll off)', async () => {
    const { createMcpServer } = await import('../src/mcp/server.js');
    const plain = names(createMcpServer({ publicUrl: 'http://x', user: PUBLIC_ONLY }));
    assert.ok(!plain.includes('get_pending_prayers'));
    assert.ok(!plain.includes('update_parish_settings'));
    assert.ok(plain.includes('get_current_prayers'));
    const explicitOff = names(createMcpServer({ publicUrl: 'http://x', user: PUBLIC_ONLY, listAll: false }));
    assert.deepEqual(plain, explicitOff);
  });

  test('listAll does not grant access: a role-less caller is still refused by the handler', async () => {
    const { createMcpServer } = await import('../src/mcp/server.js');
    const server = createMcpServer({ publicUrl: 'http://x', user: { id: null, role: 'public', isAnonymous: true }, listAll: true });
    const tool = server._registeredTools['get_pending_prayers'];
    const out = await tool.handler({}, {});
    assert.equal(out.isError, true);
  });
});
