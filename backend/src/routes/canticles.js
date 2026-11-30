import { Router } from 'express';
import { listCanticles, getCanticle } from '../services/canticleService.js';

const router = Router();

// GET /api/canticles - gospel canticles (Benedictus, Magnificat, Nunc dimittis)
router.get('/', (req, res) => {
  res.json({ canticles: listCanticles() });
});

// GET /api/canticles/:id?tone=1..8|pe - one canticle with text and notation status for a tone
router.get('/:id', (req, res, next) => {
  try {
    res.json(getCanticle(req.params.id, { tone: req.query.tone ?? null }));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

export default router;
