# Wholesale Family v3.1 — Complete Installation & Backend Guide

**For Windows desktop installer, Android APK and iPhone native sideload build.**

You do not need to write application code. The source, native projects, backend SQL, server functions, build workflows and configuration templates are supplied. You still must create your private accounts, configure secrets, sign the iPhone build and complete real-device acceptance testing.

> **Read first:** The Windows installer and Android test APK were built here. The desktop app was smoke-tested on Linux; the Windows installer was not run on a Windows PC. Android was compiled, not tested on a physical phone. An iPhone source project/workflow is supplied, **not an already-built or already-signed IPA**. Apple signing, actual Telugu voice, Google Drive authorization and your real gateway require your device/account checks. This is a cross-platform test release, not a declaration that every original production requirement has been accepted.

## What to download

- **`Wholesale-Family-3.1.0-x64-Setup.exe`** — standalone Windows 10/11 x64 installer. No Node/Python needed to run the installed desktop app. Unsigned: Windows may warn.
- **`Wholesale-Family-3.1.0-Android-TEST.apk`** — Android sideload testing package. Debug-signed, not Play Store production distribution.
- **`Wholesale-Family-v3.1-Source-and-Setup.zip`** — extract this for all backend files, native projects, guides and future builds.
- **`SETUP_INSTALLATION_GUIDE.html`** — offline, readable version of this guide.

The source ZIP does not repeat the large EXE/APK; download those separately. All three clients use the **same Supabase project and shop membership**. They do not need a Windows computer running to sync after backend setup.


## Updated in Wholesale Family 3.1 — dashboard design, connection repair and stable scrolling

## Read first
This modifies the real Wholesale Family Electron/Capacitor/Supabase source, not a separate mock application. Concept pictures are design references only; dashboard numbers come from the existing shop calculations. Keep your shop records, passwords, keys and backups private.

The supplied apps and code can be tested locally, but this workspace has no access to your Supabase account, Windows PC, Android/iPhone hardware, Apple signing or gateway/Drive account. **No successful live phone pairing, physical-device Realtime acceptance or production certification is claimed.** Your repeated HTTP 403/42501 error requires migration 005 in the SAME hosted project actually used by the function; updating an installer alone cannot apply hosted SQL.

## Upgrade an existing initialized 3.0 shop — exact order
1. Finish pending shop sync. In existing Admin backup controls, download JSON and verified full ZIP backups. Keep an independent copy. Do not clear app data or uninstall to update.
2. Download/extract `Wholesale-Family-v3.1-Source-and-Setup.zip`. Open `wholesale-family-v3.1`.
3. Open the existing Supabase project matching the app's Project URL. SQL Editor → New query.
4. Open `UPDATE_EXISTING_3_0.sql` in Notepad, copy its entire contents into the query, then Run. This contains migrations **005 → 006 → 007** only. They are rerunnable, do not initialize a shop, do not delete financial records and do not disable RLS. Alternatively run the three numbered migrations separately in order.
5. Migration 005 grants only the backend service role the table privileges needed by pairing, and installs an Admin-only read-only permission check. Migration 006 adds compatible dashboard/display/accessibility validation and preference/device Realtime publication. Migration 007 adds the NEW Ideas table and authorized revision-protected RPC, separate from financial snapshots.
6. Open Command Prompt in the extracted source folder. Use your correctly authorized Supabase CLI login and verified existing shop project reference. Run `npx supabase functions deploy device-link --no-verify-jwt`. If upgrading other older function files, deploy all five using the master guide. Do not replace existing working gateway/Drive secrets.
7. Close Windows app; install `Wholesale-Family-3.1.0-x64-Setup.exe` over the existing app. Launch the desktop/Start menu **Wholesale Family** shortcut for daily use, never Setup.exe.
8. Sign into the existing Admin cloud account if session resumption requires it. Local Admin PIN is separate from Auth password. Existing default PIN remains 1234 if never changed; entry stays blank/masked. Do not initialize an existing shop again.
9. Admin → Advanced setup → **Device connection diagnostics → Check device connection permissions**. Verify the displayed project hostname matches your intended shop and all four booleans are true.
10. If the check says a function is missing, migration 005 was not applied in that project. If any permission is false, rerun 005 there. If all are true but the Edge Function still returns 42501, capture the exact new error and verify the function deployment's project; do not loosen member policies or paste a service key into the app.
11. Admin → Profiles → existing test android member → Connect a device. A fresh one-use code should appear when the hosted setup is correct. Do not rerun setup-shop.sql or recreate the member to repair pairing.
12. Install the 3.1 Android testing APK as an update where signing matches. The included test APK uses the same debug certificate as the supplied 3.0 build; independently rebuilt debug APKs may differ. Stop and back up if Android refuses an update—never blindly uninstall unsynced data.
13. On the phone's profile screen, Connect a device → paste the fresh code/open connection file → Connect. Codes last 15 minutes and are one-use. Generate another for each additional device.
14. iPhone requires rebuilding the supplied native project on macOS/Actions and personal signing; there is no ready signed IPA. See Parts 6–7 of the master guide. Free personal signing requires periodic renewal.

## First-time backend only
For a genuinely new empty project, use migrations **001 → 002 → 003 → 004 → 005 → 006 → 007**, or the combined root schema once. Create the initial three Auth users and run setup-shop.sql once with real email addresses; the script now tolerates accidental outer whitespace/case in email lookup. First Admin cannot be appointed by an unverified client. Future ordinary members are created automatically through Admin Profiles + Connect a device—no new SQL/account setup each time. Initialize from the correct backed-up device once only after confirming its actual records.

## What changed

### Stable scrolling
Previously every metadata poll navigated back to Dashboard, and navigation scrolled to zero—even if no preference changed. Unchanged preference/device heartbeats no longer navigate. Actual background data/preference redraws preserve page scroll. Edits/forms are not replaced during background updates. Editor workspace, main page and iframe phone have separate scrolling; workspace/phone overscroll is contained.

### Dedicated Dashboard Design
Open **Windows → More → Admin → Dashboard Design**.
- Select a profile without logging into it.
- Library: add/remove any of the seven existing widgets.
- Hold the dotted handle to move with mouse/touch. A dashed target indicates the destination; dropping rearranges the grid.
- Drag the bottom-right resize handle. A live size label and preview show the snapped size; release to commit Small/Medium/Large to the draft.
- Keyboard/touch alternatives: Up/Down buttons, size selector, Add/Remove controls. Ordinary buttons/inputs inside widgets are not drag handles.
- Save validates and writes only the selected member's dashboard preference with revision checks. Cancel discards the draft. Reset prepares the default draft; Save is required.
- After Save/Cancel, handles are hidden; choose Edit dashboard to resume editing.
- Concurrent preference changes preserve an unsent draft and expose explicit conflict review rather than silently overwriting another device.

