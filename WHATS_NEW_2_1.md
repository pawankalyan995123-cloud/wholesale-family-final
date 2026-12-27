# Wholesale Family 2.1 — simpler daily use

## Before upgrading

1. In the old app, finish syncing. Resolve any conflict first.
2. Download a full ZIP backup and a JSON backup. Keep both privately, with an independent copy.
3. Install the new Windows installer over the same installation / install the new Android APK as an update. Do not clear app data. Android updates require the same signing certificate; if Android rejects it, stop and preserve/export your old data rather than uninstalling blindly.
4. In Supabase SQL Editor, run `supabase/migrations/003_correction_review.sql` once. It is rerunnable and does not rewrite financial records. Existing installations do not need to rerun owner provisioning or initialize the shop again.
5. Open the app and sign into your existing cloud account in Settings. Local profile selection is not cloud sign-in. Check the sync bar before entering shared data.
6. Open another member device, sign in, and verify the same customers, balances and shop announcement. Real hosted-service and physical-device acceptance must be completed by you after private setup.

## Member entry and Admin

- **Owner 1 and Owner 2:** select the profile and enter immediately; no local PIN.
- **Owner 3:** existing Admin profile; initial local PIN **1234**. Change it through More → Admin → Edit profile.
- There are still exactly three profiles, not a new fourth account. Cloud membership fixes which profile and role a signed-in account owns. Editing local profile fields does not grant a server role.
- Local convenience access does not encrypt cached shop data. Cloud Auth/RLS, device login and optional biometric lock remain separate protections.

## Change the entire presentation language

1. Enter your own profile.
2. Click **Language / 🌐** in the desktop sidebar, or **More → Settings** on a phone.
3. Select **English**, **Telugu**, or **Telugu + English**.
4. Choose the theme and dark/light appearance; click **Save**.
5. Switch to another member: their preference is independent.

Preferences are stored **per profile on each device**. Choose them once on each device; they do not sync between devices or change another member's settings. Main navigation, forms, dialog controls and local-assistant replies follow the selection. Personal names, aliases, notes and records are not translated. Raw JSON, backend diagnostics and some generated report/technical text remain English; the app does not machine-translate your business data.

## Cleaner navigation

- Default primary tabs: **Dashboard → Purchases → Orders**.
- **More** contains inventory, products, customers, vendors, accounts, deliveries, reminders, reports, documents, assistant, settings and Admin (Admin only).
- Open More and use **Pin tab**, **Move to More**, **↑**, **↓** to choose and arrange visible tabs.
- **Reset** restores the default three tabs. More always remains available, even if every module is moved off the primary navigation.
- Your pins/order belong to your profile on that device. On small phones additional pinned tabs scroll horizontally inside the bottom bar.

## Customers by village / place

1. More → Customers shows village/place cards first, including places configured by Admin.
2. Click a place to see its customers, or choose **View all customers**.
3. Click **View** on a person for their ledger and transactions.
4. Click **Edit** in that popup to update name, village, phone, address, notes and spoken aliases without changing their ID or ledger links.
5. A customer popup has **Add Order** already linked to that customer. A vendor popup has **Add Purchase** already linked to that vendor.

## Say a name to open the ledger

1. Open Assistant or tap the microphone.
2. Say/type **“Ramulu details”** or an existing person's exact name.
3. The ledger popup opens; if several people share that name, choose the correct person/place.
4. Add Telugu/spoken variants in the person's **Spoken names / Telugu aliases** field, separated by commas.

Name lookup is local and does not need the Claude API. It matches existing names/aliases, not arbitrary phonetic guesses. Financial instructions such as “Ramulu purchase…” still prepare a reviewed draft instead of unexpectedly saving or replacing it with a lookup. Device speech recognition and Telugu pronunciation support must be tested on the actual device.

## Manual entry, edit and upload

- Purchases, orders, products, vendors, customers, payments, expenses, deliveries and reminders keep their manual forms alongside AI.
- People and products support direct detail editing; reminders and deliveries support schedule edits; documents support name/notes edits.
- **Upload / Import** on the operational screens opens a shared hub. Upload bills through Documents; an upload never creates a transaction automatically.
- Import **customers/vendors/products CSV** with a downloadable template, validation and preview before confirmation. Imports add new records only; duplicate names are rejected. Limits: 1 MB, 500 rows. Product CSV supports kg masters.
- **Historical purchase CSV** remains an Admin-only balance import in Settings, preserving original dates and not adding opening stock. This is not a general orders/payments/ERP spreadsheet importer.
- Not every screen needs a separate upload format: calendars and financial ledgers use their manual forms and the shared bill/CSV hub rather than unsafe raw ledger replacement.

### Safe financial corrections

Saved financial rows are not silently editable. Use **Request audited correction** from a purchase, order, person ledger, expense or payment; include the invoice/transaction reference and reason. A pending task is logged without changing stock, cash or balances. Admin reviews it, reconciles through the existing return/credit/refund or documented replacement process, then records the action/reference in **More → Admin → Correction requests**. Marking reviewed does **not** itself post an accounting adjustment. Migration 003 enforces that ordinary cloud members cannot edit/delete/resolve existing correction requests through the save RPC either.

## Shared Admin controls

More → Admin contains business name, shop announcement, GST mode, village/place additions, profile administration and correction review. Saving these changes updates the shared snapshot; authenticated members receive the update after successful synchronization. Personal language/theme/navigation do not belong to those shared settings. Conflicts still require export/reload/re-entry; no automatic last-writer-wins overwrite is introduced.

## Calendar-based morning briefing

1. Create reminders with a due date/time; enter orders with the expected delivery date and maintain delivery schedules.
2. Dashboard opens with today's India shop date.
3. The work briefing lists pending reminders, unfinished deliveries and unfinished orders due by the chosen date, including overdue work. Completed/cancelled work and future work are excluded. An order with a delivery entry is not listed a second time.
4. Change the calendar date to review another day's pending workload.
5. Click **Briefing** to read that work list aloud in your selected speech language.

This is an on-screen/on-demand work briefing, **not** a guaranteed automatic morning alarm or a new closed-app cloud push service. Existing native reminder scheduling remains device-local and must be refreshed after remote changes.

## Platforms and verification

The same web UI is bundled in the Windows, Android and iPhone projects. Windows/Android packages and the source ZIP must be rebuilt after UI changes. The supplied iPhone project/workflow still requires a macOS build and personal signing; no ready IPA or physical-device test is claimed. See `STATUS_AND_TESTS.md` for the exact executed checks and remaining limitations.
