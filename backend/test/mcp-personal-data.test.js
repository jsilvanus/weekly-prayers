import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../src/config/database.js';
import { createMcpServer } from '../src/mcp/server.js';
import {
  maskContacts,
  maskDeep,
  findHiddenPart,
  textForAi,
  prayerView,
  safeErrorMessage,
  settingsView,
  serviceInfoView,
  rolesView,
  AI_SETTING_KEYS,
  GENERIC_ERROR_MESSAGE,
  HIDDEN_TEXT_MESSAGE
} from '../src/mcp/views.js';

// Personal data in the MCP tools (docs/mcp-personal-data.md). No database is
// needed: `pool.query` is replaced by a stub that answers from seeded rows
// (the app's `query` wrapper calls `pool.query` at call time).

// ─────────────────────────────────────────────────────────────
// Seeded people. Every string is distinctive so that a leak is unmistakable.
// ─────────────────────────────────────────────────────────────

const SEED = {
  names: ['Ansa Zqx-Testikko', 'Pekka Kuuvaskala-Seed', 'Liisa Mörkö-Probe', 'Tarmo Nuuskaja-Seed'],
  viewerName: 'Viivi Vartija-Seed',
  emails: ['ansa.zqx7@seed.example.test', 'pekka.seed@seed.example.test', 'viivi.seed4417@seed.example.test'],
  phones: ['+358 50 765 4321', '040 987 6543'],
  accounts: ['acct-seed-9981', 'acct-seed-9982'],
  viewerAccount: 'acct-viewer-4417',
  personalCode: '010190-123A'
};

const SEEDED_STRINGS = [
  ...SEED.names,
  SEED.viewerName,
  ...SEED.emails,
  ...SEED.phones,
  ...SEED.accounts,
  SEED.viewerAccount,
  SEED.personalCode
];

const TENANT_ID = 'tenant-1';
const PRAYER_IDS = {
  approvedPublic: 'a0000000-0000-4000-8000-000000000001',
  unapprovedNeedsReview: 'a0000000-0000-4000-8000-000000000002',
  unapprovedClean: 'a0000000-0000-4000-8000-000000000003',
  unapprovedRedacted: 'a0000000-0000-4000-8000-000000000004',
  staff: 'a0000000-0000-4000-8000-000000000005',
  pastor: 'a0000000-0000-4000-8000-000000000006',
  bishop: 'a0000000-0000-4000-8000-000000000007'
};

function prayerRow(id, overrides = {}) {
  return {
    id,
    type: 'public',
    user_id: SEED.accounts[0],
    original_content: `Please pray for ${SEED.names[0]}, mail ${SEED.emails[0]}, phone ${SEED.phones[0]}, code ${SEED.personalCode}`,
    sanitized_content: null,
    redacted_content: null,
    redaction_status: 'needs_review',
    redaction_source: 'auto',
    moderation_findings: [{ type: 'name', text: SEED.names[0] }],
    ai_flagged: true,
    ai_flag_reason: 'name, phone',
    start_date: '2026-12-27',
    end_date: '2027-01-02',
    is_approved: false,
    highlight_priority: 0,
    highlight_start_date: null,
    highlight_end_date: null,
    show_in_carousel: false,
    ministry_group: 'local',
    ministry_tag: null,
    logo_url: null,
    is_yhtyma_wide: false,
    tenant_id: TENANT_ID,
    portal_position: null,
    portal_order: 0,
    created_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-20T10:00:00.000Z',
    author_name: SEED.names[1],
    tenant_name: 'Test parish',
    ...overrides
  };
}