### One renderer, real phone viewport
`js/dashboard.js` exports the widget definitions/data and renderer. The normal dashboard, Admin workspace and iframe preview all call it. The iframe is a functioning phone-sized viewport containing actual rendered components, not a screenshot or independently maintained widget implementation. Preview-only actions are disabled; content and order use the same renderer. It uses the selected member's language, theme, sizes, accessibility and navigation. Preview updates from draft changes before Save. It is a responsive simulation, not a guarantee of pixel identity on every device or a physical iPhone test. Device-specific appearance overrides can differ from profile-wide appearance; the editor previews the selected PROFILE's settings.

### Adaptation and compatibility
Small shows key counts/indicators; Medium adds selected rows; Large expands details and charts. Counts/balances call the existing stock/ledger functions, and no screenshot/example dollar amounts are used. Legacy saved `wide` is read as Large without losing widget IDs/order. New saves serialize `small`, `medium`, `large`. Migration 006 also accepts legacy `wide` and normalizes it, so older clients do not require destructive preference resets.

### Automatic settings delivery
Existing Supabase channel now subscribes to member_preferences and connected_devices in addition to shop state; authorized updates invalidate and fetch the current revision. Existing five-second polling remains a fallback if Realtime is unavailable. Pending preference retries are throttled; explicit revision conflicts require review, not automatic rebasing. Offline devices receive latest preferences on reconnection/opening. No reinstall or member logout is intended for normal saved-dashboard delivery. A CLOSED/OFFLINE app cannot update its visible interface instantly and there is no new guaranteed background push service.

### Friendly shared appearance and navigation
- Lavender/light surfaces and pill controls for the friendly presentation; all four saved theme families/light-dark remain supported. Existing explicit dark preferences are retained.
- Compact collapsible Windows sidebar; shared search/Quick Add and all business modules remain.
- Phone navigation has exactly five slots: three selected module shortcuts, one permanently centered microphone and More. The microphone is outside the customizable pins; extra pinned modules remain reachable in desktop/More rather than squeezing the phone bar.
- Voice starts only on an explicit tap. Tap Stop/center mic to stop; listening state is visible, and denial/unavailable recognition returns a message. Existing native/browser recognizers and reviewed financial confirmation are reused. A text form can receive dictated text without saving automatically.
- The supplied app icon is used in native icon assets. Concept dashboard images and the supplied splash reference are not used as fake app screens.

### Personalization
Final existing permission decision is preserved: **Admin-only appearance**, member language/dashboard/accessibility/default-screen controls.
- Personal Settings adds text size, high contrast, reduced motion, default screen and reset.
- Admin Appearance adds system automatic theme, button shape, compact/comfortable widget density and plain/soft-gradient background. Save/Cancel are explicit. No arbitrary remote-image wallpaper or secret settings are added to member screens.
- Local sidebar collapse is a device-window preference; phone shortcuts follow existing per-member pins. Theme/device targeting remains separate from financial data.

### NEW Ideas workspace
Open **More → Ideas** (or the Ideas button on Dashboard).
- Cards, Kanban columns, Gallery and Smart focused list all operate on one `shop_ideas` record set. Switching view never clones records.
- Create/edit title, description, category, tags, priority, deadline, progress and status. Favorite, archive/restore and confirmed soft-delete are supported.
- Image upload compresses to a small embedded JPG; up to five online file attachments use the existing private storage/file-signing system. Attachments are limited to 5 MB each and subject to existing bucket file-type restrictions. Canceling an upload after the file reaches storage may leave an unused object; no financial records are altered.
- All authorized shop members may read shared ideas; only the author or cloud Admin edits/deletes them. Favorites currently belong to the SHARED idea and are author/Admin controlled, not a new private per-user favorites database.
- Offline drafts are cached by project/shop/member with stable UUIDs. Reconnection retries the same revision/ID; conflicts keep drafts. Export unsent ideas before discarding a conflicting draft and editing the latest record.
- Search includes title/description/category/tags; filter active/favorites/archive and sort title/priority/deadline. Kanban status changes use Edit → status, not drag-to-change workflow. Gallery without an image stays an honest text card. Smart view is filtered/searchable with AI on the edit form, not an autonomous scheduling engine.
- AI development is optional, uses the existing gateway and asks before sending the selected idea text. Suggestions remain separate until explicitly appended to a draft, and still require Save. No financial tools are passed to this action.
- **Export idea workspace** exports records/drafts separately. Existing financial ZIP/Drive backup does not silently gain infrastructure/Ideas restore capability: back up shop_ideas, preferences, devices and Auth separately from Supabase, and preserve idea attachment objects. The new export is not an automatic cross-shop restore/import tool. Unsigned-out local-only ideas are separate from the connected cloud workspace; they are not silently merged across identities.

## Preserved / not rewritten
All purchases, orders, deliveries, stock, returns, refunds, payments, expenses, customer/vendor ledgers, GST toggle, reviewed OCR/import/AI, master CSV, document handling, exports, financial backup/Drive, permissions and historical profile IDs remain. No POS/walk-in module, SaaS revenue metrics, fake activity or unrelated RoadPilot records were introduced.

## Remaining limits / honest acceptance status
- No live Supabase credentials or physical Windows/Android/iPhone access here. No successful live pairing, physical microphone/secure-vault test or actual cross-device Realtime proof is claimed. Automated four-browser tests use a mocked hosted service; SQL tests use local PostgreSQL fixtures.
- iPhone project synced/versioned, but no macOS/Xcode build or signed IPA was produced here.
- Windows is unsigned; Android is a debug-signed testing distribution. Native builds do not equal store certification or real-device acceptance.
- Broad personal-ecosystem wishlist items not fully implemented: arbitrary dashboard layouts/top-navigation presets, custom image wallpapers, sound/notification preference matrix, private per-member idea favorites, rich idea attachment removal/restore, generalized idea imports, full idea infrastructure backup/restore, autonomous AI notifications/suggestions and guaranteed closed-app updates. Existing OS reminder controls and AI assistant remain.
- Some technical text and view-option names remain English; generated/user-authored content is not automatically translated.
- Existing snapshot 8 MB/localStorage/bill-storage/free-tier quotas remain. Existing cache and backups are not a fully encrypted accounting database. Revocation cannot erase offline cache. Legacy unregistered-session compatibility is retained; retire older clients/sessions during rollout.

