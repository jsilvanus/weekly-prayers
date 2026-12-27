import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getPrayersForWeek,
  createPrayer,
  getPrayerById,
  approvePrayer,
  updatePrayerHighlight,
  updatePrayerPortalPlacement
} from '../services/prayerService.js';
import { getCurrentWeekInfoForTenant, formatDate } from '../utils/weekHelper.js';
import { getAllSettings, updateSettings } from '../services/settingsService.js';
import { getAllTenants } from '../services/tenantService.js';
import { getBibleForDate } from '../services/bibleService.js';
import { getDevotionForDate, saveDevotion } from '../services/devotionService.js';
import { getActiveMeditationsList, saveMeditation } from '../services/meditationService.js';
import { getHolyDayForDate, getHolyDayOverrideRow, saveHolyDayOverride } from '../services/pyhapaivaService.js';
import { decide, applyLlmSignal, llmReview } from '../services/moderation/index.js';
import { recordDecision } from '../services/moderation/decisions.js';
import { recordReject } from '../services/moderationDigest.js';
import { query } from '../db/index.js';
import {
  resolveCountTenantId,
  getWeekCount,
  incrementWeekCount
} from '../services/prayerCountService.js';
import {
  maskDeep,
  findHiddenPart,
  HIDDEN_TEXT_MESSAGE,
  safeErrorMessage,
  logToolError,
  prayerView,
  pendingPrayerView,
  prayerLiftView,
  settingsView,
  devotionView,
  meditationView,
  holyDayView,
  holyDayOverrideView,
  dailyWordView
} from './views.js';

function result(data) {
  return {
    content: [
      {
        type: 'text',
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2)
      }
    ]
  };
}

function errorResult(message) {
  return {
    content: [{ type: 'text', text: `Virhe / Error: ${message}` }],
    isError: true
  };
}

/** Logs the original error server-side and returns only the message an AI may see. */
function toolError(tool, err) {
  logToolError(tool, err);
  return errorResult(safeErrorMessage(err));
}

/** Refuses a write whose text holds a mask (`[email hidden]` and the like). Returns null when the text is clean. */
function refuseHiddenText(...values) {
  return findHiddenPart(values) ? errorResult(HIDDEN_TEXT_MESSAGE) : null;
}

function authError(publicUrl, message = 'Tämä toiminto vaatii kirjautumisen seurakunnan tunnuksella (kirjaudu työntekijänä tai ylläpitäjänä).') {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
    _meta: {
      'mcp/www_authenticate': [
        `Bearer resource_metadata="${publicUrl}/.well-known/oauth-protected-resource/mcp", scope="mcp", error="insufficient_scope", error_description="${message}"`
      ]
    }
  };
}

/** Grouped prayers (service output) as views. Public requests that nobody approved are left out for non-staff callers. */
function prayerGroups(grouped, staff) {
  const isApproved = (p) => (p.isApproved ?? p.is_approved) === true;
  return {
    bishop: grouped.bishop.map((p) => prayerView(p, { staff })),
    pastor: grouped.pastor.map((p) => prayerView(p, { staff })),
    staff: grouped.staff.map((p) => prayerView(p, { staff })),
    public: grouped.public.filter((p) => staff || isApproved(p)).map((p) => prayerView(p, { staff }))
  };
}

/** Text for a list entry: the content, or null with contentHidden when the text is not shown. */
function textFields(view) {
  return view.contentHidden ? { content: null, contentHidden: true } : { content: view.content };
}

