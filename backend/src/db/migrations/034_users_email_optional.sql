-- Migration 034: a user may have no email address.
--
-- The identity provider can omit the address (or mark it unverified). Such a
-- person is found by oidc_sub, never by an address, so the column must allow NULL.
-- Earlier sign-ins stored a made-up "<sub>@oidc.local" address in its place; mail
-- must never be sent there, so those values become NULL.
-- UNIQUE stays: PostgreSQL allows any number of NULLs in a UNIQUE column.
-- Idempotent.

ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

UPDATE users SET email = NULL WHERE email LIKE '%@oidc.local';