## Acceptance on your own devices
1. Apply migrations and verify all four device-link permission booleans in the correct project.
2. Generate a fresh member invitation; pair Android/iPhone; confirm shared records and linked identity after restart.
3. Scroll to bottom and wait at least 15 seconds without input; no jump to top.
4. Admin designs member A: reorder/resize/add/remove, scroll preview/workspace separately, Cancel restores, Save updates A's two linked devices without logout. Verify B is unchanged.
5. Take A offline, edit a layout; reconnect and check delivery or explicit conflict review. Repeat with concurrent changes.
6. Customize module pins; mic remains slot three. Start/stop/deny voice permissions and verify no silent recording.
7. Create an idea on one device; check the same ID on another, edit as author/Admin, switch four views, archive/restore, test offline conflict with exported drafts.
8. Verify financial regression and backups with test data before production use. Keep your existing ledger during rollout.

---

## Part 0 — Understand the files and safe setup order

After extracting the source ZIP, the top folder `wholesale-family-v3.1` contains:

| File/folder | What it does |
|---|---|
| `BEGINNER_MASTER_GUIDE.md` | This complete manual |
| `SETUP_INSTALLATION_GUIDE.html` | Clickable offline guide |
| `STATUS_AND_TESTS.md` | What was verified, what still needs your devices |
| `supabase/migrations/001_core.sql` | Tables, security, financial validation, private bill storage, AI usage cap |
| `supabase/migrations/002_realtime.sql` | Enables live state-change notifications with polling fallback |
| `supabase/migrations/003_correction_review.sql` | Server-enforced Admin review of correction requests |
| `WHATS_NEW_3_0.md` | Current upgrade, profiles, phones, appearance and acceptance checklist |
| `supabase/migrations/004_profiles_devices_preferences.sql` | Secure invitations, linked devices, separate preferences and revocation policies |
| `supabase/functions/device-link/index.ts` | One-use Admin-generated member enrollment |
| `setup-shop.sql` | Links three real Supabase owner accounts to one shop |
| `supabase/functions/claude-agent/index.ts` | Secure Claude gateway agent; returns drafts, never saves transactions |
| `supabase/functions/document-extract/index.ts` | Bill-image extraction; no automatic transaction creation |
| `supabase/functions/drive-backup/index.ts` | Admin backup to privately authorized Google Drive with checksum verification |
| `supabase/functions/system-health/index.ts` | Signed-in backend diagnostics |
| `supabase/functions/_shared/` | Shared CORS/authentication/gateway helpers and tool schemas |
| `supabase/config.toml` | Function settings |
| `SETUP-BACKEND.bat` | Windows helper to upload gateway secrets privately and deploy functions |
| `scripts/setup-backend.ps1` | Actual helper; the temporary secret file is removed afterward |
| `website/` | Prebuilt website files: upload only this folder's contents if hosting a browser version |
| `desktop/` | Standalone Electron desktop app and security settings |
| `android/` | Native Android Studio project |
| `ios/` | Native Xcode iPhone project |
| `src/native-entry.js` | Native voice, biometric, reminders, export/share and printing bridge |
| `.github/workflows/build-apps.yml` | Windows installer, Android APK and unsigned iPhone IPA build jobs |
| `.github/workflows/optional-daily-drive-backup.yml` | Optional scheduled backup in a private repository |
| `.github/workflows/test.yml` | Automated application/backend tests |
| `js/`, `css/`, `fonts/`, `index.html` | Shared wholesale application |
| `AGENT_HANDOFF_MASTER_PROMPT.md` | Handoff for future updates |

**Order:** install Windows → create Supabase → run SQL → create owner accounts → initialize shop → deploy functions → test AI → install phones → optional Drive setup → verify all devices → only then parallel-test real business.

Never share API keys, passwords, service-role keys, refresh tokens or real business backups in chat or a public repository.

---

## Part 1 — Install Windows first

1. Download the Windows installer listed above to your Windows PC.
2. Right-click the downloaded file → **Properties**. Compare its SHA-256 with `CHECKSUMS.txt` supplied separately/in the source package if desired (PowerShell: `Get-FileHash 'path-to-installer.exe' -Algorithm SHA256`).
3. Double-click the installer.
4. If Windows SmartScreen warns because the app is unsigned, verify the filename/checksum and source before deciding whether to proceed. Do not disable Defender or install unrelated helpers. For a trusted file, SmartScreen may offer **More info → Run anyway**. Some managed computers block unsigned apps entirely.
5. Choose **Only for me** if asked → **Next** → choose folder → **Install** → **Finish**.
6. Open **Wholesale Family** from the desktop or Start menu.
7. Select **Owner 3** → enter local setup PIN **1234**.
8. Open **Settings**. Owner 3 is the initial local admin.
9. Do not enter actual purchases yet. First connect the shared backend below.

The desktop app includes its own runtime and local-only file server at `127.0.0.1:17482`. This address is internal to the desktop app; phones do not connect to it. If the port is already used, close the other app/process. Windows x86/ARM-native installers are not included.

### Uninstall/update
Windows Settings → Apps → Installed apps → Wholesale Family → Uninstall. Before updating or uninstalling, finish cloud sync and export a backup. Run a future installer to update; never assume uninstalling preserves unsynced data.

---

## Part 2 — Create the free Supabase backend

### 2.1 Create your project
1. Open `https://supabase.com`.
2. Sign in/create your account → **New project**.
3. Project name: **Wholesale Family**.
4. Generate a strong database password and save it privately.
5. Choose a region near the **shop in India**, such as Mumbai if available, rather than the PC owner's location.
6. Choose the **Free** plan if offered → **Create new project**. Wait until ready.
7. Free plans/limits can change. Do not enable paid add-ons unintentionally. Keep your own backups.

