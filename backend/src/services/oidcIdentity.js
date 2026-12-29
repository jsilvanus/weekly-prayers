// Reads the person's address and display name from identity-provider claims.
//
// The address is taken only from `email`. `upn` and `preferred_username` are
// user-chosen or directory names and may look like someone's address, so they
// are never used for linking accounts. An address the provider marks as
// unverified (`email_verified === false`) is treated as absent.
// A person may have no address at all; then email is null and the account is
// found by subject (oidc_sub) only.

export const DEFAULT_DISPLAY_NAME = 'Käyttäjä';

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * @param {object} claims  ID token claims or verified access-token payload
 * @returns {{ email: string|null, name: string }}
 */
export function oidcIdentityFromClaims(claims = {}) {
  const email = claims.email_verified === false ? '' : clean(claims.email);
  // Linking and admin rules use this flag only. A missing claim is not verified.
  const emailVerified = claims.email_verified === true && !!email;
  const name = clean(claims.name)
    || clean(claims.given_name)
    || clean(claims.preferred_username)
    || email
    || DEFAULT_DISPLAY_NAME;
  return { email: email || null, emailVerified, name };
}
