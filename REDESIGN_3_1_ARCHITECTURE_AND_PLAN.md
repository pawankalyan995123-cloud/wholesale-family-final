# Wholesale Family 3.1 — inspection and safe implementation plan

## Inspection findings (before implementation)
- Shared vanilla JS UI: index.html → js/app.js; domain/store/business/backup/export/AI modules remain the authoritative wholesale implementation.
- Electron Windows: desktop/main.cjs + preload.cjs; Capacitor 8 Android/iOS share the built web bundle via src/native-entry.js. No unrelated replacement app is needed.
- Supabase: revision-guarded whole-shop snapshot and audited financial RPC; member_preferences/connected_devices/device_invites are separate, with server authorization. Existing sk-cs4 gateway lives only in Edge Function secrets. Speech uses existing native/browser recognizers.
- Existing modules: purchases, orders, inventory, products, customers/vendors, accounts/payments/returns/refunds, deliveries, reminders/correction review, reports, documents, assistant, personal settings/Admin. There is no existing Idea Column: it is new functionality, not a renamed ledger.
- Confirmed scroll root cause: onPreferences navigates to dashboard on every metadata poll, even unchanged. navigate calls window.scrollTo(0,0). Shared-data refreshes also navigate. Fix by change detection plus scroll-preserving refresh, with no render during edits/forms.
- Connection error 42501 is a PostgreSQL privilege denial. Migration 005 must explicitly grant the backend service_role table access; this migration changes no records and must be applied in the SAME hosted project as the app URL/function. Merely shipping SQL does not apply it remotely. Add a read-only permissions check and server error hint; never grant member writes or put service keys in clients.
- Dashboard currently extracts existing rendered cards, with small/medium/wide and controls redirecting Admin to the normal dashboard. No dedicated workspace, shared phone preview or pointer resizing yet.
- Preferences refresh every 5 seconds; no preference Realtime subscription yet. Heartbeats should not trigger redraw. Draft revisions/offline queues/conflicts must be retained.
- Mobile microphone is a floating action separate from bottom bar; new fixed center requirement needs a five-slot bar with microphone outside configurable slots.
- New references approve lavender/blue/white, pills, compact sidebar. Preserve existing saved themes and final Admin-only appearance decision. Members retain language/dashboard/accessibility control; no fake screenshot names/numbers.

## Implementation sequence / file map
1. Backup current source before edits. Fix connection permission packaging/checks (migration 005; device-link diagnostics). Fix unchanged metadata rendering and scroll-preserving refresh (redesign.js/cloud.js/app.js).
2. Shared dashboard engine in js/dashboard.js, data sourced from existing shop calculations; small/medium/large with legacy wide normalization. Dedicated Admin Dashboard Design, responsive actual-component iframe preview, pointer/keyboard/touch ordering and snapping resize, independent workspace/preview/page scroll. No duplicate preview component markup.
3. Extend strict existing preferences RPC via migration 006: canonical large, backward-compatible wide, accessibility/default screen settings; subscribe existing authorized preferences/devices to Realtime with poll fallback. Preserve permission checks/revisions.
4. Unified lavender/light preset without replacing existing saved appearances, pills, compact collapsible desktop sidebar, fixed center mic and explicit listening lifecycle. Settings remain simple; Admin-only technical controls.
5. Add Idea workspace as new revision-controlled shop table/RPC (migration 007), one record model for four views, creator/Admin write permissions, explicit archive/delete confirmations, conflict-preserved drafts/offline queue; use existing assistant for optional reviewed development, not a duplicate AI system. No imported/private data in tests or previews.
6. Automated regression + new tests, visual captures, native sync/Electron smoke, sequential Android/Windows builds if toolchain available. Update source/setup archive, migrations/guide, report exact completion vs remaining work.

## Invariants / risks
- Do not change core financial arithmetic, immutable records, account balances, historical IDs, initial PIN privacy, gateway integration, backups/Drive or authorized shop identity.
- Do not create a new project or initialize an existing hosted shop. User applies migration fixes privately; assistant has no connected Supabase credentials.
- Preview uses same renderer and real current authorized shop data; themes scoped inside isolated iframe. It is a simulated viewport, not physical iPhone verification.
- One snapshot still has 8 MB/local cache limits. New migrations must precede deployment of new preferences/features; users need backup + backward-compatible updates.
- Physical Windows/iOS/Android, Xcode/signing and live Supabase/gateway/Drive are unavailable here. Browser mocks/builds must not be labelled real-time physical-device acceptance. No production-complete claim without live acceptance.
