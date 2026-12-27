# Weekly Prayers (Rukous) - Viikottaiset rukousaiheet

Sovellus seurakuntien ja seurakuntayhtymien viikottaisten rukousaiheiden, pyhäpäivätekstien, hartauksien ja meditaatioiden hallintaan, moderointiin ja esittämiseen.

## Ominaisuudet

- **Kirkkoherran ja piispan rukousaiheet:** Viikottaiset teemat ja liturgiset tervehdykset.
- **Työalojen rukouspyynnöt:** Työntekijöiden ja työalojen (diakonia, nuorisotyö, lähetys jne.) rukousaiheet.
- **Julkiset rukouspyynnöt:** Seurakuntalaisten jättämät pyynnöt sääntöpohjaisella (ja valinnaisella itse isännöidyllä Ollama-) moderoinnilla sekä työntekijöiden hyväksynnällä.
- **Portaali ja sisältömoduulit:** Etusivun portaalinäkymä (`/`, `/portal`, `/etusivu`), **Pyhäpäivä / Kirkkovuosi** (`/pyhapaiva`) seurakuntakohtaisilla mukautuksilla, **Raamattu & Hetkirukoukset** (`/raamattu`, `/hetkirukous`, Anno API -integraatio), **Hartaudet** (`/hartaus`) sekä **Meditaatiot / Hiljaisuus** (`/meditations`, koostettavat lohkosivut).
- **Moniseurakuntatuki (Multi-tenancy):** Tuki seurakunnille ja seurakuntayhtymille hierarkioineen ja yhtymälaajuisille aiheille.
- **Viikoittaiset esirukousviestit:** Tilaajalista- ja roolipohjaiset sähköpostiviestit Tunnus-postirelayn (`@tunnus/notify`) kautta.
- **Esirukouksen tuloste:** Valmiit tulostepohjat sunnuntain messun esirukousjaksoa varten (`/esirukouslista`, `/api/export/intercession`).
- **Upotettava widget:** Upotettavissa suoraan verkkosivuille iFramena tai JavaScript-komponenttina.
- **Anno API -adapteri & Tunnus Discovery:** Seurakuntakohtaiset pyhäpäivätekstit Anno API -muodossa (`/api/anno/:tenantSlug/api/v1`) ja automaattinen `anno-api` (`local_texts`) -palvelurekisteröinti Tunnukseen.
- **MCP-palvelin & OpenAPI:** Streamable HTTP MCP -rajapinta (`/mcp`, OAuth 2.1 / PKCE / CIMD) sekä interaktiivinen OpenAPI-dokumentaatio (`/api/docs`, `/docs`, `/api/openapi.yaml`).
- **Kielituki:** Suomi, ruotsi ja englanti (FI, SV, EN).

## Teknologiat

| Komponentti | Teknologia |
|-------------|------------|
| Frontend | React 18 + Vite + TailwindCSS (`react-router-dom`, `abcjs`, `react-i18next`) |
| Backend | Node.js 24+ + Express (ESM) |
| Tietokanta | PostgreSQL 16 |
| Autentikointi | OIDC / Tunnus (PKCE) & valinnainen Microsoft Entra ID |
| Moderointi | Sääntöpohjainen henkilötietojen tunnistus + valinnainen itse isännöity Ollama (`OLLAMA_URL`, `OLLAMA_MODEL`) |
| Sähköposti | `@tunnus/notify` (Tunnus-postirelay) |
| I18n | `react-i18next` |
| Kontitus | Docker (`node:24-alpine` multi-stage build) |

## Paikallinen kehitys

### Vaatimukset

- Docker ja Docker Compose
- Node.js 24+ (`backend/package.json` edellyttää `>=24.0.0`)

### Asennus ja käynnistys

1. Kopioi malliympäristömuuttujat:
```bash
cp .env.example .env
```

2. Käynnistä kehitysympäristö (tietokanta ja backend):
```bash
docker compose -f docker-compose.dev.yml up
```

3. Aja tietokantamigraatiot:
```bash
docker compose -f docker-compose.dev.yml --profile migrate up migrate
```
*(Tai suoraan backendissä: `cd backend && npm run migrate`.)*

4. Käynnistä frontend-kehityspalvelin:
```bash
cd frontend && npm install && npm run dev
```

Backend: `http://localhost:3000` (terveystarkistus: `/health` tai `/api/health`)  
Frontend: `http://localhost:5173`

### Testit ja laaduntarkistus

```bash
# Backendin yksikkö- ja integraatiotestit
cd backend && npm test

# Moderoinnin arviointi (valinnainen)
cd backend && npm run eval:moderation

# Frontendin tuotantokäännös
cd frontend && npm run build
```

## Käyttöoikeudet ja roolit

Roolit määritellään OIDC-ryhmäjäsenyyksien (`parish/<tenant>/rukous-<role>` tai `parish/<tenant>/prayers-<role>`, sekä `OIDC_GROUP_ROLE_MAP`) tai paikallisen käyttäjähallinnan kautta:

