-- Pyhäpäivä: time and place per holy day, per-day role holders, and a per-tenant role list.
-- Idempotent: safe to run more than once.
--
-- holy_day_overrides.time   "HH:MM" (validated in the application)
-- holy_day_overrides.place  free text
-- holy_day_overrides.roles  JSONB array of { "name": ..., "holder": ... }
-- tenants.pyhapaiva_roles   JSONB array of role names; NULL = not configured (defaults apply)

ALTER TABLE holy_day_overrides ADD COLUMN IF NOT EXISTS time TEXT;
ALTER TABLE holy_day_overrides ADD COLUMN IF NOT EXISTS place TEXT;
ALTER TABLE holy_day_overrides ADD COLUMN IF NOT EXISTS roles JSONB;

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS pyhapaiva_roles JSONB;
