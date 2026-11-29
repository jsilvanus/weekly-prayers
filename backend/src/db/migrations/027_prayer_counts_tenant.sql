-- Prayer counts per tenant (parish). Until now prayer_counts had one row per (week_number, year)
-- shared by all tenants. Idempotent: safe to run more than once.
--
-- Existing rows without a tenant are assigned to the top-level tenant (the same rule as
-- migration 008 used for the first install). The old unique key is replaced by (tenant_id, year,
-- week_number). NULLS NOT DISTINCT (PostgreSQL 15+, as in migration 026) keeps one row per key
-- even when tenant_id is NULL.

UPDATE prayer_counts
SET tenant_id = (SELECT id FROM tenants WHERE parent_id IS NULL ORDER BY created_at LIMIT 1)
WHERE tenant_id IS NULL
  AND EXISTS (SELECT 1 FROM tenants WHERE parent_id IS NULL);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'prayer_counts'::regclass
      AND conname = 'prayer_counts_week_number_year_key'
  ) THEN
    ALTER TABLE prayer_counts DROP CONSTRAINT prayer_counts_week_number_year_key;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS prayer_counts_tenant_year_week_key
  ON prayer_counts (tenant_id, year, week_number) NULLS NOT DISTINCT;