| Rooli | Oikeudet |
|-------|----------|
| `admin` | Täydet oikeudet: asetukset, käyttäjähallinta, kirkkoherran ja piispan aiheet |
| `coordinator` | Rukousaiheiden nostot, moderointi, esirukoustuloste, viestilistat |
| `worker` / `bishop` | Työntekijöiden ja piispan pyyntöjen luonti ja hallinta, moderointi |
| `devotion` | Hartaustekstien luonti ja hallinta |
| `prayer_group` | Rukousryhmäläisten näkymät ja aiheiden luku |
| `user` | Kirjautunut peruskäyttäjä |
| *(anonyymi)* | Julkiset rukousaiheet, pyynnön jättäminen, rukouslaskuri |

## Viikoittaiset esirukousviestit (sähköposti)

Koordinaattorit (ja ylläpitäjät) voivat luoda esirukousviestejä, jotka lähetetään joko seurakunnan
tilaajalistalle tai tietyn roolin käyttäjille (`prayer_group`, `worker` jne.). Viesti lähetetään
kerran tietylle viikolle tai joka viikko toistuvasti. Lähetyspäivät ovat pakollisia.

- **Lähetys:** Tunnus-postirelay (`@tunnus/notify`). Lähettäjä on `MAIL_FROM`. Yksi viesti per vastaanottaja.
- **Ajastin:** käynnistyy palvelimen mukana ja tarkistaa 10 minuutin välein, onko viesti lähetettävä
  (Helsingin aika, lähetystunti `send_hour`). Lähetys on idempotentti: sama viesti ja päivä lähtee vain kerran.
  Ajastin ei käynnisty, jos postirelay-asetukset puuttuvat tai `MAILING_SCHEDULER=false`.
- **Suostumus:** tilaajat vahvistavat tilauksensa itse (kaksoisvahvistus, julkinen lomake, jos listalle on
  sallittu julkinen ilmoittautuminen) tai henkilökunta lisää osoitteen ja vahvistaa suostumuksen.
  Jokaisessa viestissä on lähettäjän tiedot ja peruutuslinkki.
- **Rajapinnat:** `/api/mailings` (koordinaattori+): listat, tilaajat, mailingit, esikatselu, testiviesti
  ja lähetyshistoria. Julkiset päätepisteet (`/api/mailings/public/...`) ovat rajoitettuja (10 pyyntöä/min/IP).

Käyttöönotto: aja tietokantamigraatiot (`npm run migrate` backendissä; sisältää mm. `023_weekly_prayer_email.sql`) ja aseta
`.env`-tiedostoon `TUNNUS_MAIL_URL`, `TUNNUS_MAIL_RELAY_TOKEN` ja `MAIL_FROM` (katso `.env.example`).

## Julkisten rukouspyyntöjen moderointi

Julkiset rukouspyynnöt tarkistetaan sääntöpohjaisesti (henkilötunnukset, IBAN, kortit, puhelinnumerot,
sähköpostit, osoitteet, linkit, rekisterinumerot, syntymäajat ja nimet). Tunnistus jakaa pyynnöt kahteen vaiheeseen:
varma henkilötieto hylätään eikä pyyntöä tallenneta, epävarma tapaus tallennetaan ja työntekijä muokkaa
ehdotettua julkista tekstiä ennen hyväksyntää.

- **Valinnainen toinen tarkistus:** paikallinen [Ollama](https://ollama.com) (`OLLAMA_URL`, `OLLAMA_MODEL`,
  `OLLAMA_TIMEOUT_MS`). Tuetaan vain itse ylläpidettyä Ollamaa; tekstiä ei lähetetä muille palveluille
  eikä mihinkään muualle kuin `OLLAMA_URL`-osoitteeseen. Malli ei kirjoita tekstiä uudelleen, vaan palauttaa vain
  luokittelun. Virhe, aikakatkaisu tai epäkelpo vastaus ohittaa tarkistuksen. Tarkistus ei ole käytössä,
  ellei `OLLAMA_URL` ja `OLLAMA_MODEL` ole asetettu.
- **Moderoinnin koosteet:** moderaattorit (`worker`+) voivat tilata päivittäisen tai viikoittaisen tiivistelmän
  automaattisista moderointipäätöksistä (`/api/moderation/digest`); sähköpostitoimitus käyttää `@tunnus/notify`-postirelayta.
- **Säilytys:** julkiset rukouspyynnöt poistetaan 30 päivän kuluttua luomisesta, jos niitä ei ole julkaistu,
  ja 14 päivän kuluttua julkaisujakson päättymisestä (`RETENTION_UNPUBLISHED_DAYS`, `RETENTION_PUBLISHED_DAYS`,
  `RETENTION_ENABLED=false` kytkee poiston pois). Ajo on kerran vuorokaudessa Helsingin ajan klo 03 jälkeen.
  Poistettaessa tallennetaan vain lukumäärät (`prayer_retention_stats`), ei tekstiä. Tilastot näkee
  pääkäyttäjä: `GET /api/moderation/stats?days=N`. Työntekijöiden, kirkkoherran ja piispan rukouspyyntöjä ei poisteta.

## Rajapinnat, MCP ja integraatiot

