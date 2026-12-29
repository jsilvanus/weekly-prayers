// Only a same-site path may be used after sign-in. Anything else falls back to "/".
// Accepts "/a/b?x=1"; refuses "//host", backslashes, "#", whitespace, control characters, absolute URLs.
export function safeReturnUrl(raw) {
  if (typeof raw !== 'string') return '/';
  if (!/^\/(?!\/)[^\s\\#\u0000-\u001f\u007f]*$/.test(raw)) return '/';
  return raw;
}
