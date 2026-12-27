# Wholesale Family 3.1 — dashboard design, connection repair and stable scrolling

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