const PRAYER_ROWS = [
  // Approved and redacted by a person: the text is shown, contacts masked.
  prayerRow(PRAYER_IDS.approvedPublic, {
    redacted_content: `Pray for the family. Contact ${SEED.emails[1]} or ${SEED.phones[1]}.`,
    redaction_status: 'redacted',
    redaction_source: 'human',
    is_approved: true
  }),
  // Not checked by software or a person: no text.
  prayerRow(PRAYER_IDS.unapprovedNeedsReview, { redacted_content: null, redaction_status: 'needs_review' }),
  // Software says clean, nobody checked it: no text until approved.
  prayerRow(PRAYER_IDS.unapprovedClean, {
    redacted_content: 'Pray for the choir and its autumn concerts.',
    redaction_status: 'clean'
  }),
  // A person redacted it but it is not yet approved: shown to staff.
  prayerRow(PRAYER_IDS.unapprovedRedacted, {
    redacted_content: `Pray for the youth group, questions to ${SEED.emails[2]}.`,
    redaction_status: 'redacted',
    redaction_source: 'human'
  }),
  prayerRow(PRAYER_IDS.staff, {
    type: 'staff',
    user_id: SEED.accounts[1],
    original_content: 'Pray for the diaconia team.',
    sanitized_content: 'Pray for the diaconia team.',
    redacted_content: null,
    redaction_status: null,
    is_approved: true,
    ministry_group: 'local',
    ministry_tag: 'Diakonia',
    highlight_priority: 10,
    highlight_start_date: '2026-12-21',
    highlight_end_date: '2027-01-10',
    author_name: SEED.names[2]
  }),
  prayerRow(PRAYER_IDS.pastor, {
    type: 'pastor',
    user_id: SEED.accounts[0],
    original_content: 'Pray for the pastor and the parish council.',
    sanitized_content: 'Pray for the pastor and the parish council.',
    redacted_content: null,
    redaction_status: null,
    is_approved: true,
    author_name: SEED.names[3]
  }),
  prayerRow(PRAYER_IDS.bishop, {
    type: 'bishop',
    user_id: SEED.accounts[1],
    original_content: 'Pray for the bishop and the diocese.',
    sanitized_content: 'Pray for the bishop and the diocese.',
    redacted_content: null,
    redaction_status: null,
    is_approved: true,
    author_name: SEED.names[0]
  })
];

const TENANT_ROW = {
  id: TENANT_ID,
  slug: 'tenant-slug',
  name: 'Test parish',
  type: 'parish',
  parent_id: null,
  diocese: 'Test diocese',
  domain: 'parish.example.test',
  week_rollover_day: 'thursday',
  week_cycle_mode: 'thursday_cycle',
  highlight_icon: 'candle',
  church_logo_variant: 'auto',
  active_modules: ['prayers'],
  portal_config: null
};

const DEVOTION_ROW = {
  id: 'dev-1',
  tenant_id: TENANT_ID,
  target_date: '2026-12-27',
  title: 'Advent devotion',
  format: 'structured',
  content: 'A short reflection.',
  liturgical_day: 'Advent 4',
  scripture_reference: 'Ps. 23:1-3',
  scripture_text: 'The Lord is my shepherd.',
  meditation_content: null,
  closing_prayer: 'Lord, hear us.',
  hymn_suggestion: 'VK 1:1',
  audio_url: 'https://media.example.test/a.mp3',
  youtube_url: null,
  pieces_order: ['scripture', 'meditation', 'prayer', 'hymn'],
  blocks: [{ id: 'b1', type: 'intro', data: { text: `Greetings from ${SEED.emails[0]}` } }],
  portal_position: 'above',
  is_published: true,
  created_at: '2026-12-20T10:00:00.000Z',
  updated_at: '2026-12-20T10:00:00.000Z',
  created_by_user_id: SEED.accounts[0],
  created_by_name: SEED.names[0],
  created_by_email: SEED.emails[0],
  author_type: 'other_user',
  author_user_id: SEED.accounts[1],
  author_name: SEED.names[1],
  author_title: 'Pastori',
  author_custom_text: SEED.names[2],
  author_image_url: 'https://media.example.test/author.jpg',
  author_user_name: SEED.names[1],
  author_user_email: SEED.emails[1]
};

const MEDITATION_ROW = {
  id: 'med-uuid-1',
  slug: 'lonnebo_beads',
  template_key: null,
  tenant_id: TENANT_ID,
  title: 'Prayer beads',
  subtitle: 'Short prayers',
  category: 'Rukoushelmet',
  icon: '📿',
  short_description: 'Beads',
  introduction: `Questions to ${SEED.emails[0]}`,
  blocks: [{ id: 'm1', type: 'intro', data: { text: 'Hello' } }],
  display_order: 1,
  is_published: true,
  is_system_template: false,
  portal_position: null,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  created_by_user_id: SEED.accounts[0]
};

