# Changed files — 3.1

## New runtime modules
- js/dashboard.js — single widget definitions/data/rendering engine + fixed-center mobile navigation markup. Used by real dashboard, Admin workspace and phone iframe.
- js/ideas.js — new one-record/four-view Ideas UI, strict client validation, scoped offline drafts, revisioned repository, optional existing-agent suggestions.
- css/ecosystem.css — friendly visual layer, responsive editor/phone frame, shared size-aware widgets, compact sidebar, fixed-center voice, accessibility and Ideas layouts.

## Integrated existing runtime
- js/redesign.js — change-aware preferences, stable background redraw, dedicated Admin editor/profile selection/draft state, pointer resize/reorder, shared iframe preview, accessibility/appearance controls, connection permission diagnostic and photo processing race protection.
- js/preferences.js — canonical large with legacy wide normalization; strict personal vs Admin appearance validation and new display/accessibility/default-screen settings.
- js/cloud.js — existing Realtime channel extended to preferences/devices/Ideas; existing polling and shop revision/offline safeguards retained.
- js/app.js — shared mobile navigation, collapsible sidebar, explicit start/stop voice, scroll-preserving refresh, safe owner switch, Ideas route; financial operations are retained.
- js/ai.js — recognition-end lifecycle callback for native/browser implementations, no new AI backend/provider.
- js/redesign-language.js — new controls/labels in English/Telugu/mixed.
- index.html / sw.js — new assets and offline shell cache version.

## Backend
- supabase/migrations/005_device_link_service_permissions.sql — narrow server-role table grants and Admin-only read-only health RPC.
- supabase/migrations/006_dashboard_design.sql — compatible sizes/preferences validation; Admin appearance/device constraints; preference/device Realtime publication.
- supabase/migrations/007_ideas.sql — separate shop_ideas table with membership RLS and author/Admin revisioned save RPC; safe data limits and shop-scoped attachments.
- supabase/functions/device-link/index.ts — safe upstream stage/status/machine-code errors and permission-repair hint; no secrets/raw upstream responses logged.
- supabase-schema.sql — complete seven-migration fresh-install schema.
- UPDATE_EXISTING_3_0.sql — upgrade-only 005–007 bundle; no provisioning/init.
- setup-shop.sql — first-time account email lookup tolerates case/outer whitespace; retains duplicate-provisioning refusal.

## Build/platform assets
- package.json / package-lock.json — 3.1.0.
- android/app/build.gradle — versionName 3.1.0/versionCode 5.
- scripts/configure-native.py / iOS generated plist — 3.1.0/build 5; existing device permissions retained.
- assets/icon.png / icon.ico and native generated icons — supplied app icon.
- .github/workflows/build-apps.yml — iPhone unsigned artifact version label.
- scripts/setup-backend.ps1 — seven-migration setup warning, first-time provisioning distinction.
- scripts/package_release.py / build-guide.py — current source archive/guide and new report/screenshot inclusion.

## Tests/docs
- New tests/dashboard.test.js, tests/ideas.test.js, tests/browser/design31.spec.js.
- Extended tests/preferences.test.js, tests/sql.test.js, tests/browser/redesign.spec.js (four simulated devices now cover Admin editor delivery), tests/desktop-smoke.mjs; old navigation counts updated in app/ux browser tests to reflect new Ideas module/center mic requirement.
- Updated README, implementation/handoff/guide/status/test reports. New architecture plan, WHATS_NEW_3_1.md and real local UI screenshots.

## Not rewritten
No replacement of core.js/business.js/store.js financial calculations, snapshot rules, existing backups/exports, private bill storage, gateway secrets, historical record/profile IDs or existing operational modules. New Ideas are separate records and need explicit independent backup/export; the existing financial ZIP/Drive format is not falsely described as including all new cloud infrastructure.