### 2.2 Create all backend tables, permissions and the bill bucket
1. In File Explorer, open the extracted source folder.
2. Open `supabase` → `migrations` → right-click **`001_core.sql`** → Open with **Notepad**.
3. Press **Ctrl+A**, then **Ctrl+C**.
4. In Supabase's left sidebar click **SQL Editor** → **New query**.
5. Paste with **Ctrl+V** → click **Run**.
6. Expected: success/no SQL error.
7. Repeat with **`002_realtime.sql`** in a new SQL query, then repeat with **`003_correction_review.sql`**. Then run **`004_profiles_devices_preferences.sql`**, **`005_device_link_service_permissions.sql`**, **`006_dashboard_design.sql`** and **`007_ideas.sql`**, each in a new query. Run all seven migrations in order.
8. Click **Table Editor**. You should see `shops`, `shop_members`, `shop_state`, `shop_audit`, `ai_daily_usage`.
9. Click **Storage**. The private **bills** bucket should exist. Keep it private; never make it public to fix an upload error.
10. These are shared-state tables: purchases/orders/products/etc. are collections inside `shop_state.data`. You will **not** see a separate SQL table for each module in this version.

`supabase-schema.sql` at the root is a combined fresh-install convenience copy of migrations 001–007. Use either this combined copy for a new project or the seven numbered migrations, not both. Existing projects run only missing numbered migrations. Do not run unrelated SQL from another app.

### 2.3 Create exactly three cloud owner accounts
1. Supabase sidebar → **Authentication** → **Users**.
2. Click **Add user** / **Create new user**.
3. Enter the first owner's email and a strong password. Use the dashboard's auto-confirm option if offered. Create the user.
4. Repeat for owner 2 and owner 3, with **three different emails** and separate passwords.
5. Keep these initial credentials private. Ordinary members use the Admin-generated one-use device connection instead of typing these accounts daily. New profiles can be provisioned through invitations.
6. Under Authentication settings/providers, disable public self-sign-up if not needed. Uninvited accounts are also blocked by the membership policies.

### 2.4 Link the three accounts into the SAME shop
1. Open **`setup-shop.sql`** in Notepad.
2. Replace **only** the three example emails:
   - `owner1@example.com` → actual first owner's account email;
   - `owner2@example.com` → actual second owner's account email;
   - `owner3@example.com` → actual admin account email.
3. Copy the whole edited query into a **new** Supabase SQL Editor query → **Run**.
4. It looks up the real Auth IDs and creates one shop. It intentionally refuses to provision the same accounts twice.
5. Table Editor → `shop_members`: verify three rows share one `shop_id`, with owner IDs `o1`, `o2`, `o3`.
6. Verify `o3` has role **admin**, and `o1`/`o2` have **owner**.
7. Note the `shop_id` UUID privately for the later Drive setup.

Local profile names/PINs are not Supabase passwords. Cloud membership determines the real signed-in owner/admin role.

### 2.5 Copy the public connection settings
1. Supabase → **Project Settings** → **Data API** / **API**: copy the **Project URL**, like `https://your-reference.supabase.co`.
2. **API Keys** → **Legacy API Keys** if necessary: copy the **anon/public** key.
3. Never copy `service_role`, a secret API key, database password or Claude key into the app's public connection fields.
4. Record the **project reference** from project settings; it is the subdomain portion of the Project URL, not the whole URL.

---

## Part 3 — Initialize the shared shop once

1. In the Windows app, select Owner 3 → PIN `1234`. Use **More → Admin → Advanced setup** for technical cloud setup; ordinary **Settings** contains only personal/device controls.
2. Open **More → Admin** to edit the shared business name, GST, villages/announcement and owner names. Change the Admin local PIN (initially 1234). Members no longer enter a local PIN. Do not change the cloud role by editing only a local profile label.
3. Remove/reset any test data **before** initializing the cloud. Local admin can use Reset Demo Data while signed out of cloud.
4. Add your real product names/vendors/customers, or begin with the demo masters strictly for testing. Transaction rates are entered per purchase/order.
5. Admin → **Advanced setup → Shared Cloud** → paste Project URL and public anon key → **Save project**.
6. Enter the **third owner's cloud email/password** → **Sign in & load shared shop**.
7. The initial banner says the cloud is empty.
8. Click **Admin: initialize EMPTY shop from device** → confirm.
9. Wait until the banner says **synced**.
10. Do not initialize from another phone or create another shop. All devices must load this same initialized shop.

The local shop data is cached on each device. Installed clients remember authorized sessions only in OS-protected secure storage, when available. Browser sessions remain memory-only. Returning connected members open their linked profile; Admin remains PIN-locked. If a change says pending, offline or conflict, it is not yet shared. Local PIN/device biometrics do not replace cloud identity or encrypt the whole accounting cache.

---

## Part 4 — Deploy all server functions and your existing `sk-cs4` key

You can keep your existing gateway key. Do not replace it with an official key just because the prefix differs.

### 4.1 Install Node for setup/build tools (not required to run Windows app)
1. Open `https://nodejs.org/en/download`.
2. Install a supported **LTS version 22.12 or newer** for Windows using the `.msi` installer.
3. Open it → accept license → keep defaults → **Install** → **Finish**.
4. Close/reopen any PowerShell window so PATH updates apply.

### 4.2 Use the supplied backend helper
1. In the extracted source folder, double-click **`SETUP-BACKEND.bat`**.
2. It runs the supplied readable PowerShell script for this setup. Review the script first if desired.
3. Paste the **project reference** when asked (not the full URL).
4. The Supabase CLI opens a browser for login. Authorize the CLI and complete its verification if prompted.
5. If asked for the database password while linking, enter the password you generated privately.
6. Enter your gateway's **exact HTTPS base URL without `/v1`**, from the old working app.
7. Enter its exact working model ID.
8. Enter request format **anthropic** or **openai**, matching the gateway.
9. Enter the browser website origin if you host the website; otherwise leave blank. Installed Windows/Android/iPhone origins are already handled.
10. Paste the existing `sk-cs4` key at the **hidden key prompt**. It will not be displayed. The helper uses a temporary local secret file and removes it afterward.
11. Wait for five deployed functions: `claude-agent`, `document-extract`, `system-health`, `drive-backup`, `device-link`.
12. Expected final message: deployment finished. Supabase → **Edge Functions** should list all five.

The helper does not create your Auth users or SQL membership and does not silently turn off RLS. Complete Parts 2–3 first.

