# 3.0 redesign implementation plan

## Inspection findings
- Shared vanilla-JS web runtime is bundled by Electron and Capacitor 8; preserve the core/business/backup/export modules and all operational routes.
- All financial records currently live in one revision-controlled Supabase snapshot with append-only ordinary-member financial history. Keep those validations and conflict/draft recovery; no destructive data conversion.
- v2.1 hard-codes exactly three owners and fixed membership IDs. Expand through a non-destructive SQL migration and backward-compatible backup validation. Preserve historical profile IDs; archive, never delete referenced profiles.
- Existing cloud sessions are memory-only and require visible account login. Add explicit Admin provisioning/device pairing and OS-protected persisted sessions on native/desktop; never store refresh tokens in localStorage. Browser remains memory-only.
- Personal preferences currently live per-device in settings.profiles. Move synced personal preferences into a separate permission-checked table, not the shop snapshot. Admin appearance changes are targeted and audited; members retain language/dashboard permissions.
- Existing settings mix technical configuration into member UI. Preserve advanced functions but move them into Admin-only sections. Local Admin PIN remains convenience protection; server Auth membership remains authority.

## Implementation sequence
1. Preserve 2.1 source and regression baseline. Add pure preference/layout validators and security tests.
2. Create migration004: dynamic/archived profiles, independent preferences, registered devices and server-enforced appearance management/revocation. Add Admin-only pairing/profile-management function. Backward-compatible legacy access retained for existing devices until enrolled.
3. OS-secure session vault and device metadata; one-time Admin setup/one-use pairing; no member-facing email/password fields. Existing accounts retain IDs/history.
4. Four screenshot-inspired themes, each light/dark, applied to entire app. Admin-only appearance editor with preview/cancel/reset; targeted device/profile controls. Language/dashboard remain personal.
5. Rebuild profile gate, simple member settings and sectioned Admin control center. JPG photo upload/crop-compress, dynamic profile creation and archive flow. Never display the default PIN in UI text/placeholder.
6. Configurable dashboard widgets using existing live data; edit draft/save/cancel/reset, add/remove/reorder/resize and touch-friendly move controls; universal search/Quick Add.
7. Windows shortcut creation and repair target process.execPath, never the installer. Preserve normal NSIS shortcut/start menu behavior.
8. Run existing and new unit/browser/PostgreSQL tests; separate multi-client mock tests from real-device/hosted-service acceptance. Rebuild packages only from verified sources; publish exact verification and limitations. No real-cloud/physical-iPhone sync completion claim without actual devices/credentials.

## Defaults authorized by START
One member can link several devices; an approved device opens its linked ordinary profile directly. Admin remains separately locked. Appearance is Admin-only; language/dashboard are member-editable. Existing owner IDs are retained; new members may be added. Device revocation stops future server access, not secure erasure of already-cached offline data. Never expose service or AI keys to clients.
