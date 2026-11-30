import { GOSPEL_CANTICLES, DOXOLOGY, GREGORIAN_TONES } from '../data/canticles.js';

/**
 * Notation registry for gospel canticles. Each entry is one notation of one
 * canticle in one Gregorian tone: { canticleId, tone, format, source, data }.
 * Entries are added when the notation versions arrive; until then the registry
 * is empty and every canticle returns text only.
 */
const notations = [];

/** List the gospel canticles (text and hour, no notation). */
export function listCanticles() {
  return Object.values(GOSPEL_CANTICLES).map(({ id, title, reference, hour }) => ({
    id,
    title,
    reference,
    hour,
  }));
}

/** Validate a tone value; returns the normalised tone or throws. */
export function normaliseTone(tone) {
  const t = String(tone ?? '').trim().toLowerCase();
  if (!GREGORIAN_TONES.includes(t)) {
    const err = new Error(`Unknown tone: ${tone}. Use one of ${GREGORIAN_TONES.join(', ')}.`);
    err.status = 400;
    throw err;
  }
  return t;
}

/** Register one notation for a canticle and tone. Replaces an existing one. */
export function registerNotation({ canticleId, tone, format, source = null, data }) {
  if (!GOSPEL_CANTICLES[canticleId]) throw new Error(`Unknown canticle: ${canticleId}`);
  const t = normaliseTone(tone);
  if (!['musicxml', 'abc', 'lilypond', 'gabc'].includes(format)) {
    throw new Error(`Unsupported notation format: ${format}`);
  }
  const idx = notations.findIndex((n) => n.canticleId === canticleId && n.tone === t && n.format === format);
  const entry = { canticleId, tone: t, format, source, data };
  if (idx >= 0) notations[idx] = entry;
  else notations.push(entry);
  return entry;
}

/** Notations available for a canticle, optionally filtered by tone. */
export function notationsFor(canticleId, tone = null) {
  const t = tone == null ? null : normaliseTone(tone);
  return notations
    .filter((n) => n.canticleId === canticleId && (t == null || n.tone === t))
    .map(({ tone: nt, format, source }) => ({ tone: nt, format, source }));
}

/**
 * One canticle with its text, doxology and the notations for the requested tone.
 * When no notation exists for the tone, `gregorian.status` is 'missing'. Automatic
 * settings for other tones are a planned feature and are not generated here.
 */
export function getCanticle(canticleId, { tone = null } = {}) {
  const c = GOSPEL_CANTICLES[canticleId];
  if (!c) {
    const err = new Error(`Unknown canticle: ${canticleId}`);
    err.status = 404;
    throw err;
  }
  const wanted = tone == null ? null : normaliseTone(tone);
  const available = notationsFor(canticleId, wanted);
  return {
    id: c.id,
    title: c.title,
    reference: c.reference,
    hour: c.hour,
    antiphon: c.antiphon,
    verses: c.verses,
    doxology: c.doxology ? DOXOLOGY : null,
    gregorian: {
      tone: wanted,
      status: wanted == null ? 'not_requested' : available.length ? 'available' : 'missing',
      notations: available,
    },
  };
}

/** Test helper: clear the registry. */
export function _resetNotationsForTests() {
  notations.length = 0;
}
