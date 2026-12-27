# Current3.3 companion guide

First read REPAIR_AND_INSTALL_3_3.md. App3.2 with an undeployed008/009 backend needs UPDATE_EXISTING_3_1.sql (008–010), not the010-only bundle. Never choose migration by app version alone. Every AI/provider message requires human approval.

# Wholesale Family 3.3 — Android, iPhone and shared-shop connection

## Start here

Read `REPAIR_AND_INSTALL_3_3.md` FIRST. Use `Wholesale-Family-3.3-Complete-Source-and-Setup.zip`, extract all files and keep backups. The source includes the retained Windows desktop BAT and native Android/iPhone projects. No hosted service, real phone permission, provider sending, signed iPhone or physical-device runtime is verified here.

Android signing warning: the prior3.1 debug signing keystore is not present in the restored workspace. A newly generated key would not safely upgrade that installed app. The3.3 Android compilation output, if supplied, is clearly marked UNSIGNED and cannot be installed until signed. Do not uninstall your existing app to bypass signature mismatch. Keep its data and finish sync/backups. Obtain the ORIGINAL signing key from whoever retained it; the certificate alone cannot recover a private key. Otherwise a planned migration/reconnection needs explicit review, not a silent destructive reinstall.

## What connects to what
Windows app <-> your existing Supabase shop <-> Android/iPhone app.

Each device independently uses the internet. Windows does not need to remain open for phone-to-cloud sync. The devices do not need the same Wi-Fi; Wi-Fi/mobile data are both suitable when Supabase is reachable. No router port forwarding, PC IP address or local web server is required for normal cloud operation. Same-network/USB requirements of an iPhone SIGNING tool are separate from accounting-app connectivity.

First connection must be online. Offline edits need reconnection and conflict review. A closed/offline phone cannot instantly show a new dashboard or transaction. Keep independent financial and Ideas/infrastructure backups.

# A. Prepare the existing cloud shop on Windows

### A1. Protect current data
1. Finish pending sync in your current app, if already connected.
2. As Admin, use existing backup controls to download the financial JSON and verified full ZIP. Preserve both independently; Ideas/preferences/Auth/attachments also require their documented separate backup.
3. Do not uninstall any app, clear browser/app data, recreate members or initialize an existing shop again.

### A2. Confirm Admin cloud access
1. Open Wholesale Family on Windows.
2. Select your existing Admin profile; enter your local PIN. The local PIN is not your Supabase Auth password.
3. Open More -> Admin -> Advanced setup.
4. Confirm the existing Supabase Project URL and public anon/publishable configuration supported by this app. Never enter a service-role or secret key into any client.
5. If required, sign in with the existing Admin cloud Auth account. Keep passwords private.
6. Run Check backend health. Check that it identifies the intended shop and authorized Admin.

IF YOU HAVE NEVER CONFIGURED SUPABASE: stop before generating invitations. The native apps cannot create a working shared backend merely by installing. Use the full BEGINNER_MASTER_GUIDE.md (or offline SETUP_INSTALLATION_GUIDE.html) in the source. A genuinely new empty project needs migrations001-010, documented initial Auth/shop provisioning and seven Edge Functions. Existing shops instead follow REPAIR_AND_INSTALL_3_3.md. If you already have local records, back them up before choosing the authoritative initialization device. Do not treat an existing shop as a new one. Ask for help if unsure which backend state you have.

### A3. Existing shop update

Apply the correct incremental SQL and deploy all seven functions exactly as described in `REPAIR_AND_INSTALL_3_3.md` sections3–4. A3.2 backend already containing001–009 uses `UPDATE_EXISTING_3_2.sql` (010 only). A3.1 backend uses `UPDATE_EXISTING_3_1.sql` (008–010); a3.0 backend uses `UPDATE_EXISTING_3_0.sql` (005–010). Do NOT provision again. Use the same project reference, memberships and secrets. Confirm read_shared_shop, read_member_links, create_member_links and create_invitations in Admin diagnostics before generating invitations. Never disable RLS to repair403/42501.

# B. Build/sign/install Android safely

Package `com.wholesalefamily.ecosystem`, version3.3.0/code7; SDK36 build/JDK21, minimum API24. Physical OS/plugin behavior remains to be tested.

## B1. If upgrading the previous supplied APK

