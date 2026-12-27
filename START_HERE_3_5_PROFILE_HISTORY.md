# Wholesale Family 3.5 — Profile, History, Navigation & Contacts upgrade

This upgrade builds on the 3.4 Liquid Glass / 3.5 Ecosystem release. It does **not** change prices, stock math, balances, or any financial rule. Existing shop data, members, devices and Supabase project stay the same.

## Run the backend update first (existing shops)

1. Back up your current data (and keep the `wholesale-family-pre-profile-history-backup` if you made one).
2. In the **same** Supabase project SQL Editor, run `UPDATE_EXISTING_3_5.sql` (identical to `supabase/migrations/013_profile_history.sql`). It is additive and safe to run twice. It must be run **after** migration 012.
3. Edge Functions do not change in this upgrade, so there is nothing new to deploy there.

Fresh installs can use the updated `supabase-schema.sql`, which now includes migrations 001–013 in order.

## What is new

### Full vendor & customer profiles
Tapping a vendor or customer now opens a full profile page (instead of the old small popup): photo/avatar, phone, village, address, notes, aliases, outstanding balance, purchase/order totals, last activity, and a day-grouped timeline of purchases, orders, payments, returns/refunds, deliveries and reminders. Payments can be recorded from the profile; Edit opens the existing member form. Old entries without audit stamps show “not recorded” — nothing is invented.

### Every entry shows who created/changed it, and on which device
New and edited records carry creator/modifier name, date-time, device name/id and platform. This appears on profile timelines, the History page, stock adjustments and delivery/schedule entries.

### History page (replaces Activity Center)
Meenu ≡ **History** shows all business activity with search and filters (type, person, creator, status, date range). Use **Open** to jump to the exact record. The old Activity route redirects to History.

### Focused results from voice/text commands
Commands such as “today’s payments”, “upcoming deliveries”, “show Ramulu’s payments”, “outstanding balances” or “low stock” open a focused results list with its own filters and Back/Close — no more dumping everything into chat text. Nothing is saved unless you open a record and confirm.

### Voice can be switched OFF (per member)
Settings → Application Preferences → **Voice Features ON/OFF**. OFF stops the in-app microphone, voice commands and spoken replies on that member’s profile; typing still works. This does **not** affect your phone keyboard microphone (e.g. Gboard). Default is ON.

### Navigation you can arrange
Settings → **Customize navigation**:
- **Shop default** (Admin): choose sidebar sections, phone bottom tabs, More-menu items and shortcut pins for everyone.
- **My tabs** (each member): your own layout on your own profile.

Items can be added, hidden, moved up/down and restored to defaults. The phone dock is four configurable tabs plus the centered **Enter Command** button.

### Contacts page with sync status
The phone **Contacts** page now shows sync status (permission, last sync, device, counts), filters (All / Linked / Unlinked / Synced / App contacts) and alphabetical grouping. Tapping a contact opens the linked vendor/customer profile, a choice if it matches several people, or the link screen if unlinked. An exact unique phone match after a sync auto-links; ambiguous matches always ask a human. Phone contacts are never edited or renamed.

### Theme is per device
“Apply this device” theme choices are stored on that device only (this phone / this Windows PC), independently of the member profile and of other devices on the same member. They survive reloads and member switching.

## Windows desktop

The Electron Windows source and build configuration are included (`npm run build:windows`, NSIS x64 installer, app id `com.wholesalefamily.ecosystem`), and the GitHub workflow builds on `windows-latest`. In the build sandbox used for this release package, the Electron app packaged successfully but the final NSIS compression step could not complete (no Wine initially, then sandbox memory limits), so this ZIP contains the complete Windows source/setup — run `npm run build:windows` on Windows (or use the GitHub Actions build) to produce the installer `.exe`. The previous releases were packaged the same way.

## Updating from the previous release

- App code: replace the app files with this package (keep your Supabase URL/keys and device vault).
- Backend: run `UPDATE_EXISTING_3_5.sql` once, after 012.
- No data reset, no re-login of devices, no member recreation.
