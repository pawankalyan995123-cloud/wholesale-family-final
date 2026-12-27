# 3.2 inspected architecture and implementation plan

Authorized by user START, including Telugu/English activity-message settings.

## Findings
Vanilla shared JS/Electron/Capacitor8, Supabase snapshot revision/RLS with Realtime+polling. Existing typed forms calculate financial data safely but saved transaction correction only creates a task. Existing themes already use profile/device prefs and one dashboard renderer. Speech uses system TTS, but briefing language followed interface and lacked dedicated Stop. Existing agent/document functions read only deployment environment secrets. Contacts native plugin absent; customer/vendor app records already have separate village/aliases. XLSX exists, but sheet styles/headings and comprehensive table exports need work. Stable source launch uses explicit Electron45 installer; preserve corrected third-party lock graph.

## Implementation order
1. Add pure tested controlled-edit and activity/contact/message helpers; retain core stock/payment algorithms.
2. Apple-inspired coherent CSS and Admin theme tuning using existing preferences (legacy compatibility); common top connection strip, Telugu briefing/Stop and searchable typed form selectors.
3. Contacts integration via supported Capacitor plugin, explicit full import permission/review; separate shared contact repository, confirmed party links, no ledger merges, unmatched-save allowed with no auto-send.
4. New migration008 for separate contacts/links, encrypted backend integration configurations, message settings and persisted outbox based on committed snapshot events; no writes to existing transaction history during migration. Server identity and revoked-device checks. No client-readable secrets.
5. Admin AI provider editor (Anthropic/OpenAI/custom-compatible), encrypted keys with deployment master key, HTTPS host allowlist, no redirects/local endpoints; shared agent/OCR gateway resolver. Message configuration per-channel provider, English/Telugu templates/default language, manual queue/review and explicit automatic opt-in/consent.
6. Safe provider dispatch: only saved server events, immutable outbox recipient/body after claim, no automatic retry after ambiguous provider results. WhatsApp auto uses approved templates; no claim that generic WhatsApp/SMS apps support unattended sending. Processing while app open via authenticated requests; closed-app scheduling documented separately.
7. Tests, web/native sync, Android build if tools available; source/BAT complete folder under128MB. iOS source/workflow only unless an actual Xcode build happens. Deployment and device acceptance documented, not inferred.

## Security/deployment gates
One-time INTEGRATION_MASTER_KEY must be set on backend before key storage works. Custom AI host requires operator AI_ALLOWED_HOSTS. Admin UI stores credential through authenticated Edge Function, not a service key. Cloud runtime can be used by authorized members without revealing credentials. Contacts shared with all authorized members only after import confirmation. All manual financial changes require reason, review, stable IDs and audit; completed/returned/linked cash adjustments may require explicit correction instead of destructive overwrite.

## Delivery truth
Do not label live Supabase, actual phone permissions, provider sending or iPhone signing tested from mocks/builds. No sending until provider config, recipient consent and Admin opt-in. New separate tables require independent infrastructure backup. Exact Siri voice is OS-dependent, not reproducible across devices. Native contacts access is constrained by iOS limited/full authorization.

## Implementation outcome
Implemented the staged upgrade in the existing source, including independent Telugu/English Admin sending language. Final scope/evidence is in TEST_REPORT_3_2.md. New shared integration data reuses ShopCloud poll/Realtime. Added audited SQL tests, native contacts compatibility guards, matched enhanced-voice selection, readable/export-safe XLSX+CSV, actual System appearance switching and bundled Telugu font regression checks.

Deployment is intentionally not performed without private authorized project access. No reinitialization or data reset. Native Android compatible signing remains gated on the original missing private signer; iPhone remains source/workflow plus private build/sign/acceptance steps, not an asserted signed IPA. Complete source packaging retains all desktop BAT files and excludes dependencies/SDKs/secrets.
