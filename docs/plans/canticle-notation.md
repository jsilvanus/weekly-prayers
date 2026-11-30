# Gospel canticle notation (Benedictus, Magnificat, Nunc dimittis)

The canticle **text** is served as before with the liturgy hours (`GET /api/bible/hours`). The **notation versions** (sung settings) are stored separately and are supplied by staff later.

## Data (migration 031, table `canticle_notations`)

One row per canticle (`benedictus`, `magnificat`, `nunc_dimittis`), tone (`tone`, the sävelmä name, default `default`) and `format` (`abc`, `gabc`, `musicxml`, `svg`, `image`). The notation is inline text (`content`) or a link (`asset_url`, required for `image`). `is_default` marks the version shown first (one per canticle); `source_ref` holds the page or source of the setting.

## API

- `GET /api/canticles` and `GET /api/canticles/:key` (public): text and all notation versions.
- `PUT /api/canticles/:key/notations` (staff): add or replace by (tone, format). Body: `{ tone, format, content | assetUrl, label?, sourceRef?, isDefault? }`.
- `DELETE /api/canticles/:key/notations/:id` (staff).
- `GET /api/bible/hours`: each hour's `canticle` now has `key`, `notations[]` and, when an ABC version exists, `notation_abc` (the default ABC, replacing the built-in sample).

## Future work: automatic Gregorian setting

Generating a Gregorian setting of a canticle in tones other than the supplied ones (psalm-tone formula with intonation, mediant and termination fitted to the text) is not built. The table is ready for it: generated rows use `is_generated = TRUE` and a `generator` name, with `gabc` as the natural output format, so generated and supplied versions can coexist and be told apart.