- **OpenAPI / Swagger UI:** `/api/docs` (tai `/docs`) ja `/api/openapi.yaml`
- **Terveystarkistus:** `/health` ja `/api/health` (tarkistaa PostgreSQL-yhteyden)
- **MCP-palvelin:** `/mcp` (Streamable HTTP, OAuth 2.1 + PKCE + CIMD; konfiguroitavissa muuttujilla `MCP_PUBLIC_URL`, `OIDC_ISSUER`)
- **Henkilötiedot MCP-työkaluissa:** mitä tekoäly näkee ja mitä ei (tekijöiden nimet, yhteystiedot, hyväksymätön rukousteksti; tekstin sisällä olevia nimiä ei tunnisteta), ks. [docs/mcp-personal-data.md](docs/mcp-personal-data.md). Työkalulista roolin mukaan on samassa dokumentissa.
- **Anno API -adapteri:** `/api/anno/:tenantSlug/api/v1/...` ja `/api/anno/api/v1/...` (yhdistää ylävirran Anno API:n `ANNO_API_URL` tai paikallisen varajärjestelmän seurakunnan pyhäpäivämuokkauksiin)
- **Tunnus Discovery:** rekisteröi käynnistyessään kunkin aktiivisen seurakunnan `anno-api` (`local_texts`) -palvelun Tunnukseen (`TUNNUS_DISCOVERY_URL` tai `OIDC_ISSUER`, `DISCOVERY_CLIENT_ID` / `OIDC_CLIENT_ID`, `DISCOVERY_CLIENT_SECRET` / `OIDC_CLIENT_SECRET`; kytkettävissä pois `TUNNUS_DISCOVERY_ENABLED=false`).

## Upotus ulkoisille sivuille

### JavaScript-widget
```html
<div id="weekly-prayers-widget"></div>
<script src="/api/embed/widget.js"></script>
```

### iFrame
```html
<iframe
  src="/api/embed/iframe"
  width="100%"
  height="400"
  frameborder="0">
</iframe>
```

## CI/CD ja julkaisu

- **CI (`.github/workflows/ci.yml`):** ajaa `pull_request`- ja `main`-push-tapahtumissa Node.js 24:llä backend-testit (`npm test` sekä valinnaisen `eval:moderation`-tarkistuksen) ja frontend-käännöksen (`npm run build`).
- **Julkaisu (`.github/workflows/publish-image.yml`):** rakentaa yhdistetyn tuotantokonttikuvan juuren `Dockerfile`-tiedostosta (`node:24-alpine`, portti `3000`, `HEALTHCHECK /health`), julkaisee sen rekisteriin `ghcr.io/jsilvanus/weekly-prayers` ja synkronoi `docker-compose.yml`- sekä `.github/deployment-repo/deploy.yml`-tiedostot käyttöönottorepoon `riksunsrk/rukous`.

## Hakemistorakenne

```text
weekly-prayers/
├── .github/
│   ├── deployment-repo/     # Käyttöönottorepoon (riksunsrk/rukous) synkronoitava deploy.yml
│   └── workflows/           # CI (ci.yml) ja konttikuvan julkaisu (publish-image.yml)
├── backend/                 # Node.js Express API (ESM)
│   ├── scripts/             # Moderoinnin arviointi- ja aineistoskriptit
│   ├── src/
│   │   ├── config/          # Autentikointi- ja tietokantakonfiguraatiot
│   │   ├── data/            # Staattinen liturginen data (esim. kantikat)
│   │   ├── db/              # Tietokantayhteys ja SQL-migraatiot
│   │   ├── mcp/             # MCP-palvelin ja OAuth 2.1 / PKCE / CIMD
│   │   ├── middleware/      # Autentikointi, rooliautorisointi ja rate limiting
│   │   ├── routes/          # REST API -reitit
│   │   ├── services/        # Liiketoimintalogiikka, moderointi, OIDC, Anno, posti
│   │   └── utils/           # Apufunktiot (päivämäärät, logot, pyhäpäiväkentät)
│   ├── test/                # Node test runner -testit
│   └── Dockerfile
├── docs/                    # Kehityssuunnitelmat ja kuvakaappaukset
├── frontend/                # React Vite SPA
│   ├── src/
│   │   ├── assets/          # Ikonit ja logot
│   │   ├── components/      # UI-komponentit (admin, bible, common, layout, portal, prayers)
│   │   ├── context/         # React Contextit (Auth, Settings, Tenant)
│   │   ├── hooks/           # Mukautetut React-hookit
│   │   ├── locales/         # Käännöstiedostot (fi, sv, en)
│   │   ├── services/        # API-asiakas
│   │   ├── styles/          # CSS-tyylit
│   │   └── utils/           # Päivämäärä- ja logoapufunktiot
│   └── Dockerfile
├── scripts/                 # Asennus- ja UI-tarkistusskriptit
├── Dockerfile               # Yhdistetty tuotantokuva (frontend + backend, Node 24)
├── docker-compose.yml       # Tuotanto-/staging-compose (Traefik + shared_multi_network)
├── docker-compose.dev.yml   # Paikallinen kehitysympäristö
└── openapi.yaml             # OpenAPI-määritys
```

## Lisenssi

MIT License