### 4.3 Manual alternative if the helper fails
In File Explorer click the source folder's address bar → type **powershell** → Enter. Run one line at a time:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_REAL_PROJECT_REFERENCE
npx supabase functions deploy claude-agent --no-verify-jwt
npx supabase functions deploy document-extract --no-verify-jwt
npx supabase functions deploy system-health --no-verify-jwt
npx supabase functions deploy drive-backup --no-verify-jwt
npx supabase functions deploy device-link --no-verify-jwt
```

Then Supabase Dashboard → **Edge Functions → Secrets** → add:

| Secret | Value |
|---|---|
| `CLAUDE_KEY` | Your existing private gateway API key |
| `CLAUDE_BASE_URL` | Exact trusted HTTPS gateway origin, without `/v1` or trailing slash |
| `CLAUDE_MODEL` | Exact working model ID |
| `CLAUDE_FORMAT` | `anthropic` or `openai` |
| `APP_ORIGIN` | Optional browser site's exact origin, no path/trailing slash |

`APP_ORIGINS` can instead hold multiple comma-separated browser origins. No origin entry is an authentication bypass: each function checks Supabase account/membership. The platform legacy JWT check is disabled in config because the functions do their own Auth validation. Do not remove that validation from the code.

### 4.4 Verify backend and actual gateway
1. In the app, sign into cloud as Admin → **More → Admin → Advanced setup**.
2. Click **Check backend health**. Verify your owner ID/admin role and gateway configuration flags.
3. Click **Test secure AI request**. This makes a real inference request and may consume gateway credit.
4. If it succeeds, open AI Assistant and type an existing vendor/product purchase command.
5. Check every draft field. Use **Edit details** if needed, then **Confirm → Save** only after review.
6. Verify Purchases, Inventory, payment ledger and sync banner.
7. If the gateway fails, verify base URL, active balance, model ID and request format. A key prefix alone cannot establish any of these.

---

## Part 5 — Install the Android native app

1. On your Android phone, download **`Wholesale-Family-3.1.0-Android-TEST.apk`**.
2. Open the downloaded APK from Files/Downloads.
3. If Android blocks installation from that source, open the offered **Settings → Allow from this source**, only for the trusted Files/browser you used.
4. Tap **Install** → **Open**. Do not globally disable Play Protect.
5. On Windows Admin → Profiles → select the member → **Connect a device**. Send its private one-use code/file to this phone.
6. On the phone profile screen choose **Connect a device**, paste/import that invitation and connect online. Ordinary members do not enter cloud email/password.
7. Verify that the correct owner/profile and existing shared data load. **Do not initialize a second shop.**
8. Microphone: tap mic, grant speech/microphone permission and test Telugu. Native recognizer availability/quality depends on the phone's speech services and network.
9. Speaking: play the briefing. Install Telugu TTS voice data in Android's text-to-speech settings if needed. If unavailable, read the text/use typing.
10. Settings → **Enable/sync device reminders** → allow notifications. This schedules up to 50 future reminders on that device. Re-sync after another owner changes tasks. Recurring tasks create the next occurrence when marked Done; this is not an endless OS alarm loop.
11. Optional: Settings → **Enable/disable biometric app lock**. Set up a device PIN/fingerprint/face first. This lock protects app re-entry on that device; it is not a substitute for Supabase Auth or full disk encryption.
12. Export a report: Android share sheet → choose Files/Drive. Print/PDF uses Android's system print dialog; select **Save as PDF** if available.

This is a **debug-signed testing APK**, not a Play Store release. Independently rebuilt debug APKs may have a different signing key and cannot update over each other. Back up/sync before uninstalling a test build. For stable production updates, generate and privately preserve a release keystore and use a release-signing process; that signing/release certification is not completed here.

Android app web assets are bundled locally; the installed app is not just a shortcut to a hosted URL. Android 7/API 24 is the generated minimum, but test your actual device and OS permissions.

---

## Part 6 — Build the iPhone IPA from Windows with GitHub Actions

The iPhone project is a Capacitor native Xcode project using the same app plus native plugins. It is **not** the old Expo driving app, so do not copy its Expo package.json/app.json/eas.json over this project.

### 6.1 Upload the supplied source using GitHub Desktop
1. Install GitHub Desktop from `https://desktop.github.com` and sign in.
2. File Explorer → extract **`Wholesale-Family-v3.1-Source-and-Setup.zip`** → open `wholesale-family-v3.1`.
3. GitHub Desktop → **File → Add local repository** → choose that folder.
4. If it says this folder is not a Git repository, choose the offered **create a repository here**. Ensure the final repository root directly contains `package.json`, `.github`, `android`, `ios`, `supabase`, and `scripts`—not an extra nested source folder.
5. Name it `wholesale-family` → **Create repository**.
6. Review the Changes list. There must be **no secrets.env, API keys, database passwords, real business backups, node_modules or installers**. The supplied `.gitignore` excludes common generated/secret files; still inspect before committing.
7. Summary: **Initial wholesale app** → **Commit to main**.
8. Click **Publish repository**, keep **Keep this code private** checked, then Publish.

### 6.2 Run the iPhone build
1. Open your new repository on github.com.
2. Click **Actions** at the top. Enable workflows if GitHub asks.
3. In the left list click **Build Windows Android and iPhone apps**.
4. Click **Run workflow** → branch **main** → platform **iphone** → **Run workflow**.
5. Open the new run. Wait for a green check. macOS build queues/dependency downloads can take time and use account Actions minutes.
6. Scroll to **Artifacts** → click **iPhone-Unsigned-IPA-Requires-Signing**.
7. Download/extract its ZIP. Inside is **`Wholesale-Family-3.1.0-UNSIGNED.ipa`** and a build log.
8. If the job is red, open the failed step/log. Do not assume an IPA exists or install a random replacement. The workflow has not been executed in your GitHub account here; macOS/Xcode dependency compatibility still needs that first build.

No API key or Supabase password is needed to compile the apps. You enter public project settings and sign in inside the installed app. An unsigned IPA cannot simply be tapped to install.

---

## Part 7 — Sign and install the iPhone app with free personal signing

You selected the free native-sideload approach. Free personal signing generally expires after about **7 days** and must be renewed. It is not permanent App Store/TestFlight distribution, and Apple may apply device/app/account limits.