1. Keep the installed3.2 (or older3.1) app and its data. Back up financial JSON/full ZIP, verify cloud sync, export pending drafts.
2. Find the retained ORIGINAL keystore/private key. Expected previous debug certificate SHA256: `7b4b5db17296b0bdd3ed9e2c9a18056a8c9c4116a4b2b32cd4c5a625006654cd`.
3. Do not assume a CI/debug build uses that same certificate. Compare before installing. The private key is not recoverable from an APK or public certificate.
4. If the key is unavailable, STOP the in-place Android update. Continue using the backed-up existing installation until a deliberate migration plan is agreed. Do not delete unsynced data, change package identity or disable signature checks as a shortcut.

## B2. Compile using source on Windows

1. Install Node22.12+, a JDK21 and Android Studio with Android SDK Platform36 and Build-tools36.0.0. Point JAVA_HOME to JDK21 and ANDROID_HOME to the SDK. Accept the SDK licenses privately.
2. Extract source. Open `cmd` in its root folder.
3. Run:

```bat
npm ci
npm run native:sync
python scripts/configure-native.py
cd android
gradlew.bat --no-daemon --max-workers=2 assembleRelease
```

The Python icon/configuration step requires Pillow (`python -m pip install Pillow`). It keeps version/permissions/icons aligned. Output is `android\app\build\outputs\apk\release\app-release-unsigned.apk`. It is NOT installable yet. Unsigned compilation does not validate contacts, microphone, voice or other real-phone permissions.

4. With the original keystore held privately, use Android Studio signing or Build-tools `zipalign` and `apksigner`. Example commands below require your real paths/alias; let apksigner prompt for passwords, do not put passwords in command arguments/source:

```bat
zipalign -f -p 4 app-release-unsigned.apk Wholesale-Family-3.3-aligned.apk
apksigner sign --ks C:\PRIVATE\original-keystore.jks --ks-key-alias YOUR_EXISTING_ALIAS --out Wholesale-Family-3.3-signed.apk Wholesale-Family-3.3-aligned.apk
apksigner verify --verbose --print-certs Wholesale-Family-3.3-signed.apk
```

Compare certificate to the installed APK signer BEFORE updating. For a first-ever installation a deliberately new stable key is possible, but that is NOT a compatible update to the previous APK. Protect any new key externally for future updates.

Optional hosted Android compilation: publish ONLY source to a private repository as in C1, then Actions -> Build Windows Android and iPhone apps -> platform android. The artifact is `Android-Unsigned-APK-Requires-Original-Key`. It intentionally does NOT generate a new random debug signer and pretend it is a compatible update. Download/extract, then sign with your original key before installing.

## B3. Install only a correctly signed APK

1. Download/USB-transfer the signed APK to Android Files -> Downloads.
2. Tap it. If needed, allow Install unknown apps only for that trusted Files/browser source temporarily.
3. Tap Update/Install, not uninstall. On signature conflict STOP; preserve existing app/data and record the error. Do not turn off Play Protect globally.
4. Open the app, compare known records/member identity. Revoke the temporary unknown-app permission if desired.
5. A genuinely new device uses sectionD pairing. A successful update should retain its existing authorized identity; do not generate a new shop.

# C. Install native iPhone app from a Windows PC

An APK, EXE or BAT cannot be installed as an iPhone app. You need a native device IPA, then Apple signing. The supplied workflow has NOT yet been run successfully for this project; the first Xcode build may need fixes. Do not assume an IPA exists before a successful build.

## C1. Create a private source repository
1. Use the latest corrected SOURCE folder, not node_modules, an installer-only folder or the APK.
2. Install GitHub Desktop from https://desktop.github.com/ and sign in privately.
3. File -> Add local repository -> choose the source folder. If not a repository, use the offered Create a repository here action; ensure the repository root directly contains package.json, .github, ios, android and supabase, rather than a second nested project folder.
4. Inspect the changes before committing. Include the hidden .github/workflows folder. Exclude node_modules, generated installers/builds, real financial backups, private bill/photos, API keys, passwords, .env/secrets.env, invitation files and signing keys. Existing .gitignore helps but does not replace review.
5. Commit the source. Publish repository and keep it PRIVATE.

