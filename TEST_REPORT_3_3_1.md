# Wholesale Family 3.3.1 / build 8 — measured verification

This report describes the final source in this package. It is not a guarantee that every possible bug is absent, and does not claim real-device speech or live cloud/provider acceptance.

## Final results actually run

| Check | Observed result | Boundary |
|---|---|---|
| Node/business/PGlite SQL/source/voice-unit suites | **151/151 passed**, 0 skipped | PostgreSQL-engine fixtures, not the user's hosted project |
| Chromium browser regression suite | **72/72 passed**, shell success, 0 skipped | OS speech/native/hosted-service cases are mocks where labeled |
| Supabase Edge entrypoint type-checks | **All 7 passed** | Includes updated claude-agent prompt and shared draft schemas; no deployment |
| Edge crypto/endpoint/review/send-template tests | **5/5 passed** | No actual provider credentials or dispatch |
| Web production bundle | **Passed** | Shared source bundled with native plugin imports |
| Android+iOS Capacitor sync and native configuration | **Passed** | iOS source generation, not Xcode compilation |
| Linux Electron smoke | **Passed** | Login/Settings/version3.3.1/Node isolation/safe IPC; not Windows physical installation |
| Android release assembly plus app release lint | **BUILD SUCCESSFUL**, final incremental run 51 seconds, 610 tasks (45 executed, 565 up-to-date) | JDK21/SDK36; unsigned; no lintVital exclusions |
| Android app lint | **0 errors; 32 warnings remain** | Warnings not suppressed; see XML |
| Selected final APK/web assets | **10/10 byte-identical** | Includes new command, UI and manual-speech modules and updated native bundle |
| APK package/version/API metadata | **com.wholesalefamily.ecosystem / 3.3.1 / code8 / min24 / target36** | Physical install/runtime unobserved |
| APK signature check | **Unsigned, as expected** | DOES NOT VERIFY / missing signing manifest; not directly installable |
| Phone-size popup rendering | **390×844 screenshot inspected; no horizontal overflow** | Chromium/Linux, not a physical iPhone; screenshots use an example draft and save no transaction |
| Dependency graph | **Original third-party lock graph preserved** | Root app version only changed; existing lock-integrity test passes |
| Financial engine, store, business calculations, SQL/RLS and five Windows launcher/support files | **Unchanged** | Explicit source/previous-release comparisons; new draft conversion feeds the existing validated writes |
| CI ownership/readiness guards | **Retained and passing** | No legacy SERVER_PID/trap/kill wrapper, no added retries/test skips to hide failures |

A desktop smoke run attempted concurrently with the heavy database suite timed out opening its first window in this small sandbox. It was rerun alone and passed; the final full browser→desktop sequential check also passed. No code change, timeout increase, retry configuration or skipped assertion was used to label that timeout a pass.

## New coverage

The previous 130 Node cases are retained. **21 new Node cases** cover short command extraction, Telugu digits/aliases, village disambiguation, missing-field detection, total-vs-per-box conversion, rate-unit confirmation, sales-order behavior, payments/expenses/future intentions, quarter/kg piece weights with variable pieces per box, changed packing recalculation, untrusted piece-weight correction, gateway guidance, incomplete AI tool schemas, misspelling suggestions without auto-link, manual-stop browser/native speech, pause restarts, permission denial, cancellation and late final native partials.

The previous 62 browser cases are retained. **10 new browser cases** cover missing-field completion, review/once-only save and exact250kg/₹18,750 math, local draft persistence/profile isolation, manual-stop/pause transcript retention, profile-switch cancellation, pavula packing completion, short payments/expenses, source-weight editing/recalculation, missing-quantity sale, gateway failure diagnosis and incomplete cloud tool output. The existing contact integration test now also verifies contact-name-first/original-business-name/village display and unchanged vendor records.

Existing mocked cloud/three-device/device-theme/contacts permission-import/send-review tests and SQL membership/RLS/consent/once-only-send/financial tests still run. A confirmed contact alias is presentation/lookup metadata, not a ledger merge. Fuzzy candidates require explicit contact/number confirmation.

## Feature safety decisions

- Pauses never post transactions. Only user Stop interprets captured words; final Save is still a separate action.
- The device/browser recognizer can stop a segment. The adapter requests restart, retains prior words and displays Resume status; it does not claim gapless unlimited OS capture. Native Stop waits a bounded final-result window of about two seconds.
- Missing/ambiguous price, product, person, packing count and unit facts go to a popup. No customary rate/box weight is invented. Per-box/piece prices must be converted to the financial engine's explicit per-kg input; no unapproved interpretation is added.
- Pavula=0.25kg/piece, kegila=1kg/piece, NOT whole-box weights. Variable piece counts are asked for each incomplete command, not automatically learned from one transaction.
- Known short purchase/sale/payment/expense patterns can run locally without cloud AI. Other existing supported tools still require their available parser/provider. This is not a claim that arbitrary voice writes now work for every app module.
- Financial writes still use createPurchase/createOrder/recordPayment/addExpense and existing validations. Ammakam creates an order draft; it does not bypass stock or mark delivery completed.
- One unfinished command is kept locally per member/shop on the current device. It is not a multi-draft synced inbox or a backup. Switching profiles does not expose another profile's draft.
- Contact import is authorized, reviewed and explicitly shared with the same shop. No phone-book write. No background message send. SMS/WhatsApp consent and per-message recipient/wording approval remain separate.
- Local parsing is not mislabeled cloud success. Cloud failures provide categorized advice; actual provider configuration/deployment still needs the user's account/operator.

## Android artifact

`Wholesale-Family-3.3.1-Android-UNSIGNED.apk`

- Size: **6,479,517 bytes**.
- SHA256: **78eb4108a3c7af7c0537de77f11322e9fcfbb0a42f7b954169caebc3fde24090**.
- Android application ID unchanged; versionCode8/versionName3.3.1, minAPI24/target36.
- Build includes app/plugin release vital lint and separate `:app:lintRelease`. Final warnings:32, zero errors. Warnings concern manifest ordering, Android backup guidance, newer available Gradle/dependency versions, template resources and icon/splash shape/density/duplicates. They are documented, not suppressed or disguised as zero-warning results.
- Original private signing key is absent. The file cannot install directly. An in-place update requires the original signing identity; never uninstall/clear unsynced data to bypass a signer mismatch.

## Still unverified / requires actual devices or private operator access

- Physical Windows/Android/iPhone slow Telugu recognition, restart gaps, long pauses, OS errors, microphone/contacts denial/limited/full permissions, device voice quality, notification/sharing/printing/biometrics.
- The user's actual shared backend deployment, signed-in shop membership, physical multi-device contact/name synchronization and live cloud connectivity.
- Real AI model/API-format/host/credit compatibility, updated claude-agent deployment, Drive access, live SMS/WhatsApp delivery or any paid request. No actual API key was supplied or used.
- macOS/Xcode compilation, Apple signing/provisioning, IPA packaging, iPhone sideload/renewal. The source/workflow is included; a successful source sync is not an iPhone build.
- The user's NEW GitHub Actions run. Nothing was pushed remotely by this assistant.

No live financial record, membership, backend secret or signing key was changed here. No destructive reset, shop creation, migration deployment, silent recipient guess, automatic financial save or unattended message send occurred. Follow `START_HERE_3_3_1.md` and its real-device acceptance checklist before live use.
