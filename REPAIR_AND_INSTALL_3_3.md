> **3.3.1 voice-update readers:** start with `START_HERE_3_3_1.md`. The backend migration selection and data-safety guidance below still apply. Current app artifacts are3.3.1/build8; no new SQL migration was added.

# Wholesale Family3.3 — repair, safe upgrade and installation

**Read this guide first.** It supersedes older version-specific instructions in this folder. This is a repair of the existing shop, not a reset. Source version3.3.0; Android/iOS build7. Keep all existing IDs, memberships, records, connections, secrets and signing identities.

## GitHub CI repair included in this refreshed package

For the contact-test/server-readiness/legacy-cleanup failures, follow `CI_RECHECK_AND_GITHUB_FIX_3_3.md`. All fixes are included together. Replace the workflow as well as the Playwright configuration; do not rerun an old commit. Latest recheck:130 Node tests,62 browser tests,5 Edge tests and7 Edge type-checks passed. Android assembly and release lint passed (32 lint warnings remain). These are build/test results, not a live backend or signed-iPhone verification.

## 1. What was repaired

- Appearance has explicit targets: **this device**, **one named device**, or **member defaults**. Two phones using the same member can have different device overrides. Selecting a member clears the previous phone target. Metadata refresh does not cancel an unsaved preview or revert a saved theme; scoped caches preserve confirmed settings. Only Admin can change appearance. Members retain language, accessibility, dashboard and default-screen controls.
- Admin Settings has visible **Claude/Anthropic, OpenAI and Custom provider** cards even when the backend is missing. Provider-key saving still requires authenticated Admin, deployed functions and backend encryption. Setup diagnostics explain missing components rather than hiding entry controls.
- The top strip has separate **Ecosystem/device link** and **Cloud/sync** indicators. Green animation means a recently verified state for this device, not proof all phones are online. Pending/offline/error/stale states are distinct; reduced-motion disables the pulse.
- First activities for unlinked vendors/customers enter a durable per-shop/member contact prompt queue. Another open form is not interrupted; prompts resume after it closes and the financial save commits. Search by the actual phone-contact name/number, inspect suggestions and explicitly confirm the correct number. Confirmed links are reused, never fuzzy-autoaccepted or used to merge ledgers. Save unlinked keeps business activity without authorizing any send.
- Shared charcoal/glass and light surfaces, blue accents, responsive folders, widgets, tables and Settings apply across business routes. These are screenshot-inspired Wholesale modules, not RoadPilot mail/driving features. Dashboard figures still come from your records.
- **AI draft → review recipient and wording → approve → send, every time.** SQL010 disables the old unattended dispatch claim as well as automatic settings. No background send. Reviewer/time are audited. Telugu/English activity-message language is independent of interface language. SMS sends the reviewed text. WhatsApp provider sending verifies and displays the complete approved one-parameter text template; unknown template structure/IDs block provider sending rather than hiding extra wording.
- Existing typed entry, searchable selectors, audited financial amendments/reversals, Ideas/designer, XLSX/CSV exports, backups, Drive and Telugu speech/Stop are retained. Posted financial edits still need their protected workflow, reason and confirmation; no arbitrary destructive ledger editing is added.

## 2. Back up and identify the EXISTING backend

1. On **every** current Windows/phone installation, finish pending sync. If there is a conflict, export the pending draft before resolving it.
2. Download the financial JSON and full backup ZIP. Keep independent copies outside the app. Also protect the actual hosted database/Storage, contacts, recipient links, provider ciphertext, outbox, preferences, Ideas, audit rows, Auth membership and private server secrets. An app JSON alone is not a full hosted recovery plan.
3. Record your existing project URL/shop/member IDs privately. Keep original Android signing keystore, Apple signing identity and `INTEGRATION_MASTER_KEY` if already set. Never send them in chat or commit them.
4. Do **not** uninstall apps, clear storage, change project, rerun `setup-shop.sql`, run `supabase db reset`, disable RLS or recreate members.
5. **An app showing3.2 does not prove backend008/009 were installed. You said that backend update was not done.** Check the same project's SQL/migration history with its operator before choosing a file below.

