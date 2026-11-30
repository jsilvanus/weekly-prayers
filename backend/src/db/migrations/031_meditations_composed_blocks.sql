-- Migration 031: every meditation is a composed page of building blocks.
--
-- The meditation page renders `blocks` only (same vocabulary as the hartaus
-- devotion page). Legacy per-meditation helper fields (beads, strands,
-- steps, breathingGuide) are no longer emitted by the API, so rows that were
-- saved with no blocks at all are brought into the block model here:
--   * NULL blocks become an empty array (column default is '[]').
--   * Rows with no blocks but with an introduction get that introduction
--     as a single `intro` block, so their text stays visible.
-- Built-in system templates with no blocks are filled at read time from the
-- code template of the same key (see normalizeMeditationRow).
-- Idempotent: only touches rows that are still empty.

UPDATE meditations
SET blocks = '[]'::jsonb
WHERE blocks IS NULL;

UPDATE meditations
SET blocks = jsonb_build_array(
      jsonb_build_object(
        'id', 'intro-' || id::text,
        'type', 'intro',
        'data', jsonb_build_object('title', title, 'content', introduction)
      )
    ),
    updated_at = NOW()
WHERE blocks = '[]'::jsonb
  AND COALESCE(BTRIM(introduction), '') <> '';
