/**
 * Hour-of-prayer templates built from the existing block types.
 * Source: docs/hetkirukous-kirkkokasikirja-notes.md (Kirkkokäsikirja, rukoushetket).
 *
 * E/S call-and-response lines map to versicle_response pairs (v = E, r = S).
 * Shared rules (Halleluja and Gloria Patri omitted in Lent, Ylistys omitted on
 * Maundy Thursday to Holy Saturday) are not applied automatically: staff edit
 * the blocks for the season.
 */


// ---- Shared pieces (Kirkkokäsikirja III, rukoushetket) ----
const EP = (title, pairs, gloria = false) => ({
  type: 'versicle_response',
  data: { title, leaderLabel: 'E', assemblyLabel: 'S', includeGloriaPatri: gloria, pairs },
});
const PR = (title, content, amen = 'Aamen.') => ({ type: 'prayer', data: { title, content, amen } });
const PS = (title, antiphon, text, reference = '', gloria = true) => ({
  type: 'liturgical_psalm',
  data: { title, reference, antiphon, antiphon_abc: '', text, layout: 'indented', includeGloriaPatri: gloria },
});
const HY = (title, hint) => ({ type: 'hymn', data: { number: '', title, verses: '', hint } });
const SCR = (title = 'Raamatunluku') => ({ type: 'scripture', data: { title, reference: '', text: '', translation: 'KR92' } });
const PUHE = () => ({ type: 'reflection', data: { title: 'Puhe tai mietiskely', content: '' } });
const BLS = (text = 'Siunatkoon meitä kaikkivaltias ja armollinen Jumala, Isä ja Poika ja Pyhä Henki. Aamen.') => ({
  type: 'blessing',
  data: { title: 'Siunaus', text },
});
const YLI = () => EP('Ylistys (Benedicamus)', [{ v: 'Kiittäkäämme Herraa!', r: 'Jumalalle kiitos. Halleluja!' }]);
const PAATOS = () => HY('Päätösmusiikki', 'Virsi, laulu tai soitinmusiikkia');
const VUOROR = [
  { v: 'Jumala, Herra Sebaot, lohduta meitä.', r: 'Kirkasta kasvosi, niin me saamme avun.' },
  { v: 'Tule, Kristus, ja auta meitä.', r: 'Lunasta meidät armosi tähden.' },
  { v: 'Herra, kuule rukoukseni.', r: 'Kallista korvasi huutoni puoleen.' },
];
const ISA = () => PR('Isä meidän', 'Isä meidän, joka olet taivaissa, pyhitetty olkoon sinun nimesi, tulkoon sinun valtakuntasi, tapahtukoon sinun tahtosi myös maan päällä niin kuin taivaassa. Anna meille tänäkin päivänä meidän jokapäiväinen leipämme ja anna meille meidän syntimme anteeksi, niin kuin mekin annamme anteeksi niille, jotka ovat meitä vastaan rikkoneet. Älä saata meitä kiusaukseen, vaan päästä meidät pahasta. Sillä sinun on valtakunta ja voima ja kunnia iankaikkisesta iankaikkiseen.');
const PAIVA = () => PR('Päivän rukous', '');
const JOHDANTO = (title = 'Johdanto') => EP(title, [
  { v: 'Herra, avaa minun huuleni,', r: 'niin suuni julistaa sinun kunniaasi.' },
  { v: 'Jumala, ole armollinen, pelasta minut.', r: 'Riennä avukseni, Herra.' },
  { v: 'Kunnia Isälle ja Pojalle ja Pyhälle Hengelle,', r: 'niin kuin oli alussa, nyt on ja aina, iankaikkisesta iankaikkiseen. Aamen. Halleluja.' },
]);
const ESIRUKOUS_AAMU = () => EP('Esirukous', [
  { v: 'Jumala, me kiitämme sinua tästä uudesta päivästä. Anna Kristuksen ylösnousemuksen valaista elämäämme.', r: 'Herra, armahda meitä.' },
  { v: 'Anna valosi loistaa kaikille, jotka elävät pimeydessä ja kuoleman varjossa.', r: 'Kristus, armahda meitä.' },
  { v: 'Anna Pyhän Hengen kantaa meissä tänään hedelmää: iloa, rakkautta ja kärsivällisyyttä.', r: 'Herra, armahda meitä.' },
]);
const ESIRUKOUS_ILTA = () => EP('Esirukous', [
  { v: 'Muista, Herra, kirkkoasi, varjele se pahan vallasta ja tee se täydelliseksi rakkaudessa.', r: 'Herra, armahda meitä.' },
  { v: 'Tue kaikkia, joille on uskottu valtaa, että he edistäisivät tehtävissään rauhaa.', r: 'Kristus, armahda meitä.' },
  { v: 'Anna sairaiden ja masentuneiden tuntea yhteyttä Kristuksen kärsimykseen ja tulla osallisiksi hänen lohdutuksestaan.', r: 'Herra, armahda meitä.' },
]);
const SYNNIT = () => [
  PR('Synnintunnustus', 'Tunnustamme edessäsi, pyhä Jumala, että olemme tehneet syntiä ajatuksin ja sanoin, teoin ja laiminlyönnein. Muista meitä laupeudessasi ja anna meille Jeesuksen Kristuksen tähden anteeksi, mitä olemme rikkoneet.', ''),
  EP('Synninpäästö', [{ v: 'Kaikkivaltias Jumala antakoon meille syntimme anteeksi ja johtakoon meidät ikuiseen elämään.', r: 'Aamen.' }]),
];
const PAIVA_RUKOUS = [
  JOHDANTO(),
  HY('Virsi', 'Virsi, laulu tai soitinmusiikkia (johdannon edellä)'),
  PS('Psalmi', '', '', ''),
  SCR(),
  EP('Responsorio', [
    { v: 'Minä saan vaeltaa Jumalan edessä. Siellä on elämä ja valo.', r: 'Minä saan vaeltaa Jumalan edessä. Siellä on elämä ja valo.' },
    { v: 'Sinä pelastit minut kuolemasta, et antanut jalkani astua harhaan.', r: 'Minä saan vaeltaa Jumalan edessä. Siellä on elämä ja valo.' },
  ], true),
  EP('Rukousjakso: vuororukous', VUOROR),
  PAIVA(),
  ISA(),
  EP('Siunaus', [{ v: 'Herra siunatkoon meitä. Hän varjelkoon meidät kaikesta pahasta ja johtakoon meidät iankaikkiseen elämään.', r: 'Aamen.' }]),
  PAATOS(),
];

