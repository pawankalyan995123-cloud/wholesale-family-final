# Wholesale Family 3.4.0 — verification report

Release under test: **3.4.0 / native build9**, existing project updated in place. These are measured local/source/build results, **not a guarantee of no defects, a live deployment, physical-device dictation or signed-device installation**.

## Final results

| Check | Measured result |
|---|---|
| Node business, preference, parser, connection, backup, dependency and PostgreSQL-engine tests | **156 passed, 0 failed, 0 skipped** |
| Complete Chromium browser regression suite | **76 passed, 0 failed, 0 skipped, 0 flaky** |
| Desktop Electron smoke, Linux/Xvfb | **PASS**: launches actual Electron app, local-server load, Admin login, sandbox hides Node, safe IPC reports3.4.0, Settings renders |
| Self-contained web build and Capacitor Android/iOS asset sync | **PASS** |
| Edge Function type checking | **7 checked successfully** |
| Edge-rule tests | **5 passed, 0 failed** |
| Android app release assembly and release lint | **BUILD SUCCESSFUL**; lint **0 errors, 33 warnings** |
| Native content identity | **All47 bundled files** match between final web bundle, Android APK assets and generated iOS assets |
| Native metadata | Android package unchanged; version3.4.0/build9. iOS source version3.4.0/build9 |
| Android signature check | Expected unsigned result: `DOES NOT VERIFY — Missing META-INF/MANIFEST.MF`. Requires original signing key; not install-ready |
| Protected-source preservation audit | **40 files byte-identical** to pre-update3.3.1 source, including financial/sync/parser/voice/integration engine files, all prior001–010 migrations, all7 Edge Function sources and all6 BAT files |
| Third-party dependency lock graph | **Unchanged**; only root app version updated |

The Android verification command targeted `:app:assembleRelease :app:lintRelease`, which builds the app and its required libraries. In this2GB workspace the initial cold all-module build exhausted resources and a later low-metaspace attempt failed after app packaging. Final sequential app/lint verification passed with one worker,512MB Java heap,384MB metaspace, SerialGC and in-process Kotlin compilation. No application security check, lint rule or test was disabled. Separate browser/desktop verification avoids memory contention with Gradle. Earlier failed/interrupted attempts are not counted as final passes.

## What the browser tests cover

The original financial/UI regression suite remains, with expectations deliberately updated for the user-approved **four-tab phone dock**, separate command action, device-local dashboard layouts, shorter translated text and optional voice under its own disclosure. Assertions were not changed to permit financial writes without review.

Additional3.4 tests cover:

- Rose in **Telugu and English**, **Light and Dark**, **320/390/430px** phone widths across19 routes, including read-only Calendar and grouped Trade.
- Four fixed phone tabs independent of shortcut order; working More/group links; no unsupported export toolbar on grouped/Calendar screens.
- Editable command focus on button activation; **no app microphone invocation**; no missing-field interpretation merely from typing or pressing Enter; local unsent-text retention across navigation and reload.
- Explicit Interpret opens the existing missing-field flow; the typed transcript is not a posted purchase.
- Simple / End of day / full layouts, save, reload, hide all, restore and member switching without business-data changes.
- Same-member independent browser contexts: financial records/language can sync through mocked authorized service responses while dashboard changes stay local. Admin device-targeted appearance remains separate.
- Desktop grouped rail, Rose System mode follows emulated OS changes, real-data phone preview and four-tab preview dock.
- Existing pointer drag, corner resize, keyboard move arrows, preview/cancel/save, stock/reservation calculations, GST, balances, confirmation/double-save, missing-field/packing math, contact linking, message review and sync/conflict protections.
- Offline shell reload after cache installation, locally bundled Telugu/Rose fonts and native bridge mocks. No design-demo amounts were injected into production UI.

The width matrix confirms no page-width overflow for the tested routes. It is not a claim that every possible long real name, browser, font scale or physical soft keyboard has been tested. Main content now uses measured connection-header height so translated headings do not sit underneath the status strip. Keyboard visibility handling uses VisualViewport and device resize heuristics; real-device acceptance is still required.

