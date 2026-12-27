# Wholesale Family 3.0 — Admin-controlled connected ecosystem

## Start safely

**Back up before updating.** Finish any pending shop sync, download JSON and full ZIP backups, and keep an independent private copy. Never uninstall/clear app data just to solve an update problem.

### Upgrade an existing 2.1 shop
1. On Windows, keep your backups and install `Wholesale-Family-3.0.0-x64-Setup.exe` over the existing app.
2. In your Supabase project → SQL Editor → New query, paste and run `supabase/migrations/004_profiles_devices_preferences.sql`. Existing 2.0 shops also need migration 003 first. Do not rerun `setup-shop.sql`, create a second shop, initialize an existing shop again, or replace financial tables.
3. Redeploy the four existing Edge Functions **and the new `device-link` function**. The existing functions now check registered-device access. Run migration 004 before deploying these changed functions.
4. In the Windows app, select the locked Admin profile (existing Owner 3), enter the local PIN, then More → Admin → Advanced setup. Initial PIN is **1234**; it is deliberately not displayed on the entry screen. Change it in Admin → Profiles → Edit.
5. Save the existing project URL/public anon key and sign into the existing Admin cloud account. Never use a service-role key in the app. AI/gateway secrets remain server-only.
6. The installed app can remember this session using OS-protected storage. If secure storage is unavailable, it warns rather than saving refresh tokens unencrypted. Web-browser sessions remain memory-only.
7. Admin → Profiles: keep existing members or add new ones, enter a name and upload a JPG/PNG photo. Images are center-cropped/compressed locally to a small JPG. Existing profile IDs and transaction authorship are preserved.
8. For each ordinary member, select **Connect a device**. Send the private one-use code or `.wholesalelink` file to their phone. It expires after 15 minutes. Treat it like a temporary password; do not publish it.
9. On the phone install the Android 3.0 test APK, or build/sign/install the supplied iPhone project. On the profile screen choose Connect a device, paste the code/open its file, optionally name the phone, and connect. **No ordinary member email/password is needed.** Connect online the first time.
10. Wait for successful sync. Verify the right member, shop name, customers, balances and latest records. Repeat the physical-device acceptance checklist below before relying on it for the shop.

### A new shop
Follow the complete backend guide. Run migrations **001 → 002 → 003 → 004**, create/provision the initial accounts once, deploy all **five** functions and initialize the empty shop once as Admin. New member accounts can then be provisioned automatically through Admin-generated connection codes. Existing owner emails are preserved; new internally provisioned member accounts do not require members to use email.

## Windows: open the app, not Setup.exe

- Installation is configured to create a desktop shortcut and Start menu shortcut.
- Open **Wholesale Family** from the desktop/Start menu for daily work. The downloaded **Setup.exe** is only the installer.
- If a shortcut is missing, open the installed app → Settings → **Create / repair desktop app shortcut**. This creates a link to the running installed executable, not to Downloads or Setup.exe. This action is Windows-only and requires a packaged/installed app.
- The installed executable/shortcut keeps the Wholesale Family application identity; the ecosystem display name is shared/customizable inside the app.
- The installer is unsigned. Windows installation/shortcut behavior still needs verification on your actual Windows machine; the build and Electron Linux smoke test do not replace that check.

## Profiles, phones and security

- A member may have several approved phones/computers linked to the same profile.
- Ordinary installed clients resume their connected profile; Switch profile returns to the photo screen. On an enrolled device, cloud membership—not photo selection—fixes the authorized profile. Switching to another member requires Admin to reconnect it to that member.
- Admin stays a separate, locked profile. The blank masked PIN field has no visible default-password hint. **A local PIN is not cloud authentication.** A member-connected phone cannot become cloud Admin by entering a PIN; use the authorized Admin computer.
- The existing two ordinary profiles and existing Admin remain. Add more members through Admin → Profiles (maximum 50 retained identities). Removing a member archives their profile instead of deleting historical identities/financial records. Archiving blocks that profile’s future cloud access.
- Admin profile name/photo may be changed. Other existing profile names, photos, IDs, financial records and author links are not replaced with demo data during upgrade.
- Device session credentials use Keychain/Keystore on native apps or Electron OS safeStorage. Already-cached business data and local convenience PIN fields are not an encrypted accounting database. Protect the operating-system account/device and backups.
- Migration 004 preserves compatibility with existing unregistered authenticated sessions. Revocation is enforced for **registered JWT sessions**, and archived profiles are blocked. Retire old clients/sessions as part of rollout; this is not a claim that every legacy token has been retroactively enrolled or invalidated.

