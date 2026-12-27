import { DEFAULT_SETTINGS, PERSONAL_SETTING_KEYS } from '../services/settingsService.js';

/**
 * Personal data in the MCP tools (docs/mcp-personal-data.md). An AI client sees
 * prayer texts only when a person has checked them, authors' names and contact
 * details are hidden, and settings and devotions show no people. Names written
 * inside a text are not recognised (see docs/mcp-personal-data.md).
 *
 * Every tool result and resource is built here field by field (allowlist), so a
 * new database column stays hidden until it is added to a view. Views accept
 * both camelCase (service output) and snake_case (SQL rows); see `pick`.
 *
 * The web UI and REST API do not use this module.
 */

// -- Masking -----------------------------------------------------------------

/** Parts that are kept as they are: UUIDs, ISO dates, d.m.yyyy dates and opening hours. */
const UUID = '[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}';
const ISO_DATE = '\\d{4}-\\d{2}-\\d{2}';
const FI_DATE = '\\d{1,2}\\.\\d{1,2}\\.\\d{4}';
const TIME_RANGE = '\\d{1,2}\\.\\d{2}\\s*[-\\u2013]\\s*\\d{1,2}\\.\\d{2}(?!\\d)';
/** Letters, digits and underscore, for words in the Unicode sense. */
const WORD = '\\p{L}\\p{N}_';
const EMAIL = `[${WORD}._%+-]+@[${WORD}-]+(?:\\.[${WORD}-]+)*\\.\\p{L}{2,}`;
/** One digit, with any run of separators before it (`/` is not one). */
const DIGIT = '(?:[ ()\\-.]*\\d)';
const PHONE = `(?<![${WORD}-])(?:\\+${DIGIT}{7,15}|00${DIGIT}{5,13}|\\(0${DIGIT}{6,14}|0${DIGIT}{6,14})(?![${WORD}-])`;
/** Finnish personal identity code (DDMMYY, century sign, three digits, check character). */
const PERSONAL_ID = `(?<![${WORD}])\\d{6}[-+A-FU-Y]\\d{3}[0-9A-Z](?![${WORD}])`;

const CONTACT = new RegExp(
  `(?<keep>${UUID}|${ISO_DATE}|${FI_DATE}|${TIME_RANGE})|(?<id>${PERSONAL_ID})|(?<email>${EMAIL})|(?<phone>${PHONE})`,
  'gu'
);

const HIDDEN_PART = /\[(?:email|phone|id) hidden\]/;
/** Values that are links or paths are not text: they are returned unchanged. */
const URL_LIKE = /^(?:https?:\/\/|\/[^\s]*$)/i;

/**
 * Masks email addresses, personal identity codes and phone numbers in free text.
 * UUIDs, dates and time ranges are kept.
 * @param {unknown} text
 * @returns {string}
 */
export function maskContacts(text) {
  return String(text).replace(CONTACT, (match, ...args) => {
    const groups = args[args.length - 1];
    if (groups.keep !== undefined) return match;
    if (groups.id !== undefined) return '[id hidden]';
    if (groups.email !== undefined) return '[email hidden]';
    return '[phone hidden]';
  });
}

/**
 * Applies maskContacts to every string in a value (objects and arrays included).
 * Links and absolute or site-relative paths are not changed.
 * @param {unknown} value
 * @returns {unknown}
 */
export function maskDeep(value) {
  if (typeof value === 'string') {
    return URL_LIKE.test(value.trim()) ? value : maskContacts(value);
  }
  if (Array.isArray(value)) return value.map(maskDeep);
  if (value instanceof Date) return value;
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, inner] of Object.entries(value)) out[key] = maskDeep(inner);
    return out;
  }
  return value;
}

/**
 * True when a value (string, array or object) already holds a mask such as
 * `[email hidden]`. Writes with such text are refused, so the mask cannot
 * overwrite the real value.
 * @param {unknown} value
 * @returns {boolean}
 */