| Actual existing backend | File to run, once correct project/backups are confirmed |
|---|---|
|001–007 present, but008/009 not deployed (the expected case you described)|`UPDATE_EXISTING_3_1.sql` — applies008–010|
|001–009 already present|`UPDATE_EXISTING_3_2.sql` — applies010 only|
|001–004 present|`UPDATE_EXISTING_3_0.sql` — applies005–010|
|Unknown or partly applied|Stop and inspect installed migrations/functions with the operator; do not guess/reset|

The migration files are additive/rerunnable. Stop on the first SQL error and keep the exact error without credentials. `supabase-schema.sql` and `setup-shop.sql` are for a genuinely NEW shop, not this existing installation.

## 3. Apply SQL and deploy the seven functions

### Click-by-click SQL

1. Sign in privately at the Supabase Dashboard; open the **same project URL currently saved in the app**.
2. SQL Editor → New query.
3. Open the correct update file from section2 in a text editor. Copy its complete contents into the query and Run.
4. Check for success, not just a closed dialog. Stop on errors; do not proceed using a half-updated backend.
5. SQL010 touches messaging policy/audit, not financial snapshots or historical business IDs. It intentionally disables legacy automatic messaging immediately, so deploy the new function before attempting a reviewed provider send.

### Windows deployment BAT (does not run SQL)

Double-click **`Deploy-3-3-Backend.bat`** from the extracted source. It asks you to type `SAME SHOP` after backup/SQL checks, then your existing project reference, and deploys functions. It does not initialize the shop or replace secrets. The old3.2 deployment entry forwards to this repaired script for compatibility.

### Exact equivalent commands

Open the extracted source folder in File Explorer, type `cmd` in its address bar and press Enter. Substitute the existing project reference privately; do not paste a project URL or service key in its place.

```bat
npx --yes supabase login
npx --yes supabase link --project-ref YOUR_EXISTING_PROJECT_REF
npx --yes supabase functions deploy claude-agent --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy document-extract --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy system-health --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy drive-backup --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy device-link --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy integration-admin --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
npx --yes supabase functions deploy activity-messages --project-ref YOUR_EXISTING_PROJECT_REF --no-verify-jwt
```

`--no-verify-jwt` skips only the platform gateway check; these functions verify the bearer token, shop role and device access internally. Do not remove those checks. Never put service-role credentials or an Admin bearer token into a member's app.

## 4. Private encryption/gateway setup

Dashboard → Edge Functions → Secrets (labels can vary):

- `INTEGRATION_MASTER_KEY`:32 cryptographically random bytes, base64 encoded. Add only if absent; preserve an existing key or encrypted profiles will become unreadable. Keep a secure recovery copy outside source.
- `AI_ALLOWED_HOSTS`: optional comma-separated exact trusted custom HTTPS gateway hostnames, no scheme/path/wildcards/credentials. Official Anthropic/OpenAI and the existing configured legacy gateway host are supported. Local/private endpoints and redirects are rejected.
- Keep working `CLAUDE_KEY`, `CLAUDE_BASE_URL`, `CLAUDE_MODEL`, `CLAUDE_FORMAT`, `APP_ORIGIN`/`APP_ORIGINS`, Drive OAuth secrets and other existing server configuration. Do not infer protocol from `sk-cs4` or any key prefix.
- Installed-app origins are already allowed. If using a hosted web deployment, configure its exact origin. Local preview is not proof of cloud setup.