const OVERRIDE_ROW = {
  tenant_id: TENANT_ID,
  target_date: '2026-12-27',
  holy_day_code: 'christmas_day',
  custom_heading: 'Stored heading',
  custom_description: 'Stored description',
  pastoral_reflection: 'Stored reflection',
  custom_collect: 'Stored collect',
  custom_hymns: [],
  service_info: { liturgist: SEED.names[0], preacher: SEED.names[1], time: '10.00' },
  readings_override: null,
  blocks: null,
  portal_position: 'below',
  is_published: true,
  time: '10:00',
  place: 'Church hall',
  roles: [
    { name: 'Pappi', holder: SEED.names[0] },
    { name: 'Lukija', holder: '' }
  ],
  psalms_extra: [],
  updated_by_user_id: SEED.accounts[1],
  updated_by_name: SEED.names[2]
};

const SETTINGS_ROWS = [
  { key: 'bishop_name', value: SEED.names[1] },
  { key: 'pastor_name', value: SEED.names[2] },
  { key: 'parish_name', value: 'Test parish' },
  { key: 'bishop_diocese', value: 'Test diocese' }
];

const USER_ROWS = [
  { id: SEED.accounts[0], name: SEED.names[0], email: SEED.emails[0], role: 'priest', tenant_id: TENANT_ID }
];

/** Answers the SQL the tools run with the seeded rows. Each query is matched by its table. */
function fakeQuery(text, params = []) {
  const sql = String(text);
  const rows = (list) => ({ rows: list, rowCount: list.length });

  if (/prayer_requests/.test(sql)) {
    if (/^\s*INSERT INTO prayer_requests/.test(sql)) {
      return rows([prayerRow('a0000000-0000-4000-8000-0000000000ff', { original_content: String(params[2]), is_approved: false })]);
    }
    if (/^\s*UPDATE prayer_requests/.test(sql)) {
      const found = PRAYER_ROWS.find((r) => r.id === params[params.length - 1]);
      return rows(found ? [found] : []);
    }
    if (/WHERE pr\.id = \$1/.test(sql)) {
      const found = PRAYER_ROWS.find((r) => r.id === params[0]);
      return rows(found ? [found] : []);
    }
    // The SQL of getPrayersForWeek computes `content` (redacted text for public requests).
    return rows(PRAYER_ROWS.map((r) => ({
      ...r,
      content: r.type === 'public' ? r.redacted_content : (r.sanitized_content || r.original_content)
    })));
  }
  if (/prayer_counts/.test(sql)) {
    if (/^\s*INSERT INTO prayer_counts/.test(sql)) return rows([{ count: 1 }]);
    return rows([{ count: 0 }]);
  }
  if (/FROM tenants|UPDATE tenants/.test(sql)) return rows(/UPDATE tenants/.test(sql) ? [] : [TENANT_ROW]);
  if (/site_settings/.test(sql)) {
    if (/INSERT INTO site_settings/.test(sql)) return rows([]);
    if (/WHERE key = \$1/.test(sql)) return rows(SETTINGS_ROWS.filter((r) => r.key === params[0]));
    return rows(SETTINGS_ROWS);
  }
  if (/FROM users/.test(sql)) return rows(USER_ROWS);
  if (/devotions/.test(sql)) return rows([DEVOTION_ROW]);
  if (/meditations/.test(sql)) return rows([MEDITATION_ROW]);
  if (/holy_day_overrides/.test(sql)) return rows([OVERRIDE_ROW]);
  return rows([]);
}

