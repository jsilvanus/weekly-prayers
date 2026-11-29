import { Router } from 'express';
import { requireAuth } from '../middleware/authenticate.js';
import { requireCoordinator } from '../middleware/authorize.js';
import { getCurrentWeekInfoForTenant } from '../utils/weekHelper.js';
import {
  resolveCountTenant,
  getWeekCount,
  incrementCurrentWeek,
  getTenantStats
} from '../services/prayerCountService.js';

const router = Router();

const tenantFromRequest = (req) =>
  req.query.tenant || req.query.tenantId || req.headers['x-tenant-id'] || req.body?.tenantId || null;

// GET /api/counts/stats - Week and year totals for the staff member's own tenant (coordinator+).
// Admins may pass ?tenant=<slug or id> to look at another tenant.
router.get('/stats', requireAuth, requireCoordinator, async (req, res, next) => {
  try {
    const identifier = req.user.role === 'admin' && (req.query.tenant || req.query.tenantId)
      ? (req.query.tenant || req.query.tenantId)
      : req.user.tenant_id;
    res.json(await getTenantStats(identifier));
  } catch (error) {
    next(error);
  }
});

// GET /api/counts/week/:week - Prayer count of a tenant for a specific week
router.get('/week/:week', async (req, res, next) => {
  try {
    const week = parseInt(req.params.week, 10);
    const year = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();
    const tenant = await resolveCountTenant(tenantFromRequest(req));
    res.json({ week, year, count: tenant ? await getWeekCount(tenant.id, week, year) : 0 });
  } catch (error) {
    next(error);
  }
});

// POST /api/counts/increment - Increment the tenant's prayer count for its current week
router.post('/increment', async (req, res, next) => {
  try {
    res.json(await incrementCurrentWeek(tenantFromRequest(req)));
  } catch (error) {
    next(error);
  }
});

// GET /api/counts - The tenant's current week count
router.get('/', async (req, res, next) => {
  try {
    const tenant = await resolveCountTenant(tenantFromRequest(req));
    const { week, year } = await getCurrentWeekInfoForTenant(tenant?.id || null);
    res.json({ week, year, count: tenant ? await getWeekCount(tenant.id, week, year) : 0 });
  } catch (error) {
    next(error);
  }
});

export default router;
