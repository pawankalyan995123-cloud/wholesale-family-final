# Wholesale Family 3.3.1 — voice, missing-field drafts and shared contact names

**Read this first.** App version **3.3.1**, Android/iOS build **8**. This updates the existing app and shop; it does not create a new shop, reset data or replace your signing identity. It includes the previous CI server-readiness/contact-test/cleanup fixes.

## What changed

### 1. Speak slowly, then press Stop

Tap the microphone, speak the details at your own pace, and tap **Stop / ఆపు** when finished. Ordinary speech-segment endings do not submit the command. The browser/native adapters retain the text and request a new listening segment after the OS ends a segment. A “Resuming microphone…” status is displayed during that transition. Native speech uses in-app controls rather than Android's automatic-submit speech popup.

**OS limitation:** speech recognition is still provided by the device/browser, not an unlimited continuous audio recorder. Segment restart gaps, OS/network limits, permissions and Telugu recognition quality require real-device testing. Do not speak over “Resuming”; check the transcript. Stop includes a bounded final-result wait (up to about two seconds). Cancel or switching profiles does not create a transaction. This app does not store microphone audio; OS speech services may send audio to their service and require internet.

### 2. Short commands, not full sentences

Example:

> konugolu — Vijayawada — Ramulu — 50 boxlu — 250 kgs — 75 rupayalu

The app extracts available action, person/village, boxes, kg and rate. It accepts the implemented Telugu/English keyword and numeral variants. It does not promise recognition of every accent, pronunciation, spelling or arbitrary command. Existing master names/Telugu names/voice aliases and confirmed contact aliases are used; unclear people are selected by ID, not fuzzy-autoaccepted.

For this example, if the product is omitted, the popup asks for it. Since the user has not yet confirmed whether unqualified kg means total/per box, and whether an unqualified price means ₹/kg, the popup explicitly asks those unit questions. If you select **total 250 kg** and **₹75/kg**, the calculation is:

**50 boxes × 5 kg per box = 250 kg; 250 × ₹75 = ₹18,750.**

If you say “total 250 kg” and “rate 75 per kg,” those units can be extracted directly. If you mean ₹ per box/piece, enter the correctly converted per-kg price in the reviewed field; the financial engine still uses kg and does not silently reinterpret a box/piece price.

A product already present in the spoken command is retained. No jaggery product, supplier, price, standard box weight or missing numeric field is silently invented. The old unlabelled command `Ramulu purchase Bellam 50 25 54` retains its established boxes/kg-per-box/₹-per-kg interpretation for compatibility; use labelled kg and explicit total/per-box units for new commands.

`ammakam / అమ్మకం` prepares the existing **customer order** draft, with existing stock reservation/delivery workflow. It does **not** mark an order delivered or change financial rules. Short payment and expense commands also retain available details and open missing-field completion. Existing reminder, stock, summary and navigation commands remain; there is no new unrestricted voice write API for every app module. Unsupported or unclear instructions remain unsaved.

### 3. Missing details open a popup

Recognized fields stay in the draft; only missing/ambiguous details need completing. Review the completed draft, then explicitly confirm Save. **Stop alone never posts a financial transaction.** Core stock, price, payment, date and permission checks still apply.

Use **Keep unfinished draft**, then **Resume unfinished draft** in Assistant. Drafts are stored locally for the current profile and cloud-shop scope; they survive a page reload when storage is available. They are not synced transactions or a replacement for backups. The current implementation keeps **one unfinished command per profile/shop on that device**, not a multi-command inbox. Cancel on the final review discards that draft; navigating away retains it for Resume.

### 4. Pavula and kegila boxes

- `pavula / paavula / పావుల / పావు`: **0.25 kg per piece**.
- `kegila / kejila / కేజిల / కేజీల`: **1 kg per piece**.

These are **piece weights, not whole-box weights**. When total kg isn't given, the popup asks for pieces in EACH box because the count varies. It calculates `boxes × pieces per box × piece kg`. It does not guess or automatically learn a supplier's packing count from a single command. If the spoken spelling differs, choose/check the kg fields manually and send a non-sensitive example for a future alias update.

### 5. Shared contact linking without renaming ledgers

On the phone, open **Contacts → Import / link this phone’s contacts**. You can also import directly from an unmatched-party linking popup.

1. Confirm the privacy warning and grant OS contacts permission.
2. Review the accessible names/numbers; explicitly confirm sharing with **all authorized shop members/devices**.
3. After a confirmed financial save commits/syncs, an unlinked party can prompt for a contact. Search actual phone-contact names/numbers. Similar/misspelled names are suggestions only; you choose and confirm the exact contact and number.
4. Or choose **Keep activity saved, unlinked**. The transaction remains saved; no phone-contact link is invented.
5. Later activity for that same supplier/customer record reuses its confirmed link. It is not matched merely by spoken name or action type. Separate supplier/customer records remain separate even if they represent one person.

Supplier/customer cards and ledgers show the **linked phone-contact name first**, with the **original business name and village underneath**. Transaction/report party labels include linked and original names. Business IDs, past transactions, ledger balances and phone address-book entries are not rewritten. Shared names/links load from the authorized backend; other devices must be connected/synced and may need Refresh. Live directory names are not a new offline phone-book cache.

The native app requests permission and reads only authorized contacts. iPhone limited access imports only allowed contacts. Windows cannot silently read the phone's private address book: import on the phone, then sync the shared shop directory. No phone contact is created/edited/deleted. No linking/import action sends messages. SMS/WhatsApp consent and exact recipient+wording approval remain separate.