// Arguments for each tool. Every tool gets valid arguments so the handler runs.
const TOOL_ARGS = {
  get_current_prayers: { tenant: 'tenant-slug' },
  get_prayers_for_week: { week: 52, year: 2026, tenant: 'tenant-slug' },
  get_daily_word: {},
  get_prayer_counts: { tenant: 'tenant-slug' },
  increment_prayer_count: { tenantId: TENANT_ID },
  submit_public_prayer: { content: 'Please pray for the choir and its autumn concerts.' },
  list_parishes: {},
  get_pending_prayers: {},
  approve_prayer: { id: PRAYER_IDS.approvedPublic, isApproved: true },
  set_prayer_highlight: { id: PRAYER_IDS.staff, highlightPriority: 10 },
  create_staff_prayer: { content: 'Pray for the diaconia team.', ministryGroup: 'local', ministryTag: 'Diakonia' },
  create_pastor_prayer: { content: 'Pray for the pastor and the parish council.' },
  create_bishop_prayer: { content: 'Pray for the bishop and the diocese.' },
  get_intercession_list: { tenant: 'tenant-slug', week: 52, year: 2026 },
  get_parish_settings: {},
  update_parish_settings: { parish_name: 'Test parish renamed' },
  get_today_devotion: { date: '2026-12-27', tenant: 'tenant-slug' },
  construct_devotion: {
    title: 'Probe devotion',
    reflection: 'A short reflection.',
    authorType: 'custom_text',
    authorDisplayName: 'Anonyymi',
    targetDate: '2026-12-28',
    tenant: 'tenant-slug',
    prayer: 'Lord, hear us.'
  },
  get_meditations: { tenant: 'tenant-slug' },
  construct_meditation: {
    title: 'Probe meditation',
    slug: 'probe_meditation',
    blocks: [{ id: 'b1', type: 'intro', data: { text: 'Hello' } }],
    tenant: 'tenant-slug'
  },
  get_liturgical_hours: { date: '2026-12-27', hour: 'all' },
  get_holy_day: { date: '2026-12-27', tenant: 'tenant-slug' },
  set_holy_day_override: { targetDate: '2026-12-27', pastoralReflection: 'Welcome', tenant: 'tenant-slug' },
  set_prayer_portal_lift: { prayerId: PRAYER_IDS.approvedPublic, portalPosition: 'above', portalOrder: 1 }
};

const VIEWER = { id: SEED.viewerAccount, name: SEED.viewerName, email: SEED.emails[2], tenantId: TENANT_ID };

const ROLES = [
  { label: 'anonymous', user: { ...VIEWER, role: 'anonymous', isAnonymous: true } },
  { label: 'prayer_group', user: { ...VIEWER, role: 'prayer_group' } },
  { label: 'worker', user: { ...VIEWER, role: 'worker' } },
  { label: 'coordinator', user: { ...VIEWER, role: 'coordinator' } },
  { label: 'bishop', user: { ...VIEWER, role: 'bishop' } },
  { label: 'devotion', user: { ...VIEWER, role: 'devotion' } },
  { label: 'admin', user: { ...VIEWER, role: 'admin' } }
];

const PUBLIC_URL = 'https://prayers.example.test';

// ─────────────────────────────────────────────────────────────
// 1. Unit tests: masking, text rule, views, errors
// ─────────────────────────────────────────────────────────────

describe('masking of free text', () => {
  test('emails, phone numbers and personal identity codes are hidden', () => {
    assert.equal(maskContacts('Mail ansa@example.test now'), 'Mail [email hidden] now');
    assert.equal(maskContacts('Call +358 50 765 4321 today'), 'Call [phone hidden] today');
    assert.equal(maskContacts('Call 040 987 6543'), 'Call [phone hidden]');
    assert.equal(maskContacts('Call 050-1234567'), 'Call [phone hidden]');
    assert.equal(maskContacts('Code 010190-123A here'), 'Code [id hidden] here');
  });

  test('UUIDs, ISO dates, d.m.yyyy dates and time ranges are kept', () => {
    const text = 'id 3f2504e0-4f89-11d3-9a0c-0305e82c3301, on 2026-12-27, 27.12.2026, 08.00-16.00 and 08.00–16.00';
    assert.equal(maskContacts(text), text);
  });

  test('maskDeep masks strings in nested values but not links or paths', () => {
    const value = {
      text: 'Write ansa@example.test',
      list: ['call 040 987 6543', 7],
      link: 'https://media.example.test/ansa@example.test.mp3',
      path: '/crest-image.png',
      when: new Date('2026-12-27T00:00:00Z')
    };
    const masked = maskDeep(value);
    assert.equal(masked.text, 'Write [email hidden]');
    assert.deepEqual(masked.list, ['call [phone hidden]', 7]);
    assert.equal(masked.link, value.link);
    assert.equal(masked.path, value.path);
    assert.ok(masked.when instanceof Date);
  });

  test('findHiddenPart detects a mask in any nested string', () => {
    assert.equal(findHiddenPart('a [email hidden] b'), true);
    assert.equal(findHiddenPart(['ok', { deep: 'x [phone hidden]' }]), true);
    assert.equal(findHiddenPart(['ok', { deep: 'plain text' }]), false);
    assert.equal(findHiddenPart(undefined), false);
  });
});

