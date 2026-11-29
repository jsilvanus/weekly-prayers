/**
 * Pyhäpäivä (holy day) time, place and role helpers.
 *
 * - Tenant role list: `tenants.pyhapaiva_roles` (JSONB array of role names).
 *   NULL means "never configured" and resolves to DEFAULT_PYHAPAIVA_ROLES.
 * - Per-day roles: `holy_day_overrides.roles` (JSONB array of { name, holder }).
 * - Per-day time/place: `holy_day_overrides.time` ("HH:MM") and `.place` (free text).
 */

export const DEFAULT_PYHAPAIVA_ROLES = Object.freeze(['Pappi', 'Lukija', 'Kanttori', 'Saarnaaja']);

export const PYHAPAIVA_LIMITS = Object.freeze({
  maxRoles: 20,
  maxRoleNameLength: 80,
  maxHolderLength: 120,
  maxPlaceLength: 200
});

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Validation failure; the error handler maps `status` 400 to the response. */
export class PyhapaivaValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Normalise a list of role names: trims, drops empties, removes case-insensitive duplicates.
 * Throws PyhapaivaValidationError when the list is malformed or exceeds the limits.
 */
export function normalizeRoleNames(value) {
  const list = toArray(value);
  if (!list) {
    throw new PyhapaivaValidationError('Roolilista on virheellinen.');
  }
  const seen = new Set();
  const result = [];
  for (const item of list) {
    if (typeof item !== 'string') {
      throw new PyhapaivaValidationError('Roolin nimen on oltava teksti.');
    }
    const name = item.trim();
    if (!name) continue;
    if (name.length > PYHAPAIVA_LIMITS.maxRoleNameLength) {
      throw new PyhapaivaValidationError(`Roolin nimi saa olla enintään ${PYHAPAIVA_LIMITS.maxRoleNameLength} merkkiä.`);
    }
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  if (result.length > PYHAPAIVA_LIMITS.maxRoles) {
    throw new PyhapaivaValidationError(`Rooleja voi olla enintään ${PYHAPAIVA_LIMITS.maxRoles}.`);
  }
  return result;
}

/**
 * Effective tenant role list: the configured list, or the defaults when none is configured (NULL).
 * An explicitly empty list stays empty.
 */
export function resolveTenantRoleNames(stored) {
  if (stored === null || stored === undefined) return [...DEFAULT_PYHAPAIVA_ROLES];
  const list = toArray(stored);
  if (!list) return [...DEFAULT_PYHAPAIVA_ROLES];
  return list.filter((n) => typeof n === 'string' && n.trim() !== '').map((n) => n.trim());
}

/** Accepts "HH:MM" (24 h). Empty input means no time and returns null. */
export function normalizeTime(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === '') return null;
  if (!TIME_PATTERN.test(text)) {
    throw new PyhapaivaValidationError('Kellonajan on oltava muodossa HH:MM (esim. 10:00).');
  }
  return text;
}

/** Free-text place. Empty input returns null. */
export function normalizePlace(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === '') return null;
  if (text.length > PYHAPAIVA_LIMITS.maxPlaceLength) {
    throw new PyhapaivaValidationError(`Paikka saa olla enintään ${PYHAPAIVA_LIMITS.maxPlaceLength} merkkiä.`);
  }
  return text;
}

/**
 * Per-day role holders. Rows without a role name are dropped; holder may be empty.
 */
export function normalizeDayRoles(value) {
  if (value === null || value === undefined) return null;
  const list = toArray(value);
  if (!list) {
    throw new PyhapaivaValidationError('Pyhäpäivän roolit ovat virheelliset.');
  }
  const result = [];
  for (const row of list) {
    if (!row || typeof row !== 'object') {
      throw new PyhapaivaValidationError('Pyhäpäivän roolit ovat virheelliset.');
    }
    const name = String(row.name ?? '').trim();
    if (!name) continue;
    const holder = String(row.holder ?? '').trim();
    if (name.length > PYHAPAIVA_LIMITS.maxRoleNameLength) {
      throw new PyhapaivaValidationError(`Roolin nimi saa olla enintään ${PYHAPAIVA_LIMITS.maxRoleNameLength} merkkiä.`);
    }
    if (holder.length > PYHAPAIVA_LIMITS.maxHolderLength) {
      throw new PyhapaivaValidationError(`Roolin hoitaja saa olla enintään ${PYHAPAIVA_LIMITS.maxHolderLength} merkkiä.`);
    }
    result.push({ name, holder });
  }
  if (result.length > PYHAPAIVA_LIMITS.maxRoles) {
    throw new PyhapaivaValidationError(`Rooleja voi olla enintään ${PYHAPAIVA_LIMITS.maxRoles}.`);
  }
  return result;
}

/** Day roles seeded from the tenant's role names, with empty holders. */
export function seedDayRoles(roleNames) {
  return roleNames.map((name) => ({ name, holder: '' }));
}
