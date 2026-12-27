import { query } from '../db/index.js';

export const DEFAULT_PORTAL_CONFIG = {
  carousel: {
    enabled: true,
    autoPlayMs: 7000,
    slides: [
      { id: 'hartaus', visible: true, order: 1 },
      { id: 'hours', visible: true, order: 2 },
      { id: 'pyhapaiva', visible: true, order: 3 },
      { id: 'prayers', visible: true, order: 4 }
    ]
  },
  liftActiveDevotion: 'none', // 'none' | 'above' | 'below' | 'carousel'
  liftCurrentPyhapaiva: 'none', // 'none' | 'above' | 'below' | 'carousel'
  liftedMeditations: {}, // { [meditationId]: 'above' | 'below' | 'carousel' | 'none' }
  sections: [
    { id: 'hartaus', visible: true, position: 'below', order: 1 },
    { id: 'pyhapaiva', visible: true, position: 'below', order: 2 },
    { id: 'hours', visible: true, position: 'below', order: 3 },
    { id: 'prayers', visible: true, position: 'below', order: 4 },
    { id: 'meditations', visible: true, position: 'below', order: 5 },
    { id: 'bible', visible: true, position: 'below', order: 6 }
  ]
};

export const DEFAULT_SETTINGS = {
  parish_name: 'Tuomiokirkkoseurakunta',
  parish_subtitle: 'Viikon rukousaiheet',
  yhtyma_name: 'Tampereen seurakuntayhtymä',
  color_palette: 'cathedral_blue', // cathedral_blue, liturgical_green, episcopal_purple, liturgical_red, liturgical_gold, custom
  custom_color: '#1e3a5f',
  show_church_logo: 'true',
  show_parish_logo: 'true',
  church_logo_url: '',
  parish_logo_url: '',
  bishop_name: 'Matti Repo',
  bishop_diocese: 'Tampereen hiippakunta',
  bishop_crest_url: '/tampere_piispan_vaakuna.png',
  show_bishop_prayer: 'true',
  pastor_name: 'Olli-Pekka Silfverhuth',
  pastor_title: 'Kirkkoherra',
  pastor_logo_url: '',
  show_pastor_prayer: 'true',
  ministry_groups: JSON.stringify(['Paikallinen seurakuntatyö', 'Kansainvälinen vastuu ja lähetys', 'Lapset ja nuoret', 'Diakonia ja lähimmäispalvelu']),
  ministry_tags: JSON.stringify(['Diakonia', 'Nuorisotyö', 'Lähetystyö', 'Musiikkityö', 'Varhaiskasvatus', 'Jumalanpalvelus', 'Yhteisötyö']),
  daily_word_enabled: 'true',
  daily_word_title: 'Päivän sana',
  daily_word_verse: 'Ps. 103:1–4',
  daily_word_content: 'Ylistä Herraa, minun sieluni, ja kaikki mitä minussa on, hänen pyhää nimeään. Ylistä Herraa, minun sieluni, äläkä unohda, mitä hyvää hän on sinulle tehnyt.',
  daily_word_reflection: 'Herra on laupias ja armahtavainen, pitkämielinen ja suuri armossaan. Hän antaa anteeksi syntisi ja parantaa sairautesi.',
  week_rollover_day: 'thursday',
  week_cycle_mode: 'thursday_cycle',
  highlight_icon: 'candle',
  church_logo_variant: 'auto',
  active_modules: JSON.stringify(['prayers', 'bible', 'hours', 'hartaus', 'meditations', 'pyhapaiva']),
  active_meditations: JSON.stringify(['lonnebo_beads', 'luther_wreath', 'jesus_prayer', 'lectio_divina', 'examen', 'advent_children']),
  brand_name: 'Rukoushetki',
  header_prominence: 'parish',
  module_title_prayers: 'Esirukoukset',
  module_title_bible: 'Raamattu & Sana',
  module_title_hours: 'Hetkirukous',
  module_title_hartaus: 'Hartaus',
  module_title_meditations: 'Meditaatiot',
  module_title_pyhapaiva: 'Pyhäpäivä',
  portal_config: JSON.stringify(DEFAULT_PORTAL_CONFIG)
};

/** Settings that name people. They are never shown to an AI client (see src/mcp/views.js). */
export const PERSONAL_SETTING_KEYS = Object.freeze(['bishop_name', 'pastor_name']);

export async function getAllSettings() {
  try {
    const result = await query('SELECT key, value FROM site_settings');
    const settings = { ...DEFAULT_SETTINGS };

    for (const row of result.rows) {
      settings[row.key] = row.value;
    }

    return settings;
  } catch (error) {
    // If table doesn't exist yet, return defaults
    return DEFAULT_SETTINGS;
  }
}

export async function getSetting(key, defaultValue = null) {
  try {
    const result = await query('SELECT value FROM site_settings WHERE key = $1', [key]);
    if (result.rows.length > 0 && result.rows[0].value !== null) {
      return result.rows[0].value;
    }
    return DEFAULT_SETTINGS[key] !== undefined ? DEFAULT_SETTINGS[key] : defaultValue;
  } catch (error) {
    return DEFAULT_SETTINGS[key] !== undefined ? DEFAULT_SETTINGS[key] : defaultValue;
  }
}

export async function updateSettings(newSettings = {}) {
  const keys = Object.keys(newSettings);
  for (const key of keys) {
    const value = String(newSettings[key]);
    await query(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value]
    );
  }

  // Synchronize tenant names if parish_name or yhtyma_name are updated
  try {
    if (newSettings.parish_name) {
      await query(
        `UPDATE tenants SET name = $1, updated_at = NOW() WHERE slug = 'tuomiokirkko'`,
        [newSettings.parish_name.trim()]
      );
    }
    if (newSettings.yhtyma_name) {
      await query(
        `UPDATE tenants SET name = $1, updated_at = NOW() WHERE type = 'seurakuntayhtyma'`,
        [newSettings.yhtyma_name.trim()]
      );
    }
    if (newSettings.week_rollover_day || newSettings.week_cycle_mode) {
      const rollover = newSettings.week_rollover_day || 'thursday';
      const cycle = newSettings.week_cycle_mode || 'thursday_cycle';
      await query(
        `UPDATE tenants SET week_rollover_day = $1, week_cycle_mode = $2, updated_at = NOW()`,
        [rollover, cycle]
      );
    }
    if (newSettings.highlight_icon) {
      await query(
        `UPDATE tenants SET highlight_icon = $1, updated_at = NOW()`,
        [newSettings.highlight_icon]
      );
    }
    if (newSettings.church_logo_variant) {
      await query(
        `UPDATE tenants SET church_logo_variant = $1, updated_at = NOW()`,
        [newSettings.church_logo_variant]
      );
    }
    if (newSettings.active_modules) {
      const modulesVal = typeof newSettings.active_modules === 'string'
        ? newSettings.active_modules
        : JSON.stringify(newSettings.active_modules);
      await query(
        `UPDATE tenants SET active_modules = $1::jsonb, updated_at = NOW()`,
        [modulesVal]
      );
    }
    if (newSettings.portal_config) {
      const portalVal = typeof newSettings.portal_config === 'string'
        ? newSettings.portal_config
        : JSON.stringify(newSettings.portal_config);
      await query(
        `UPDATE tenants SET portal_config = $1::jsonb, updated_at = NOW()`,
        [portalVal]
      );
    }
  } catch (e) {
    // Tenants table might not exist in old migrations
  }

  return getAllSettings();
}