describe('prayer text rule', () => {
  test('public request: no text until approved or redacted by a person', () => {
    assert.deepEqual(textForAi({ type: 'public', is_approved: false, redaction_status: 'clean', redacted_content: 'x' }), { text: null, hidden: true });
    assert.deepEqual(textForAi({ type: 'public', is_approved: false, redaction_status: 'needs_review', redacted_content: 'x' }), { text: null, hidden: true });
    assert.deepEqual(textForAi({ type: 'public', is_approved: false, redaction_status: 'redacted', redacted_content: 'Pray for X' }), { text: 'Pray for X', hidden: false });
    assert.deepEqual(textForAi({ type: 'public', is_approved: true, redaction_status: 'clean', redacted_content: 'Pray for Y' }), { text: 'Pray for Y', hidden: false });
  });

  test('original text of a public request is never shown', () => {
    const row = { type: 'public', is_approved: true, redaction_status: 'redacted', redacted_content: null, original_content: 'Pray for ansa@example.test' };
    assert.deepEqual(textForAi(row), { text: null, hidden: false });
  });

  test('camelCase service rows and snake_case SQL rows give the same answer', () => {
    const snake = { id: 'p1', type: 'public', is_approved: true, redacted_content: 'Pray for Z', redaction_status: 'redacted', start_date: '2026-12-27', is_yhtyma_wide: false };
    const camel = { id: 'p1', type: 'public', isApproved: true, content: 'Pray for Z', redactionStatus: 'redacted', startDate: '2026-12-27', isYhtymaWide: false };
    assert.deepEqual(prayerView(snake), prayerView(camel));
    assert.equal(prayerView(snake).content, 'Pray for Z');
    const hiddenSnake = { id: 'p2', type: 'public', is_approved: false, redaction_status: 'clean', redacted_content: 'x' };
    const hiddenCamel = { id: 'p2', type: 'public', isApproved: false, redactionStatus: 'clean', content: 'x' };
    assert.equal(prayerView(hiddenSnake).contentHidden, true);
    assert.equal(prayerView(hiddenCamel).contentHidden, true);
    assert.equal(prayerView(hiddenCamel).content, null);
  });

  test('staff callers get review fields with flag types only; others do not', () => {
    const row = { id: 'p3', type: 'public', is_approved: false, redaction_status: 'redacted', redacted_content: 'Pray', ai_flagged: true, ai_flag_reason: 'name, phone, Ansa Testikko' };
    const staff = prayerView(row, { staff: true });
    assert.equal(staff.redactionStatus, 'redacted');
    assert.equal(staff.aiFlagged, true);
    assert.equal(staff.aiFlagReason, 'name, phone');
    const publicView = prayerView(row);
    assert.equal('aiFlagReason' in publicView, false);
    assert.equal('redactionStatus' in publicView, false);
  });

  test('prayer views never carry author, original or moderation fields', () => {
    const view = prayerView(PRAYER_ROWS[0], { staff: true });
    const json = JSON.stringify(view);
    for (const key of ['authorName', 'originalContent', 'original_content', 'redactedContent', 'moderationFindings', 'userId', 'user_id']) {
      assert.equal(json.includes(`"${key}"`), false, `${key} must not appear`);
    }
  });
});

describe('settings, service info and roles', () => {
  test('settings allowlist omits the personal keys and anything unknown', () => {
    const view = settingsView({ bishop_name: SEED.names[0], pastor_name: SEED.names[1], parish_name: 'Test parish', unknown_key: 'x' });
    assert.equal('bishop_name' in view, false);
    assert.equal('pastor_name' in view, false);
    assert.equal('unknown_key' in view, false);
    assert.equal(view.parish_name, 'Test parish');
    assert.equal(AI_SETTING_KEYS.includes('pastor_title'), true);
    assert.equal(AI_SETTING_KEYS.includes('bishop_name'), false);
  });

  test('service info keeps only time and location; other keys set serviceInfoHidden', () => {
    assert.deepEqual(serviceInfoView({ time: '10.00', location: 'Hall' }), { serviceInfo: { time: '10.00', location: 'Hall' }, serviceInfoHidden: false });
    assert.deepEqual(serviceInfoView({ time: '10.00', liturgist: SEED.names[0] }), { serviceInfo: { time: '10.00' }, serviceInfoHidden: true });
    assert.deepEqual(serviceInfoView({ liturgist: '' }), { serviceInfo: {}, serviceInfoHidden: false });
  });

  test('role holders are shown as assigned or not, never by name', () => {
    const roles = rolesView([{ name: 'Pappi', holder: SEED.names[0] }, { name: 'Lukija', holder: '' }]);
    assert.deepEqual(roles, [
      { role: 'Pappi', assigned: true, holderCount: 1 },
      { role: 'Lukija', assigned: false, holderCount: 0 }
    ]);
    assert.equal(JSON.stringify(roles).includes(SEED.names[0]), false);
  });
});