1. Use a personal Windows PC and open the official **`https://sideloadly.io`** website.
2. Download/install its Windows version. Follow its official prompts for Apple device drivers/iTunes dependencies. Do not install lookalike signing utilities.
3. Connect the iPhone to Windows by USB. Unlock the phone → **Trust This Computer** when asked.
4. Open Sideloadly; select the detected iPhone.
5. Drag **`Wholesale-Family-3.1.0-UNSIGNED.ipa`** into its IPA area.
6. Enter your own Apple ID **only in the trusted signing tool**. Never send Apple credentials to this chat or put them into GitHub/Supabase secrets.
7. Click **Start**. Complete Apple sign-in/2FA prompts privately. The tool signs and installs the build if Apple accepts the account/device and entitlements.
8. On iPhone → Settings → **General → VPN & Device Management** → your personal developer profile → Trust if requested.
9. On supported iOS versions, Settings → **Privacy & Security → Developer Mode** → enable/restart/confirm if iOS requests it for developer-installed apps.
10. Open **Wholesale Family**.
11. Use the Admin-generated **Connect a device** code/file on the iPhone profile screen. Confirm the linked member and existing shop data; do not initialize again.
12. Test microphone/speech permission, Telugu voice availability, Face ID/device-lock option, local reminders, document upload and Files/print sharing.
13. Before the signing period expires, refresh/re-sign with the signing tool. If the app becomes unavailable, renew signing; cloud data remains in Supabase. Avoid deleting the app while drafts are unsynced.

**Do not buy an Apple Developer membership just to try this route.** If free signing fails on your account/device, use the browser/PWA fallback for testing while resolving signing. A macOS build plus unsigned IPA is not a guarantee that Apple will accept every personal-signing environment.

Native Telugu speech is implemented through device plugins, but available languages/services vary. On iPhone, keyboard dictation or typing is the fallback if the native speech service does not support Telugu on your phone.

---

## Part 8 — Optional browser app / permanent HTTPS URL

Installed apps do not require this for their local UI, but it is useful for browser access and an iPhone fallback.

1. Extract the source ZIP and find **`website/`**.
2. Use your static host's upload/deploy flow (for example a free static site service).
3. Publish **only the contents of `website/`**. There is no frontend build step for that prebuilt folder.
4. Open its HTTPS URL and verify the profile screen.
5. Supabase → Edge Functions → Secrets → set `APP_ORIGIN` to the exact website origin, such as `https://your-shop.example`, without path/trailing slash.
6. On a desktop browser use Admin → Advanced setup for initial cloud sign-in. Ordinary members use Admin-generated Connect a device invitations. Browser refresh tokens are not persisted; installed native apps are recommended for remembered connections.
7. Android Chrome/iPhone Safari → Add to Home Screen if desired. This fallback is a PWA, separate from the native APK/IPA.
8. After code updates, rebuild `website/` from `web-bundle/` or use the supplied release script. Do not upload secrets or a real backup.

For local browser development: install Node 22+, run `npm ci`, `npm run build:web`; serve `web-bundle/` with a local HTTP server. Microphone/service-worker features on phones need a secure origin, not an arbitrary LAN HTTP URL.

---

## Part 9 — Configure Google Drive backup (optional, all free API tools)

This copies database JSON plus bill files to a private Drive folder. It verifies uploaded content using SHA-256 download checks and never deletes the source. Five bills are processed per backend request; the app continues batches. Stop business edits during a complete backup, because a revision change intentionally aborts instead of claiming a mixed snapshot is consistent.

### 9.1 Create your private Google OAuth app
1. Open `https://console.cloud.google.com` with the Google account that should own the backups.
2. Top project selector → **New Project** → name **Wholesale Backup** → Create/select it.
3. **APIs & Services → Library** → search **Google Drive API** → **Enable**. Do not enable billing just for these basic Drive API calls.
4. Open **Google Auth Platform** / OAuth consent screen. Fill your own app name and support/contact email.
5. Audience: External for a personal Google account, or Internal if your Workspace permits it. Add your own Google account as a test user if in testing mode.
6. **Clients / Credentials → Create OAuth client ID** → **Web application**.
7. Add authorized redirect URI exactly: `https://developers.google.com/oauthplayground`.
8. Create the client. Save **Client ID** and **Client Secret** privately.

### 9.2 Obtain a refresh token and create an app-authorized backup folder
1. Open `https://developers.google.com/oauthplayground`.
2. Gear icon → check **Use your own OAuth credentials** → enter your client ID and secret privately.
3. In Step 1 enter scope **`https://www.googleapis.com/auth/drive.file`** → **Authorize APIs** → choose your Google account and approve only your own configured app.
4. Step 2 → **Exchange authorization code for tokens**. Save the **Refresh token** privately. Do not copy tokens into screenshots/chat.
5. Create the folder through this same OAuth app so the restricted `drive.file` scope can access it. In Playground **Step 3 → Configure request to API** set:
   - HTTP method: **POST**
   - Request URI: **`https://www.googleapis.com/drive/v3/files`**
   - Content-Type: **application/json**
   - Request body:
   ```json
   {"name":"Wholesale Family Backups","mimeType":"application/vnd.google-apps.folder"}
   ```
6. Click **Send the request**. In the response copy the created folder's **id**. This is `DRIVE_FOLDER_ID`.
7. Do not substitute an arbitrary manually created folder unless it was authorized to this app; `drive.file` does not grant access to all of Drive.
8. In Google's OAuth app settings, testing-mode refresh tokens for external apps can expire after about seven days. Move your own app to the appropriate production status if permitted/required for durable authorization, follow Google's consent/verification requirements, and re-authorize if revoked/expired. This package cannot bypass Google policy or token limits.

### 9.3 Add Drive secrets to Supabase
Supabase → **Edge Functions → Secrets** → add these, keeping values private:

| Secret | Where it comes from |
|---|---|
| `DRIVE_CLIENT_ID` | Your Google OAuth client |
| `DRIVE_CLIENT_SECRET` | Your Google OAuth client |
| `DRIVE_REFRESH_TOKEN` | OAuth Playground Step 2 |
| `DRIVE_FOLDER_ID` | App-created folder response ID |
| `DRIVE_SHOP_ID` | Supabase Table Editor → shop_members → common shop UUID |

The shop-ID restriction prevents another shop from using that Drive account. Never make backup folders public.

### 9.4 Test the real Drive integration
1. App → sign into cloud as admin → More → Admin → Advanced setup → **Check backend health**. `driveConfigured` should be true (presence check only).
2. Ensure the banner says synced and stop edits on other devices.
3. Click **Back up to Google Drive** → confirm.
4. Watch the verified bill counter. If interrupted, run again against an unchanged revision; existing matching files are re-used after verification.
5. Open Google Drive → **Wholesale Family Backups**. Expect a revision-named shop JSON, bill files and a completion manifest.
6. Download a JSON and a bill; open them and verify actual content. A manifest is written only after all referenced bill batches finish for the same revision.
7. Keep independent computer backups too. A Drive copy in the same compromised account is not your only disaster-recovery plan.

