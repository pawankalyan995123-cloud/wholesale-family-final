# Wholesale Family 3.5 Profile/History upgrade — verification report

Measured results in this Linux sandbox (Node + Chromium via Playwright + PGlite PostgreSQL engine). These are **not** a substitute for hosted-Supabase acceptance, physical iPhone/Android testing, or a signed Windows install test.

## Final results

| Check | Measured result |
|---|---|
| Full unit + SQL-engine suite (`npm test`) | **168 passed, 0 failed** (includes 50 PostgreSQL-engine tests) |
| Complete Chromium browser suite (`npx playwright test`) | **86 passed, 0 failed** |
| Self-contained web build (`npm run build:web`) | **PASS** |
| Migration 013 on previous schema (PGlite) | **PASS**: `voiceEnabled`/`navLayout` preferences accepted and validated, shop `navDefaults` validated, contacts provenance columns stored, financial data untouched, idempotent rerun |
| Windows Electron packaging | App package (win-unpacked + asar) **built successfully**; final NSIS `.exe` compression **could not complete in this sandbox** (Wine absent, then sandbox OOM during 7z maximum compression). Use `npm run build:windows` on Windows or the `windows-latest` GitHub workflow for the installer. |
| iOS IPA / physical-device testing | **Not possible in this sandbox** (no Xcode/signing). Native contacts/speech code is included and browser-mocked, but unverified on a physical phone. |

## Behavior verified by tests

- Spoken/typed person lookup (“Ramulu details”, “Ramulu Ramapuram records”) opens the full vendor profile page and creates **no transaction**.
- Contacts: confirmed link saves the exact phone; the app-contact name (not the phone-contact name) is shown on the profile; exact-phone auto-link after sync replaces the manual prompt for unique matches, and the reused link prevents a second prompt.
- Per-device themes: Windows + two phones on the **same** member keep independent themes across cloud polling, target switching and reload (mock cloud).
- Voice command flows, incomplete-draft review, and the six dashboard widgets still pass unchanged.
- More-menu counts updated only because **History** was added to navigation; no business assertions were weakened.

## Known limits

- Hosted Supabase has not been touched by this package; apply `UPDATE_EXISTING_3_5.sql` (migration 013) in the SQL Editor before using synced voice/nav preferences and contacts provenance. Older clients keep working without it (preferences are validated client-side first).
- Older records created before this upgrade have no creator/device stamps; the UI shows “not recorded” rather than guessing.
- Google Cloud Speech-to-Text is still not wired; in-app voice uses device/browser speech recognition where supported. Turning Voice Features OFF blocks app speech/recognition only, never the keyboard microphone.
