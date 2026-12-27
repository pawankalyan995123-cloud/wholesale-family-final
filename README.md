# Wholesale Family 3.4.0 — current complete release

Start with **[START_HERE_3_4.md](START_HERE_3_4.md)** and **[TEST_REPORT_3_4.md](TEST_REPORT_3_4.md)**, or **SETUP_INSTALLATION_GUIDE_3_4.html**. Native build9. Includes the working **Install-Windows-Desktop-App-Icon.bat**, Android/iPhone source and native build workflows. Back up first; keep the same shop and signing identities. Backend deployment is separate. This guide overrides old version numbers, mic-tab instructions and member-synced dashboard descriptions below. New phone navigation has four tabs plus separate keyboard-first Enter command; layouts are device-local. Rose is additional and Admin-selected.

---

## Historical setup notes (not the current release specification)

# Wholesale Family3.3 — current repair release

Start with **REPAIR_AND_INSTALL_3_3.md**, **PHONE_INSTALL_AND_CONNECTION_GUIDE_3_3.md** and **TEST_REPORT_3_3.md**, or the offline **SETUP_INSTALLATION_GUIDE.html**. Windows: **Install-Windows-Desktop-App-Icon.bat**. Backend is NOT deployed by installing the app. Preserve the existing shop; no reset. Message sending is review-and-approve EVERY time; old automatic instructions below are historical and superseded.

---

# Wholesale Family 3.2.0

An additive upgrade of the existing shared wholesale shop: one shared renderer across native Windows Electron, Android and native iPhone projects. Preserve existing financial IDs, balances, stock rules, members, Ideas, backups, Drive and secure same-shop pairing. Do not reset/reinitialize an existing shop.

## Start here

0. **SETUP_INSTALLATION_GUIDE.html** — offline readable combined3.2 handbook (also printable).
1. **UPGRADE_AND_SETUP_3_2.md** — backups, correct same-shop SQL update, all seven backend deploy commands, encryption/master-key setup, settings and live acceptance checks.
2. **PHONE_INSTALL_AND_CONNECTION_GUIDE_3_2.md** — Android signer safety, native iPhone device build/sign/install/renew, member invitations and physical verification.
3. **TEST_REPORT_3_2.md** — results actually observed, limitations and outstanding operator/device checks.
4. **WHATS_NEW_3_2.md** — concise feature summary.

Historical3.1/3.0 guides and logs remain in the source for context. Their old migration counts, test counts and artifact names do not describe this3.2 release; use the documents above first.

## Windows desktop

Extract the entire folder to a permanent location, then double-click **Install-Windows-Desktop-App-Icon.bat**. The previously working BAT/PowerShell launcher is retained; it installs locked dependencies and the required Electron runtime, builds assets and creates a desktop shortcut. Keep this source folder. Node22.12+ and first-install internet are required. This is a desktop Electron app, not a PWA/website substitute. No oversized standalone EXE is bundled. Never clear existing shop data to repair setup.

## Upgrade existing cloud — not fresh provisioning

- Existing3.1 backend001–007: `UPDATE_EXISTING_3_1.sql` (008–009).
- Existing3.0 backend001–004: `UPDATE_EXISTING_3_0.sql` (005–009).
- Back up first; confirm the SAME project in SQL Editor. Deploy all seven functions per the3.2 guide or `Deploy-3-2-Backend.bat`. That BAT deploys functions only; it does not run SQL or alter secrets.
- Never run setup-shop.sql / supabase db reset against the current initialized shop. Fresh schema/provisioning files are for a genuinely empty new project only.
- New backend integration credentials need the private INTEGRATION_MASTER_KEY and exact custom-host allowlist. No keys or shop data are included.

## Main3.2 features

- Responsive Light/Dark/System glass/surface settings; Admin-only targeted appearance and shared live-preview renderer. Per-member language, accessibility, home and navigation pins remain.
- Typed/searchable entry selectors; eligible Admin posted-record amendments with reason/confirmation, revision checks and before/after audit. Locked/completed records use reversal/adjustment.
- Telugu briefing independent of interface language, with Stop and supported device voice/fallback reporting; no Siri-quality claim.
- Explicit permission/review/shared-shop contact import; original phone identity stays separate from business aliases/village; stable explicitly confirmed links, save-unlinked and no fuzzy ledger merges.
- Manual-first WhatsApp/SMS review; Admin Telugu/English sending-language selection separate from UI language. Optional paid channel/provider automation only after explicit setup/recipient consent. No duplicate automatic retry after unknown results and no closed-app scheduler promise.
- Multiple Claude/Anthropic/OpenAI/custom-compatible AI profiles with server-encrypted credentials, test/edit/remove and one explicit active provider. No prefix-based rejection or silent paid fallback.
- Truthful ecosystem identity versus pending/offline/error/synced status. Readable real XLSX and CSV tables, retaining separate billed amounts/cash payments.

## Development

Node>=22.12; `npm ci`; `npm test`; browser tests against port5173 after `npx playwright install --with-deps chromium`; `npm run build:web`; `npm run native:sync`; `python scripts/configure-native.py` (Pillow required). Deno checks/tests and exact platform commands are in the guide. Use `npm run build:release` for the bounded source ZIP, not installer generation.

Native iPhone requires compatible Xcode/macOS or the supplied hosted workflow and Apple signing. Android in-place upgrades require the same signing key as the installed APK; the previous private signing key is not included or recoverable here. Do not uninstall unsynced apps to bypass signature mismatches.

No live Supabase/provider/Drive or physical phone success is inferred from builds, mocks or browser tests. Optional API/messaging provider and hosted build usage can cost money; explicitly review provider/quota terms before enabling them.