describe('errors', () => {
  test('app validation messages pass through with contacts masked', () => {
    assert.equal(safeErrorMessage(new Error('Title is required')), 'Title is required');
    const validation = new Error('Roolin hoitaja ansa@example.test');
    validation.name = 'ValidationError';
    assert.equal(safeErrorMessage(validation), 'Roolin hoitaja [email hidden]');
  });

  test('database and other errors become the generic message', () => {
    const dbError = Object.assign(new Error(`duplicate key value (email)=(${SEED.emails[0]})`), { code: '23505' });
    assert.equal(safeErrorMessage(dbError), GENERIC_ERROR_MESSAGE);
    assert.equal(safeErrorMessage(new Error('fetch failed')), GENERIC_ERROR_MESSAGE);
  });
});

// ─────────────────────────────────────────────────────────────
// 2. End to end: every tool and every role, no seeded string in any output
// ─────────────────────────────────────────────────────────────

describe('no personal data reaches an AI client', () => {
  let originalQuery;
  let originalFetch;

  before(() => {
    originalQuery = pool.query;
    originalFetch = globalThis.fetch;
    pool.query = async (text, params) => fakeQuery(text, params);
    // Network calls (Anno API) fail at once, so the fallbacks run.
    globalThis.fetch = async () => { throw new Error('offline in tests'); };
  });

  after(() => {
    pool.query = originalQuery;
    globalThis.fetch = originalFetch;
  });

  test('every listed tool is called for every role and no seeded string appears in any output', async () => {
    const outputs = [];
    const uncalled = [];

    for (const { label, user } of ROLES) {
      const server = createMcpServer({ publicUrl: PUBLIC_URL, user });
      const registered = Object.keys(server._registeredTools || {});
      assert.ok(registered.length > 0, `${label} lists tools`);

      const called = new Set();
      for (const name of registered) {
        const args = TOOL_ARGS[name];
        if (args === undefined) {
          uncalled.push(`${label}:${name} (no arguments defined)`);
          continue;
        }
        const tool = server._registeredTools[name];
        const response = await tool.handler(args, {});
        called.add(name);
        // Every call is on the success path, so the output checked below is real output.
        assert.equal(response.isError, undefined, `${label}:${name} failed: ${response.content[0].text}`);
        outputs.push(`[${label}:${name}] ${response.content.map((c) => c.text).join('\n')}`);
      }

      for (const name of registered) {
        if (!called.has(name)) uncalled.push(`${label}:${name}`);
      }
      await server.close().catch(() => {});
    }

    assert.deepEqual(uncalled, [], 'every tool in tools/list must be called');

    const all = outputs.join('\n');
    for (const seeded of SEEDED_STRINGS) {
      assert.equal(all.includes(seeded), false, `seeded value must not appear in any tool output: ${seeded}`);
    }
    // The masks are present where contacts were in free text, and approved text is shown.
    assert.ok(all.includes('[email hidden]'), 'contacts in free text are masked');
    assert.ok(all.includes('Pray for the family. Contact [email hidden] or [phone hidden].'), 'approved text is shown, masked');
    assert.ok(all.includes('Pray for the diaconia team.'), 'staff text is shown');
    assert.equal(all.includes('Pray for the choir and its autumn concerts.'), false, 'clean but unapproved text is hidden from every caller');
  });

  test('anonymous callers see only approved parishioner requests', async () => {
    const server = createMcpServer({ publicUrl: PUBLIC_URL, user: ROLES[0].user });
    const response = await server._registeredTools.get_prayers_for_week.handler(TOOL_ARGS.get_prayers_for_week, {});
    const body = JSON.parse(response.content[0].text);
    // Only approved parishioner requests are listed for anonymous callers, with contacts masked.
    assert.deepEqual(body.prayers.public.map((p) => p.id), [PRAYER_IDS.approvedPublic]);
    assert.equal(body.prayers.public[0].content, 'Pray for the family. Contact [email hidden] or [phone hidden].');
    assert.equal(JSON.stringify(body).includes(PRAYER_IDS.unapprovedClean), false);
  });

  test('a database error leaks neither the message nor the seeded value', async () => {
    const saved = pool.query;
    const savedLog = console.error;
    const logged = [];
    pool.query = async () => {
      throw Object.assign(new Error(`duplicate key (email)=(${SEED.emails[0]})`), { code: '23505' });
    };
    console.error = (...args) => logged.push(args.join(' '));
    try {
      const server = createMcpServer({ publicUrl: PUBLIC_URL, user: ROLES[2].user });
      const response = await server._registeredTools.get_pending_prayers.handler({}, {});
      assert.equal(response.isError, true);
      const text = response.content[0].text;
      assert.equal(text.includes(SEED.emails[0]), false);
      assert.ok(text.includes(GENERIC_ERROR_MESSAGE));
      // The server log names the database error by code only.
      assert.ok(logged.some((line) => line.includes('code 23505')));
      assert.equal(logged.some((line) => line.includes(SEED.emails[0])), false);
    } finally {
      pool.query = saved;
      console.error = savedLog;
    }
  });

  test('a write whose text holds a mask is refused and nothing is stored', async () => {
    const server = createMcpServer({ publicUrl: PUBLIC_URL, user: ROLES[4].user });
    const response = await server._registeredTools.create_bishop_prayer.handler({ content: 'Pray for [email hidden] today' }, {});
    assert.equal(response.isError, true);
    assert.equal(response.content[0].text, `Virhe / Error: ${HIDDEN_TEXT_MESSAGE}`);
  });

  test('set_holy_day_override with only customHeading passes stored roles, service info, time and place through', async () => {
    const inserts = [];
    const saved = pool.query;
    pool.query = async (text, params) => {
      if (/^\s*INSERT INTO holy_day_overrides/.test(String(text))) inserts.push(params);
      return fakeQuery(text, params);
    };
    try {
      const server = createMcpServer({ publicUrl: PUBLIC_URL, user: ROLES[2].user });
      const response = await server._registeredTools.set_holy_day_override.handler(
        { targetDate: '2026-12-27', customHeading: 'New heading', tenant: 'tenant-slug' },
        {}
      );
      assert.equal(response.isError, undefined, response.content[0].text);
      assert.equal(inserts.length, 1);
      const params = inserts[0];
      // Given: the heading. Not given: everything else keeps the stored value.
      assert.equal(params[3], 'New heading');
      assert.equal(params[5], OVERRIDE_ROW.pastoral_reflection);
      assert.equal(params[6], OVERRIDE_ROW.custom_collect);
      assert.equal(params[11], OVERRIDE_ROW.portal_position);
      assert.deepEqual(JSON.parse(params[8]), OVERRIDE_ROW.service_info);
      assert.equal(params[15], OVERRIDE_ROW.time);
      assert.equal(params[16], OVERRIDE_ROW.place);
      assert.deepEqual(JSON.parse(params[17]), OVERRIDE_ROW.roles);
    } finally {
      pool.query = saved;
    }
  });

  test('set_holy_day_override keeps fields that were not given (roles, service info, heading)', async () => {
    const inserts = [];
    const saved = pool.query;
    pool.query = async (text, params) => {
      if (/^\s*INSERT INTO holy_day_overrides/.test(String(text))) inserts.push(params);
      return fakeQuery(text, params);
    };
    try {
      const server = createMcpServer({ publicUrl: PUBLIC_URL, user: ROLES[2].user });
      const response = await server._registeredTools.set_holy_day_override.handler(
        { targetDate: '2026-12-27', pastoralReflection: 'Welcome', tenant: 'tenant-slug' },
        {}
      );
      assert.equal(response.isError, undefined, response.content[0].text);
      assert.equal(inserts.length, 1);
      // Positional values of saveHolyDayOverride's INSERT: 3 custom_heading, 5 pastoral_reflection,
      // 6 custom_collect, 8 service_info, 17 roles.
      const params = inserts[0];
      assert.equal(params[3], 'Stored heading');
      assert.equal(params[5], 'Welcome');
      assert.equal(params[6], 'Stored collect');
      assert.equal(JSON.parse(params[8]).time, '10.00');
      assert.deepEqual(JSON.parse(params[17]), [{ name: 'Pappi', holder: SEED.names[0] }, { name: 'Lukija', holder: '' }]);
    } finally {
      pool.query = saved;
    }
  });
});
