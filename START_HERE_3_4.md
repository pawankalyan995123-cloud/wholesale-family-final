# Wholesale Family 3.4.0 — Rose Family + keyboard-first commands

**Start here for this release.** Shared Windows/Android/iPhone source, native build **9**. This is an in-place update to the existing Wholesale Family project, not a new shop, replacement database, POS system or PWA-only substitute. Older version-specific guides are retained for historical setup details; this document overrides their version numbers, microphone-navigation instructions and dashboard-sync descriptions.

## What changed

- Additional **Rose Family** design: burgundy `#4F082F`, warm light background `#FFF8F8`, coordinated dark colors, grouped screens/sheets, clearer spacing and local bundled fonts. Studio Glass, Ember, Teal and Classic remain selectable. No automatic switch to Rose.
- Four fixed phone tabs: **Home · Trade · Accounts · More**. Shortcuts remain customizable separately and cannot replace these tabs. Desktop has grouped navigation and shortcuts.
- Separate **Enter command** action opens an editable, focused text area. Type or start **your keyboard's own microphone**, check/correct the words, then explicitly choose **Interpret**. Pressing Enter inserts a newline; it does not interpret or save.
- Same existing missing-field completion → review → explicit Save. Recognized names, quantities and units stay in the draft. Unsent input text and unfinished interpreted drafts are local to the current device/member/shop scope.
- Dashboard: Simple / All widgets / End of day presets, drag handles, accessible Move Up/Down buttons, size selector, resize handles, hide and restore. Figures still come from actual shop records, never design-demo numbers.
- Dashboard arrangement is now **device-local**, including two phones using the same member. Existing legacy layout is used as a starting point when available; otherwise the simpler four-card layout is used. Later layout changes do not broadcast through member preferences. Admin's designer edits a selected member's arrangement **on the current device**, not a remote phone.
- Language remains member-specific and can sync. Ordinary labels show one selected UI language. The legacy Mixed setting uses concise Telugu controls; business names, phone-contact names, English/Telugu aliases and units are not renamed.
- Explicit Calendar access is in More → Organize and uses the same real reminders, pending orders and deliveries as the briefing.

## Safe update — do this before changing devices

1. On the working app, export your database/full bill backup. Preserve pending unsynced work and local-only files. Keep a copy outside the application folder.
2. Keep the same shop/project, memberships, provider secrets, integration encryption master key, application ID and signing identities. **Do not reset, initialize another shop, clear app data or uninstall to bypass an update/signature problem.**
3. Close the working desktop app before replacing source. Extract this complete ZIP. Copy/merge the updated source into your existing project folder, preserving private setup files and backups. Do not replace a working `.env`, signing key, Android `local.properties`, or private credential with someone else's file.
4. Check the installed **backend migration level**, not just the visible app version. Your latest reported devices were 3.2 and the later backend update was not confirmed. The existing backend has NOT been deployed or inspected remotely by this release.
5. Apply only the missing ordered migrations in the **same project's SQL Editor**, after backup. See the table below. Do not run provisioning or recreate Auth users/shop IDs.
6. Use the platform instructions below. First verify totals, stock, recent history, connections and permissions with non-sensitive checks. Keep the old package/backups for rollback planning; do not blindly downgrade after new transactions.

### Backend selection

| Confirmed existing backend | Additive SQL in this package |
|---|---|
| 001–010 already applied | `UPDATE_EXISTING_3_3.sql` (011 only) |
| 001–009 already applied | `UPDATE_EXISTING_3_2.sql` (010 then 011) |
| 001–007 already applied | `UPDATE_EXISTING_3_1.sql` (008, 009, 010, 011) |
| 001–004 already applied | `UPDATE_EXISTING_3_0.sql` (005 through 011) |
| Unknown or partially applied | Inspect first; use `supabase/migrations/` to apply only missing migrations in numeric order. Do not guess from app version. |

`supabase-schema.sql` includes 001–011 for a genuinely new installation, **not permission to initialize/overwrite your existing shop**. Migration011 only adds the Rose value to the existing protected appearance functions. It does not edit financial snapshots, change IDs, disable RLS, add a service key to clients or permit members to change appearance. The existing human-review message policy remains in force.

A backend at010 needs only SQL011 for this new theme; no Edge Function logic changed from3.3.1. If your backend is older, follow `REPAIR_AND_INSTALL_3_3.md` and the existing guarded `Deploy-3-3-Backend.bat` for the required functions after checking the same shop and SQL level. Do not rotate an existing integration master key. Legacy deployment-script text may mention010; the additional011 requirement above is authoritative for3.4.

## Windows — keep the working BAT/desktop shortcut workflow

The complete folder includes **`Install-Windows-Desktop-App-Icon.bat`**, `Open-Wholesale-Family.bat` and the existing repair/check launchers unchanged. Run the installation BAT in the complete extracted/merged folder, then open its desktop app shortcut. This launches the Electron desktop app, not a website-only substitute. Keep its existing identity/data location.

For developers with Node22.12+:

```text
npm ci
npm run build:web
npm run desktop
```

`npm run build:windows` builds the Windows installer on a suitably configured Windows machine. A large prebuilt EXE/runtime is intentionally not included in this bounded source package. Setup/dependency download needs internet; bundled app assets and fonts do not require a font CDN. Live cloud/AI/message/Drive functions naturally need their configured network services.

