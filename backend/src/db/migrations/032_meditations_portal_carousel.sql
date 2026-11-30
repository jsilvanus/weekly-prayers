-- Allow meditations to be lifted into the carousel ('carousel'), as devotions and holy-day overrides already can.
ALTER TABLE meditations DROP CONSTRAINT IF EXISTS meditations_portal_position_check;
ALTER TABLE meditations ADD CONSTRAINT meditations_portal_position_check
  CHECK (portal_position IN ('above', 'below', 'carousel') OR portal_position IS NULL);