## Gateway warning: what is fixed and what you must do

The old generic “Gateway failed, using local demo parser” warning is removed. Supported short commands run through the built-in draft extractor without requiring cloud AI. For optional cloud inference, failures now give categorized setup/sign-in/deployment/credit guidance and explicitly say cloud AI did **not** succeed. No provider test or live account access was available here, so this update does not claim your gateway is already connected.

For actual cloud AI:

1. Connect the **same existing authorized shop**. Do not change project/shop or share an Admin token.
2. As Admin, open **AI providers & API keys**. Choose Claude/Anthropic, OpenAI or your custom compatible API. A key prefix does not identify/validate the provider; use the provider's actual HTTPS base URL, supported API format and exact model ID.
3. Ensure your existing backend has the required migrations. **This 3.3.1 update adds no SQL migration.** If 001–010 already exist, do not rerun setup-shop. If your earlier 008/009/010 upgrade was never deployed, use the matching additive upgrade in `REPAIR_AND_INSTALL_3_3.md`, chosen by actual backend history, after backups.
4. Deploy the updated **claude-agent** function from this source, including its `_shared` imports. If the other required functions aren't deployed, use the included same-shop backend deployment guide/launcher. Updating only app files cannot deploy backend functions.
5. Backend secrets must be configured privately: preserve the original `INTEGRATION_MASTER_KEY` if encrypted providers already exist. For a custom host, configure the exact hostname in `AI_ALLOWED_HOSTS`. Never commit or send keys in chat. The deployment launcher does not run SQL or reset your shop.
6. Save the API configuration securely, **select it active**, and use **Test** (a real provider API call may cost money). Chat subscriptions are not API credits. Resolve reported sign-in, deployed-function, host/model or credit issues rather than repeatedly entering transactions.
7. If Test still fails, send the exact visible error and a settings screenshot **with all keys/tokens/passwords hidden**. No live provider diagnosis can be completed from the old generic message alone.

Built-in short commands need no paid AI key. Device speech recognition availability/network requirements are separate from cloud text AI.

## Install/update safely

### Before updating

Finish sync on every device and export JSON/full backups; protect hosted database/storage and original signing credentials separately. **Do not uninstall, clear app storage, reset/reinitialize the backend, disable RLS or recreate memberships.** Preserve the same native bundle/application ID and original signer for compatible in-place updates.

### Update the GitHub source used for your iPhone build

This is a full application update, not the earlier four-file CI patch.

1. Download and Extract All the **3.3.1 Complete Source and Setup ZIP**. Open `wholesale-family-3.3.1`.
2. In GitHub Desktop, select **wholesale-family-iphone → Repository → Show in Explorer**. Back up your local source first.
3. Copy the extracted folder's **contents** into the existing repository root, merging folders and replacing included source files. Include `.github`. Do not nest `wholesale-family-3.3.1` inside the repository. Keep your existing `.git` directory, secrets, backups, original signing material and local-only configuration private and untouched. The source ZIP deliberately excludes those private/generated items.
4. Review changes. Expected: app/native bridge modules, new tests, AI function/shared tools, service-worker cache, version/build configuration, guides/evidence and build artifact naming. The third-party dependency graph and financial engine/SQL are unchanged. Do not commit unrelated local work or private files.
5. Commit with summary **Add manual-stop voice drafts and shared contact display**, then **Push origin**. Use/merge the patched branch into `main` for automatic checks.
6. In GitHub **Actions**, inspect the NEW check run for that commit. Expected final counts: **151 Node tests**, **72 browser tests**, **5 Edge tests** and all 7 Edge type-checks. Do not rerun an old commit. The prior server-readiness/cleanup CI fixes are retained.
7. Once green, run **Build Windows Android and iPhone apps → Run workflow → iphone**, choosing the updated branch.
8. Successful iPhone output is **iPhone-Unsigned-IPA-Requires-Signing**, containing **Wholesale-Family-3.3.1-UNSIGNED.ipa**. It still requires your Apple signing/provisioning workflow. No signed IPA or macOS build was produced/observed here.

### Windows

Use the preserved **Install-Windows-Desktop-App-Icon.bat** / desktop launcher workflow from the complete source folder. Keep the permanent folder location and existing local-data/backups; do not clear storage. Windows launcher/support files are unchanged. A physical Windows installation was not performed here.

### Android

`Wholesale-Family-3.3.1-Android-UNSIGNED.apk` is a native release build, not directly installable until signed. A compatible update requires the **original private Android signing key**. Do not uninstall an old app or use a new signer to bypass a mismatch. No original private key was available here.

## Required real-device acceptance

Before using this for live bookkeeping, test on Windows and both actual phones with a backed-up shop:

- Slow Telugu/mixed speech, a long pause, Resume status, Stop and Cancel; check every transcript word and unit.
- Missing product/rate/kg, duplicate names in different villages; close/reload/resume a draft; confirm no write until final Save.
- Both box terms with the real pieces per box; compare hand-calculated kg/₹.
- Contacts denied/limited/full permission; review shared import; explicit link; save-unlinked; second activity reuses the same link; other authorized device displays both names; historical ledger/IDs remain unchanged.
- Verify provider Test and updated Edge deployment separately. AI draft → approve → send remains mandatory for any message.

See `TEST_REPORT_3_3_1.md` and `verification/voice-3-3-1/` for measured results and limits. Automated mocks/builds are not proof of live provider delivery, physical microphone accuracy, cross-phone connectivity or Apple signing.
