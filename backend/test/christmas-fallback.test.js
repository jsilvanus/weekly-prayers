import test from 'node:test';
import assert from 'node:assert';
import { buildFallbackHolyDayData, resolveHolyDayKeyForDate, getEasterSunday, toDateString } from '../src/services/pyhapaivaService.js';

// Names agree with anno-api's church calendar (kirkkovuosi), which the
// anno-api test suite checks against the official perikooppikalenterit.
const BAD_NAME = 'Helluntain jälkeisen ajan sunnuntai';

const nameOf = (iso) => buildFallbackHolyDayData(iso).name;

test('fallback names for the Christmas season (2026–2027)', async (t) => {
  const expected = {
    '2026-12-24': 'Jouluaatto',
    '2026-12-25': 'Joulupäivä',
    '2026-12-26': 'Tapaninpäivä',
    '2026-12-27': 'Apostoli Johanneksen päivä', // Sunday; replaces 1. sunnuntai joulusta
    '2026-12-28': 'Viattomien lasten päivä',
    '2026-12-29': '1. sunnuntai joulusta', // weekday, material of the Sunday
    '2026-12-31': 'Uudenvuodenaatto',
    '2023-12-31': '1. sunnuntai joulusta', // Sunday; Uudenvuodenaatto is an additional service
    '2023-01-01': 'Uudenvuodenpäivä',
    '2027-01-01': 'Uudenvuodenpäivä',
    '2027-01-02': '1. sunnuntai joulusta',
    '2027-01-03': '2. sunnuntai joulusta', // Sunday
    '2027-01-06': 'Loppiainen',
    '2027-01-07': 'Loppiainen',
  };
  for (const [iso, name] of Object.entries(expected)) {
    await t.test(iso, () => assert.strictEqual(nameOf(iso), name));
  }
});

test('no date from Dec 24 to Jan 8 is labelled as an ordinary Sunday after Pentecost, 2021–2035', () => {
  for (let y = 2021; y <= 2035; y++) {
    for (let d = new Date(Date.UTC(y, 11, 24)); d <= new Date(Date.UTC(y + 1, 0, 8)); d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10);
      assert.notStrictEqual(nameOf(iso), BAD_NAME, `${iso} must not be "${BAD_NAME}"`);
    }
  }
});

test('the Christmas-season key is used only for Dec 26 – Jan 8 (Christmas Eve and Day keep their own keys)', () => {
  assert.strictEqual(resolveHolyDayKeyForDate('2026-12-25'), 'christmas_day');
  assert.strictEqual(resolveHolyDayKeyForDate('2026-12-26'), 'christmas_season');
  assert.strictEqual(resolveHolyDayKeyForDate('2027-01-08'), 'christmas_season');
  assert.notStrictEqual(resolveHolyDayKeyForDate('2027-01-09'), 'christmas_season');
});

test('Sunday after Christmas is labelled by its number, 2021–2030', () => {
  // Sundays on Jan 2–5 are the 2nd Sunday after Christmas, otherwise the 1st
  const cases = {
    '2021-01-03': '2. sunnuntai joulusta', // Sunday
    '2022-01-02': '2. sunnuntai joulusta', // Sunday
    '2025-01-05': '2. sunnuntai joulusta', // Sunday
    '2024-12-29': '1. sunnuntai joulusta', // Sunday
    '2023-12-31': '1. sunnuntai joulusta', // Sunday
  };
  for (const [iso, name] of Object.entries(cases)) assert.strictEqual(nameOf(iso), name, iso);
});

test('the shared catalog is not modified by building Christmas-season data', () => {
  buildFallbackHolyDayData('2026-12-24');
  buildFallbackHolyDayData('2026-12-26');
  assert.strictEqual(nameOf('2026-12-25'), 'Joulupäivä');
});

test('no date from Jan 9 to the day before Easter is labelled as Pentecost season', () => {
  for (let y = 2021; y <= 2035; y++) {
    const easter = toDateString(getEasterSunday(y));
    for (let d = new Date(Date.UTC(y, 0, 9)); d.getUTCFullYear() === y; d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10);
      if (iso >= easter) break;
      const data = buildFallbackHolyDayData(iso);
      if (data.season === 'Helluntain jälkeinen aika') assert.fail(`${iso} must not be in the Pentecost season`);
    }
  }
});