## C2. Build unsigned device IPA
1. On your repository website, open Actions.
2. Select Build Windows Android and iPhone apps.
3. Run workflow -> choose the branch containing the corrected source -> platform iphone -> Run workflow.
4. Wait for completion. This uses a hosted macOS/Xcode runner even though your computer is Windows. Check your account's current Actions quota/billing before running; private macOS minutes are limited and are not guaranteed unlimited/free.
5. If it fails, open the first failed step and save its error/log. Send that error for diagnosis; there is no ready IPA from a failed job.
6. If it succeeds, open the run's Artifacts and download iPhone-Unsigned-IPA-Requires-Signing.
7. Extract the downloaded artifact. Expected file: `Wholesale-Family-3.3.0-UNSIGNED.ipa`, with ios-build.log.

This workflow builds for a physical iPhone, not an iOS simulator. No Apple credentials or shop secret is needed for the unsigned compilation step. Do not put Apple passwords into repository files or Actions secrets for this unsigned workflow.

## C3. Sign and install on your iPhone
Free personal signing is temporary: Apple documents7-day provisioning and device/app limits. Sideloadly is a third-party signing tool, not Apple. Only proceed if you trust it; keep credentials private. Official references are below.

1. Open https://sideloadly.io/ on Windows. Read its current Windows setup requirements. Its site currently requires web-distributed iTunes/iCloud components rather than Store versions. If you already depend on Apple software, review the compatibility instructions and preserve your existing device backups before changing installations.
2. Install the official Windows tool and required Apple drivers/components per its current instructions. Do not use lookalike download sites.
3. Connect your iPhone by USB, unlock it and accept Trust This Computer if prompted.
4. Open Sideloadly and select the correct connected iPhone.
5. Drag the built `Wholesale-Family-3.3.0-UNSIGNED.ipa` into the IPA area.
6. Use your own Apple Account in the trusted signing tool; complete any2FA privately. Never send Apple credentials/codes here. Account/device/entitlement restrictions can still block signing.
7. Keep the app's bundle identity consistent for future renewals if the tool permits. Do not deliberately install duplicates to repair a data/signing problem.
8. Start signing/installing and wait for success. Retain the actual error if it fails.
9. On iPhone, if requested: Settings -> General -> VPN & Device Management -> your developer profile -> Trust. Trust only your own expected developer identity.
10. If iOS requests Developer Mode: Settings -> Privacy & Security -> Developer Mode; follow restart/confirmation prompts. Labels/availability depend on iOS version.
11. Open Wholesale Family and use Connect a device (sectionD).
12. Renew/re-sign before the free signing period ends. Automatic refresh depends on the tool's computer/network conditions; do not assume it always succeeds while your computer is off. If the app expires, renew signing rather than deleting unsynced data.

Optional Mac route: with a compatible Mac/Xcode, sync the native source, open its Xcode project, select a Personal Team and physical iPhone and build/run with Apple signing. This also needs an actual successful Xcode build and provisioning; it is not an already-tested alternative in this workspace.

# D. Connect each Android/iPhone to the same shop

Do these steps AFTER backend diagnostics pass and the native app is installed.