export function findHiddenPart(value) {
  if (typeof value === 'string') return HIDDEN_PART.test(value);
  if (Array.isArray(value)) return value.some(findHiddenPart);
  if (value && typeof value === 'object') return Object.values(value).some(findHiddenPart);
  return false;
}

export const HIDDEN_TEXT_MESSAGE = 'Teksti sisältää piilotetun osan (text contains a hidden part); jätä kenttä pois tai muokkaa sitä verkkosovelluksessa. / The text contains a hidden part; leave the field out or edit it in the web app.';

// -- Errors ------------------------------------------------------------------

export const GENERIC_ERROR_MESSAGE = 'Tapahtui odottamaton virhe. / An unexpected error occurred.';

/**
 * Messages the app's services throw on purpose (validation and state checks).
 * Any other error, such as a database or network failure, becomes the generic message.
 */
const APP_MESSAGES = new Set([
  'Authentication required',
  'Target date (YYYY-MM-DD) is required',
  'Title is required',
  'Valid tenant required',
  'Designated author user ID is required when attributing to another user',
  'Designated author user account not found',
  'Meditation title is required',
  'Meditation not found',
  'Päivämäärä (target_date) on pakollinen.',
  'Seurakuntaa (tenant) ei voitu tunnistaa.'
]);

/**
 * The message an AI may see for a thrown error: app validation messages (with
 * contact details masked), or the generic message.
 * @param {unknown} err
 * @returns {string}
 */
export function safeErrorMessage(err) {
  const message = err && typeof err.message === 'string' ? err.message : '';
  if (err && err.name === 'ValidationError') return maskContacts(message);
  if (APP_MESSAGES.has(message)) return maskContacts(message);
  return GENERIC_ERROR_MESSAGE;
}

/**
 * Server-side log line for a failed tool. Database errors are logged by code
 * only (their text can repeat stored values); other errors by message.
 * @param {string} tool
 * @param {unknown} err
 */
export function logToolError(tool, err) {
  const detail = err && err.code ? `code ${err.code}` : (err && err.message) || 'unknown error';
  console.error(`MCP tool ${tool} failed: ${detail}`);
}

// -- Shared helpers ----------------------------------------------------------

/** First value that is not undefined, for camelCase service rows and snake_case SQL rows. */
function pick(row, ...keys) {
  if (!row) return undefined;
  for (const key of keys) {
    if (row[key] !== undefined) return row[key];
  }
  return undefined;
}

/** Only the three AI-visible category tokens of an AI flag reason (e.g. "name, email" from older rows is kept). */
function aiFlagTypes(value) {
  if (typeof value !== 'string') return null;
  const tokens = value.split(/[\s,]+/).filter((t) => /^[a-z_]+$/.test(t));
  return tokens.length > 0 ? tokens.join(', ') : null;
}

// -- Prayers -----------------------------------------------------------------

/**
 * The text an AI may see for a prayer row, and whether it is hidden.
 *
 * A public request shows its text only when it is approved, or when its
 * redaction status is `redacted` (a person saved or confirmed it). `clean`
 * is the software's opinion and `needs_review` its guess: neither shows text.
 * The original text of a public request is never shown. Other types (staff,
 * pastor, bishop) are published by staff and show their text.
 * @param {object} row camelCase or snake_case prayer row
 * @returns {{ text: string|null, hidden: boolean }}
 */
export function textForAi(row) {
  const type = pick(row, 'type');
  if (type === 'public') {
    const approved = pick(row, 'isApproved', 'is_approved') === true;
    const status = pick(row, 'redactionStatus', 'redaction_status');
    const visible = approved || status === 'redacted';
    if (!visible) return { text: null, hidden: true };
    const text = pick(row, 'redactedContent', 'redacted_content', 'content');
    return { text: text === null || text === undefined ? null : maskContacts(text), hidden: false };
  }
  const text = pick(row, 'content', 'sanitizedContent', 'sanitized_content', 'originalContent', 'original_content');
  return { text: text === null || text === undefined ? null : maskContacts(text), hidden: false };
}

