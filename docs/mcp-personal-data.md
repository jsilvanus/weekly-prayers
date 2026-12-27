# Personal data in the MCP tools

The MCP server (`/mcp`) lets an AI client read and write prayers, devotions,
meditations and holy day settings. This page says what the AI sees instead of
personal data, what it cannot see, and how a developer adds a field without
leaking one.

The web UI and the REST API are not changed by this. Only the MCP server uses
the views described here.

## What an AI sees instead

| Personal data | What the AI gets |
| --- | --- |
| Names of people as fields (authors, holders of roles, bishop and pastor names) | Not included. Role holders appear as an `assigned` flag (true or false) and a count. |
| Names written inside a free text (prayer, devotion, reflection) | Not recognised: shown as written. See Known limits. |
| Email addresses and phone numbers in free text | Replaced by `[email hidden]` and `[phone hidden]`. |
| Finnish personal identity codes in free text | Replaced by `[id hidden]`. |
| Account ids and user ids | Not included anywhere. |
| Original text of a parishioner prayer request | Never included. |
| Moderation findings, audit fields, creator and editor ids | Not included. |
| Prayer request text, before a person has checked it | Not included (`content: null`, `contentHidden: true`). |

Kept as they are: UUIDs (for example prayer and devotion ids), ISO dates
(`2026-12-27`), Finnish dates (`27.12.2026`), opening hours (`08.00-16.00`), and
links and site paths (`https://...`, `/crest.png`).

## The prayer text rule

A parishioner prayer request (`type: public`) shows its text only when:

- it is approved (`isApproved: true`), or
- its redaction status is `redacted`, which means a person saved or confirmed the text.

`clean` is only the software's opinion and `needs_review` its guess. Neither
shows text, for any caller. The original text of a request is never shown.

Staff, pastor and bishop prayers are published by staff, so their text is shown
(with contacts masked).

Staff callers also get `redactionStatus`, `aiFlagged` and `aiFlagReason`. The
flag reason keeps only the type names (lower case words such as `name` or
`phone`), never free text.

`approve_prayer` can approve a parishioner request only when its status is
`redacted`. For `clean` it refuses and points to the review page (`reviewUrl`).
`get_pending_prayers` returns the review page address and does not show text
that nobody has checked.

## Writes

A write whose text already holds a mask (`[email hidden]`, `[phone hidden]`,
`[id hidden]`) is refused. Otherwise an AI could overwrite a real value with the
mask. The refusal says to leave the field out or edit it in the web app.

Writes that take text: `submit_public_prayer`, `create_staff_prayer`,
`create_pastor_prayer`, `create_bishop_prayer`, `construct_devotion`,
`construct_meditation`, `set_holy_day_override` and `update_parish_settings`.

## Errors

The AI sees the messages the app writes on purpose: validation messages and
state messages such as "Title is required". Any other error (database, network,
upstream) becomes one generic message. The original error is logged on the
server: database errors by their code only, other errors by message.

## Settings, devotions and holy days

- **Settings** (`get_parish_settings`, `update_parish_settings`): only the keys
  on the allowlist, which is every default setting except `bishop_name` and
  `pastor_name`. Unknown keys are dropped.
- **Devotions** (`get_today_devotion`, `construct_devotion`): the author is shown
  as `author: { type, title }`. Names, images, creator and editor ids are not shown.
- **Meditations**: no creator id.
- **Holy days** (`get_holy_day`, `set_holy_day_override`): role holders as
  `{ role, assigned, holderCount }`. Service info keeps only `time` and
  `location`. Any other entry is left out and `serviceInfoHidden: true` is set.
- `set_holy_day_override` keeps every field it was not given (role holders,
  service info, times, places, hymns, readings). The saved values come back in the result.

## References

The AI never needs to name a person, because no tool acts on a person. So this
server does not issue person references (`member:XXXXXXXX`, or `self`). If a
future tool must refer to a person, add references first; do not send a user id.

## Known limits

- **Names in free text are not recognised.** A name inside a published prayer
  text, a devotion or a holy day reflection is shown as written. Only emails,
  phone numbers and personal identity codes are masked. Staff must not put names
  in those texts; the write checks catch contacts only.
- **Masking is pattern based.** A number that looks like a phone number is masked
  even when it is not one. An unusual format may slip through.
- **Links are not masked.** Any text that starts with `https://` or is a single
  site path is returned unchanged.
- **Staff see what staff wrote.** Staff, pastor and bishop prayers and devotion
  texts are returned as written, so an AI with a staff sign-in can read them.
- **Service info** keeps only `time` and `location`. Liturgist, preacher and
  cantor are hidden by design.
- **`openingQuote` and `blessing`** in `construct_devotion` are accepted but not
  stored, because the service has no column for them.
- **`authorType: other_user`** needs a user id, which this tool does not take. It
  fails with the app's own message.
- **MCP resources**: the server registers none today. Any resource added later
  must pass through the views in `src/mcp/views.js`.

## How to add a field

1. Add it to the matching view in `src/mcp/views.js`. Views build the output field
   by field. Do not spread a row or a service result into a tool result.
2. If the field is a person's name or contact, do not add it. If the AI needs a
   value that says something about the person (for example "assigned"), add a
   derived field instead.
3. If the field can hold free text, let the view mask it (`maskContacts` or
   `maskDeep`). If the field is a write input, add it to the `refuseHiddenText`
   call in the tool.
4. Add the seeded value to `test/mcp-personal-data.test.js` in the row that holds
   it. The test fails if the value appears in any tool output.
5. Update the tool description if the AI now gets something new or something is
   no longer given.

## Tools by role

Generated from the server's tool registration. A tool is listed only for the
roles that may call it. Anonymous callers see the public list; signed-in roles
see the list for their role.

| Role | Tools |
| --- | --- |
| anonymous (no sign-in) | get_current_prayers, get_prayers_for_week, get_daily_word, get_prayer_counts, increment_prayer_count, submit_public_prayer, list_parishes, get_today_devotion, get_meditations, get_liturgical_hours, get_holy_day |
| prayer_group | anonymous list + get_intercession_list |
| devotion | anonymous list + construct_devotion, construct_meditation |
| worker | anonymous list + get_pending_prayers, approve_prayer, create_staff_prayer, get_intercession_list, construct_devotion, construct_meditation, set_holy_day_override, set_prayer_portal_lift |
| coordinator | worker list + set_prayer_highlight |
| bishop | worker list + create_bishop_prayer |
| admin | coordinator list + bishop list + create_pastor_prayer, get_parish_settings, update_parish_settings |

The test in `test/mcp-personal-data.test.js` calls every tool listed here for
its role, and fails if a listed tool is not called.