## Android — source and unsigned release

The separate `Wholesale-Family-3.4.0-Android-UNSIGNED.apk`, when supplied with this release, is **not install-ready**. Sign with your existing original signing key before updating. A differently signed APK cannot safely update the existing installation. Do not uninstall/clear data as a workaround.

Build from this complete source with Node22.12+, JDK21 and Android SDK36:

```text
npm ci
npm run native:sync
python scripts/configure-native.py
cd android
./gradlew assembleRelease :app:lintRelease
```

Windows uses `gradlew.bat`. Install Pillow for the native-icon configuration script. Configure your own Android SDK path; no SDK, private key or build cache is bundled. Package ID stays `com.wholesalefamily.ecosystem`.

## iPhone — native source, not a PWA replacement

The `ios/` Xcode project and `.github/workflows/build-apps.yml` remain included. The workflow builds a native unsigned **device** IPA on macOS and names it `Wholesale-Family-3.4.0-UNSIGNED.ipa`. No iPhone binary is built or signed by this Linux workspace. Run the workflow on your own repository or open the project on a Mac after `npm ci`, `npm run native:sync`, and `python scripts/configure-native.py`.

Sign with your own Apple account/team using the established personal sideload workflow. Free Personal Team signing is subject to Apple's short validity/renewal and device/app limits. A prebuilt unsigned IPA cannot just be tapped to install. This release does not demonstrate your signing or physical iPhone compatibility. Keep the existing app/data; back up before changing its signing or application identity. See `PHONE_INSTALL_AND_CONNECTION_GUIDE_3_3.md` for the retained connection procedure, with this release's version/build substituted.

## Enable Rose on only the intended device

1. Use the authorized Admin app/profile. Ordinary member devices cannot gain Admin rights by choosing an Admin photo or entering a local PIN.
2. Open Settings → Admin / Appearance.
3. Select **This device only**, a specific registered device, or deliberately a member default. Member defaults may affect that member's devices without an override, so select a **named device** for independent phones.
4. Choose Rose Family; choose Light, Dark or System. Preview does not commit the change.
5. Save, then verify the intended target. Leave the other phone unchanged. Cancel restores the previous appearance.

Dashboard arrangement is separate: on each device, open Home → Arrange dashboard, change/preset/hide/restore/resize, then **Save layout**. No business record is deleted by hiding a card. Language and accessibility controls remain available to members. Clearing local app storage or replacing the device ID can lose device-local layouts/unfinished commands; they are not synced ledger records or a backup substitute.

## Keyboard-first Telugu entry

1. Tap **Enter command / వివరాలు చెప్పండి**.
2. Use Telugu on your existing phone keyboard. Tap the keyboard's mic yourself; dictate and stop using the keyboard's controls.
3. Correct the editable text. Nothing is interpreted merely because you pause, finish dictation or press Enter.
4. Tap **Interpret / అర్థం చేసుకోండి**. Complete only missing/unclear fields, review quantities/units/person/product, then explicitly Save.

Example: `konugolu — Ramapuram — Ramulu — 50 boxlu — 250 kgs — 75 rupayalu`. Select the exact product and confirm whether250kg is total or per box and whether75 is ₹/kg. With **total250kg** and **₹75/kg**, the existing engine calculates5kg/box and **₹18,750**. No product, box weight, missing price or payment direction is silently invented. A sale command prepares the existing wholesale order/reservation flow, not a walk-in POS sale.

The app **cannot invoke your keyboard's microphone, control its Stop button, guarantee that the keyboard offers Telugu, or guarantee that iOS/Android actually shows a soft keyboard**. Synchronous focus has been browser-tested; actual dictation, keyboard display/resizing and text accuracy require your device. Please record phone model, OS version, keyboard name/version, Telugu setting and app version for acceptance testing. These details are still unknown.

The optional **Use app voice instead** is deliberately separate. It retains the previous pause-preserving/manual Stop flow, device/browser speech limitations and explicit financial Save. It is not started by the new command button. App speech and keyboard dictation are different paths. Device speech/keyboard services may require internet and have their own privacy policies; this app does not claim otherwise.

## Preserved safeguards

Financial engine/stock/reservations/GST/IDs/history; approval before financial AI writes; reasoned audited edits; conflict/pending-sync protection; authorized connections; masks for Admin PIN; contact warning and permission; exact confirmed contact links; save-unlinked; no address-book writes; optional AI providers; manual or reviewed per-message sending with Telugu/English Admin choice; backups and Drive workflows remain. There is no automatic message sending and no fake green multi-device online state.

## Acceptance checklist before relying on the update

- Verify your backed-up purchases, orders, stock, vendor/customer balances and historical IDs after update.
- Both same-member phones: change layout on one, reload both, confirm the other arrangement stays independent; test Admin device-targeted appearance separately.
- On each actual keyboard: type/dictate Telugu, pause, stop, edit, Interpret; missing-field completion; review; cancel. Save one authorized test transaction only if you intend it to become real shop data.
- Test Light/Dark/System, large font, safe areas, keyboard open/close and sheets on your physical Windows/Android/iPhone devices.
- Verify the real backend revision level, permitted roles, synchronization/conflicts, gateway credentials/credits, contact consent and optional provider setup. Automated mocks are not live service evidence.
- Read `TEST_REPORT_3_4.md` for measured verification and remaining limitations.