const ILTA_RUKOUS = [
  JOHDANTO(),
  HY('Virsi', 'Vesperin hymni (s. 281, jumalanpalvelusliite nro 752)'),
  PS('Psalmi', '', '', 'Vaihtoehto: Ef. 1: 3–10; Fil. 2: 6–11; 1. Piet. 2: 21–24; Ilm. 4: 11; Ilm. 15: 3–4'),
  SCR(),
  EP('Responsorio', [
    { v: 'Sinun sanasi on lamppu, valo askeleillani.', r: 'Sinun sanasi on lamppu, valo askeleillani.' },
    { v: 'Sinä olet suojani ja kilpeni, sanaasi minä turvaan.', r: 'Sinun sanasi on lamppu, valo askeleillani.' },
  ], true),
  PUHE(),
  PS('Marian kiitoslaulu (Magnificat)', 'Kristusta, Vapahtajaamme ja iankaikkista Jumalaa, Marian poikaa, me ylistämme ikuisesti.', 'Minun sieluni ylistää Herran suuruutta … [teksti kirjasta]', 'Luuk. 1:46–55'),
  EP('Rukousjakso: vuororukous', VUOROR),
  ESIRUKOUS_ILTA(),
  PAIVA(),
  ISA(),
  YLI(),
  BLS('Siunatkoon meitä kaikkivaltias ja armollinen Jumala, Isä ja Poika ja Pyhä Henki. Aamen.'),
  PAATOS(),
];

