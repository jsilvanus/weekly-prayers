import { query } from '../db/index.js';
import { getTenantBySlugOrId } from './tenantService.js';
import { getCurrentWeekInfoForTenant } from '../utils/weekHelper.js';

/**
 * Resolve a tenant slug or id to a tenant row. Falls back to the default tenant
 * (DEFAULT_TENANT_SLUG, then riihimaki / tuomiokirkko) so a count is never stored without a tenant.
 */
export async function resolveCountTenant(identifier = null) {
  let tenant = identifier ? await getTenantBySlugOrId(identifier) : null;
  if (!tenant) tenant = await getTenantBySlugOrId(process.env.DEFAULT_TENANT_SLUG || 'riihimaki');
  if (!tenant) tenant = await getTenantBySlugOrId('tuomiokirkko');
  return tenant || null;
}

export async function getWeekCount(tenantId, week, year) {
  const res = await query(
    'SELECT count FROM prayer_counts WHERE tenant_id = $1 AND week_number = $2 AND year = $3',
    [tenantId, week, year]
  );
  return res.rows[0]?.count || 0;
}

/** Add one prayer to the tenant's count for the tenant's current week. Returns { week, year, count }. */
export async function incrementCurrentWeek(tenantIdentifier = null) {
  const tenant = await resolveCountTenant(tenantIdentifier);
  if (!tenant) throw new Error('Seurakuntaa ei löytynyt');
  const { week, year } = await getCurrentWeekInfoForTenant(tenant.id);
  const res = await query(
    `INSERT INTO prayer_counts (tenant_id, week_number, year, count, updated_at)
     VALUES ($1, $2, $3, 1, NOW())
     ON CONFLICT (tenant_id, week_number, year)
     DO UPDATE SET count = prayer_counts.count + 1, updated_at = NOW()
     RETURNING count`,
    [tenant.id, week, year]
  );
  return { week, year, count: res.rows[0].count };
}

/**
 * Pure: build the stats payload from per-week rows [{ week_number, count }] of one year.
 * weeks has one entry per week 1..lastWeek (zero-filled) so the UI can render a complete series.
 */
export function summarizeYear(rows, week, year) {
  const byWeek = new Map(rows.map((r) => [Number(r.week_number), Number(r.count)]));
  const lastWeek = Math.max(Number(week) || 0, ...byWeek.keys(), 0);
  const weeks = [];
  for (let w = 1; w <= lastWeek; w += 1) weeks.push({ week: w, count: byWeek.get(w) || 0 });
  const yearTotal = weeks.reduce((sum, w) => sum + w.count, 0);
  return { week, year, weekCount: byWeek.get(Number(week)) || 0, yearCount: yearTotal, weeks };
}

/** Counts for the tenant's current week and the whole of the tenant's current week-year. */
export async function getTenantStats(tenantIdentifier = null) {
  const tenant = await resolveCountTenant(tenantIdentifier);
  if (!tenant) throw new Error('Seurakuntaa ei löytynyt');
  const { week, year } = await getCurrentWeekInfoForTenant(tenant.id);
  const res = await query(
    'SELECT week_number, count FROM prayer_counts WHERE tenant_id = $1 AND year = $2 ORDER BY week_number',
    [tenant.id, year]
  );
  return { tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name }, ...summarizeYear(res.rows, week, year) };
}