## Simple member settings

Members see only:
- Their own language: English, Telugu, Telugu + English.
- Dashboard editing and visible/pinned navigation tabs.
- Switch profile, device reminders on native phones, and Windows shortcut repair where applicable.
- A small recovery area only when unsent changes/preferences need review.

They do not see cloud URL/key inputs, email/password setup, API configuration, database restore/reset or theme controls. Advanced setup is a desktop Admin section, not a tab in the mobile member settings screen.

## Admin control center

**More → Admin** has separate sections:
1. **Shared shop settings:** ecosystem display name, announcement, GST, village/place additions and financial correction review. Name changes reach profile selection, sidebar/dashboard identity and document title after successful sync. Existing shared-data and financial safeguards remain.
2. **Profiles:** add/edit members, upload/change profile pictures, archive members, connect devices and select a member’s settings.
3. **Appearance:** choose a member, preview a theme/mode/color/glass intensity, Save, Cancel or Reset. Choose that member’s language or dashboard layout as well.
4. **Advanced setup** on desktop: existing cloud/AI/backend health, backup/restore, history import, Drive and security functions remain available here. Secrets are still configured privately on the server, never embedded in the frontend.
5. **Connected phones & computers:** select a registered phone/PC; view its profile, platform/model, reported name, last activity and last sync report. Set an appearance override **only for that selected device**, remove its override, or disconnect it.

Device labels are reported OS names where available, or the optional label entered during connection. iOS may expose only a generic iPhone name; the app does not invent a personal iPhone name or request a restricted entitlement. “Active recently” reflects the heartbeat, not a guaranteed always-online connection. A registered device must open the app/connect to receive remote settings. Reassignment uses a new Admin-generated connection for the correct profile.

## Appearance permissions and four themes

Your final permission decision overrides the earlier generic specification: **only Admin changes themes, light/dark mode, accent and glass intensity**. Members may still change their language/dashboard after an Admin change.

- **RoadPilot Glass:** blue glass, violet/teal identity, inspired by screenshot 4.
- **Ember Executive:** warm amber/orange executive panels, inspired by screenshot 3.
- **Midnight Teal:** deep navy with teal/green identity, inspired by screenshot 2.
- **RoadPilot Classic:** restrained charcoal/gold, inspired by screenshot 1.

All four have light and dark variants. Styling applies to operational tabs, forms, menus, navigation and dialogs. Themes do not introduce POS, SaaS revenue/subscription features or fake business metrics from the reference screenshots.

Profile-wide appearance changes apply only to the selected member. A phone-specific override takes precedence for that device. Admin language/dashboard changes are targeted, shown in the member’s settings, and are not permanent locks: the member can change those personal preferences again. Appearance remains Admin-only by your explicit instruction. Personal preferences are stored separately from the shared shop snapshot and protected by server-side rules/revision checks.

## Personal dashboard

- Default primary navigation remains Dashboard / Purchases / Orders; More reaches all existing operational modules.
- The widget library contains the existing live business views: work briefing, totals, stock alerts, deliveries, reminders, recent activity and purchase trend. No invented numbers.
- Edit dashboard → add/remove, drag/drop on desktop, or use ↑/↓ on touch devices; choose Small/Medium/Wide size presets.
- Save commits the layout to that member’s preferences. Cancel restores the saved layout. Reset restores the default layout in the draft; Save is still required.
- The layout follows that member across linked devices, not other members. On a phone widgets stack responsively rather than retaining unreadably narrow desktop columns.
- Admin can edit a selected member’s dashboard from their appearance/settings panel. Members can change it again afterward.

## Everyday Add, edit and search