const VALON_RUKOUS = [
  EP('Johdanto', [
    { v: 'Jeesus Kristus on maailman valo,', r: 'johon pimeydellä ei ole valtaa.' },
    { v: 'Jää, Herra, meidän luoksemme,', r: 'sillä päivä on jo kääntynyt iltaan.' },
    { v: 'Sinun luonasi on elämän lähde,', r: 'sinun valostasi me saamme valon.' },
  ]),
  HY('Valon hymni', 'Lauletaan virren 565 sävelmällä (jumalanpalvelusliite nro 755a). Hymni 3 säkeistöä.'),
  EP('Kiitosrukous', [{ v: 'Rukoilkaamme.', r: 'Aamen.' }]),
  PR('Kiitosrukous (teksti)', 'Herra, meidän Jumalamme, kaiken hyvän antaja, joka olet pelastanut meidät pimeyden vallasta … [teksti kirjasta]'),
  PS('Psalmi 141', 'Olkoon rukoukseni edessäsi uhrisavuna, olkoot kohotetut käteni iltauhri.', '', 'Ps. 141:1–4, 8', true),
];

const KOMPLETORIO = [
  EP('Johdanto', [
    { v: 'Herra, avaa minun huuleni,', r: 'niin suuni julistaa sinun kunniaasi.' },
    { v: 'Jumala, ole armollinen, pelasta minut.', r: 'Riennä avukseni, Herra.' },
  ]),
  ...SYNNIT(),
  HY('Virsi', 'Kompletorion hymni (s. 282, jumalanpalvelusliite nro 754)'),
  PS('Psalmi', '', '', '', true),
  SCR(),
  EP('Responsorio', [
    { v: 'Sinun käsiisi, Herra, minä uskon henkeni.', r: 'Sinun käsiisi, Herra, minä uskon henkeni.' },
    { v: 'Sinä lunastat minut vapaaksi, sinä uskollinen Jumala.', r: 'Sinun käsiisi, Herra, minä uskon henkeni.' },
  ], true),
  PUHE(),
  PS('Simeonin kiitoslaulu (Nunc dimittis)', 'Suojele meitä, Herra, valvoessamme, varjele nukkuessamme, niin että valvomme Kristuksen kanssa ja voimme levätä turvassa.', 'Herra, nyt sinä annat palvelijasi rauhassa lähteä … [teksti kirjasta]', 'Luuk. 2:29–32'),
  EP('Rukousjakso: vuororukous', VUOROR),
  PAIVA(),
  ISA(),
  YLI(),
  EP('Siunaus', [{ v: 'Siunatkoon meitä kaikkivaltias ja armollinen Jumala. Hän antakoon meille rauhan yön ja autuaan lopun.', r: 'Aamen.' }]),
];

const PIENI_REKUKOUS = [
  HY('Alkuvirsi', 'Virren sijasta voi olla muuta musiikkia'),
  EP('Johdanto', [{ v: 'Isän ja Pojan ja Pyhän Hengen nimeen.', r: 'Aamen.' }]),
  ...SYNNIT(),
  PS('Psalmi', '', '', 'Psalmin sijasta voidaan laulaa virsi', true),
  SCR(),
  HY('Vastaus', 'Vastauksena voi olla virsi, laulu tai soitinmusiikkia'),
  PUHE(),
  HY('Virsi', 'Virren sijasta voi olla muuta musiikkia'),
  PAIVA(),
  ISA(),
  EP('Siunaus', [{ v: 'Siunatkoon meitä kaikkivaltias ja armollinen Jumala, Isä ja Poika ja Pyhä Henki.', r: 'Aamen.' }]),
  PAATOS(),
];

