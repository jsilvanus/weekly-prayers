/**
 * UI check: date handling in the calendar-visibility components (DateRangeCalendar and the
 * highlight manager that uses it), with the browser clock set just after midnight in Helsinki,
 * when the UTC date is still the previous day.
 *
 *   cd frontend && npx vite --port 5199 --strictPort     (in one terminal)
 *   node scripts/ui-check-calendar.cjs                    (in another; BASE_URL overrides the address)
 *
 * Needs the global `playwright` package (npm i -g playwright). The API is mocked, no backend required.
 * Exit code 1 if any check fails.
 */
const { execSync } = require('child_process');
const path = require('path');
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));

const BASE_URL = process.env.BASE_URL || 'http://localhost:5199';
// 2026-11-30 00:30 in Helsinki (UTC+2) = 2026-11-29 22:30 UTC. Local date: 30 Nov. UTC date: 29 Nov.
const FAKE_NOW = new Date('2026-11-29T22:30:00Z');

const prayer = {
  id: 'p1', type: 'staff', typeLabel: 'staff', content: 'Testirukous', isApproved: true,
  ministryGroup: 'local', ministryTag: 'Testi', categoryLabel: 'ministry',
  startDate: '2026-11-23', endDate: '2026-12-06',
  highlightPriority: 1, highlightStartDate: '2026-11-30', highlightEndDate: '2026-12-06',
};

async function mockApi(page) {
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/auth/me')) {
      return json({ user: { id: 'u1', name: 'Testaaja', role: 'admin', tenant_id: 't1' } });
    }
    if (/\/api\/prayers\/?$/.test(url.pathname)) {
      return json({ week: 49, year: 2026, prayers: { bishop: [], pastor: [], staff: [prayer], public: [] } });
    }
    return json({});
  });
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`);
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ timezoneId: 'Europe/Helsinki', locale: 'fi-FI' });
  await context.addInitScript(() => sessionStorage.setItem('token', 'test'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: FAKE_NOW });
  await mockApi(page);

  await page.goto(`${BASE_URL}/admin?domain=prayers&tab=highlights`);
  await page.getByText('Aktiivinen nosto').first().waitFor({ timeout: 10000 }).catch(() => {});

  const body = await page.locator('body').innerText();
  check('highlight starting today (30 Nov local) is shown as active, not upcoming',
    body.includes('Aktiivinen nosto') && !body.includes('Tuleva nosto'),
    body.includes('Tuleva nosto') ? 'shown as "Tuleva nosto" (UTC date used for today)' : 'no active badge found');

  await page.getByRole('button', { name: 'Valitse kalenterista' }).first().click();
  await page.getByRole('button', { name: '1 vko (oletus)' }).first().click();
  const summary = await page.locator('text=Aikaväli:').first().locator('..').innerText();
  check('1 vko preset starts today and spans 7 local days (2026-11-30 -> 2026-12-06)',
    summary.includes('2026-11-30') && summary.includes('2026-12-06') && !summary.includes('2026-11-29'),
    summary.replace(/\s+/g, ' '));

  // The calendar's own preset buttons must agree with the manager's.
  await page.getByRole('button', { name: '2 vko', exact: true }).last().click();
  const summary2 = await page.locator('text=Aikaväli:').first().locator('..').innerText();
  check('calendar 2 vko preset spans 14 local days (2026-11-30 -> 2026-12-13)',
    summary2.includes('2026-11-30') && summary2.includes('2026-12-13'), summary2.replace(/\s+/g, ' '));

  // Daylight-saving change (clocks go back on 25 Oct 2026): 24 Oct 00:30 Helsinki = 23 Oct 21:30 UTC.
  const dstContext = await browser.newContext({ timezoneId: 'Europe/Helsinki', locale: 'fi-FI' });
  await dstContext.addInitScript(() => sessionStorage.setItem('token', 'test'));
  const dstPage = await dstContext.newPage();
  await dstPage.clock.install({ time: new Date('2026-10-23T21:30:00Z') });
  await mockApi(dstPage);
  await dstPage.goto(`${BASE_URL}/admin?domain=prayers&tab=highlights`);
  await dstPage.getByRole('button', { name: 'Valitse kalenterista' }).first().click();
  await dstPage.getByRole('button', { name: '2 vko', exact: true }).last().click();
  const dstSummary = await dstPage.locator('text=Aikaväli:').first().locator('..').innerText();
  check('2 vko preset across the autumn clock change ends on 2026-11-06',
    dstSummary.includes('2026-10-24') && dstSummary.includes('2026-11-06'), dstSummary.replace(/s+/g, ' '));

  check('no uncaught page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