test('Epiphany Sundays are numbered from the first Sunday after Loppiainen', () => {
  // 2027: Jan 6 is a Wednesday, first Sunday after it Jan 10
  assert.strictEqual(buildFallbackHolyDayData('2027-01-10').name, '1. sunnuntai loppiaisesta');
  assert.strictEqual(buildFallbackHolyDayData('2027-01-10').season, 'Loppiaisaika');
  assert.strictEqual(buildFallbackHolyDayData('2027-01-17').name, '2. sunnuntai loppiaisesta');
  assert.strictEqual(buildFallbackHolyDayData('2027-01-13').name, '1. sunnuntai loppiaisesta'); // weekday
  // 2027 Easter is Mar 28: Septuagesima Jan 24, Ash Wednesday Feb 10, Laskiainen Feb 7
  assert.strictEqual(buildFallbackHolyDayData('2027-01-24').name, '3. sunnuntai ennen paastonaikaa');
  assert.strictEqual(buildFallbackHolyDayData('2027-01-31').name, '2. sunnuntai ennen paastonaikaa');
  assert.strictEqual(buildFallbackHolyDayData('2027-02-07').name, 'Laskiaissunnuntai');
  assert.strictEqual(buildFallbackHolyDayData('2027-02-10').name, 'Tuhkakeskiviikko');
  assert.strictEqual(buildFallbackHolyDayData('2027-02-14').season, 'Paastonaika');
  assert.strictEqual(buildFallbackHolyDayData('2027-02-14').name, '1. paastonajan sunnuntai');
  assert.strictEqual(buildFallbackHolyDayData('2027-03-21').name, 'Palmusunnuntai');
});

const seasonOf = (iso) => buildFallbackHolyDayData(iso).season;

test('Easter to Pentecost: Pääsiäisaika, Helluntaiaika, then Helluntain jälkeinen aika (2027)', () => {
  // Easter 2027 is Mar 28; Pentecost May 16; Trinity May 23
  assert.strictEqual(seasonOf('2027-03-27'), 'Paastonaika');
  assert.strictEqual(seasonOf('2027-03-28'), 'Pääsiäisaika');
  assert.strictEqual(buildFallbackHolyDayData('2027-05-06').name, 'Helatorstai');
  assert.strictEqual(seasonOf('2027-05-14'), 'Pääsiäisaika');
  assert.strictEqual(seasonOf('2027-05-15'), 'Helluntaiaika'); // Helluntaiaatto
  assert.strictEqual(buildFallbackHolyDayData('2027-05-16').name, 'Helluntaipäivä');
  assert.strictEqual(seasonOf('2027-05-22'), 'Helluntaiaika');
  assert.strictEqual(buildFallbackHolyDayData('2027-05-23').name, 'Pyhän Kolminaisuuden päivä');
  assert.strictEqual(seasonOf('2027-05-23'), 'Helluntain jälkeinen aika');
  assert.strictEqual(buildFallbackHolyDayData('2027-05-30').name, '2. sunnuntai helluntaista');
  assert.strictEqual(buildFallbackHolyDayData('2027-04-04').name, '1. sunnuntai pääsiäisestä');
});

test('the turn into Advent: Friday and Saturday before 1st Advent belong to the previous season (2021, 2027)', () => {
  // 2021: 1st Advent Nov 28; 2027: 1st Advent Nov 28
  assert.strictEqual(seasonOf('2021-11-26'), 'Helluntain jälkeinen aika');
  assert.strictEqual(buildFallbackHolyDayData('2021-11-27').name, 'Tuomiosunnuntai (Kristuksen kuninkuuden sunnuntai)');
  assert.strictEqual(seasonOf('2021-11-28'), 'Adventtiaika');
  assert.strictEqual(buildFallbackHolyDayData('2027-11-28').name, '1. adventtisunnuntai');
  assert.strictEqual(buildFallbackHolyDayData('2027-11-27').season, 'Helluntain jälkeinen aika');
});

test('Advent runs to Dec 23 and Christmas Eve on a Sunday is the 4th Advent Sunday', () => {
  assert.strictEqual(seasonOf('2022-12-23'), 'Adventtiaika');
  assert.strictEqual(buildFallbackHolyDayData('2023-12-24').name, '4. adventtisunnuntai');
  assert.strictEqual(buildFallbackHolyDayData('2026-12-24').name, 'Jouluaatto');
});

test('Loppiainen and the days after it are Loppiaisaika', () => {
  assert.strictEqual(seasonOf('2027-01-06'), 'Loppiaisaika');
  assert.strictEqual(seasonOf('2027-01-08'), 'Loppiaisaika');
  assert.strictEqual(buildFallbackHolyDayData('2024-01-07').name, '1. sunnuntai loppiaisesta');
  assert.strictEqual(seasonOf('2026-01-05'), 'Jouluaika');
});

test('every day from Easter to Holy Week is in one of the Easter seasons or Lent', () => {
  for (let y = 2021; y <= 2035; y++) {
    const e = getEasterSunday(y);
    for (let k = -46; k <= 48; k++) {
      const d = new Date(y, e.getMonth(), e.getDate() + k, 12);
      const season = buildFallbackHolyDayData(toDateString(d)).season;
      const ok = k < 0
        ? ['Paastonaika', 'Paastonaikaa edeltävät sunnuntait'].includes(season)
        : (k < 48 ? season === 'Pääsiäisaika' : season === 'Helluntaiaika');
      assert.ok(ok, `${toDateString(d)} (k=${k}) has season ${season}`);
    }
  }
});