/**
 * Lent (paastonaika) version of any hour: Halleluja and Gloria Patri are
 * left out, and the Ylistys response uses the Lent wording.
 */
export function toLentVersion(blocks) {
  return blocks.map((b) => {
    const d = JSON.parse(JSON.stringify(b.data));
    if (b.type === 'liturgical_psalm' || b.type === 'versicle_response') d.includeGloriaPatri = false;
    if (b.type === 'versicle_response' && Array.isArray(d.pairs)) {
      d.pairs = d.pairs.map((p) => ({
        v: p.v,
        r: (p.r || '').replace(' Halleluja.', '').replace('Jumalalle kiitos. Halleluja!', 'Aamen, aamen.'),
      }));
    }
    if (b.type === 'prayer') d.amen = (d.amen || '').replace(' Halleluja.', '');
    return { type: b.type, data: d };
  });
}

const LAUDES = [
  {
    type: 'versicle_response',
    data: {
      title: 'Johdanto',
      leaderLabel: 'E',
      assemblyLabel: 'S',
      includeGloriaPatri: false,
      pairs: [
        { v: 'Herra, avaa minun huuleni,', r: 'niin suuni julistaa sinun kunniaasi.' },
        { v: 'Jumala, ole armollinen, pelasta minut.', r: 'Riennä avukseni, Herra.' },
        {
          v: 'Kunnia Isälle ja Pojalle ja Pyhälle Hengelle,',
          r: 'niin kuin oli alussa, nyt on ja aina, iankaikkisesta iankaikkiseen. Aamen. Halleluja.',
        },
      ],
    },
  },
  {
    type: 'hymn',
    data: { number: '', title: 'Virsi', verses: '', hint: 'Virsi, laulu tai soitinmusiikkia' },
  },
  {
    type: 'liturgical_psalm',
    data: {
      title: 'Psalmi',
      reference: '',
      antiphon: '',
      antiphon_abc: '',
      text: '',
      layout: 'indented',
      includeGloriaPatri: true,
    },
  },
  {
    type: 'scripture',
    data: { reference: '', text: '', translation: 'KR92' },
  },
  {
    type: 'versicle_response',
    data: {
      title: 'Responsorio',
      leaderLabel: 'E',
      assemblyLabel: 'S',
      includeGloriaPatri: true,
      pairs: [
        { v: 'Laupeudestasi minä turvaan jo varhaisesta aamusta.', r: 'Laupeudestasi minä turvaan jo varhaisesta aamusta.' },
        { v: 'Sinun puoleesi minä käännyn, osoita tie, jota kulkea.', r: 'Laupeudestasi minä turvaan jo varhaisesta aamusta.' },
      ],
    },
  },
  {
    type: 'reflection',
    data: { title: 'Puhe tai mietiskely', content: '' },
  },
  {
    type: 'liturgical_psalm',
    data: {
      title: 'Sakariaan kiitoslaulu (Benedictus)',
      reference: 'Luuk. 1:68–79',
      antiphon: 'Meidän Jumalamme armahtaa meitä hyvyydessään: korkeudesta saapuu luoksemme aamun koitto.',
      antiphon_abc: '',
      text: 'Ylistetty olkoon Herra, Israelin Jumala! …',
      layout: 'indented',
      includeGloriaPatri: true,
    },
  },
  {
    type: 'versicle_response',
    data: {
      title: 'Rukousjakso: vuororukous',
      leaderLabel: 'E',
      assemblyLabel: 'S',
      includeGloriaPatri: false,
      pairs: [
        { v: 'Jumala, Herra Sebaot, lohduta meitä.', r: 'Kirkasta kasvosi, niin me saamme avun.' },
        { v: 'Tule, Kristus, ja auta meitä.', r: 'Lunasta meidät armosi tähden.' },
        { v: 'Herra, kuule rukoukseni.', r: 'Kallista korvasi huutoni puoleen.' },
      ],
    },
  },
  {
    type: 'versicle_response',
    data: {
      title: 'Esirukous',
      leaderLabel: 'E',
      assemblyLabel: 'S',
      includeGloriaPatri: false,
      pairs: [
        {
          v: 'Jumala, me kiitämme sinua tästä uudesta päivästä. Anna Kristuksen ylösnousemuksen valaista elämäämme.',
          r: 'Herra, armahda meitä.',
        },
        {
          v: 'Anna valosi loistaa kaikille, jotka elävät pimeydessä ja kuoleman varjossa.',
          r: 'Kristus, armahda meitä.',
        },
        {
          v: 'Anna Pyhän Hengen kantaa meissä tänään hedelmää: iloa, rakkautta ja kärsivällisyyttä.',
          r: 'Herra, armahda meitä.',
        },
      ],
    },
  },
  {
    type: 'prayer',
    data: { title: 'Päivän rukous', content: '', amen: 'Aamen.' },
  },
  {
    type: 'prayer',
    data: {
      title: 'Isä meidän',
      content:
        'Isä meidän, joka olet taivaissa, pyhitetty olkoon sinun nimesi, tulkoon sinun valtakuntasi, tapahtukoon sinun tahtosi myös maan päällä niin kuin taivaassa. Anna meille tänäkin päivänä meidän jokapäiväinen leipämme ja anna meille meidän syntimme anteeksi, niin kuin mekin annamme anteeksi niille, jotka ovat meitä vastaan rikkoneet. Älä saata meitä kiusaukseen, vaan päästä meidät pahasta. Sillä sinun on valtakunta ja voima ja kunnia iankaikkisesta iankaikkiseen.',
      amen: 'Aamen.',
    },
  },
  {
    type: 'versicle_response',
    data: {
      title: 'Ylistys (Benedicamus)',
      leaderLabel: 'E',
      assemblyLabel: 'S',
      includeGloriaPatri: false,
      pairs: [{ v: 'Kiittäkäämme Herraa!', r: 'Jumalalle kiitos. Halleluja!' }],
    },
  },
  {
    type: 'blessing',
    data: {
      title: 'Siunaus',
      text: 'Siunatkoon meitä kaikkivaltias ja armollinen Jumala, Isä ja Poika ja Pyhä Henki. Aamen.',
    },
  },
  {
    type: 'hymn',
    data: { number: '', title: 'Päätösmusiikki', verses: '', hint: 'Virsi, laulu tai soitinmusiikkia' },
  },
];

/** Hour templates offered as one-click additions in the block builder. */
export const HOUR_TEMPLATES = [
  { id: 'laudes', label: '⏰ Aamurukous (Laudes)', blocks: LAUDES },
  { id: 'paivaru', label: '⏰ Päivärukous (Ad sextam)', blocks: PAIVA_RUKOUS },
  { id: 'iltaru', label: '⏰ Iltarukous (Vesper)', blocks: ILTA_RUKOUS },
  { id: 'valon', label: '🕯️ Valon rukous (Lucernarium)', blocks: VALON_RUKOUS },
  { id: 'kompletorio', label: '🌙 Kompletorio', blocks: KOMPLETORIO },
  { id: 'pieni', label: '🕊️ Pieni rukoushetki', blocks: PIENI_REKUKOUS },
];

/** Copies a template into fresh blocks with unique ids. */
export function instantiateTemplate(template, { lent = false } = {}) {
  const stamp = Date.now();
  const source = lent ? toLentVersion(template.blocks) : template.blocks;
  return source.map((b, i) => ({
    id: `${b.type}_${stamp}_${i}_${Math.random().toString(36).slice(2, 6)}`,
    type: b.type,
    data: JSON.parse(JSON.stringify(b.data)),
  }));
}