## SQL011 safety checks

PostgreSQL-engine tests apply migration011 twice and confirm:

- Existing `shop_state` revision and financial JSON are unchanged.
- Rose is accepted only through the existing authorized Admin appearance paths.
- Ordinary members cannot save Rose/member appearance or device appearance.
- Unknown theme values and stale preference revisions remain rejected.
- Admin can save Rose to the intended registered device override.
- Existing RLS/revocation/access checks and reviewed-message policy remain in the combined001–011 schema.

These are PostgreSQL fixtures with minimal Auth/Storage setup, not an observation of your hosted project's migration level or privileges. No SQL was run on your live shop.

## Preserved files

`verification/family-3-4/preservation.json` lists all40 byte-identical files and their integrity digests. The audited set includes:

- `core.js`, `store.js`, `business.js`, `cloud.js`, `backup.js`, `export.js`.
- Existing short-command draft/parser, manual speech, AI, voice, integration rules and integration UI.
- All prior migrations001–010 and existing Edge Function sources.
- All6 existing Windows/root BAT launchers, including `Install-Windows-Desktop-App-Icon.bat`.

The new layout store changes local presentation settings only. It is not put in the shared business JSON or financial sync queue. Legacy member dashboard preferences remain readable as a first-device starting point for compatibility; new arrangement saves never invoke `save_member_preferences`.

## Android lint warnings retained, not suppressed

The final report has33 warnings, mostly template/resource/icon issues and newer-tool/dependency advisories: permission ordering, data-extraction-rule guidance, redundant/unused template resources, launcher/round-icon shapes, duplicate images, splash-density inconsistencies, and newer Gradle/AndroidX versions. The frozen third-party graph was not upgraded as part of a visual/command-flow change. The exact report is included in `verification/family-3-4/android-lint.txt`. Prior3.3.1 had32 warnings; tooling now reports an additional advisory. Zero lint errors does not mean zero warnings or absence of all security risks.

## Unsigned Android artifact

`Wholesale-Family-3.4.0-Android-UNSIGNED.apk`

- Size: **6,961,935 bytes**.
- SHA-256: `9b42f42ae102fa3c134a25c499ef3557a63606c3e1d7d744ed575deddec4ed28`.
- Package: `com.wholesalefamily.ecosystem`; version3.4.0; versionCode9.
- No private signing key is present. Use your original signing identity for an update; do not uninstall/clear data to get around a signature mismatch.

## Evidence in the complete source package

`verification/family-3-4/` contains the final Node/browser/desktop summaries, native sync/build output, Edge checks/tests, Android lint text, expected unsigned-signature result, preservation audit, native-file identity audit and screenshots of actual empty-shop UI. Empty financial values in screenshots are real zero values from a test profile, not sample trading data.

Fonts are local and include their OFL licenses: bundled Noto Sans Telugu plus Commissioner and Crimson Pro from the Google Fonts repository. No font CDN is required at runtime. Local fonts and system fallbacks do not establish that an OS supports Telugu dictation.

## Not performed / acceptance still required

- No physical Windows, Android or iPhone interaction; no keyboard/OS speech recording quality test. The exact user's phones, OS versions, keyboards and app builds remain unknown.
- No claim that code can launch/control the keyboard microphone or its Stop action. A synchronous focused textarea is verified in Chromium; actual iOS/Android soft keyboard behavior is unverified.
- No macOS/Xcode device build, Apple signing/sideload/renewal, signed Android installation or new Windows installer binary. Native iOS source and workflows are included; Electron was smoke-tested on Linux, not on a physical Windows machine.
- No remote repository push, hosted backend migration/function deployment, real multi-device shop synchronization, provider credit/key validation, real AI inference, real contact import, message sending or Drive upload. Related test services/plugins were mocked explicitly.
- No live records were loaded or changed. No provider/service key or original signing key is supplied. Existing secrets/connections must be retained by the shop Admin.
- No blanket bug-free claim. Follow `START_HERE_3_4.md` for backups, exact migration selection, original signing identity and real-device acceptance before relying on this release.
