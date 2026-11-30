/**
 * Gospel canticles of the hours of prayer (Kirkkokäsikirja), Finnish text.
 * Text is as printed in the Kirkkokäsikirja hour pages. Notation (Gregorian
 * settings per tone) is added later; see services/canticleService.js.
 */

export const DOXOLOGY = [
  'Kunnia Isälle ja Pojalle',
  'ja Pyhälle Hengelle,',
  'niin kuin oli alussa, nyt on ja aina,',
  'iankaikkisesta iankaikkiseen. Aamen.',
];

export const GOSPEL_CANTICLES = {
  benedictus: {
    id: 'benedictus',
    title: 'Sakariaan kiitoslaulu (Benedictus)',
    reference: 'Luuk. 1: 68–79',
    hour: 'morning',
    verses: [
      'Ylistetty olkoon Herra, Israelin Jumala!',
      'Armossaan hän on katsonut kansansa puoleen ja valmistanut sille lunastuksen.',
      'Väkevän pelastajan hän on nostanut meille palvelijansa Daavidin suvusta, niin kuin hän ikiajoista asti on luvannut pyhien profeettojensa suulla.',
      'Hän on pelastanut meidät vihollistemme vallasta, kaikkien vihamiestemme käsistä.',
      'Hän on nyt osoittanut laupeutensa, uskollisuutensa isiämme kohtaan.',
      'Hän on pitänyt mielessään pyhän liittonsa, valan, jonka hän isällemme Abrahamille vannoi.',
      'Näin me saamme pelotta palvella häntä vihollisistamme vapaina, pyhinä ja vanhurskaina hänen edessään kaikkina elämämme päivinä.',
      'Ja sinua, lapsi, kutsutaan Korkeimman profeetaksi. Sinä käyt Herran edellä ja raivaat tien hänelle.',
      'Sinä johdat hänen kansansa tuntemaan pelastuksen, syntien anteeksiantamisen.',
      'Näin meidän Jumalamme hyvyydessään armahtaa meitä: Korkeudesta saapuu luoksemme aamun koitto.',
      'Se loistaa pimeydessä ja kuoleman varjossa eläville, se ohjaa jalkamme rauhan tielle.',
    ],
    antiphon: 'Meidän Jumalamme armahtaa meitä hyvyydessään: Korkeudesta saapuu luoksemme aamun koitto.',
    doxology: true,
  },
  magnificat: {
    id: 'magnificat',
    title: 'Marian kiitoslaulu (Magnificat)',
    reference: 'Luuk. 1: 46–55',
    hour: 'evening',
    verses: [
      'Minun sieluni ylistää Herran suuruutta, minun henkeni riemuitsee Jumalasta, Vapahtajastani, sillä hän on luonut katseensa vähäiseen palvelijaansa.',
      'Tästedes kaikki sukupolvet ylistävät minua autuaaksi, sillä Voimallinen on tehnyt minulle suuria tekoja.',
      'Hänen nimensä on pyhä, polvesta polveen hän osoittaa laupeutensa niille, jotka häntä pelkäävät.',
      'Hänen kätensä on tehnyt mahtavia tekoja, hän on lyönyt hajalle ne, joilla on ylpeät ajatukset sydämessään.',
      'Hän on syössyt vallanpitäjät istuimiltaan ja korottanut alhaiset.',
      'Nälkäiset hän on ruokkinut runsain määrin, mutta rikkaat hän on lähettänyt pois tyhjin käsin.',
      'Hän on pitänyt huolen Israelista, palvelijastaan, hän on muistanut kansaansa ja osoittanut laupeutensa Abrahamille ja hänen jälkeläisilleen, ajasta aikaan, niin kuin hän on isillemme luvannut.',
    ],
    antiphon: 'Kristusta, Vapahtajaamme ja iankaikkista Jumalaa, Marian poikaa, me ylistämme ikuisesti.',
    doxology: true,
  },
  nunc_dimittis: {
    id: 'nunc_dimittis',
    title: 'Simeonin kiitoslaulu (Nunc dimittis)',
    reference: 'Luuk. 2: 29–32',
    hour: 'compline',
    verses: [
      'Herra, nyt sinä annat palvelijasi rauhassa lähteä, niin kuin olet luvannut.',
      'Minun silmäni ovat nähneet sinun pelastuksesi, jonka olet kaikille kansoille valmistanut: valon, joka koittaa pakanakansoille, kirkkauden, joka loistaa Israelille, kansallesi.',
    ],
    antiphon: 'Suojele meitä, Herra, valvoessamme, varjele nukkuessamme, niin että valvomme Kristuksen kanssa ja voimme levätä turvassa.',
    doxology: true,
  },
};

/** Gregorian psalm/canticle tones: the 8 modes, plus the peregrinus (tone 'pe'). */
export const GREGORIAN_TONES = ['1', '2', '3', '4', '5', '6', '7', '8', 'pe'];