/**
 * One prayer for an AI. Staff callers also get the review status and flag types.
 * @param {object} row
 * @param {{ staff?: boolean }} [options]
 */
export function prayerView(row, { staff = false } = {}) {
  const { text, hidden } = textForAi(row);
  const priority = Number(pick(row, 'highlightPriority', 'highlight_priority') || 0);
  const view = {
    id: pick(row, 'id') ?? null,
    type: pick(row, 'type') ?? null,
    content: text,
    ...(hidden ? { contentHidden: true } : {}),
    startDate: pick(row, 'startDate', 'start_date') ?? null,
    endDate: pick(row, 'endDate', 'end_date') ?? null,
    isApproved: pick(row, 'isApproved', 'is_approved') === true,
    highlightPriority: priority,
    isHighlighted: priority > 0,
    highlightStartDate: pick(row, 'highlightStartDate', 'highlight_start_date') ?? null,
    highlightEndDate: pick(row, 'highlightEndDate', 'highlight_end_date') ?? null,
    showInCarousel: pick(row, 'showInCarousel', 'show_in_carousel') === true,
    ministryGroup: pick(row, 'ministryGroup', 'ministry_group') ?? null,
    ministryTag: pick(row, 'ministryTag', 'ministry_tag') ?? null,
    isYhtymaWide: pick(row, 'isYhtymaWide', 'is_yhtyma_wide') === true,
    tenantName: pick(row, 'tenantName', 'tenant_name') ?? null,
    portalPosition: pick(row, 'portalPosition', 'portal_position') ?? null,
    portalOrder: Number(pick(row, 'portalOrder', 'portal_order') || 0)
  };
  if (staff) {
    view.redactionStatus = pick(row, 'redactionStatus', 'redaction_status') ?? null;
    view.aiFlagged = pick(row, 'aiFlagged', 'ai_flagged') === true;
    view.aiFlagReason = aiFlagTypes(pick(row, 'aiFlagReason', 'ai_flag_reason'));
  }
  return view;
}

/**
 * One prayer waiting for review. The text is hidden until a person has
 * redacted it in the app.
 * @param {object} row SQL row with the pending columns only
 */
export function pendingPrayerView(row) {
  const { text, hidden } = textForAi(row);
  return {
    id: pick(row, 'id') ?? null,
    content: text,
    ...(hidden ? { contentHidden: true } : {}),
    redactionStatus: pick(row, 'redactionStatus', 'redaction_status') ?? null,
    aiFlagged: pick(row, 'aiFlagged', 'ai_flagged') === true,
    aiFlagReason: aiFlagTypes(pick(row, 'aiFlagReason', 'ai_flag_reason')),
    startDate: pick(row, 'startDate', 'start_date') ?? null,
    endDate: pick(row, 'endDate', 'end_date') ?? null,
    createdAt: pick(row, 'createdAt', 'created_at') ?? null
  };
}

/** Result of a portal placement change. */
export function prayerLiftView(row) {
  return {
    id: pick(row, 'id') ?? null,
    portalPosition: pick(row, 'portalPosition', 'portal_position') ?? null,
    portalOrder: Number(pick(row, 'portalOrder', 'portal_order') || 0)
  };
}

// -- Settings ----------------------------------------------------------------

/** Setting keys an AI may read: every default setting except the personal ones (names of people). */
export const AI_SETTING_KEYS = Object.freeze(
  Object.keys(DEFAULT_SETTINGS).filter((key) => !PERSONAL_SETTING_KEYS.includes(key))
);

/**
 * Parish settings for an AI, limited to AI_SETTING_KEYS.
 * @param {Record<string, unknown>} settings
 */
export function settingsView(settings = {}) {
  const out = {};
  for (const key of AI_SETTING_KEYS) {
    if (settings[key] !== undefined) out[key] = maskDeep(settings[key]);
  }
  return out;
}

