# Wholesale Family 3.2 — safe upgrade and backend setup

Read this first for 3.2. It supersedes older version-specific migration/function counts in historical guides. This is an additive upgrade of the existing shop, not a replacement database. There is no reason to delete records, recreate historical member IDs, clear app storage, disable RLS or initialize the existing shop again.

## 1. What is included, and what is not

- Complete shared web/Electron/Android/native iOS source, tests, migrations001–009, and build workflows.
- The previously working `Install-Windows-Desktop-App-Icon.bat` and its Windows PowerShell launcher are retained. This is a native Electron desktop launcher, not a website shortcut or standalone bundled EXE. First installation needs internet, Node22.12+ and runtime/dependency downloads. Keep the extracted source folder at its permanent location.
- Native iPhone source and unsigned-device build workflow. An unsigned IPA cannot run on an iPhone until Apple signing succeeds. No physical iPhone signing or runtime success is claimed.
- No user project, API key, master key, member token, real backup or bill is bundled. Supabase deployment and live provider tests must be performed privately against your existing authorized project.
- Browser/plugin mocks and database tests are not physical phone, hosted service or provider delivery tests.

## 2. Back up before touching the existing installation

1. Open the existing app; finish any pending sync on each device. If there is a conflict, export the pending draft before resolving it.
2. Download the financial JSON and full backup ZIP. Keep independent copies outside the app. Full application restore does not automatically restore Auth, Ideas, integration tables, preferences, Storage or server secrets; back these up using your existing Supabase/Drive procedures too.
3. Back up the hosted database and Storage under your project's documented backup plan. New tables include shop_contacts, party_contact_links, shop_message_settings, shop_integrations, message_outbox and transaction_edits. Protect phone numbers and encrypted credential rows as confidential.
4. Preserve existing project URL, member IDs and memberships, Android signing keystore (if held), iPhone signing identity, Drive setup and all existing server secrets. Keep passwords/keys out of chat and public repositories.
5. Do not uninstall phone apps or clear local data to solve an upgrade error.

## 3. Update the SAME existing Supabase shop

Use the project URL currently saved in Admin -> Advanced setup to identify the project. The local Admin PIN is not your cloud password.

1. Sign in privately to the Supabase Dashboard and open that same project.
2. SQL Editor -> New query.
3. If the hosted backend is already 3.1 (migrations001–007), open `UPDATE_EXISTING_3_1.sql` from this source folder; copy ALL of it and Run. It applies008 and009 only.
4. If the backend is 3.0 (migrations001–004), use `UPDATE_EXISTING_3_0.sql` instead. It applies005–009, including the prior device permission repair.
5. If you do not know the backend version, inspect its installed functions/tables/migration history with the operator first. Do not guess and do not run `setup-shop.sql`.
6. Stop on SQL errors. Record the first exact error without credentials. These bundles are additive/rerunnable but are not a substitute for checking the correct project and backups.
7. On an existing shop, NEVER use `supabase db reset`, NEVER use `setup-shop.sql`, and do not use the fresh `supabase-schema.sql` bundle as an upgrade shortcut.
8. The migration adds RLS-protected contacts/settings/outbox/audit, encrypted provider records, recipient links, activity events and controlled-edit RPCs. It adds the new shared tables to the existing Realtime publication when that publication exists. Five-second app polling remains a fallback while an authorized app is open.

### Deploy all seven Edge Functions

On Windows open File Explorer at the extracted SOURCE folder (the one with package.json). Type `cmd` in the address bar and press Enter. Replace only the project reference below with the existing project reference:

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

Alternative: double-click `Deploy-3-2-Backend.bat`, which asks you to confirm backups/project/SQL and deploys these same functions. It does NOT run migrations, provision the shop or replace secrets.

`--no-verify-jwt` here bypasses the platform gateway verification only; every function performs its own authenticated token/shop checks. Do not remove those checks. Never put a service-role key into a client. Supabase provides backend service credentials to its function runtime; retain your existing secure project configuration.

## 4. Configure encryption before saving provider keys

In Dashboard -> Edge Functions -> Secrets (UI labels may vary):

