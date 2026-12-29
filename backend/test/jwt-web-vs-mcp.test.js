import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateToken, verifyToken } from '../src/services/jwtService.js';
import { issueAccessToken } from '../src/mcp/jwt.js';

test('web session token is accepted', () => {
  const t = generateToken({ id: 'u1', email: 'a@example.org', name: 'A', role: 'user' });
  assert.equal(verifyToken(t).sub, 'u1');
});

test('MCP access token with the same secret is refused by the web API', async () => {
  const t = await issueAccessToken('https://example.org', 'https://example.org/mcp', 'staff-user', 'client', 'mcp');
  assert.throws(() => verifyToken(t), /not a web session token/);
});