### 9.5 Optional daily scheduled backup (private repository only)
1. Use the private GitHub repository from Part 6. Never enable this in a public repo.
2. Repository → **Settings → Secrets and variables → Actions → Secrets → New repository secret**.
3. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BACKUP_ADMIN_EMAIL`, `BACKUP_ADMIN_PASSWORD` using the actual cloud admin credentials. This grants backup runner access as admin; use only if you accept that trust and protect the repository with 2FA. Rotating the password requires updating the secret.
4. **Variables** tab → New repository variable → name **`ENABLE_DAILY_BACKUP`**, value **`true`**.
5. Actions → **Optional daily Google Drive backup** → **Run workflow** to test it now.
6. Verify the run is green and actual files appear in Drive. Scheduled runs are around 18:00 UTC / 23:30 India, can be delayed and consume free Actions minutes. They are not a guaranteed managed backup service.
7. Watch failure emails/logs and Drive quota. Test backup recovery monthly. To disable, set the variable to false or disable the workflow.

---

## Part 10 — Full computer backup and restore

### Download a portable backup
1. Sign into cloud as admin; wait for synced, then stop changes on all devices.
2. Admin → Advanced setup → **Download verified ZIP to computer/Files**.
3. Wait while original bill files are downloaded and checksummed.
4. On Windows choose a private folder. On phones use the share sheet → **Save to Files/Drive**.
5. The ZIP includes `database.json`, original bill bytes under `bills/`, and `manifest.json` with SHA-256 hashes.
6. This in-memory ZIP path has a **60 MB bill-byte batch limit** for device stability. Use the Drive batch backup for larger histories, plus separate database/attachment backups.
7. Copy the ZIP to both a computer and a private independent location. Do not email it to unrelated people; business data and local PIN fields are included.

### Restore safely
1. First download a current backup. Rehearse in an isolated browser profile/local test shop, not over live accounts.
2. Sign in as admin on the destination if restoring cloud files.
3. Admin → Advanced setup → **Restore full ZIP** → choose the ZIP.
4. Database and bill checksums are verified before approval. Confirm replacement only after checking which shop you are in.
5. Cloud restore uploads bills under the current shop's private Storage path and restores their references before queuing the data save. A failed upload may leave an orphaned private file, but must not claim a complete restore.
6. Wait for sync; open representative old bills and reconcile counts, stock and balances.
7. JSON-only restore is also available but does not itself copy external Storage bytes. A Drive revision JSON has a `data` envelope that the JSON restore accepts.

A full app-data ZIP is **not** a complete Supabase infrastructure backup: Auth users, passwords, membership setup, server audit and secrets require separate recovery procedures. Preserve the schema/source and secure account recovery information. Do not delete original financial records just to fit a free plan.

---

## Part 11 — Old records, actual opening stock and daily business

### Import old purchases
1. App → admin → More → Admin → Advanced setup → **Download Template**.
2. Open the CSV in Excel. Keep these headers unchanged:
   ```csv
   date,vendor,product,boxes,weight_per_box,rate_per_kg,total_amount,paid_amount,notes
   2025-01-01,Ramulu,Bellam (Jaggery),50,25,54,67500,20000,"Old khata, verified"
   ```
3. Dates are `YYYY-MM-DD`; totals must match boxes × kg × rate. Keep product/vendor spellings consistent.
4. Save as **CSV UTF-8**. Upload in Settings; review the validated row count and confirmation.
5. Imported purchases/payments retain the original dates. They do **not** add stock: old goods may have already been sold.
6. Inventory → Manual adjustment → enter physically counted opening kg with a clear reason/date.
7. Reconcile each vendor balance. Exact-file duplicate detection does not catch every edited/reordered duplicate.
8. This historical financial importer is purchase-CSV only, not arbitrary old sales/accounts/GST spreadsheets. The new Upload / Import hub separately supports reviewed customer/vendor/product master CSVs. Do not force incompatible records into it; reconcile and request a proper mapping first.

### Purchases and orders
- Purchase: exact vendor/product, actual box count, kg/box, transaction rate, date, amount paid and payment method → check totals → confirm.
- Initial payments are automatically included in the payment ledger. Do not record them twice.
- Later payments/advances: open the correct vendor/customer → Record Payment.
- Orders use **actual kg** in this version. Convert measured bags/boxes first. Stock reserves immediately and is deducted on delivery. Insufficient stock blocks the order.
- Delivered/cancelled orders are terminal. Repeated delivery cannot deduct twice.
- Cancellation retains an already collected advance as customer credit; it does not secretly return cash.
- Accounts → **Return / credit** records actual returned kg and agreed credit. Accounts → **Cash refund** separately records money actually refunded/received. Verify tax credit-note obligations with your accountant.
- Negative party balance means advance/credit, not automatically an error.
- Net cash movement is not accounting profit/COGS.

### GST
1. Admin → Shared shop settings → GST toggle ON/OFF.
2. When ON, purchase/order forms ask tax percentage and Interstate/IGST versus local CGST+SGST.
3. Rates in these forms are tax-exclusive. The saved transaction snapshots taxable amount, tax split and total.
4. Reports export those columns. Do not rely on guessed product tax classifications.
5. This is GST calculation support, **not GST filing, e-invoicing, accountant-certified tax invoices or a compliance guarantee**. Get business GSTIN/HSN/place-of-supply/invoice numbering/credit-note requirements reviewed before statutory use. Keep OFF if not using it during initial tests.

### Bills and AI extraction
1. Sign into cloud → Documents → Upload Bill → choose a clear JPG/PNG photo (PDF storage is supported).
2. Upload never creates a transaction.
3. Click **Extract / OCR**. The deployed function reads only that shop's private file and sends it to the configured vision-capable gateway model.
4. A gateway that accepts text may still reject images. Verify vision support using an actual bill. PDF OCR currently asks you to upload each page as a photo.
5. Review every extracted field against the original. Unknown/missing values must be entered; exact existing vendor/product names are required.
6. **Review editable purchase draft** → Edit details → Confirm only when correct. Multi-product extraction lists the items, but must be entered/reviewed one product at a time; there is no multi-line invoice editor yet.

### Reminders, themes and reports
- Tasks support one-time/daily/weekly/monthly recurrence. Marking Done creates one next dated task; postpone moves the current one.
- Native reminders schedule the next 50 future tasks on that device after permission. Open/sync the app after other owners change them. Browser/Windows in-app task lists are not guaranteed closed-app OS alarms.
- Telugu/English/mixed main labels and four light/dark theme families are available. Some raw diagnostics, legacy export headers and user-entered content remain untranslated. Only Admin changes appearance; members change their own language/dashboard.
- Vendor/customer/owner → Download gives a real `.xlsx`; View → Print/PDF opens the system print flow. Report date range applies where shown.
- Share WhatsApp summaries manually; choose the recipient and review text yourself. No background auto-send.

---

## Part 12 — Additional financial acceptance checks (use the v3 device checklist above first)

Keep your current ledger during the test. Use test data first, then clear/reinitialize only deliberately before real operation.

1. **Windows owner 1:** save purchase 50 boxes × 25 kg × ₹54 = 1250 kg, ₹67,500; initial paid ₹20,000.
2. **Android owner 2 and iPhone owner 3:** verify same purchase, vendor balance ₹47,500 and stock 1250 after sync.
3. **Android:** order 200 kg at ₹62; advance ₹1000. Verify total 1250, reserved 200, available 1050; customer pending ₹11,400.
4. **iPhone:** mark delivered. Repeat Delivered: total 1050, reserve 0; no second deduction.
5. Create and cancel another undelivered order; verify stock released and any advance remains credit.
6. Accounts: record a small goods return/credit and separate refund; reconcile both stock and party balance.
7. Two owners edit simultaneously. A stale revision must be rejected/preserved as a conflict draft, not overwrite another owner's change.
8. Offline: view cached data, make a draft, reconnect; verify exact sync. Restart the installed app offline while pending and rehearse draft recovery.
9. Conflict recovery: member Settings → **Save unsent changes as a file** → **Reload shared data after saving a copy** (desktop Admin Advanced setup also retains the technical draft controls) → re-enter only the missing transaction. Do not overwrite the whole current shop with a stale snapshot.
10. Verify action-owner attribution and `shop_audit` signed-in membership attribution.
11. Try an uninvited cloud account: no business data or bill file access. Ordinary owner cannot change cloud membership/business/owner settings. Never disable RLS to make a test pass.
12. Test microphone, transcript, Telugu TTS, typing fallback, biometric re-entry, camera/file upload and notification permission on **each actual phone**.
13. Test Claude real inference and an actual bill image. Draft cancellation must create no transaction; edits must recalculate.
14. Export `.xlsx`/PDF on each platform; open them and check Telugu/currency/party scope.
15. Enable GST only in a test dataset; verify 18% of ₹1000 = ₹180, local split ₹90+₹90 or IGST ₹180. Review with accountant.
16. Download ZIP and run Drive backup. Open actual files and rehearse restore in isolation.
17. Import a small historical CSV and set opening stock independently; reconcile.
18. Reconcile a full working day against current books. Only proceed after discrepancies are fixed and all owners accept the workflow.

### Important release limits

The backend still stores one shop state document per revision and uses optimistic revision checks. Realtime notifies devices immediately; 5-second polling is fallback. It is **not normalized per-transaction incremental sync**. Growing histories increase whole-state transfer and browser-cache usage. An 8 MB server snapshot guard remains, and browser localStorage can fill earlier. Plan an IndexedDB/incremental normalized backend migration before long-term/high-volume production use. No unsafe automatic financial deletion is enabled.

Twenty 300 KB photos/day is roughly 180 MB/month. Compression varies, cloud quotas vary, Drive storage is not unlimited and Actions free minutes are not unlimited. No one can promise this workload is free forever without monitoring actual usage and changing the storage/sync design as needed.

Remaining original-spec gaps include multi-line invoice editing, generalized non-kg conversion, full statutory GST invoicing/filing, translation of every diagnostic/export field, guaranteed closed-app cross-device push alarms, secure persistent session/keychain design, normalized incremental sync, arbitrary old-data mapping and independently audited production security. Installation packaging does not make these gaps disappear.

---

## Part 13 — Rebuild/update later

### Windows installer and Android APK from Actions
Repository → Actions → **Build Windows Android and iPhone apps** → Run workflow → choose **windows**, **android** or **all**. Download the matching artifacts after green jobs. Windows is unsigned unless you later add code-signing; Android is a test APK unless you add a private release key. Never overwrite an installed different-signed Android build without backup/sync.

### After a source change
1. Back up real data first.
2. Make the code change in the extracted repository.
3. GitHub Desktop → review Changes (no secrets) → Commit → Push origin.
4. Run Tests workflow. Fix failures before installing.
5. Run the platform build workflow → download installers → update devices one at a time.
6. For an iPhone update, build a fresh unsigned IPA then re-sign/install using your same personal signing setup.
7. Deploy changed functions privately with the helper/manual commands; run new SQL migrations in order only after reviewing them.
8. Re-run the cross-device smoke checks.

### Troubleshooting

| Issue | Check |
|---|---|
| Different data on devices | Same project URL, same shop membership, actual cloud login, not local-only, banner synced |
| Cloud empty | Third-owner admin must initialize once |
| Membership missing | Auth accounts created/confirmed; exact emails provisioned using setup-shop.sql |
| AI/health CORS failure | Four functions deployed, native defaults unchanged, exact browser APP_ORIGIN if applicable |
| Gateway fails | Correct trusted host, model, format, balance and vision support where needed |
| Google backup fails | OAuth app/folder authorization, live refresh token, DRIVE_SHOP_ID, Drive quota, unchanged revision |
| Windows warns | Unsigned installer; verify checksum/source, do not disable security globally |
| Android update incompatible | Different debug signing keys; sync/backup before uninstall or set up stable release signing |
| iPhone app unavailable | Free signature expired; refresh/re-sign; do not delete unsynced drafts |
| iPhone build red | Inspect macOS/Xcode/Swift package log; no IPA is claimed until build job succeeds |
| Telugu voice missing | Native/browser/device language availability; install voice data or use typing |
| Export/print blocked | Native Files/share/print permissions; on browser allow the requested popup |
| Quota/full cache | Stop entering data, export drafts, check actual usage; do not clear browser/app data before backup |
| Returned credit differs | Goods return/credit and actual cash refund are separate records; reconcile both |

**If you need help next:** share only the exact error message, the failing step number and nonsecret gateway base/model. Redact passwords, keys, bearer tokens, personal identifiers and real customer documents.
