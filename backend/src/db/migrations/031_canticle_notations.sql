-- Notation versions of the gospel canticles (Benedictus, Magnificat, Nunc dimittis). Idempotent.
--
-- The canticle TEXT stays where it is (the liturgy data served by /api/bible/hours). This table holds
-- the sung/notated versions: one row per canticle, tone (savelma) and format. Staff upload them later;
-- the API is ready for them now.
--
-- is_generated / generator are reserved for the planned automatic Gregorian setting of a canticle in a
-- tone other than the supplied ones: generated rows will be stored here with is_generated = TRUE.

CREATE TABLE IF NOT EXISTS canticle_notations (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canticle_key  VARCHAR(20)  NOT NULL CHECK (canticle_key IN ('benedictus', 'magnificat', 'nunc_dimittis')),
    tone          VARCHAR(40)  NOT NULL DEFAULT 'default',
    label         VARCHAR(160) NULL,
    format        VARCHAR(12)  NOT NULL CHECK (format IN ('abc', 'gabc', 'musicxml', 'svg', 'image')),
    content       TEXT         NULL,
    asset_url     TEXT         NULL,
    source_ref    VARCHAR(160) NULL,
    is_default    BOOLEAN      NOT NULL DEFAULT FALSE,
    is_generated  BOOLEAN      NOT NULL DEFAULT FALSE,
    generator     VARCHAR(60)  NULL,
    created_by    UUID         NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT canticle_notations_has_payload CHECK (content IS NOT NULL OR asset_url IS NOT NULL),
    CONSTRAINT canticle_notations_unique UNIQUE (canticle_key, tone, format)
);

CREATE INDEX IF NOT EXISTS idx_canticle_notations_key ON canticle_notations (canticle_key);
