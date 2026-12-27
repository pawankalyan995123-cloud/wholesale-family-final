# Current handoff — Wholesale Family 3.1.0/build 5
Read REDESIGN_3_1_ARCHITECTURE_AND_PLAN.md, WHATS_NEW_3_1.md and STATUS_AND_TESTS.md first. Historical notes below are superseded where different. Final appearance permission remains Admin-only; members control language/dashboard/accessibility/default screen. Seven migrations; existing 3.0 update uses 005–007. Service-role permission repair/health check must be applied to actual user's hosted project; no live success claimed.

Shared dashboard.js powers actual UI, dedicated Admin editor and iframe preview. Canonical small/medium/large; legacy wide normalizes. Pointer handles/keyboard/touch alternatives, fixed center mic, Ideas new separate revisioned table/RPC. Keep author/Admin Ideas permissions and separate backups explicit. Unchanged preference polls no longer navigate; actual background refresh preserves scroll. Switching owner clears previous Admin DOM; photo Save waits for conversion.

99 Node tests, 43 browser tests (four contexts mocked), five Deno checks, native sync/Electron smoke, Android APK and Windows NSIS pass. No physical-device/live-backend acceptance or iPhone compile/sign. Full broad wishlist not complete; see limitations before claiming anything. Final source and native artifacts must contain tested source. Avoid memory-heavy concurrent browser/native/NSIS work; use sequential low-memory Gradle, then Windows alone. Preserve keys, financial code/history and authorized identity.

## Older notes

# Wholesale Family 3.0 — future agent handoff

Current source is v3.0.0/build 4. Read WHATS_NEW_3_0.md, BEGINNER_MASTER_GUIDE.md, REDESIGN_PLAN.md and STATUS_AND_TESTS.md first. The historical notes below are background only; do not restore obsolete member theme controls or exactly-three-profile limits.

Final permission decision: only Admin changes appearance; members edit their own language/dashboard. Admin may target a connected device or linked member. Secure one-use invitations, native OS vault and separate revision-protected preferences/device tables are implemented in migration 004. Preserve o1/o2/o3 IDs, historical data/financial safeguards, initial blank masked Admin PIN entry and server-enforced identity. Multiple devices/member; direct linked-member resume. No shared Admin token. Whole-shop snapshot/cache/free-tier limits remain.

Latest checks: 87 Node, 37 browser, five Deno, Electron smoke, native sync, real Android Gradle APK compilation/signature and Windows NSIS generation. Browser multi-device tests use mocks; no physical-device/live-Supabase/gateway/Drive acceptance. iPhone source/workflow not compiled here. Installers are unsigned Windows/debug Android testing distributions. See current reports for exact caveats.

## Historical context (superseded where different)

# Wholesale Family v2.1 — future agent handoff

Read BEGINNER_MASTER_GUIDE.md and STATUS_AND_TESTS.md before changing anything. This is the wholesale shop project, NOT the user's previous driving/email app. Uploaded RoadPilot documents were style/installation references only.

## User requirements
Three owners in one wholesale shop in India; one shared Supabase shop; Telugu/English/mixed voice; existing sk-cs4 gateway key retained privately; free-tier services where possible; review before any AI financial write; no walk-in POS. Windows standalone installer, Android APK, iPhone native free sideload build, full backend and beginner click-by-click guide. Computer + Google Drive backups; old-data import; GST toggle.

## 2.1 UI changes
Read WHATS_NEW_2_1.md. UX helpers in js/ux.js; runtime template localization in js/ui-language.js; personal settings.profiles[ownerId] stays local, not in shop snapshot. Owner1/2 enter without PIN; Owner3 remains Admin1234. Default three primary modules; More pin/move settings. Customers use configured village cards first. Person forms edit name/phone/place/address/aliases/notes preserving IDs. Name lookup precedes AI only for non-financial queries. Calendar work deduplicates deliveries/orders and excludes completed/future items. Correction reminders do not post financial adjustments; migration003 guards member changes/deletion at server. Apply001,002,003 for new backends; only003 for existing v2. Never rerun provisioning/init on an existing shop.

## Architecture
- Vanilla JS shared app in js/app.js, store.js, core.js, business.js, ai.js, cloud.js, backup.js, export.js; Telugu/English dictionaries, bundled font, local vendor JS.
- Electron desktop/main.cjs serves prebuilt bundled assets on loopback port 17482; sandbox/contextIsolation, no renderer nodeIntegration, restrictive navigation/permissions; NSIS x64 installer.
- Capacitor 8 native Android/iOS projects. src/native-entry.js bundles native speech, TTS, biometric app-lock, local notifications, filesystem/share and printing. scripts/build-web.mjs copies web assets and builds bridge with esbuild.
- Supabase SQL migrations 001_core.sql and 002_realtime.sql. shop_members ties one Auth user to one shop + fixed owner ID. shop_state JSON snapshot with revision-checked transactional save RPC. RLS, server audit, bill bucket, AI cap. Realtime invalidates clients; polling fallback. Not normalized row-level incremental sync.
- Edge Functions: claude-agent; document-extract; system-health; drive-backup. Own Auth/membership check, fixed native plus configured browser origins. Gateway secrets server-only; no key in frontend. Existing-key gateway configured for Anthropic or OpenAI format explicitly.
- Google Drive per-shop OAuth client/refresh token server secrets; drive.file app-created folder; immutable bill files, revision snapshots, checksum verification, completion manifests; optional private GitHub scheduled runner.
- SQLite/IndexedDB not yet implemented; localStorage JSON and persisted pending drafts have capacity/security limitations.

## Critical rules
Do not claim physical-device/native/service validation without running it. iPhone IPA was NOT built here; source/workflow only. Never copy secrets, real backups or personal data to a public repository. Do not remove RLS or accept public storage to fix permissions. Do not delete old financial rows without carry-forward accounting and verified backups. Do not count bills plus payments together as income. Do not mutate delivered/cancelled orders or deduct twice. Imported old purchases do not add stock; set physically counted opening stock independently. Goods credit and actual cash refund are separate. No bill upload/OCR or AI response auto-saves a transaction.

## Tests/builds
69 Node tests + 30 Playwright workflows passing at delivery; desktop smoke script; Android Gradle build; NSIS build; four Deno type checks. See STATUS_AND_TESTS.md for exact test limits and remaining original-scope gaps.

Node >=22.12. npm ci; npm test; npm run build:web; npm run native:sync. Python Pillow needed for scripts/configure-native.py. Platform workflows under .github/workflows/. Do not overwrite native setup with the previous project's Expo files.

## Remaining production work
Normalized incremental backend + IndexedDB; secure persisted sessions/keychain design; multi-line/package-conversion invoices; full statutory tax requirements; complete translations; reliable closed-app cross-device push/alarms; stable Android release signing; Windows code signing; actual iOS first build/signing; live gateway/vision/Drive/Storage/Realtime tests; independent security and capacity audit. Track these openly, do not describe code-generation or a configuration flag as operational completion.

## Delivery guide
BEGINNER_MASTER_GUIDE.md is authoritative for v2.1. SETUP_INSTALLATION_GUIDE.html is generated from it by scripts/build-guide.py (markdown2 dependency). IMPLEMENTATION_STEPS.md points to the v2.1 guide. Rebuild all artifacts after modifying runtime assets. Update release hashes and status/report with actual—not assumed—results.
