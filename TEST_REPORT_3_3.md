> Historical 3.3 baseline report/instructions. For the current **3.3.1 / build8 voice update**, start with `START_HERE_3_3_1.md` and `TEST_REPORT_3_3_1.md` (151 Node /72 browser tests).

# Wholesale Family3.3 — verification and release boundaries

Source3.3.0; Android/iOS build7. This report describes tests actually run against this repair, not a deployment to your existing shop and not a guarantee that every possible bug is absent.

## Latest CI repair and complete automated recheck

Read `CI_RECHECK_AND_GITHUB_FIX_3_3.md` for the exact GitHub Desktop update steps and full results. This refreshed complete-source package includes ALL CI fixes together, not just the contact test. The user's latest log had **62 browser passes** followed by an obsolete shell `kill` cleanup failure. Replace `.github/workflows/test.yml` as well as `playwright.config.js`: Playwright is now the only test-server owner, waits for HTTP readiness and handles cleanup. The workflow must not retain `SERVER_PID`, `trap` or `kill`.

Five added Node regression checks reject that legacy/mixed workflow, verify matching readiness/navigation addresses and startup prerequisites, require a fresh CI server and prohibit using retries/shell-success fallbacks to hide test failures. The guard was tested against the old workflow and correctly failed it. The final current suite passes **130/130 Node tests, 62/62 browser tests with shell exit code 0, 5/5 Edge tests, and all 7 Edge type-checks**. A separate deliberate 3-second startup-delay run also passed all 62 browser tests.

Web build, native sync/configuration, Linux Electron smoke, Android release assembly **without lintVital exclusions**, and a separate `:app:lintRelease` run all succeeded. Android lint reported **zero errors and 32 warnings**, retained in `verification/ci-recheck/android-lint-results.xml`; these concern manifest ordering/backup guidance, upgrade suggestions, unused template resources, and icon/splash warnings. Production `npm audit --omit=dev` reported zero advisory vulnerabilities; this is not a comprehensive security audit. All three workflow YAML files parse. Nine selected APK assets match the web bundle; five Windows launchers/support files remain unchanged. No application/financial/backend/native/dependency code was changed for this CI repair.

The APK hash/size below are unchanged: rebuilding produced the exact previously delivered 3.3 APK. New logs in `verification/ci-recheck/` supersede earlier verification output for rerun checks. GitHub's new remote check, macOS/Xcode and physical-device/live-service acceptance remain unobserved here.

## Observed final results

| Check | Result | Boundary |
|---|---|---|
| Node / PostgreSQL-engine tests | **130/130 passed** | SQL executes in PGlite, not the user's hosted project |
| Chromium browser regressions | **62/62 passed** | Relevant hosted services, native plugins and multi-device contexts are mocks |
| Deno type-check | **All7 Edge Functions passed** | Not runtime deployment/provider access |
| Deno encryption / send-policy / WhatsApp-template tests | **5/5 passed** | No real credential or message was used |
| Capacitor Android+iOS sync / targeted contacts Swift patch | **Passed** | iOS source synchronization is not Xcode compilation |
| Linux Electron smoke | **Passed** | Launch, local Admin login, sandbox/Node isolation, version3.3.0 IPC, Settings; not a physical Windows BAT run |
| Windows launcher preservation | **5/5 files byte-identical to delivered3.2** | These are the prior user-confirmed launchers; physical execution of this exact folder remains unobserved |
| Android release assembly | **Successful** | JDK21/SDK36; unsigned; latest recheck includes release vital lint |
| Android app release lint | **Successful: 0 errors, 32 warnings** | Warnings retained and reported; not a physical-device/security guarantee |
| Production dependency advisory audit | **0 reported vulnerabilities** | npm audit --omit=dev; advisory coverage only |
| APK asset integrity | **9/9 selected final shared/bundled assets match** | Not physical Android runtime |
| Preview8080 | **HTTP200; serves cache3.3.0** | Preview is not evidence of a connected hosted backend |

Final test/build output is included in `verification/`. The offline installation handbook contains this report and both current guides. Historical3.2 reports remain historical and are not used as evidence for modified3.3 behavior.

## New repair regressions

Nine new browser cases supplement the existing53:

1. Three isolated browser contexts model Windows plus two phones on the SAME member. Each device keeps its independently targeted theme through metadata polling and reload. Selecting member defaults clears the last phone target. An unsaved preview survives longer than the reported3-second reversion and Cancel restores the saved state. Mock writes verify only the intended device IDs changed.
2. Claude/Anthropic, OpenAI and Custom provider cards remain visible without backend configuration. A test credential cannot be persisted in local preferences.
3. A missing deployed integration function shows same-shop repair guidance without hiding provider entry or Telugu/English message settings.
4. First unmatched financial activity waits behind another form, then opens a searchable contact chooser. A different phone-contact name can be explicitly linked by number. The next activity reuses it without another prompt; business name/village stay separate.
5.501 OS-authorized mock contacts import across batches only after privacy/permission/review controls. This is NOT a test of any real phone's limited/full permission behavior.
6. Separate linked/synced indicators pulse green only in the tested corresponding states; offline cloud becomes non-green; reduced-motion disables pulses. Cached authorized linkage is explicitly distinct from current online sync or another phone's presence.
7. AI wording only drafts. No provider dispatch occurs until confirmation. If the link changes, the UI submits the number that was actually reviewed; backend rejection requires reopening rather than silently redirecting the message.
8. WhatsApp preview displays the complete mock approved template wording before approval. Opening preview sends nothing. Approved dispatch submits the full reviewed text and exact recipient.
9. Mobile folders open actual business routes; transient notices remain within the390px viewport. Visual inspection caught and repaired an inherited toast transform that otherwise clipped notices offscreen.

