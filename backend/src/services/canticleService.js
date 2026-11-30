import { query } from '../db/index.js';

/** Gospel canticles and the hour each one is sung in (used to find the canticle text). */
export const CANTICLES = {
  benedictus: { name: 'Sakariaan kiitoslaulu (Benedictus)', hour: 'morning' },
  magnificat: { name: 'Marian kiitoslaulu (Magnificat)', hour: 'evening' },
  nunc_dimittis: { name: 'Simeonin kiitoslaulu (Nunc dimittis)', hour: 'night' }
};
export const CANTICLE_KEYS = Object.keys(CANTICLES);
export const NOTATION_FORMATS = ['abc', 'gabc', 'musicxml', 'svg', 'image'];

const MAX_CONTENT = 200000;

/** Map a canticle name from the liturgy data ("... (Benedictus)", "Nunc Dimittis") to its key, or null. */
export function canticleKeyFromName(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('benedictus')) return 'benedictus';
  if (n.includes('magnificat')) return 'magnificat';
  if (n.includes('nunc')) return 'nunc_dimittis';
  return null;
}

const blankToNull = (v) => (v == null || v === '' ? null : String(v).trim());

/**
 * Validate a notation payload. Returns { errors, value }.
 * Inline notation text (content) or an asset URL is required. Generated rows carry a generator name.
 */
export function validateNotationInput(input = {}) {
  const errors = [];
  const tone = String(input.tone ?? 'default').trim() || 'default';
  if (tone.length > 40) errors.push('tone must be at most 40 characters');

  if (!NOTATION_FORMATS.includes(input.format)) {
    errors.push(`format must be one of: ${NOTATION_FORMATS.join(', ')}`);
  }
  const content = input.content == null || input.content === '' ? null : String(input.content);
  const assetUrl = blankToNull(input.assetUrl);
  if (content === null && assetUrl === null) errors.push('content or assetUrl is required');
  if (content !== null && content.length > MAX_CONTENT) errors.push('content is too long');
  if (assetUrl !== null && !/^(https?:\/\/|\/)/i.test(assetUrl)) {
    errors.push('assetUrl must be an http(s) URL or a site path starting with /');
  }
  if (input.format === 'image' && assetUrl === null) errors.push('format image needs an assetUrl');
  const label = blankToNull(input.label);
  const sourceRef = blankToNull(input.sourceRef);
  if (label && label.length > 160) errors.push('label must be at most 160 characters');
  if (sourceRef && sourceRef.length > 160) errors.push('sourceRef must be at most 160 characters');

  const isGenerated = input.isGenerated === true;
  const generator = blankToNull(input.generator);
  if (isGenerated && !generator) errors.push('generated notations need a generator name');
  if (generator && generator.length > 60) errors.push('generator must be at most 60 characters');

  return {
    errors,
    value: {
      tone,
      label,
      format: input.format,
      content,
      assetUrl,
      sourceRef,
      isDefault: input.isDefault === true,
      isGenerated,
      generator
    }
  };
}

function rowToNotation(row) {
  return {
    id: row.id,
    canticleKey: row.canticle_key,
    tone: row.tone,
    label: row.label,
    format: row.format,
    content: row.content,
    assetUrl: row.asset_url,
    sourceRef: row.source_ref,
    isDefault: row.is_default,
    isGenerated: row.is_generated,
    generator: row.generator,
    updatedAt: row.updated_at
  };
}

export async function listNotations(canticleKey = null) {
  const res = canticleKey
    ? await query('SELECT * FROM canticle_notations WHERE canticle_key = $1 ORDER BY is_default DESC, tone, format', [canticleKey])
    : await query('SELECT * FROM canticle_notations ORDER BY canticle_key, is_default DESC, tone, format');
  return res.rows.map(rowToNotation);
}

/** Insert or replace the notation for (canticle, tone, format). Only one default per canticle. */
export async function upsertNotation(canticleKey, value, userId = null) {
  const res = await query(
    `INSERT INTO canticle_notations
       (canticle_key, tone, label, format, content, asset_url, source_ref, is_default, is_generated, generator, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (canticle_key, tone, format) DO UPDATE SET
       label = EXCLUDED.label, content = EXCLUDED.content, asset_url = EXCLUDED.asset_url,
       source_ref = EXCLUDED.source_ref, is_default = EXCLUDED.is_default,
       is_generated = EXCLUDED.is_generated, generator = EXCLUDED.generator, updated_at = NOW()
     RETURNING *`,
    [canticleKey, value.tone, value.label, value.format, value.content, value.assetUrl, value.sourceRef,
      value.isDefault, value.isGenerated, value.generator, userId]
  );
  const saved = res.rows[0];
  if (value.isDefault) {
    await query('UPDATE canticle_notations SET is_default = FALSE WHERE canticle_key = $1 AND id <> $2', [canticleKey, saved.id]);
  }
  return rowToNotation(saved);
}

export async function deleteNotation(canticleKey, id) {
  const res = await query('DELETE FROM canticle_notations WHERE id = $1 AND canticle_key = $2', [id, canticleKey]);
  return res.rowCount > 0;
}

/**
 * Pure: add `notations` (and the default ABC as `notation_abc`) to the canticles of an hours object.
 * @param {object} hours - liturgy hours keyed by hour name, each possibly with a `canticle`
 * @param {Array} notations - rows as returned by listNotations()
 */
export function attachNotations(hours, notations) {
  if (!hours || typeof hours !== 'object') return hours;
  const byKey = new Map();
  for (const n of notations || []) {
    if (!byKey.has(n.canticleKey)) byKey.set(n.canticleKey, []);
    byKey.get(n.canticleKey).push(n);
  }
  const out = {};
  for (const [hourKey, hour] of Object.entries(hours)) {
    const key = canticleKeyFromName(hour?.canticle?.name);
    if (!hour?.canticle || !key) {
      out[hourKey] = hour;
      continue;
    }
    const list = byKey.get(key) || [];
    const abc = list.find((n) => n.format === 'abc' && n.content && n.isDefault)
      || list.find((n) => n.format === 'abc' && n.content);
    out[hourKey] = {
      ...hour,
      canticle: {
        ...hour.canticle,
        key,
        notations: list,
        ...(abc ? { notation_abc: abc.content } : {})
      }
    };
  }
  return out;
}

/** attachNotations with the stored notations; the hours are returned unchanged if the lookup fails. */
export async function withStoredNotations(hours) {
  try {
    return attachNotations(hours, await listNotations());
  } catch {
    return hours;
  }
}
