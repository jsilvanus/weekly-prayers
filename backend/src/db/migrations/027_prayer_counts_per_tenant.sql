-- Prayer counter per tenant (parish). Idempotent: safe to run more than once.
--
-- prayer_counts.tenant_id exists since migration 008, but the original UNIQUE(week_number, year)
-- kept one shared count per week for all tenants. Rows without a tenant are assigned to the default
-- tenant, then uniqueness moves to (tenant_id, week_number, year).

UPDATE prayer_counts
SET tenant_id = (
    SELECT id FROM tenants WHERE slug IN ('riihimaki', 'tuomiokirkko') ORDER BY (slug = 'riihimaki') DESC LIMIT 1
)
WHERE tenant_id IS NULL;

ALTER TABLE prayer_counts DROP CONSTRAINT IF EXISTS prayer_counts_week_number_year_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_prayer_counts_tenant_week_year
    ON prayer_counts (tenant_id, week_number, year);