// listAll is used ONLY by the anonymous discovery path (routes.js). It widens
// tool REGISTRATION so the catalogue lists every tool. Each handler still checks
// the caller's role itself, so listing a tool grants no access to it.
export function createMcpServer({ publicUrl, user, listAll = false }) {
  const server = new McpServer({
    name: 'weekly-prayers-mcp',
    version: '1.2.0'
  });

  const isStaff = user && ['worker', 'coordinator', 'bishop', 'admin'].includes(user.role);
  const isDevotionOrStaff = user && ['devotion', 'worker', 'coordinator', 'bishop', 'admin'].includes(user.role);
  const isCoordinator = user && ['coordinator', 'admin'].includes(user.role);
  const isAdmin = user && user.role === 'admin';
  const isBishopOrAdmin = user && ['bishop', 'admin'].includes(user.role);
  const isPrayerListUser = user && ['worker', 'coordinator', 'bishop', 'prayer_group', 'admin'].includes(user.role);

  // Personal data note shared by the tools that return people-related text.
  const PRIVACY_NOTE = 'Yhteystiedot ja tekijöiden nimet piilotetaan; tekstin sisällä olevia nimiä ei tunnisteta (contact details and authors\' names are hidden; names written inside a text are not recognised).';

  // ─────────────────────────────────────────────────────────────
  // 1. PUBLIC TOOLS (Available to anonymous parishioners & all users)
  // ─────────────────────────────────────────────────────────────

  // Tool: get_current_prayers
  server.registerTool(
    'get_current_prayers',
    {
      description: 'Hae tämänhetkisen rukousviikon aiheet (piispan aihe, kirkkoherran aihe, työalojen aiheet ja seurakuntalaisten aiheet) ja viikon tiedot, vastaa sitä mitä näkyy verkkosovelluksen etusivulla. Seurakuntalaisten rukouspyynnön teksti näkyy vain, kun työntekijä on hyväksynyt sen (muuten contentHidden: true). Get current week prayer requests and week information as displayed on the main page. A parishioner request text is shown only once staff has approved it (otherwise contentHidden: true). ' + PRIVACY_NOTE,
      inputSchema: {
        tenant: z.string().optional().describe('Seurakunnan tai yhtymän slug (esim. "parish-a", "union-b"). Jos tyhjä, käytetään oletusseurakuntaa.')
      }
    },
    async (args) => {
      try {
        const tenantSlug = args.tenant || null;
        const weekInfo = await getCurrentWeekInfoForTenant(tenantSlug);
        const prayers = await getPrayersForWeek(weekInfo.week, weekInfo.year, {
          includeUnapproved: isStaff,
          includeOriginal: isStaff,
          tenantSlug
        });

        const groups = prayerGroups(prayers, isStaff);
        // Keys this tool has always returned for ministry prayers.
        groups.staff = groups.staff.map((p) => ({ ...p, group: p.ministryGroup, tag: p.ministryTag }));

        return result({
          week: weekInfo.week,
          year: weekInfo.year,
          startDate: formatDate(weekInfo.startDate),
          endDate: formatDate(weekInfo.endDate),
          prayers: groups
        });
      } catch (err) {
        return toolError('get_current_prayers', err);
      }
    }
  );

  // Tool: get_prayers_for_week
  server.registerTool(
    'get_prayers_for_week',
    {
      description: 'Hae tietyn viikon rukousaiheet viikkonumeron ja vuoden perusteella. Seurakuntalaisten tekstit näkyvät vain hyväksyttyinä (muuten contentHidden: true). Get prayers for a specific calendar week number and year. Parishioner texts are shown only once approved (otherwise contentHidden: true). ' + PRIVACY_NOTE,
      inputSchema: {
        week: z.number().int().min(1).max(53).describe('Viikon numero (1-53)'),
        year: z.number().int().min(2020).max(2100).describe('Vuosi (esim. 2026)'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      try {
        const prayers = await getPrayersForWeek(args.week, args.year, {
          includeUnapproved: isStaff,
          includeOriginal: isStaff,
          tenantSlug: args.tenant || null
        });
        return result({ week: args.week, year: args.year, prayers: prayerGroups(prayers, isStaff) });
      } catch (err) {
        return toolError('get_prayers_for_week', err);
      }
    }
  );

  // Tool: get_daily_word
  server.registerTool(
    'get_daily_word',
    {
      description: 'Hae tämän päivän Päivän sana (raamatunjae, viite ja mietiskelyteksti) tai kirkkovuosikalenterin lukukappaleet. Get today\'s Daily Word scripture reading and reflection.',
      inputSchema: {}
    },
    async () => {
      try {
        const settings = await getAllSettings();
        const todayStr = new Date().toISOString().split('T')[0];
        const bibleData = await getBibleForDate(todayStr).catch(() => null);

        return result(maskDeep({
          dailyWord: dailyWordView(settings),
          lectionary: bibleData
        }));
      } catch (err) {
        return toolError('get_daily_word', err);
      }
    }
  );

  // Tool: get_prayer_counts
  server.registerTool(
    'get_prayer_counts',
    {
      description: 'Hae rukouslaskurin lukema tälle viikolle. Näyttää montako kertaa seurakuntalaiset ovat painaneet "Rukoilin tämän puolesta" -painiketta. Get total prayer count for the current week.',
      inputSchema: {
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      try {
        const weekInfo = await getCurrentWeekInfoForTenant(args.tenant || null);
        const tenantId = await resolveCountTenantId(args.tenant || null);
        const count = tenantId ? await getWeekCount(tenantId, weekInfo.week, weekInfo.year) : 0;
        return result({
          week: weekInfo.week,
          year: weekInfo.year,
          count
        });
      } catch (err) {
        return toolError('get_prayer_counts', err);
      }
    }
  );

  // Tool: increment_prayer_count
  server.registerTool(
    'increment_prayer_count',
    {
      description: 'Ilmoita rukoilleesi viikon aiheiden puolesta ("Rukoilin"-painike). Kasvattaa seurakunnan viikoittaista rukouslaskuria yhdellä. Register that you prayed for this week\'s prayer topics, incrementing the counter by 1.',
      inputSchema: {
        tenantId: z.string().optional().describe('Seurakunnan UUID')
      }
    },
    async (args) => {
      try {
        const weekInfo = await getCurrentWeekInfoForTenant(args.tenantId || null);
        const tenantId = await resolveCountTenantId(args.tenantId || null);
        const newCount = await incrementWeekCount(tenantId, weekInfo.week, weekInfo.year);
        return result({
          message: 'Rukouksesi on rekisteröity! Kiitos esirukouksesta.',
          week: weekInfo.week,
          year: weekInfo.year,
          newCount
        });
      } catch (err) {
        return toolError('increment_prayer_count', err);
      }
    }
  );

  // Tool: submit_public_prayer
  server.registerTool(
    'submit_public_prayer',
    {
      description: 'Lähetä julkinen seurakuntalaisen rukouspyyntö. Aihe tarkastetaan tekoälyn ja työntekijöiden toimesta ennen esillepanoa. Submit a public prayer request from a parishioner. The text is checked for personal data before it is stored; a request with personal data is rejected. The text is shown publicly only after a person has approved it.',
      inputSchema: {
        content: z.string().min(3).max(2000).describe('Rukouspyynnön teksti / Prayer request text'),
        startDate: z.string().optional().describe('Alkamispäivämäärä (YYYY-MM-DD), oletus: nykyinen viikko'),
        endDate: z.string().optional().describe('Päättymispäivämäärä (YYYY-MM-DD), oletus: nykyinen viikko')
      }
    },
    async (args) => {
      try {
        const hidden = refuseHiddenText(args.content);
        if (hidden) return hidden;

        let sDate = args.startDate;
        let eDate = args.endDate;
        if (!sDate || !eDate) {
          const current = await getCurrentWeekInfoForTenant();
          sDate = sDate || formatDate(current.startDate);
          eDate = eDate || formatDate(current.endDate);
        }

        // Same two-gate policy as POST /api/prayers. Nothing is stored on reject.
        const text = args.content.trim();
        let verdict = decide(text, 'fi');
        if (verdict.decision === 'reject') {
          // Counts only, never the text. A counter failure must not change the result.
          await recordReject(null, verdict.reasons).catch((err) => console.error(`Moderation reject counter failed: ${err.message}`));
          return errorResult('Rukouspyyntö sisältää henkilötietoja eikä sitä tallennettu. Poista henkilötiedot ja yritä uudelleen. / The prayer request contains personal data and was not stored. Remove the personal details and try again.');
        }

        // Optional second gate (self-hosted Ollama). Runs only for non-rejected drafts; null means no change.
        verdict = applyLlmSignal(verdict, await llmReview(text, 'fi'), text);

        const flagged = verdict.decision === 'review';
        const flagTypes = [...new Set([
          ...verdict.findings.map((f) => f.type),
          ...Object.keys(verdict.reasons).filter((k) => k.startsWith('llm_')),
        ])];
        const prayer = await createPrayer({
          userId: user && !user.isAnonymous ? user.id : null,
          type: 'public',
          originalContent: text,
          sanitizedContent: null,
          aiFlagged: flagged,
          aiFlagReason: flagged ? flagTypes.join(', ') : null,
          startDate: sDate,
          endDate: eDate,
          isApproved: false,
          redactedContent: flagged ? verdict.redactedSuggestion : text,
          redactionStatus: flagged ? 'needs_review' : 'clean',
          redactionSource: 'auto',
          moderationFindings: verdict.findings
        });
        await recordDecision(prayer.id, 'system', flagged ? 'auto_review' : 'auto_clean', verdict.reasons);

        return result({
          message: flagged
            ? 'Rukouspyyntö vastaanotettu ja merkitty tarkastettavaksi. Henkilötiedot poistetaan ennen julkaisua.'
            : 'Rukouspyyntö vastaanotettu. Se siirtyy työntekijöiden tarkastukseen ennen julkaisua.',
          prayerId: prayer.id,
          flagged,
          startDate: sDate,
          endDate: eDate
        });
      } catch (err) {
        return toolError('submit_public_prayer', err);
      }
    }
  );

  // Tool: list_parishes
  server.registerTool(
    'list_parishes',
    {
      description: 'Listaa sovelluksen seurakunnat ja seurakuntayhtymät (nimet, slugit, hiippakunnat ja verkkotunnukset). List available parishes and parish unions.',
      inputSchema: {}
    },
    async () => {
      try {
        const tenants = await getAllTenants();
        return result({
          parishes: tenants.map(t => ({
            id: t.id,
            name: t.name,
            slug: t.slug,
            type: t.type,
            diocese: t.diocese,
            domain: t.domain,
            weekRolloverDay: t.week_rollover_day || 'thursday',
            weekCycleMode: t.week_cycle_mode || 'thursday_cycle',
            highlightIcon: t.highlight_icon || 'candle'
          }))
        });
      } catch (err) {
        return toolError('list_parishes', err);
      }
    }
  );

  // ─────────────────────────────────────────────────────────────
  // 2. REGISTERED / STAFF TOOLS (Only visible in tools/list for authorized roles)
  // ─────────────────────────────────────────────────────────────

  // Tool: get_pending_prayers (Staff only)
  if (listAll || isStaff) server.registerTool(
    'get_pending_prayers',
    {
      description: 'Hae työntekijöiden tarkastusta ja hyväksyntää odottavat seurakuntalaisten rukouspyynnöt. Vaatii työntekijän roolin. Tekstiä ei näytetä ennen kuin henkilö on tarkistanut sen sovelluksessa (contentHidden: true); tarkistus tehdään reviewUrl-osoitteessa. (Staff only) Get prayer requests awaiting approval. Text is hidden until a person has checked it in the app at reviewUrl. ' + PRIVACY_NOTE,
      inputSchema: {}
    },
    async () => {
      if (!isStaff) return authError(publicUrl);
      try {
        const res = await query(
          `SELECT pr.id, pr.type, pr.redacted_content, pr.redaction_status,
                  pr.ai_flagged, pr.ai_flag_reason, pr.start_date, pr.end_date,
                  pr.created_at, pr.is_approved
           FROM prayer_requests pr
           WHERE pr.type = 'public' AND pr.is_approved = false
           ORDER BY pr.created_at ASC`
        );
        return result({
          pendingCount: res.rows.length,
          reviewUrl: `${publicUrl}/admin`,
          note: 'Hidden texts are read and redacted by a person in the app at reviewUrl.',
          prayers: res.rows.map(pendingPrayerView)
        });
      } catch (err) {
        return toolError('get_pending_prayers', err);
      }
    }
  );

  // Tool: approve_prayer (Staff only)
  if (listAll || isStaff) server.registerTool(
    'approve_prayer',
    {
      description: 'Hyväksy tai hylkää seurakuntalaisen rukouspyyntö. Hyväksyminen onnistuu vain, kun henkilö on tarkistanut ja muokannut tekstin sovelluksessa (redaction_status "redacted"). Pyyntöä, jonka tekstiä ei ole tarkistettu, ei voi hyväksyä tältä työkalulta. (Staff only) Approve or reject a pending prayer request. Approval works only after a person has checked and redacted the text in the app.',
      inputSchema: {
        id: z.string().describe('Rukouspyynnön UUID'),
        isApproved: z.boolean().describe('true = hyväksy julkaistavaksi, false = hylkää')
      }
    },
    async (args) => {
      if (!isStaff) return authError(publicUrl);
      try {
        const existing = await getPrayerById(args.id);
        if (!existing) return errorResult('Rukouspyyntöä ei löytynyt.');
        if (args.isApproved && existing.type === 'public') {
          const status = existing.redaction_status;
          if (status === 'clean') {
            return errorResult(`Rukouspyynnön tekstiä ei ole tarkistettu. Hyväksy pyyntö sovelluksessa osoitteessa ${publicUrl}/admin. / The request text has not been checked by a person. Approve it in the app at ${publicUrl}/admin.`);
          }
          if (status !== 'redacted') {
            return errorResult('Rukouspyyntö tarvitsee hyväksytyn julkaisuversion ennen hyväksyntää (REDACTION_REQUIRED). / The prayer request needs an accepted redacted version before approval (REDACTION_REQUIRED).');
          }
        }
        const updated = await approvePrayer(args.id, args.isApproved);
        if (!updated) return errorResult('Rukouspyyntöä ei löytynyt.');
        return result({
          message: args.isApproved ? 'Rukouspyyntö hyväksytty julkaistavaksi.' : 'Rukouspyyntö hylätty.',
          id: updated.id,
          isApproved: updated.is_approved
        });
      } catch (err) {
        return toolError('approve_prayer', err);
      }
    }
  );

  // Tool: set_prayer_highlight (Coordinator+)
  if (listAll || isCoordinator) server.registerTool(
    'set_prayer_highlight',
    {
      description: 'Nosta rukousaihe esille (Z-prioriteetti) ja aseta sille aktiivinen nostoaika. Korkeimman Z-arvon aiheet näkyvät kärkinostoina (Top 1–4). Nostoaika oletuksena 1 viikko. Z=0 poistaa noston. (Coordinator+) Set prayer highlight priority and date range.',
      inputSchema: {
        id: z.string().describe('Rukouspyynnön UUID'),
        highlightPriority: z.number().int().min(0).max(999).describe('Z-prioriteettiarvo (esim. 10 tai 20; 0 poistaa noston)'),
        startDate: z.string().optional().describe('Nostoajan alkupäivä (YYYY-MM-DD), oletus: tänään'),
        endDate: z.string().optional().describe('Nostoajan loppupäivä (YYYY-MM-DD), oletus: tänään + 6 pv (1 vko)')
      }
    },
    async (args) => {
      if (!isCoordinator) return authError(publicUrl, 'Vain koordinaattori tai ylläpitäjä voi hallita nostoja.');
      try {
        let sDate = args.startDate;
        let eDate = args.endDate;
        if (args.highlightPriority > 0 && (!sDate || !eDate)) {
          const now = new Date();
          const end = new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000);
          sDate = sDate || formatDate(now);
          eDate = eDate || formatDate(end);
        }

        const updated = await updatePrayerHighlight(args.id, args.highlightPriority, sDate, eDate);
        if (!updated) return errorResult('Rukousta ei löytynyt.');

        return result({
          message: args.highlightPriority > 0
            ? `Rukous nostettu esille prioriteetilla Z=${args.highlightPriority} (${sDate} – ${eDate}).`
            : 'Nosto poistettu rukoukselta.',
          id: updated.id,
          highlightPriority: updated.highlight_priority,
          highlightStartDate: updated.highlight_start_date,
          highlightEndDate: updated.highlight_end_date
        });
      } catch (err) {
        return toolError('set_prayer_highlight', err);
      }
    }
  );

  // Tool: create_staff_prayer (Staff only)
  if (listAll || isStaff) server.registerTool(
    'create_staff_prayer',
    {
      description: 'Luo työalan rukousaihe (esim. nuorisotyö, diakonia, lähetystyö). Teksti ei saa sisältää henkilötietoja. (Staff only) Create ministry prayer request. The text must not contain personal data.',
      inputSchema: {
        content: z.string().min(3).describe('Rukousaiheen teksti'),
        ministryGroup: z.enum(['local', 'international']).default('local').describe('Ryhmä 1 (local = Paikallinen seurakuntatyö) tai Ryhmä 2 (international = Kansainvälinen/lähetystyö)'),
        ministryTag: z.string().optional().describe('Työalan tunniste (esim. "Diakonia", "Nuoriso", "Lähetys")'),
        isYhtymaWide: z.boolean().default(false).describe('Onko aihe yhteinen koko seurakuntayhtymälle'),
        startDate: z.string().optional().describe('Alkamispäivämäärä (YYYY-MM-DD)'),
        endDate: z.string().optional().describe('Päättymispäivämäärä (YYYY-MM-DD)')
      }
    },
    async (args) => {
      if (!isStaff) return authError(publicUrl);
      try {
        const hidden = refuseHiddenText(args.content, args.ministryTag);
        if (hidden) return hidden;

        let sDate = args.startDate;
        let eDate = args.endDate;
        if (!sDate || !eDate) {
          const current = await getCurrentWeekInfoForTenant(user.tenantId);
          sDate = sDate || formatDate(current.startDate);
          eDate = eDate || formatDate(current.endDate);
        }

        const prayer = await createPrayer({
          userId: user.id,
          type: 'staff',
          originalContent: args.content.trim(),
          sanitizedContent: args.content.trim(),
          aiFlagged: false,
          ministryGroup: args.ministryGroup,
          ministryTag: args.ministryTag || null,
          isYhtymaWide: !!args.isYhtymaWide,
          tenantId: user.tenantId,
          startDate: sDate,
          endDate: eDate,
          isApproved: true
        });

        return result({
          message: 'Työalan rukousaihe luotu onnistuneesti.',
          id: prayer.id,
          startDate: sDate,
          endDate: eDate
        });
      } catch (err) {
        return toolError('create_staff_prayer', err);
      }
    }
  );

  // Tool: create_pastor_prayer (Admin only)
  if (listAll || isAdmin) server.registerTool(
    'create_pastor_prayer',
    {
      description: 'Aseta seurakunnan kirkkoherran viikoittainen rukousaihe. Teksti ei saa sisältää henkilötietoja. (Admin only) Create or update pastor prayer topic. The text must not contain personal data.',
      inputSchema: {
        content: z.string().min(3).describe('Kirkkoherran aiheen teksti'),
        startDate: z.string().optional().describe('Alkamispäivämäärä (YYYY-MM-DD)'),
        endDate: z.string().optional().describe('Päättymispäivämäärä (YYYY-MM-DD)')
      }
    },
    async (args) => {
      if (!isAdmin) return authError(publicUrl, 'Vain ylläpitäjä voi asettaa kirkkoherran aiheen.');
      try {
        const hidden = refuseHiddenText(args.content);
        if (hidden) return hidden;

        let sDate = args.startDate;
        let eDate = args.endDate;
        if (!sDate || !eDate) {
          const current = await getCurrentWeekInfoForTenant(user.tenantId);
          sDate = sDate || formatDate(current.startDate);
          eDate = eDate || formatDate(current.endDate);
        }

        const prayer = await createPrayer({
          userId: user.id,
          type: 'pastor',
          originalContent: args.content.trim(),
          sanitizedContent: args.content.trim(),
          aiFlagged: false,
          tenantId: user.tenantId,
          startDate: sDate,
          endDate: eDate,
          isApproved: true
        });

        return result({
          message: 'Kirkkoherran aihe tallennettu onnistuneesti.',
          id: prayer.id,
          startDate: sDate,
          endDate: eDate
        });
      } catch (err) {
        return toolError('create_pastor_prayer', err);
      }
    }
  );

  // Tool: create_bishop_prayer (Bishop/Admin only)
  if (listAll || isBishopOrAdmin) server.registerTool(
    'create_bishop_prayer',
    {
      description: 'Aseta hiippakunnan piispan rukousaihe. Huom: piispan aiheen yhteydessä ei näytetä käyttäjän nimeä. Teksti ei saa sisältää henkilötietoja. (Bishop/Admin only) Create bishop prayer topic. The text must not contain personal data.',
      inputSchema: {
        content: z.string().min(3).describe('Piispan aiheen teksti'),
        startDate: z.string().optional().describe('Alkamispäivämäärä (YYYY-MM-DD)'),
        endDate: z.string().optional().describe('Päättymispäivämäärä (YYYY-MM-DD)')
      }
    },
    async (args) => {
      if (!isBishopOrAdmin) return authError(publicUrl, 'Vain piispa tai ylläpitäjä voi lisätä piispan aiheen.');
      try {
        const hidden = refuseHiddenText(args.content);
        if (hidden) return hidden;

        let sDate = args.startDate;
        let eDate = args.endDate;
        if (!sDate || !eDate) {
          const current = await getCurrentWeekInfoForTenant();
          sDate = sDate || formatDate(current.startDate);
          eDate = eDate || formatDate(current.endDate);
        }

        const prayer = await createPrayer({
          userId: user.id,
          type: 'bishop',
          originalContent: args.content.trim(),
          sanitizedContent: args.content.trim(),
          aiFlagged: false,
          startDate: sDate,
          endDate: eDate,
          isApproved: true
        });

        return result({
          message: 'Piispan rukousaihe tallennettu onnistuneesti.',
          id: prayer.id,
          startDate: sDate,
          endDate: eDate
        });
      } catch (err) {
        return toolError('create_bishop_prayer', err);
      }
    }
  );

  // Tool: get_intercession_list (Staff & Prayer Group only)
  if (listAll || isPrayerListUser) server.registerTool(
    'get_intercession_list',
    {
      description: 'Hae sunnuntain jumalanpalveluksen esirukouslista (saarnatuolilista/esilukijan lista). Sisältää piispan ja kirkkoherran aiheet, nostetut aiheet sekä seurakunnan ja seurakuntalaisten aiheet jäsenneltynä. Vain hyväksytyt seurakuntalaisten tekstit. (Staff & Prayer Group only) Get Sunday service intercessions. ' + PRIVACY_NOTE,
      inputSchema: {
        week: z.number().int().optional().describe('Viikon numero (oletus: kuluva viikko)'),
        year: z.number().int().optional().describe('Vuosi (oletus: kuluva vuosi)'),
        highlightsOnly: z.boolean().default(false).describe('Hae vain nostetut aiheet'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      if (!isPrayerListUser) return authError(publicUrl, 'Esirukouslistan katselu vaatii työntekijän, esirukousryhmän tai ylläpitäjän oikeudet.');
      try {
        let week = args.week;
        let year = args.year;
        if (!week || !year) {
          const current = await getCurrentWeekInfoForTenant(args.tenant || null);
          week = week || current.week;
          year = year || current.year;
        }

        const prayers = await getPrayersForWeek(week, year, {
          includeUnapproved: false,
          includeOriginal: false,
          tenantSlug: args.tenant || null
        });

        const views = {
          bishop: prayers.bishop.map((p) => prayerView(p)),
          pastor: prayers.pastor.map((p) => prayerView(p)),
          staff: prayers.staff.map((p) => prayerView(p)),
          public: prayers.public.map((p) => prayerView(p))
        };
        const filterHighlights = (list) => args.highlightsOnly ? list.filter(p => p.highlightPriority > 0) : list;

        return result({
          week,
          year,
          title: `Sunnuntain esirukouslista – Viikko ${week}/${year}`,
          bishopPrayer: views.bishop.filter(v => !v.contentHidden).map(v => v.content),
          pastorPrayer: views.pastor.filter(v => !v.contentHidden).map(v => v.content),
          highlights: views.staff.concat(views.public).filter(p => p.highlightPriority > 0).map(p => ({
            id: p.id,
            ...textFields(p),
            zValue: p.highlightPriority,
            category: p.type === 'staff' ? 'Työala' : 'Seurakuntalainen'
          })),
          ministryPrayers: filterHighlights(views.staff).map(p => ({
            id: p.id,
            ...textFields(p),
            group: p.ministryGroup,
            tag: p.ministryTag
          })),
          parishionerPrayers: filterHighlights(views.public).map(p => ({
            id: p.id,
            ...textFields(p)
          }))
        });
      } catch (err) {
        return toolError('get_intercession_list', err);
      }
    }
  );

  // Tool: get_parish_settings (Admin only)
  if (listAll || isAdmin) server.registerTool(
    'get_parish_settings',
    {
      description: 'Hae seurakunnan ilme-, väripaletti-, nostokuvake-, viikkosykli- ja logoasetukset. Henkilöiden nimiä (piispa, kirkkoherra) ei näytetä. (Admin only) Get parish settings and branding. Names of people (bishop, pastor) are not included.',
      inputSchema: {}
    },
    async () => {
      if (!isAdmin) return authError(publicUrl, 'Vain ylläpitäjä voi tarkastella seurakunnan asetuksia.');
      try {
        const settings = await getAllSettings();
        return result({ settings: settingsView(settings) });
      } catch (err) {
        return toolError('get_parish_settings', err);
      }
    }
  );

  // Tool: update_parish_settings (Admin only)
  if (listAll || isAdmin) server.registerTool(
    'update_parish_settings',
    {
      description: 'Päivitä seurakunnan ilme- ja toiminta-asetuksia, kuten viikon vaihtumispäivä (week_rollover_day), viikkosykli (week_cycle_mode), nostokuvake (highlight_icon), seurakunnan nimi tai väripaletti. Palauttaa asetukset ilman henkilöiden nimiä. (Admin only) Update parish settings. Returns the settings without names of people.',
      inputSchema: {
        week_rollover_day: z.enum(['thursday', 'wednesday', 'friday', 'monday']).optional().describe('Viikon vaihtumispäivä (oletus: "thursday")'),
        week_cycle_mode: z.enum(['thursday_cycle', 'rollover', 'calendar']).optional().describe('Rukousviikon sykli ("thursday_cycle" = To–Ke, "rollover" = ennakoiva, "calendar" = Ma–Su)'),
        highlight_icon: z.enum(['candle', 'star', 'hands']).optional().describe('Nostokuvake rukousaiheille ("candle" = 🕯️, "star" = ⭐, "hands" = 🙏)'),
        church_logo_variant: z.enum(['auto', 'fi_se', 'se_fi', 'en_fi']).optional().describe('Kirkon virallisen logon kieliversio: "auto" (käyttäjän asetuksen mukaan), "fi_se" (suomi/ruotsi), "se_fi" (ruotsi/suomi), "en_fi" (englanti/suomi)'),
        parish_name: z.string().optional().describe('Seurakunnan nimi'),
        color_palette: z.string().optional().describe('Kirkon väripaletti')
      }
    },
    async (args) => {
      if (!isAdmin) return authError(publicUrl, 'Vain ylläpitäjä voi muuttaa seurakunnan asetuksia.');
      try {
        const hidden = refuseHiddenText(args.parish_name, args.color_palette);
        if (hidden) return hidden;

        const updated = await updateSettings(args);
        return result({
          message: 'Seurakunnan asetukset päivitetty onnistuneesti.',
          settings: settingsView(updated)
        });
      } catch (err) {
        return toolError('update_parish_settings', err);
      }
    }
  );

  // ─────────────────────────────────────────────────────────────
  // 4. DEVOTIONS, MEDITATIONS, LITURGY OF THE HOURS & PYHÄPÄIVÄ
  // ─────────────────────────────────────────────────────────────

  // Tool: get_today_devotion
  server.registerTool(
    'get_today_devotion',
    {
      description: 'Hae päivän hartaus (tai valitun päivän hartaus) rakennuspalikoineen (blocks), raamatunkohtineen, rukouksineen ja virsineen. Kirjoittajasta näytetään vain tyyppi ja titteli, ei nimeä. Get today\'s devotion including modular building blocks. The author is shown as type and title only, never a name.',
      inputSchema: {
        date: z.string().optional().describe('Päivämäärä muodossa YYYY-MM-DD (oletus: tämä päivä)'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      try {
        const devotion = await getDevotionForDate(args.tenant || null, args.date || null);
        return result({ devotion: devotionView(devotion) });
      } catch (err) {
        return toolError('get_today_devotion', err);
      }
    }
  );

  // Tool: construct_devotion (Devotion Author or Staff only)
  if (listAll || isDevotionOrStaff) server.registerTool(
    'construct_devotion',
    {
      description: 'Luo tai päivitä päivän hartaus (Hartaus) käyttäen joko jäsenneltyjä kenttiä tai rakennuspalikoita (blocks: intro, scripture, reflection, prayer, hymn, blessing, media_embed, candle_lighting, children_story, liturgical_psalm, versicle_response, silence_timer). Voit myös nostaa hartauden etusivun portaaliin (portalPosition: "above" | "below" | null). Tekstit eivät saa sisältää henkilötietoja. (Devotion Author or Staff only) The text must not contain personal data. openingQuote and blessing fields are not stored by the app.',
      inputSchema: {
        targetDate: z.string().optional().describe('Kohdepäivä YYYY-MM-DD (oletus: tämä päivä)'),
        title: z.string().min(2).describe('Hartauden otsikko'),
        format: z.enum(['structured', 'single_block', 'blocks']).default('blocks').describe('Hartauden muoto'),
        openingQuote: z.string().optional().describe('Alkusitaatti tai johdanto (ei tallennu / not stored)'),
        scriptureReference: z.string().optional().describe('Raamatunkohdan viite (esim. "Ps. 23:1-3")'),
        scriptureText: z.string().optional().describe('Raamatunkohdan teksti'),
        reflection: z.string().optional().describe('Varsinainen hartausteksti / pohdinta'),
        prayer: z.string().optional().describe('Rukous'),
        hymn: z.string().optional().describe('Virsi tai hengellinen laulu (esim. "VK 1:1")'),
        blessing: z.string().optional().describe('Siunaus (ei tallennu / not stored)'),
        youtubeUrl: z.string().optional().describe('YouTube-upotuksen URL'),
        blocks: z.array(z.any()).optional().describe('Valinnainen lista rakennuspalikoita (BlockRenderer-muodossa: [{ id, type, data }])'),
        authorType: z.enum(['self', 'other_user', 'custom_text']).default('self').describe('Kirjoittajan attribuutiotapa (other_user vaatii käyttäjätunnuksen, jota tämä työkalu ei tarjoa)'),
        authorDisplayName: z.string().optional().describe('Julkinen kirjoittajanimi (jos custom_text). Nimi ei näy takaisin tekoälylle.'),
        portalPosition: z.enum(['above', 'below', 'carousel', 'none']).optional().describe('Nosta hartaus pääsivulle karusellin ylä- tai alapuolelle ("above", "below", "none")'),
        isPublished: z.boolean().default(true).describe('Onko hartaus julkaistu'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      if (!isDevotionOrStaff) return authError(publicUrl, 'Hartauden luominen vaatii hartauden kirjoittajan tai työntekijän oikeudet.');
      try {
        const hidden = refuseHiddenText(args.title, args.openingQuote, args.scriptureReference, args.scriptureText, args.reflection, args.prayer, args.hymn, args.blessing, args.authorDisplayName, args.blocks);
        if (hidden) return hidden;

        const saved = await saveDevotion(
          {
            target_date: args.targetDate,
            title: args.title,
            format: args.blocks && args.blocks.length > 0 ? 'structured' : args.format,
            content: args.reflection,
            scripture_reference: args.scriptureReference,
            scripture_text: args.scriptureText,
            closing_prayer: args.prayer,
            hymn_suggestion: args.hymn,
            youtube_url: args.youtubeUrl,
            blocks: args.blocks || null,
            author_type: args.authorType,
            author_custom_text: args.authorDisplayName,
            portal_position: args.portalPosition === 'none' ? null : (args.portalPosition || null),
            is_published: args.isPublished,
            tenant_slug: args.tenant || undefined
          },
          user
        );
        return result({
          message: 'Hartaus tallennettu onnistuneesti.',
          devotion: devotionView({ ...saved, isCustom: true, isFallback: false })
        });
      } catch (err) {
        return toolError('construct_devotion', err);
      }
    }
  );

  // Tool: get_meditations
  server.registerTool(
    'get_meditations',
    {
      description: 'Hae seurakunnan meditaatiot ja rukoushetket (esim. Lönnebon rukoushelmet, Lutherin katekismusmeditaatio, Jeesuksen rukous, Lectio Divina, Examen, Lasten adventti- ja kynttilähetki) rakennuspalikoineen (blocks). Get active meditations and their building blocks.',
      inputSchema: {
        includeInactive: z.boolean().default(false).describe('Sisällytä myös piilotetut meditaatiot'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      try {
        const meditations = await getActiveMeditationsList({
          includeInactive: args.includeInactive && isDevotionOrStaff,
          tenantSlug: args.tenant || null
        });
        return result({ meditations: meditations.map(meditationView) });
      } catch (err) {
        return toolError('get_meditations', err);
      }
    }
  );

  // Tool: construct_meditation (Devotion Author or Staff only)
  if (listAll || isDevotionOrStaff) server.registerTool(
    'construct_meditation',
    {
      description: 'Rakenna uusi meditaatio tai muokkaa olemassa olevaa meditaatiota rakennuspalikoista (blocks: intro, candle_lighting, children_story, multi_strand, bead_sequence, steps_guide, breathing_timer, silence_timer, liturgical_psalm, versicle_response, scripture, reflection, prayer, hymn, blessing, media_embed). Voit myös nostaa meditaation etusivulle (portalPosition: "above" | "below" | "none"). Tekstit eivät saa sisältää henkilötietoja. (Staff or Devotion Author only) The text must not contain personal data.',
      inputSchema: {
        id: z.string().optional().describe('Olemassa olevan meditaation ID tai slug (jos muokataan)'),
        slug: z.string().optional().describe('Yksilöllinen tunniste (esim. "lasten_adventtihetki")'),
        title: z.string().min(2).describe('Meditaation otsikko'),
        subtitle: z.string().optional().describe('Alaotsikko'),
        category: z.string().default('custom').describe('Kategoria (esim. "Rukoushelmet", "Katekismus", "Perheet & Lapset", "Hiljaisuus")'),
        icon: z.string().default('🕯️').describe('Kuvake-emoji (esim. 📿, 🕯️, 🌿, 📖)'),
        shortDescription: z.string().optional().describe('Lyhyt kuvaus korttinäkymään'),
        introduction: z.string().optional().describe('Johdantoteksti'),
        blocks: z.array(z.any()).min(1).describe('Meditaation rakennuspalikat ([{ id, type, data }])'),
        portalPosition: z.enum(['above', 'below', 'carousel', 'none']).optional().describe('Nosta meditaatio etusivulle karusellin ylä- tai alapuolelle'),
        isPublished: z.boolean().default(true).describe('Onko meditaatio julkinen'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      if (!isDevotionOrStaff) return authError(publicUrl, 'Meditaation luominen tai muokkaaminen vaatii työntekijän tai hartauden kirjoittajan oikeudet.');
      try {
        const hidden = refuseHiddenText(args.title, args.subtitle, args.category, args.shortDescription, args.introduction, args.blocks);
        if (hidden) return hidden;

        const saved = await saveMeditation(
          {
            id: args.id,
            slug: args.slug,
            title: args.title,
            subtitle: args.subtitle,
            category: args.category,
            icon: args.icon,
            shortDescription: args.shortDescription,
            introduction: args.introduction,
            blocks: args.blocks,
            portal_position: args.portalPosition === 'none' ? null : (args.portalPosition || null),
            is_published: args.isPublished,
            tenant: args.tenant
          },
          user
        );
        return result({
          message: 'Meditaatio tallennettu onnistuneesti.',
          meditation: meditationView(saved)
        });
      } catch (err) {
        return toolError('construct_meditation', err);
      }
    }
  );

  // Tool: get_liturgical_hours
  server.registerTool(
    'get_liturgical_hours',
    {
      description: 'Hae Kirkkokäsikirja III:n mukaiset hetkirukoukset (Laudes/Aamurukous, Seksti/Päivärukous, Vesper/Iltarukous, Kompletorio/Yörukous sekä Pieni rukoushetki) vuorolauseineen, psalmeineen, kiitosvirsineen (Benedictus, Magnificat, Nunc dimittis) ja ABC-nuotteineen. Get canonical Liturgy of the Hours with liturgical blocks and ABC notation.',
      inputSchema: {
        date: z.string().optional().describe('Päivämäärä YYYY-MM-DD (oletus: tämä päivä)'),
        hour: z.enum(['all', 'laudes', 'seksti', 'vesper', 'kompletorio']).default('all').describe('Haluttu rukoushetki tai "all"')
      }
    },
    async (args) => {
      try {
        const data = await getBibleForDate(args.date || null);
        const hours = data.liturgicalHours || {};
        return result(maskDeep({
          date: data.date,
          holyDay: data.holyDay,
          liturgicalHours: args.hour === 'all' ? hours : { [args.hour]: hours[args.hour] }
        }));
      } catch (err) {
        return toolError('get_liturgical_hours', err);
      }
    }
  );

  // Tool: get_holy_day
  server.registerTool(
    'get_holy_day',
    {
      description: 'Hae Pyhäpäivä-sivun (/pyhapaiva) kirkkovuoden tiedot, liturginen väri, Anno API:n lukukappaleet (1. lukukappale, 2. lukukappale, Evankeliumi, Päivän psalmi, Päivän rukous) sekä seurakunnan oma otsikko ja kuvaus valitulle päivälle. Tehtävien haltijoista näytetään vain, onko tehtävä täytetty (assigned), ei nimeä. Messutiedoista näytetään vain aika ja paikka. Get Church Year Holy Day readings and parish overrides. Role holders are shown only as assigned or not; their names are not included.',
      inputSchema: {
        date: z.string().optional().describe('Päivämäärä YYYY-MM-DD (oletus: tuleva sunnuntai / pyhäpäivä)'),
        translation: z.enum(['KR92']).default('KR92').describe('Raamatunkäännös (vain KR92 tuettu)'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      try {
        const data = await getHolyDayForDate({
          date: args.date || null,
          tenant: args.tenant || null,
          translation: args.translation || 'KR92'
        });
        return result(holyDayView(data));
      } catch (err) {
        return toolError('get_holy_day', err);
      }
    }
  );

  // Tool: set_holy_day_override (Staff only)
  if (listAll || isStaff) server.registerTool(
    'set_holy_day_override',
    {
      description: 'Aseta seurakunnan oma otsikko (customHeading), kuvaus (customDescription), paimenellinen saatesana (pastoralReflection) ja etusivunosto (portalPosition: "above" | "below" | "none") tietylle kirkkovuoden pyhäpäivälle. Kentät, joita et anna, säilyvät ennallaan (myös tehtävien haltijat ja messutiedot, joita tämä työkalu ei muuta). Messutiedot (serviceInfo) muokataan verkkosovelluksessa. Teksti ei saa sisältää henkilötietoja. (Staff only) Fields you do not give keep their stored values. Service info and role holders are changed only in the web app. The text must not contain personal data.',
      inputSchema: {
        targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Pyhäpäivän päivämäärä YYYY-MM-DD'),
        customHeading: z.string().optional().describe('Seurakunnan oma otsikko pyhäpäivälle'),
        customDescription: z.string().optional().describe('Seurakunnan oma kuvaus pyhäpäivälle'),
        pastoralReflection: z.string().optional().describe('Paimenellinen tervehdys tai selitys'),
        customCollect: z.string().optional().describe('Vaihtoehtoinen päivän rukous'),
        portalPosition: z.enum(['above', 'below', 'carousel', 'none']).optional().describe('Nosta pyhäpäivä etusivulle karusellin ylä- tai alapuolelle'),
        tenant: z.string().optional().describe('Seurakunnan slug')
      }
    },
    async (args) => {
      if (!isStaff) return authError(publicUrl, 'Pyhäpäivän seurakuntakohtaisten tietojen muokkaaminen vaatii työntekijän oikeudet.');
      try {
        const hidden = refuseHiddenText(args.customHeading, args.customDescription, args.pastoralReflection, args.customCollect);
        if (hidden) return hidden;

        const tenant = args.tenant || user?.tenantId || null;
        const existing = await getHolyDayOverrideRow(args.targetDate, tenant);
        // saveHolyDayOverride replaces every column, so fields the caller did not give are carried over.
        const keep = (given, stored) => (given !== undefined ? given : stored);
        const saved = await saveHolyDayOverride(args.targetDate, {
          tenant,
          holy_day_code: existing ? existing.holy_day_code : null,
          custom_heading: keep(args.customHeading, existing?.custom_heading),
          custom_description: keep(args.customDescription, existing?.custom_description),
          pastoral_reflection: keep(args.pastoralReflection, existing?.pastoral_reflection),
          custom_collect: keep(args.customCollect, existing?.custom_collect),
          portal_position: args.portalPosition !== undefined
            ? (args.portalPosition === 'none' ? null : args.portalPosition)
            : (existing ? existing.portal_position : null),
          service_info: existing ? existing.service_info : {},
          custom_hymns: existing ? existing.custom_hymns : [],
          readings_override: existing ? existing.readings_override : null,
          blocks: existing ? existing.blocks : null,
          is_published: existing ? existing.is_published !== false : true,
          time: existing ? existing.time : null,
          place: existing ? existing.place : null,
          roles: existing ? existing.roles : null
        }, user);
        return result({
          message: 'Pyhäpäivän seurakuntakohtaiset tiedot tallennettu.',
          override: holyDayOverrideView(saved)
        });
      } catch (err) {
        return toolError('set_holy_day_override', err);
      }
    }
  );

  // Tool: set_prayer_portal_lift (Staff only)
  if (listAll || isStaff) server.registerTool(
    'set_prayer_portal_lift',
    {
      description: 'Nosta yksittäinen rukousaihe (piispan, kirkkoherran, työalan tai seurakuntalaisen julkinen rukous) suoraan pääportaalin (/) etusivulle karusellin yläpuolelle ("above"), alapuolelle ("below") tai poista nosto ("none"). Palauttaa vain tunnisteen ja sijainnin. (Staff only) Returns only the id and placement.',
      inputSchema: {
        prayerId: z.string().uuid().describe('Rukousaiheen UUID'),
        portalPosition: z.enum(['above', 'below', 'carousel', 'none']).describe('Sijainti pääportaalissa: "above" (karusellin yläpuolella), "below" (karusellin alapuolella), "carousel" (oma dia karusellissa) tai "none" (ei nostoa)'),
        portalOrder: z.number().int().default(0).describe('Järjestysnumero nostojen joukossa')
      }
    },
    async (args) => {
      if (!isStaff) return authError(publicUrl, 'Rukousaiheen nostaminen etusivulle vaatii työntekijän oikeudet.');
      try {
        const pos = args.portalPosition === 'none' ? null : args.portalPosition;
        const updated = await updatePrayerPortalPlacement(args.prayerId, pos, args.portalOrder);
        if (!updated) return errorResult('Rukousaihetta ei löytynyt.');
        return result({
          message: pos ? `Rukousaihe nostettu etusivulle (${pos === 'above' ? 'karusellin yläpuolelle' : pos === 'carousel' ? 'karusellin diaksi' : 'karusellin alapuolelle'}).` : 'Rukousaiheen etusivunosto poistettu.',
          prayer: prayerLiftView(updated)
        });
      } catch (err) {
        return toolError('set_prayer_portal_lift', err);
      }
    }
  );

  return server;
}