- Quick Add is available on the dashboard, in addition to existing section-specific Add buttons.
- Person/profile text forms focus the first visible input synchronously; numeric fields use a suitable numeric input mode. Forms have Save/Cancel/close controls and scroll inside the visible mobile viewport.
- Universal search finds customers, vendors, products and reminders by names, village, phone or aliases. Existing purchase/order search is retained.
- Village-first customers, View all, spoken-name ledger lookup, linked customer orders/vendor purchases, reviewed bill extraction/import and document editing remain.
- Financial edits still use documented, audited correction requests, returns/credits/refunds or existing safe status transitions. There is no silent rewrite/delete of saved financial history.

## Sync, offline behavior and conflicts

- All authorized profiles use the same shop snapshot and revision-controlled save RPC, with existing Realtime invalidation and polling fallback. A profile does not get its own disconnected business database.
- Member language/layout/pins have a separate preference channel; Admin appearance/device settings do not travel as ordinary shared financial records.
- Pending shop changes remain on the device. Concurrent changes produce a conflict rather than last-writer-wins data loss; export the local draft, reload the shared version and reconcile/re-enter deliberately.
- Installed clients with a previously verified secure connection can reopen cached data offline. Offline writes keep the saved base revision and draft. On reconnection they are checked before sharing; an unresolved previous draft is not blindly replayed.
- Preference conflicts similarly preserve local changes and offer explicit comparison/reapply or use-cloud choices. Preferences are not silently reset.
- Revoking a registered device blocks subsequent server access and writes. It does **not** remotely erase already-cached offline data or revoke a previously issued short-lived signed file URL instantly.
- New device connection/pairing requires online service access. A failed/expired session may require Admin to reconnect it. Do not describe unshared local changes as already available on another phone.

## Backups and rollout limits

Existing JSON/verified ZIP/Drive backup functions preserve shared shop records and bills. New cloud preference/device/authorization metadata is separate; export those tables privately from Supabase as part of infrastructure recovery, alongside Auth/membership/secrets. Never post real backups or connection codes publicly. Restoring an older snapshot must preserve existing historical profile identities; archive rather than remove them.

The backend is still one whole-shop JSON snapshot, with an 8 MB server guard and localStorage capacity limits. This redesign does not claim normalized row sync, unlimited photo storage, statutory GST filing, multi-line invoices, arbitrary ERP import or guaranteed closed-app push. Personal preferences have polling refresh; a closed/offline phone does not instantly change theme. Some raw diagnostics, export headers and technical legacy text remain English; user-entered names/notes are deliberately not machine-translated.

## Acceptance checklist — run on real devices

1. Back up the current shop and note balances/stock/record counts.
2. On Windows, run the installer once. Close it. Launch using the desktop shortcut twice and confirm it opens the app without reinstalling.
3. Enter Admin; confirm no PIN is shown as text/placeholder. Rename the ecosystem and change the Admin PIN privately.
4. Create a photo member profile; link an iPhone/Android device. Restart the phone app and confirm the linked profile resumes without member email/password entry.
5. Link a second device/profile to the **same shop**. Add a uniquely identifiable test record on A; verify it on B. Edit an allowed detail on B; verify it on A. Confirm no duplicate records or changed financial totals.
6. Link a second device to the same member. Change language/layout on one; verify it on the other. Verify a different member’s preferences did not change.
7. From Admin Connected Devices, select only phone B and change appearance. Verify B changes after reconnect/poll; A stays unchanged. Remove the override and confirm the profile-wide theme returns.
8. Preview/Save/Cancel all four themes in both modes on purchases/orders/person forms. Test text contrast and touch scrolling on your actual iPhone screen.
9. Add/reorder/resize/remove dashboard widgets. Save and restart; verify the layout. Try Cancel and confirm changes are discarded.
10. Turn A offline, create an entry, then reconnect and verify B receives it once. Repeat after restarting A offline. Separately make a conflicting change on B and confirm A preserves an exportable draft instead of overwriting it.
11. Archive a test member or disconnect a registered test device. Verify new server access is blocked; do not expect remote erasure of old local cache.
12. Verify Telugu/English speech, keyboard, camera/files, reminders, OS secure session persistence, backup/export and restore using test data before regular use.

Automated tests use real local PostgreSQL policy fixtures and simulated hosted-service/browser devices. They do not substitute for these steps with your live Supabase/gateway/Drive and physical Windows/iPhone/Android devices. No built/signed iPhone IPA or live-device acceptance is claimed by this delivery.
