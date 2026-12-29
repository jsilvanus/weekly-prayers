// Only a same-site path of the single-page app may be used after sign-in.
// Anything else falls back to "/". Refused: absolute and protocol-relative URLs, backslashes,
// "#", whitespace, control characters, dot segments, and the server's own routes, because
// the sign-in token is in the URL fragment and must not reach a redirecting server endpoint.
const SERVER_ROUTES = /^\/(api|oauth|mcp|\.well-known|docs)(\/|\?|$)/;

export function safeReturnUrl(raw) {
  if (typeof raw !== 'string') return '/';
  if (!/^\/(?!\/)[^\s\\#\u0000-\u001f\u007f]*$/.test(raw)) return '/';
  const path = raw.split('?')[0];
  if (path.split('/').some((seg) => seg === '.' || seg === '..')) return '/';
  if (SERVER_ROUTES.test(raw)) return '/';
  return raw;
}
