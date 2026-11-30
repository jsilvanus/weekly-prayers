import { Router } from 'express';
import { requireAuth } from '../middleware/authenticate.js';
import { requireWorker } from '../middleware/authorize.js';
import { fetchLectionaryFromAnno } from '../services/annoService.js';
import {
  CANTICLES,
  CANTICLE_KEYS,
  NOTATION_FORMATS,
  validateNotationInput,
  listNotations,
  upsertNotation,
  deleteNotation
} from '../services/canticleService.js';

const router = Router();

const unknownCanticle = (res) =>
  res.status(404).json({ error: { message: `Unknown canticle. Use one of: ${CANTICLE_KEYS.join(', ')}` } });

async function describe(key, notations) {
  const { lectionary } = await fetchLectionaryFromAnno(null);
  const canticle = lectionary?.[CANTICLES[key].hour]?.canticle || null;
  return {
    key,
    name: canticle?.name || CANTICLES[key].name,
    reference: canticle?.reference || null,
    text: canticle?.text || null,
    notations: notations.filter((n) => n.canticleKey === key)
  };
}

// GET /api/canticles - the gospel canticles with their text and notation versions (public)
router.get('/', async (req, res, next) => {
  try {
    const notations = await listNotations();
    const canticles = await Promise.all(CANTICLE_KEYS.map((k) => describe(k, notations)));
    res.json({ canticles, formats: NOTATION_FORMATS });
  } catch (err) {
    next(err);
  }
});

// GET /api/canticles/:key - one canticle (public)
router.get('/:key', async (req, res, next) => {
  try {
    if (!CANTICLES[req.params.key]) return unknownCanticle(res);
    res.json(await describe(req.params.key, await listNotations(req.params.key)));
  } catch (err) {
    next(err);
  }
});

// PUT /api/canticles/:key/notations - add or replace a notation (staff).
// Body: { tone, format, content | assetUrl, label?, sourceRef?, isDefault? }
router.put('/:key/notations', requireAuth, requireWorker, async (req, res, next) => {
  try {
    if (!CANTICLES[req.params.key]) return unknownCanticle(res);
    const { errors, value } = validateNotationInput(req.body || {});
    if (errors.length > 0) {
      return res.status(400).json({ error: { message: 'Virheelliset tiedot', details: errors } });
    }
    res.json({ notation: await upsertNotation(req.params.key, value, req.user?.id || null) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/canticles/:key/notations/:id - remove a notation (staff)
router.delete('/:key/notations/:id', requireAuth, requireWorker, async (req, res, next) => {
  try {
    if (!CANTICLES[req.params.key]) return unknownCanticle(res);
    const deleted = await deleteNotation(req.params.key, req.params.id);
    if (!deleted) return res.status(404).json({ error: { message: 'Notation not found' } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
