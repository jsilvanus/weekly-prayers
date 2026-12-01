/**
 * Hour-of-prayer templates built from the existing block types.
 * Source: docs/hetkirukous-kirkkokasikirja-notes.md (Kirkkokäsikirja, rukoushetket).
 *
 * E/S call-and-response lines map to versicle_response pairs (v = E, r = S).
 * Shared rules (Halleluja and Gloria Patri omitted in Lent, Ylistys omitted on
 * Maundy Thursday to Holy Saturday) are not applied automatically: staff edit
 * the blocks for the season.
 */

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
];

/** Copies a template into fresh blocks with unique ids. */
export function instantiateTemplate(template) {
  const stamp = Date.now();
  return template.blocks.map((b, i) => ({
    id: `${b.type}_${stamp}_${i}_${Math.random().toString(36).slice(2, 6)}`,
    type: b.type,
    data: JSON.parse(JSON.stringify(b.data)),
  }));
}
