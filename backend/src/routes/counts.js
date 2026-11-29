import { Router } from 'express';
import { requireAuth } from '../middleware/authenticate.js';
import { requireCoordinator } from '../middleware/authorize.js';
import { getCurrentWeekInfoForTenant } from '../utils/weekHelper.js';
import {
  resolveCountTenantId,
  getWeekCount,
  incrementWeekCount,
  getPrayerStats,
} from '../services/prayerCountService.js';

const router = Router();

// GET /api/counts/week/:week?year=&tenant= - Count for one week of a tenant
router.get('/week/:week', async (req, res, next) => {
  try {
    const week = parseInt(req.params.week, 10);
    const year = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();
    const tenantId = await resolveCountTenantId(req.query.tenant || req.query.tenantId || null);
    const count = tenantId ? await getWeekCount(tenantId, week, year) : 0;
    res.json({ week, year, count });
  } catch (error) {
    next(error);
  }
});

// POST /api/counts/increment - Add one to the current week of a tenant
router.post('/increment', async (req, res, next) => {
  try {
    const tenantCtx = req.body?.tenantId || req.query.tenant || null;
    const { week, year } = await getCurrentWeekInfoForTenant(tenantCtx);
    const tenantId = await resolveCountTenantId(tenantCtx);
    const count = await incrementWeekCount(tenantId, week, year);
    res.json({ week, year, count });
  } catch (error) {
    next(error);
  }
});

// GET /api/counts - Current week's count of a tenant
router.get('/', async (req, res, next) => {
  try {
    const tenantCtx = req.query.tenant || req.query.tenantId || null;
    const { week, year } = await getCurrentWeekInfoForTenant(tenantCtx);
    const tenantId = await resolveCountTenantId(tenantCtx);
    const count = tenantId ? await getWeekCount(tenantId, week, year) : 0;
    res.json({ week, year, count });
  } catch (error) {
    next(error);
  }
});

// GET /api/counts/stats - Staff: week and year totals with weekly breakdown for the caller's own parish (coordinator+)
router.get('/stats', requireAuth, requireCoordinator, async (req, res, next) => {
  try {
    const tenantCtx = req.user.tenant_id || null;
    const { week, year } = await getCurrentWeekInfoForTenant(tenantCtx);
    const tenantId = await resolveCountTenantId(tenantCtx);
    if (!tenantId) return res.json({ week, year, weekCount: 0, yearCount: 0, weeks: [] });
    res.json(await getPrayerStats(tenantId, week, year));
  } catch (error) {
    next(error);
  }
});

export default router;