Only if no master key exists, generate one **locally** in Windows PowerShell:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes); [Convert]::ToBase64String($bytes) } finally { $rng.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
```

Copy the displayed secret privately into the Dashboard and your password manager, never into chat/source/screenshots. Alternatively prepare a private `secrets.env` outside the extracted source and upload without exposing secrets as command arguments:

```bat
npx --yes supabase secrets set --project-ref YOUR_EXISTING_PROJECT_REF --env-file C:\PRIVATE\secrets.env
```

A saved active AI profile takes precedence over the legacy gateway. A failing active provider does not silently switch to another paid service. API credits and chat subscriptions are different products.

## 5. Install Windows — native desktop icon, not a website substitute

1. Sync/back up and close all old Wholesale Family desktop windows.
2. Extract **all** of `Wholesale-Family-3.3-Complete-Source-and-Setup.zip` into a permanent writable location, e.g. `C:\WholesaleFamily\3.3`. Do not run inside ZIP or move the folder after creating the icon.
3. The folder with `package.json` must also contain **`Install-Windows-Desktop-App-Icon.bat`**, `Open-Wholesale-Family.bat`, `Check-Windows-Requirements.bat` and `scripts`.
4. Run `Check-Windows-Requirements.bat`. Install official Node.js22.12+ if needed, then reopen the BAT. First setup requires internet for locked dependencies and Electron runtime; allow it to finish.
5. Double-click **`Install-Windows-Desktop-App-Icon.bat`**. Keep its console open to read errors. This uses the previously user-confirmed native Electron launcher, not a browser shortcut.
6. Open the resulting desktop icon. Keep the same app identity/data; do not clear storage if records look different. Compare existing project/shop/member and pending state first.
7. Admin PIN is entered in a blank masked field. If never changed, its existing initial value is1234; do not display it in UI labels/placeholders.
8. Open Admin Settings → AI providers & API keys → Check secure setup. Backend errors require sections2–4, not reinstalling the desktop app.

The five Windows launcher/support files are preserved from the user-confirmed launcher. No oversized bundled EXE is required in this download. A separate Windows machine execution of this exact3.3 folder has not been observed here.

## 6. Configure AI and reviewed messaging

1. Admin Settings → **AI providers & API keys**. Claude/Anthropic, OpenAI and Custom cards are visible even before setup completes.
2. Choose the real service, exact API base/protocol/model from that service's documentation, and its API key. A chat subscription is not necessarily API access. Custom gateway host must be trusted and allowlisted server-side.
3. Save securely. Keys go to the authenticated backend, AES-GCM encrypted at rest, never member preferences/localStorage. Missing cloud/function/master key must be repaired first. A saved key is not proof of compatibility.
4. Load configurations → Test AI (may incur the provider's normal charge) → explicitly activate the intended profile only after inspecting results. No live key or provider charge was used during this repair.
5. Activity message settings → choose **Telugu or English**, independently of UI language. Choose activities/channels and save. Existing drafts retain their original queued language. Automatic sending is disabled, including on the server.
6. For SMS, configure your real Twilio sender/account/token. For WhatsApp Cloud API, configure phone ID/API version and the approved Telugu/English **template names, IDs and exact language codes**. Old configs without IDs need updating. Supported templates have one text BODY with exactly one parameter and no header/footer/buttons; other structures are blocked until full preview support exists. Meta approval, permissions and billing remain your responsibility.
7. Import only authorized phone contacts after the shared-shop privacy warning/OS permission. Review before import. Contact names/numbers stay separate from business names and village. OS limited access means only the OS-authorized selection can import, not the whole phone silently.
8. First unmatched activity: finish/save the form; select the correct suggested/searched contact, inspect the number, explicitly confirm. Admin separately records channel consent. Imported contact presence is not recipient consent. Save unlinked never authorizes a send.
9. Messages → open ONE draft → verify the **exact recipient, channel, language, all figures and complete wording**. AI wording only drafts and may be wrong. WhatsApp retrieves the actual approved template text before review and checks it again before claiming dispatch; failed verification blocks provider sending. Keep fixed template text unchanged.
10. Explicitly approve the reviewed send and its charge warning. A changed recipient is rejected until reopened/reviewed. Unknown/sending results are not auto-retried: inspect provider records before any retry. Provider accepted does not mean delivered/read.
11. Composer buttons open SMS/WhatsApp with the reviewed text/number; you must press Send in that external app yourself. After handling externally, cancel provider delivery for that draft to avoid duplicate handling.

Do not test messages by creating fictitious real payments/purchases. Use a deliberately authorized consenting recipient and a genuine appropriate saved draft only when ready. This release includes no unattended AI send.

## 7. Phone builds, native iPhone signing and pairing

Read **`PHONE_INSTALL_AND_CONNECTION_GUIDE_3_3.md`** for numbered Windows/Android/native iPhone steps, private-source workflow, Apple signing/renewal and separate invitations for both phones using one member. The iPhone path is native Capacitor/Xcode source, not a PWA replacement.

- Android APK supplied separately is **UNSIGNED**, so it cannot install directly. Compatible in-place update requires the **original private signing key**; that key is not in this workspace. Do not uninstall unsynced apps or sign with a different key and pretend it is a compatible update.
- Native iPhone source and macOS build workflow are included. No compiled/signed IPA or successful physical iPhone install is claimed. Free Apple personal signing generally needs renewal after7days and is subject to Apple limits. Windows sideloading still requires a successful device IPA build and Apple signing; an unsigned archive alone is not installable.

## 8. Verify on your actual three devices

1. Confirm Admin cloud diagnostics and both badges on Windows and each phone. Turn one phone offline: cloud must stop green, while its cached authorized shop link may remain distinct. Reconnect; wait for actual verification, not a forced success label.
2. Name devices clearly under Admin Devices (e.g. Windows, Phone1, Phone2) and check model/member. Shared member does not identify the hardware for you.
3. Admin Appearance → **This device** → choose Light/Dark/System/theme and Save. Keep open longer than10seconds and restart: Windows must retain it.
4. Select **named Phone1**, change theme, Save; check Phone1 changes and Phone2/Windows do not. Repeat for Phone2. Select member defaults separately: existing device overrides intentionally continue to win. To use member defaults, explicitly clear that device's override through its device controls.
5. Preview and Cancel must not persist. Refresh while previewing must not overwrite the unsaved preview. Only Admin can perform these changes.
6. Use a clearly labeled temporary **Idea**, not a financial entry, for safe phone-to-Windows sync verification; archive it afterward. Compare existing totals/statuses/IDs before making real business edits.
7. Verify contact denial/limited/full permission, searchable first-activity prompt, explicit confirmation, and no repeat prompt after confirmed reuse. Check village/business names and posted ledgers have not been renamed or merged.
8. With English UI, Read Telugu briefing; test Stop. OS Telugu voice support/quality varies; install supported voice data as needed. Identical Siri speech is not promised.
9. Test typed/search/add in business tabs and exports. Posted edits remain audit/reversal guarded; do not bypass locks. Review XLSX/CSV headers and separate billed value, paid cash and balance columns.
10. Accept visual/layout changes on Windows, Android and iPhone. Automated viewport/plugin mocks do not prove your real device's font, permission, voice, sync or signing behavior.

## 9. Verification boundaries and support

See **`TEST_REPORT_3_3.md`** for the exact current test/build results and known limits. No hosted database update, real service credential test, paid send, physical Windows/Android/iPhone acceptance or Apple signing was performed by this repair. If a step fails, keep the first exact error and current version/project context, but redact credentials, phone numbers, invitation codes and private shop records before sharing.

`SETUP_INSTALLATION_GUIDE.html` is an offline, searchable installation handbook generated from these current3.3 guides and report. Historical3.0/3.1/3.2 documents remain for provenance; do not follow their obsolete automatic-messaging or migration counts instead of this guide.