## D1. Generate invitation on Windows
1. Open Admin -> Profiles.
2. Select the EXISTING intended member/profile. Do not recreate historical members. If it is a genuinely new person, create the member through Admin first.
3. Choose Connect a device. If the UI offers a device label, enter an honest useful label (for example the family member's actual phone label); it is not proof of device identity.
4. Generate a fresh invitation. Treat the one-use code or .wholesalelink connection file as a temporary password. Send it privately to that specific phone; do not publish screenshots or codes.
5. The invitation lasts15minutes and can be used once. Create a separate invitation for every additional phone, even if linked to the same member.

## D2. Accept invitation on phone
1. Enable internet on the phone.
2. Open Wholesale Family -> profile/connection screen -> Connect a device.
3. Paste the code or import/open the connection file using the app's offered option.
4. Tap Connect and wait for the authorization/sync result.
5. Verify the member name/photo and existing shop records are correct. Ordinary members should not need an Admin email/password, service key or Admin token.
6. Close and reopen the app; confirm correct linked-member resume. If enrollment fails, retain the exact error without sharing the invitation itself.
7. Repeat using a NEW code for each phone. Multiple phones may be linked to one existing member. Appearance/device targeting stays Admin-controlled; selection is not permission to become Admin.

## D3. Verify sync safely
1. First inspect existing records on Windows and the phone; compare a few known balances/order statuses. Do not edit financial records just to test connectivity.
2. Create a clearly labeled temporary Idea from the phone (not a payment or purchase). Wait for connected sync; check it on Windows under the same cloud shop, then archive it.
3. On Windows Admin Dashboard Design, select memberA defaults for a layout test, change one widget order and Save. Use named-device Appearance targeting, not member defaults, when testing different themes on two phones sharing a member. Open A's phone app online and verify the change without logging out. Check memberB is unchanged. Cancel any test draft you do not want to keep.
4. Keep both apps open and connected during first acceptance. Realtime normally invalidates current data; polling is a fallback around5seconds, not a guarantee of delivery time. Watch actual pending/conflict/error status.
5. For controlled offline testing, use an Idea draft, then reconnect and verify delivery or explicit conflict review. Do not test offline conflict behavior using real money entries.
6. Perform your own physical microphone and attachment tests after pairing. Browser/mock tests previously run are not proof of your device permissions or hosted services.

# E. Permissions and common problems

- Microphone: tap the center mic explicitly, allow the expected audio/speech prompt, confirm visible listening, then Stop. Denial/unavailable recognition should show a message. Use typing if needed. Telugu availability depends on the OS speech service/voice data and may need internet.
- TTS: test Read briefing aloud. Install/select Telugu voice data in your phone's supported system settings if available.
- Photos/files: grant only the access needed for an upload you initiated.
- Notifications: use the app's Enable/sync device reminders control and approve the expected system prompt. Remote task changes may require reminder re-sync; this is not guaranteed closed-app cloud push.
- Optional biometric app lock needs device PIN/fingerprint/FaceID setup. It is not cloud authorization or guaranteed encryption of the accounting cache.
-403/42501: confirm same Supabase project,005migration, device-link deployment and four Admin permission booleans. Never disable RLS to fix it.
- Expired/used code: generate a fresh invitation; do not reuse the old file/code.
- Wrong member: stop financial edits; Admin must reconnect/reassign to the correct existing profile. Do not alter historical owner IDs.
- Different/missing records: compare project/shop identity and pending sync; local offline data is not automatically merged into a different cloud identity.
- Android update signature conflict: protect unsynced data before changing installation. Keep signing keys stable for future production releases.
- iPhone developer/app-expired message: check signing/trust/renewal; reinstalling from scratch can lose unsynced local records.
- iPhone build failure: send the first Xcode/Actions failed-step log, not just 'workflow failed'.

# Official external references
- Apple Personal Team/provisioning limits: https://developer.apple.com/help/account/basics/about-your-developer-account
- Sideloadly official Windows download, component prerequisites and signing/refresh instructions: https://sideloadly.io/ and https://sideloadly.io/faq
- GitHub Desktop download: https://desktop.github.com/

These third-party services/tools may change. No Apple signing success, hosted backend repair, physical Android/iPhone installation, live gateway/Drive operation or physical cross-device acceptance is claimed until actually observed. See TEST_REPORT_3_3.md for the compilation/test results actually observed.

# F. Verify the3.3 phone features after safe installation

1. Admin message language: choose Telugu, save; queue a safe test draft; inspect text/language without sending. Choose English and repeat. Changing UI language must not override this setting. Do not create real financial transactions solely for testing.
2. Contacts: explicitly accept the shared-shop privacy warning, choose limited/full/deny in the OS as appropriate, inspect review and import only authorized sample data. Confirm other authorized members can see the imported sample. Decline/cancel should import nothing. Check village/business names remain separate.
3. Link an existing party by searching the real contact and confirming its exact number. Try Save unlinked and verify provider sending stays blocked. Admin must record channel-specific recipient consent; never infer consent from address-book presence.
4. Read briefing aloud with English UI; the requested speech language must still be Telugu, and Stop must cancel. Install supported Telugu OS voice data if available; do not assume a Siri voice.
5. Admin-target one member/device appearance in Light/Dark/System and verify another member is unchanged. Preview/Cancel must not persist.
6. Before real provider sending, inspect saved facts/recipient/channel/language, approve a single harmless message to your explicitly consenting test recipient, then check provider logs. Provider accepted is not delivered. Unattended sending remains disabled; every send requires recipient and wording review/approval.
7. Verify one existing invoice total, paid cash, stock availability and linked history on both devices. Use Ideas for safe cross-device creation tests, not real money.
