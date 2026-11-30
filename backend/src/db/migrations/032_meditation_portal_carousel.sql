-- Allow lifting a meditation into the portal carousel (portal_position = 'carousel'). Idempotent.
-- Migration 020 limited meditations.portal_position to 'above' / 'below' with a CHECK, so setting
-- 'carousel' failed at the database. The other lifted items have no such constraint.

ALTER TABLE meditations DROP CONSTRAINT IF EXISTS meditations_portal_position_check;

ALTER TABLE meditations
ADD CONSTRAINT meditations_portal_position_check
CHECK (portal_position IN ('above', 'below', 'carousel') OR portal_position IS NULL);
