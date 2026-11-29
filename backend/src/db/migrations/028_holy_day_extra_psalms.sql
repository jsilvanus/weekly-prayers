-- Migration 028: Optional extra psalms (slots 2 and 3) for parish holy day overrides.
-- Slot 1 remains the catalogue/Anno psalm; this column holds up to two staff-entered psalms
-- as [{ "reference": "...", "text": "..." }, ...].

ALTER TABLE holy_day_overrides ADD COLUMN IF NOT EXISTS psalms_extra JSONB NOT NULL DEFAULT '[]'::jsonb;