The contact-link async completion now closes only its own modal, not a newly opened form. Browser fixtures wait for mock session enrollment before unlocking Admin, avoiding a restore/unlock timing race. An initial simultaneous full Android compilation/browser run exhausted the small sandbox's available memory and timed out; the browser suite was rerun after compilation and all final62 passed. The final source does not depend on a fake success badge, hidden provider control or removed financial assertion.

## SQL010 and financial/security coverage

Tests load001–010 on the PostgreSQL engine and rerun the additive008/009/010 migrations. SQL010 preserves the financial snapshot/revision while enforcing manual review. It disables the old `claim_outbox` path even for a legacy unattended backend. Automatic=true settings are rejected; no polling path dispatches messages.

The new reviewed claim is service-role-only, requires an authorized same-shop reviewer, exact linked phone still present in the imported contact, channel-specific consent and draft status. Tests cover unauthorized caller/reviewer, wrong current number, consent withdrawal, once-only atomic claim and reviewer/time/body audit. A separate legacy008 claim regression temporarily installs the old function only inside the isolated test database, then010 is restored and explicitly tested; it is not retained in the final install schema.

Existing financial tests remain: purchases/stock/reservations, GST, orders/delivery/cancel, payments/refunds/returns, typed edits with reason and expected revision, protected posted records, overpayment/insufficient stock rejection, RLS/member isolation, backup/import, XLSX schema/number cells/headers/formula escaping and separate billed/cash/balance exports. Audit/reversal controls remain; the repair does not add arbitrary unrestricted ledger editing.

Deno checks verify shop/provider-scoped AES-GCM ciphertext, failure without a master key, rejection of unsafe/non-allowlisted endpoints, explicit one-draft/recipient/wording approval, length limits and rejection of old process/unattended actions. WhatsApp template tests reject unapproved/wrong-language templates, unreviewed header/footer/button components, extra parameters and changes to fixed wording. Actual Meta setup needs approved template IDs and token permission to retrieve template details; unsupported structures fail closed, while manual composition remains separate.

## Android artifact

`Wholesale-Family-3.3.0-Android-UNSIGNED.apk`

- Size: **6,468,707 bytes**.
- Package: `com.wholesalefamily.ecosystem`.
- Version: **3.3.0/code7**, minimum API24, target/compile36.
- SHA256: `07bf7d4ed0e109efac26df8b59d4f0aeab06fca2f68289b7652e564e1bf50be0`.
- Latest recheck: **566 actionable tasks; 124 executed/442 up-to-date; BUILD SUCCESSFUL in 1m1s**. Includes release vital lint. Separate app `lintRelease`:482 tasks,46 executed/436 up-to-date,1m14s; zero errors and32 warnings. Prior release packaging was470 tasks with vital lint excluded; it is superseded by this recheck.
- Memory-bounded build used one worker, in-process Kotlin,640MB heap/320MB metaspace/SerialGC. **No lintVital task exclusions in the latest build.** A separate app release-lint task also passed with32 warnings. Neither build/lint nor mock tests are a full security review or physical-device verification.
- `apksigner verify` confirms it is NOT signed (`DOES NOT VERIFY`, missing signing manifest). It **cannot install directly** and is not a compatible in-place update until signed with the original private key.
- Final packaged app.js, redesign.js, integrations-ui.js, integration-rules.js, connection-status.js, native bridge bundle, workspace.css, sw.js and index.html match the final web bundle byte-for-byte.

Previous Android certificate expected for the earlier supplied app: `7b4b5db17296b0bdd3ed9e2c9a18056a8c9c4116a4b2b32cd4c5a625006654cd`. The private key is absent. Its public certificate cannot recover it. Do not generate a new signer and pretend it updates the old installation. Do not uninstall or clear unsynced records to bypass a mismatch.

## Explicitly not observed / still requires private operator or device access

- Hosted SQL/function/secret deployment in the user's actual existing Supabase project. Installing3.3 alone does not repair an undeployed008/009/010 backend. The guide chooses updates by installed backend migrations, not app version.
- Physical Windows installation of this exact3.3 folder, physical three-device themes/sync, or Android runtime/permissions.
- Any macOS/Xcode compilation, signed IPA, Apple provisioning, iPhone install/renewal, real iPhone contacts authorization or signed native runtime.
- Real contacts denial/limited/full permission, native microphone, Telugu OS voice availability/quality, notifications, biometrics, attachments/sharing/printing. The best supported OS Telugu voice and Stop are retained; identical Siri voice is not promised.
- Live custom gateway/OpenAI/Anthropic compatibility, API credits, Drive OAuth/backups, provider charges, WhatsApp template approval or SMS/WhatsApp delivery. Provider acceptance is not delivery/read status. No automatic retry is added for ambiguous dispatch.
- Pixel-identical screenshot reproduction or identical OS font/icon rendering. Included3.3 screenshots are rendered from the actual empty local app in Chromium/Linux; not from physical phones and not connected accounts. Missing Linux emoji fonts may show fallback glyphs. Real financial metrics were not replaced by sample figures.

No connected account, real API key, Apple credential, service-role key, actual phone address book or original Android signing key was supplied. No live deployment, paid send, database reset, reprovisioning, destructive financial replacement or historical-ID rewrite was performed. Back up, follow REPAIR_AND_INSTALL_3_3.md, then perform its physical acceptance checklist before relying on live services.