// -- Devotions and meditations -------------------------------------------------

/**
 * One devotion for an AI. Author shows only its type and title, never a name,
 * image or user id. Works on both the service result and a saved SQL row.
 * @param {object} row
 */
export function devotionView(row) {
  const author = row.author && typeof row.author === 'object' ? row.author : {};
  return maskDeep({
    id: pick(row, 'id') ?? null,
    target_date: pick(row, 'target_date', 'targetDate') ?? null,
    title: pick(row, 'title') ?? null,
    format: pick(row, 'format') ?? null,
    content: pick(row, 'content') ?? null,
    liturgical_day: pick(row, 'liturgical_day') ?? null,
    scripture_reference: pick(row, 'scripture_reference') ?? null,
    scripture_text: pick(row, 'scripture_text') ?? null,
    meditation_content: pick(row, 'meditation_content') ?? null,
    closing_prayer: pick(row, 'closing_prayer') ?? null,
    hymn_suggestion: pick(row, 'hymn_suggestion') ?? null,
    audio_url: pick(row, 'audio_url') ?? null,
    youtube_url: pick(row, 'youtube_url') ?? null,
    pieces_order: pick(row, 'pieces_order') ?? null,
    blocks: pick(row, 'blocks') ?? [],
    portalPosition: pick(row, 'portalPosition', 'portal_position') ?? null,
    is_published: pick(row, 'is_published') ?? null,
    isCustom: pick(row, 'isCustom') ?? true,
    isFallback: pick(row, 'isFallback') ?? false,
    created_at: pick(row, 'created_at') ?? null,
    updated_at: pick(row, 'updated_at') ?? null,
    author: {
      type: author.type ?? pick(row, 'author_type') ?? null,
      title: author.title ?? pick(row, 'author_title') ?? null
    }
  });
}

/**
 * One meditation for an AI. The creator's user id is not included.
 * @param {object} row
 */
export function meditationView(row) {
  return maskDeep({
    id: pick(row, 'id') ?? null,
    slug: pick(row, 'slug') ?? null,
    title: pick(row, 'title') ?? null,
    subtitle: pick(row, 'subtitle') ?? null,
    category: pick(row, 'category') ?? null,
    icon: pick(row, 'icon') ?? null,
    shortDescription: pick(row, 'shortDescription', 'short_description') ?? null,
    introduction: pick(row, 'introduction') ?? null,
    blocks: pick(row, 'blocks') ?? [],
    display_order: pick(row, 'display_order', 'displayOrder') ?? null,
    is_published: pick(row, 'is_published', 'isPublished') ?? null,
    is_system_template: pick(row, 'is_system_template', 'isSystemTemplate') ?? null,
    portalPosition: pick(row, 'portalPosition', 'portal_position') ?? null,
    isActive: pick(row, 'isActive') ?? null,
    created_at: pick(row, 'created_at') ?? null,
    updated_at: pick(row, 'updated_at') ?? null
  });
}

// -- Pyhäpäivä ---------------------------------------------------------------

/**
 * Role holders for an AI: the role name and whether someone is assigned.
 * The holder's name is not shown.
 * @param {unknown} roles array of { name, holder } (or null)
 */
export function rolesView(roles) {
  if (!Array.isArray(roles)) return null;
  return roles.map((role) => {
    const holder = String(role && role.holder !== undefined && role.holder !== null ? role.holder : '').trim();
    return {
      role: maskContacts(role && role.name !== undefined && role.name !== null ? role.name : ''),
      assigned: holder !== '',
      holderCount: holder !== '' ? 1 : 0
    };
  });
}

/** Keys of the service info that the app itself defines as time or place. Any other key is hidden. */
const SERVICE_INFO_KEYS = Object.freeze(['time', 'location']);

/**
 * Service info for an AI: only the time and location keys. Any other entry is
 * dropped and `serviceInfoHidden` is set, so that the AI knows something exists.
 * @param {unknown} info
 * @returns {{ serviceInfo: Record<string, string>, serviceInfoHidden: boolean }}
 */
