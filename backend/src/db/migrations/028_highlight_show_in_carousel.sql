-- Migration 028: Per-item option to show a highlighted prayer in the portal carousel.
-- Idempotent: safe to run more than once. Only meaningful while highlight_priority > 0;
-- the highlight endpoint clears the flag when a highlight is removed.

ALTER TABLE prayer_requests
ADD COLUMN IF NOT EXISTS show_in_carousel BOOLEAN NOT NULL DEFAULT FALSE;
