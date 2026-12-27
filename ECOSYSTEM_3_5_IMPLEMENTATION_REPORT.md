# Wholesale Family 3.5 — Ecosystem Implementation Report

Builds on the existing 3.4.0 Liquid Glass source. No shop reset, no new database,
no financial formula changes, no fake/demo business data added.

## Audit findings (root causes) and fixes

1. **Commands without action keywords fell through.** `Kongulu-Vijayawada-Bellam-Srikanth-Rate 50`
   matched nothing because the short parser required purchase/sale/payment words.
   Fix: order-independent flexible parser in `js/command-draft.js` (`parseFlexibleSlots`)
   — party/product/place are resolved by meaning (known records + fuzzy spelling),
   `rate/kg/boxes` are labelled anywhere, delivery dates parse in English/Telugu.
   All four spec word-order examples now produce identical drafts (unit-tested).
2. **Review popup only showed missing fields.** Spec requires every extracted value
   editable before saving. Fix: `js/command-ui.js` now renders **all** fields in a
   two-column review grid (stacked cards on phones), red *Missing · Required*
   highlighting, and **Confirm & Save / Save as Draft / Continue Editing**.
3. **Incomplete records had no persistent home.** Fix: `db.commandDrafts` inside the
   existing synced shop snapshot — visibly badged *Draft*, excluded from purchases,
   orders, balances, stock and reports; reopen/edit/delete/finalize from
   **More → Incomplete Drafts** (and Schedule Center). Drafts survive restart/sync.
4. **No duplicate warning or double-click guard.** Fix: `findDuplicate()` warns in the
   confirmation card with the existing record and requires an explicit
   “this is intentional” check; `__confirmSave` has a re-entry guard.
5. **No six-widget dashboard.** Fix (real data only): Today’s Deliveries, Upcoming
   Payments, Upcoming Orders, Purchase Rate Tracker (latest + previous rate/vendor/date),
   plus upgraded Briefing (real counts/collections/low-stock) and Recent Activity
   (actual timestamps). Old widget ids keep working; layouts stay device-local.
6. **Record questions (“Ramu Vijayawada records”) could be treated as financial
   commands.** Fix: read-only search intent opens the exact existing profile
   (ambiguous → chooser, none → “nothing created”); new `open_party` AI tool.
7. **Orders had no partial-delivery path.** Fix: `recordPartialDelivery()` in
   `js/core.js` — each partial deducts stock once (unique movement refs), final
   *Mark as Delivered* moves only the remainder, repeated clicks never double-count.
8. **Voice language was a single manual pick.** Fix: Enter Command now has
   **Auto (Telugu + English) / తెలుగు / English** for the dedicated in-app mic.
   Keyboard dictation remains a separate path (the app cannot control it).
9. **Missing-field voice announcement removed** — review validation is visual only;
   `command-ui.js` contains no speech calls (unit-tested). Briefing/welcome speech unchanged.

## Contacts + learning
Existing native import (`@capacitor-community/contacts`, migration 008) is reused:
permission → review → shared import → per-party link with consent. New in review:
confirmed links auto-reuse; one exact match asks for confirmation; similar names
(Srikanth Kumar / Reddy / (Vijayawada)) are shown as choices — never auto-picked;
confirmed review corrections are learned as aliases (`db.learnedAliases`) and reused
in future parsing. The address book is **never** sent to the AI service.

## Database
Migration `012_command_intelligence.sql` (additive, idempotent): allows the four new
dashboard widget ids and validates the optional `commandDrafts` / `learnedAliases` /
`partialDeliveries` arrays inside the existing shop snapshot (same pattern as
returns/refunds). No tables dropped, no records rewritten, older clients still work.
**Not yet applied to any hosted Supabase project by this build** — apply it in the
Supabase SQL Editor before using cloud sync with the new widgets/drafts.

## Claude API
Backend-only, encrypted provider profiles (existing `supabase/functions/`).
See `CLAUDE_API_SETUP.md`. Your key’s reported `sk-cs4-` prefix is **not** Anthropic’s
standard `sk-ant-` format, so it is most likely a gateway/relay key: it must be paired
with that gateway’s base URL, model and format (your current app default is a relay
host). It cannot be verified from the prefix alone and must never be pasted into this
app or chat — enter it once in **Admin → AI providers → Test** on the backend.

## Tests (this build)
- Unit: **167/167** (`npm test`) — incl. 10 new command-intelligence tests + SQL 012 PGlite test.
- Browser: **86/86** (`npx playwright test --workers=1`) — incl. 6 new tests
  (flexible orders, review popup, draft persistence across reload, delivery date,
  record search, six widgets, mobile one-column sheet). Existing specs were updated
  only where they encoded the old missing-only popup / old widget counts.
- Web build: `npm run build:web` succeeds. Screenshots: `screenshots/ecosystem-3-5-*.png`.

## Remaining / not claimed
- Native builds (signed Windows/Android/iPhone) and physical-device acceptance
  (Telugu typing/dictation, soft keyboard, contacts permission) were **not** performed
  here (Linux sandbox, no signing identities). Use `.github/workflows/build-apps.yml`
  (manual `iphone`/`android`/`windows` inputs) or a Mac/Windows machine.
- Google Cloud Speech-to-Text was not wired; the existing device speech (native
  plugin / browser) is used with the new Auto locale. Add a backend STT provider
  later if device Telugu recognition is insufficient.
- Migration 012 and the Claude provider must be applied/configured on your hosted
  Supabase project (steps in the setup doc) before cloud devices benefit.