export function serviceInfoView(info) {
  const kept = {};
  let hidden = false;
  if (info && typeof info === 'object') {
    for (const [key, value] of Object.entries(info)) {
      if (value === undefined || value === null || value === '') continue;
      if (SERVICE_INFO_KEYS.includes(key) && typeof value === 'string') {
        kept[key] = maskContacts(value);
      } else {
        hidden = true;
      }
    }
  }
  return { serviceInfo: kept, serviceInfoHidden: hidden };
}

/**
 * Holy day for an AI (get_holy_day), from the service result.
 * @param {object} data
 */
export function holyDayView(data) {
  const info = serviceInfoView(data.serviceInfo);
  return maskDeep({
    date: data.date ?? null,
    holyDayCode: data.holyDayCode ?? null,
    name: data.name ?? null,
    latinName: data.latinName ?? null,
    season: data.season ?? null,
    lectionaryYear: data.lectionaryYear ?? null,
    liturgicalColor: data.liturgicalColor ?? null,
    heading: data.heading ?? null,
    description: data.description ?? null,
    officialHeading: data.officialHeading ?? null,
    officialDescription: data.officialDescription ?? null,
    isCustomHeading: data.isCustomHeading === true,
    isCustomDescription: data.isCustomDescription === true,
    pastoralReflection: data.pastoralReflection ?? null,
    collect: data.collect ?? null,
    officialCollect: data.officialCollect ?? null,
    isCustomCollect: data.isCustomCollect === true,
    psalm: data.psalm ?? null,
    extraPsalms: data.extraPsalms ?? [],
    readings: data.readings ?? null,
    translation: data.translation ?? null,
    availableTranslations: data.availableTranslations ?? null,
    hymns: data.hymns ?? null,
    officialHymns: data.officialHymns ?? null,
    isCustomHymns: data.isCustomHymns === true,
    time: data.time ?? null,
    place: data.place ?? null,
    roles: rolesView(data.roles),
    tenantRoles: data.tenantRoles ?? [],
    blocks: data.blocks ?? [],
    portalPosition: data.portalPosition ?? null,
    hasOverride: data.hasOverride === true,
    source: data.source ?? null,
    ...info
  });
}

/**
 * Saved holy day override for an AI (set_holy_day_override), from a SQL row.
 * @param {object} row
 */
export function holyDayOverrideView(row) {
  const info = serviceInfoView(pick(row, 'service_info', 'serviceInfo'));
  return maskDeep({
    targetDate: pick(row, 'target_date', 'targetDate') ?? null,
    holyDayCode: pick(row, 'holy_day_code', 'holyDayCode') ?? null,
    customHeading: pick(row, 'custom_heading', 'customHeading') ?? null,
    customDescription: pick(row, 'custom_description', 'customDescription') ?? null,
    pastoralReflection: pick(row, 'pastoral_reflection', 'pastoralReflection') ?? null,
    customCollect: pick(row, 'custom_collect', 'customCollect') ?? null,
    portalPosition: pick(row, 'portal_position', 'portalPosition') ?? null,
    isPublished: pick(row, 'is_published', 'isPublished') !== false,
    time: pick(row, 'time') ?? null,
    place: pick(row, 'place') ?? null,
    roles: rolesView(pick(row, 'roles')),
    ...info
  });
}

// -- Daily word --------------------------------------------------------------

/**
 * Daily word settings for an AI (get_daily_word).
 * @param {Record<string, unknown>} settings
 */
export function dailyWordView(settings) {
  return maskDeep({
    enabled: settings.daily_word_enabled === 'true',
    title: settings.daily_word_title || 'Päivän sana',
    verse: settings.daily_word_verse || 'Ps. 103:1–4',
    content: settings.daily_word_content || '',
    reflection: settings.daily_word_reflection || ''
  });
}