- `INTEGRATION_MASTER_KEY`: exactly32 cryptographically random bytes, base64 encoded. This encrypts provider keys at rest using AES-GCM with shop/profile scope. Add it ONCE if absent. Do not replace an existing value to fix a UI error; doing so makes existing encrypted providers unreadable. Preserve a secure external copy in your password manager and recovery plan.
- `AI_ALLOWED_HOSTS`: optional comma-separated exact hostnames for your custom HTTPS AI gateways, such as your operator-verified provider host. No URL scheme, paths, wildcard or credentials. OpenAI/Anthropic official hosts and the configured legacy CLAUDE_BASE_URL hostname are already supported. Only allow hosts you trust with submitted shop context. Private/local IP destinations and redirects are rejected.
- Preserve `CLAUDE_KEY`, `CLAUDE_BASE_URL`, `CLAUDE_MODEL`, `CLAUDE_FORMAT`, `APP_ORIGIN` and Drive OAuth secrets if already working. A saved active AI profile takes precedence. A failing active provider does NOT silently fall back to a paid/legacy provider.

Generate a new master key LOCALLY in Windows PowerShell only if no key exists. This displays a secret locally; copy it into the private dashboard and secure password manager, not into chat, source or screenshots:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes); [Convert]::ToBase64String($bytes) } finally { $rng.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
```

If you prefer CLI secret upload, create a private `secrets.env` outside the distributed source with the required values, then run from the linked source folder:

```bat
npx --yes supabase secrets set --project-ref YOUR_EXISTING_PROJECT_REF --env-file C:\PRIVATE\secrets.env
```

Never put secret values directly in command-line arguments or commit this file. Manage/dispose of the local file under your secure backup policy. Secret rotation/recovery is an operator task; the source package deliberately contains no recoverable shop key.

## 5. Install/update native Windows desktop

1. Finish sync/backups, close the old desktop window.
2. Extract the COMPLETE new source ZIP to a permanent folder. Do not launch the BAT from inside a ZIP preview.
3. Do not move/delete the old source folder or its shortcut until you have confirmed the new one. Keep the old app data intact.
4. Double-click `Install-Windows-Desktop-App-Icon.bat`. Follow Node/runtime prompts and retain the log if it fails. The launcher explicitly downloads its required Electron runtime; it is not bundled to keep the source download small.
5. Open the resulting desktop shortcut. Verify shop/member identity and known balances. If the new app shows only local/demo data, stop before entering financial records: restore the intended authorized cloud connection, not a second shop.
6. Use the existing Admin account/PIN privately (initial1234 only if you never changed it). Labels/inputs do not reveal the PIN.
7. Admin -> Advanced setup -> Check backend health and Device connection diagnostics. All intended permissions must pass. Cloud identity and last sync status are shown separately. A linked ecosystem is not proof of online sync.

This sandbox ran an Electron launch/login/IPC smoke test, not the Windows BAT on a real Windows PC. The previously user-confirmed launcher is preserved.

## 6. New features — safe first-use checks

### Admin message language: Telugu AND English

1. Admin -> AI providers & messaging.
2. Under Activity message settings select `తెలుగు — Telugu` or `English` in Default message language.
3. This is separate from each member's interface language. Fill preferred Telugu/English templates if desired; blank uses factual defaults.
4. Leave automatic sending OFF for first use. Select applicable channels/activities, Save.
5. Future activities keep their queued language; changing the setting does not silently rewrite existing drafts.

### AI providers

1. Add AI provider; enter a service/display name, choose Claude/Anthropic, OpenAI or Custom compatible gateway.
2. Enter the provider's exact HTTPS API base, compatible request format, model ID and private API key. A key prefix such as sk-cs4 does not identify the service or prove API compatibility. Ask the provider for its actual endpoint/protocol/model.
3. Custom hosts require the server allowlist above. Save securely. Saved credentials are never returned to the browser or local settings.
4. Test explicitly (may incur API charges), then select ONE active provider. Edit may replace a key; leave the key blank to retain the existing one. Remove explicitly if no longer needed.
5. No AI provider is required for typed entry/device Telugu TTS. Financial AI drafts still require explicit review/confirmation. Chat subscriptions are not API credits. Image/tool support is model-specific; a text connection test does not validate every feature.

### Phone contacts and stable business links

1. On the native phone open Contacts -> Sync phone contacts. Read the explicit privacy warning: imported authorized names/numbers become visible to ALL authorized shop members. Import only data you have permission to share.
2. Grant system access only when you choose. iPhone limited permission imports only contacts exposed by the OS. Review the import before confirming. Denial/cancel must not silently import data.
3. App business name/aliases/village remain separate from the original phone identity. The app does not edit the phone's address book. Re-import is explicit; no background address-book sync is promised.
4. For a first unmatched activity, search/select an existing contact or review similar names/numbers. Confirm the exact recipient/number. Similarity is never auto-acceptance or ledger merging.
5. Save unlinked is permitted; it cannot auto-message an unconfirmed recipient. A confirmed party/contact/number link is reused. Recipient consent is channel-specific and must be recorded by Admin; changing a contact/number cannot inherit consent automatically.
6. Typed shared contacts also work on Windows. Browser tests emulate phone APIs; test the real permission prompt/import on your phone before relying on it.

### WhatsApp/SMS

- Default is manual review. Review queue facts and selected recipient before opening a composer or making a provider call. Composer opening is NOT sending; press Send in the phone app yourself and handle/cancel the provider draft to avoid a later duplicate provider dispatch.
- Provider-based SMS currently uses Twilio Account SID/Auth Token and an approved E.164 sender. WhatsApp uses Meta Cloud API phone ID/access token, a currently supported Graph API version, and separately approved Telugu/English templates. Each approved template must accept exactlyONE body text parameter. Provider rules, balances, fees and applicable consent laws still apply.
- Saving provider credentials does not select them automatically; explicitly choose the active configuration for the channel. Connection/configuration is not delivery proof.
- Only Admin can opt into selected automatic activity types, channels and recipient consent. The open app checks roughly every30seconds. There is NO guaranteed closed-app/background scheduler.
- Draft wording can optionally be AI-assisted during manual review; automatic messages remain factual saved-template output. No silent AI draft replacement.
- Activity IDs/claims guard duplicate dispatch. Failed, unknown and sending records are not automatically retried. Check provider dashboard before any manual resolution. Accepted means provider acceptance, NOT delivered/read.

### Appearance, typing, edits and exports

- Only Admin changes Light/Dark/System, surface blur/radius/opacity/density and targeted member/device appearance. Preview/Cancel affects no saved profile; Save targets the selected profile. Members retain their language/accessibility/home/pins controls. Use System to follow supported OS changes.
- Searchable selectors let you type to narrow choices, but still require a valid choice. Typing a similar name does not silently change a transaction's party.
- Use the controlled Admin amendment flow for eligible posted records: review, validate, explicitly confirm and retain audit. Financial IDs are retained; recalculation/stock/payment safeguards apply. Delivered/completed/locked records require reversal/adjustment, not history rewriting. Do not use a raw JSON edit as a workaround.
- Excel exports are real OOXML `.xlsx`, not renamed CSV: readable bold headers/widths, frozen top row, filters/striping and numeric money/quantity values. CSV is also available. Invoice amount and cash-paid remain distinct. Protect exports containing private contacts or balances.
- Dashboard audio always requests Telugu regardless of UI language. Use the visible Stop. Availability/quality depends on supported OS voices and installed Telugu voice data; Siri identity/quality is not guaranteed. Missing voice shows a written fallback rather than pretending audio succeeded.

## 7. Native Android/iPhone and pairing

Read `PHONE_INSTALL_AND_CONNECTION_GUIDE_3_2.md` for click-by-click installation/signing, device invitations, verification and safety. Do not substitute a PWA for the native iPhone requirement. iPhone requires an actual native device build and Apple signing; Windows cannot directly run Xcode. Renew free signing as required without deleting unsynced data.

## 8. Fresh EMPTY project only

A truly new empty project needs the combined `supabase-schema.sql`001–009, initial Auth/shop provisioning under `BEGINNER_MASTER_GUIDE.md`, Storage configuration and all seven functions above. `setup-shop.sql` is FIRST-TIME provisioning only. Do not run it on the current shop. Keep the original rules, member IDs and data on the existing shop; do not switch to this path as a repair.

## 9. Reproduce the tests/builds

From source, Node22.12+:

```bat
npm ci
npm test
npx playwright install --with-deps chromium
```

For browser tests run a test server in a second terminal (leave your8080 preview separate):

```bat
python -m http.server 5173 --bind 0.0.0.0
```

Then in the original terminal:

```bat
npm run test:browser
npx --yes deno check supabase/functions/*/index.ts
npx --yes deno test --allow-env tests/edge
npm run native:sync
npm run desktop
```

On Windows Command Prompt wildcard expansion for `deno check` may differ; use PowerShell `Get-ChildItem supabase/functions/*/index.ts | ForEach-Object { npx --yes deno check $_.FullName }` if needed. Android builds require JDK21 and SDK36; iPhone requires compatible macOS/Xcode or the provided hosted workflow. Preserve production signing keys. See TEST_REPORT_3_2.md for observed results and unverified boundaries.
