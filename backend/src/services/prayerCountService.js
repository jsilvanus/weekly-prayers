import { query } from '../db/index.js';
import { getTenantBySlugOrId, getTenantHierarchy } from './tenantService.js';

/**
 * Prayer counter ("Rukoilin"-painike), scoped to one tenant (parish).
 * Counts are per tenant, per year and per week. Only numbers are stored, never prayer text.
 */

/**
 * Resolve a tenant from a UUID or slug. Without an identifier, or when it doesn't match,
 * fall back to the top-level tenant, as the rest of the app does.
 * @param {string|null|undefined} identifier
 * @returns {Promise<string|null>} tenant UUID
 */
export async function resolveCountTenantId(identifier) {
  if (identifier) {
    const t = await getTenantBySlugOrId(identifier);
    if (t?.id) return t.id;
  }
  const hierarchy = await getTenantHierarchy(null);
  return hierarchy?.tenant?.id || null;
}

/** Count for one week of one tenant. */
export async function getWeekCount(tenantId, week, year) {
  const res = await query(
    'SELECT count FROM prayer_counts WHERE tenant_id = $1 AND week_number = $2 AND year = $3',
    [tenantId, week, year]
  );
  return res.rows[0]?.count || 0;
}

/** Sum over all weeks of one year for one tenant. */
export async function getYearCount(tenantId, year) {
  const res = await query(
    'SELECT COALESCE(SUM(count), 0)::int AS total FROM prayer_counts WHERE tenant_id = $1 AND year = $2',
    [tenantId, year]
  );
  return res.rows[0]?.total || 0;
}

/** Add one to the given week of one tenant and return the new count. */
export async function incrementWeekCount(tenantId, week, year) {
  const res = await query(
    `INSERT INTO prayer_counts (tenant_id, week_number, year, count, updated_at)
     VALUES ($1, $2, $3, 1, NOW())
     ON CONFLICT (tenant_id, year, week_number)
     DO UPDATE SET count = prayer_counts.count + 1, updated_at = NOW()
     RETURNING count`,
    [tenantId, week, year]
  );
  return res.rows[0].count;
}

/**
 * Week and year totals for one tenant, plus the weekly counts of the year (for the admin view).
 * @returns {Promise<{week:number, year:number, weekCount:number, yearCount:number, weeks:Array<{week:number,count:number}>}>}
 */
export async function getPrayerStats(tenantId, week, year) {
  const [weekCount, yearCount, weeksRes] = await Promise.all([
    getWeekCount(tenantId, week, year),
    getYearCount(tenantId, year),
    query(
      'SELECT week_number AS week, count FROM prayer_counts WHERE tenant_id = $1 AND year = $2 ORDER BY week_number',
      [tenantId, year]
    ),
  ]);
  return {
    week,
    year,
    weekCount,
    yearCount,
    weeks: weeksRes.rows.map((r) => ({ week: r.week, count: r.count })),
  };
}
