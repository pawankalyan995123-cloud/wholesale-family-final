# Wholesale Family 3.2 verification report

## Observed checks

| Check | Observed result | What it does NOT prove |
|---|---|---|
| Node / PostgreSQL-engine suite | **122/122 passed** | Not a deployment to the user's Supabase project |
| Chromium browser regression | **53/53 passed** | Hosted endpoints/native plugins in relevant cases are mocks, not real services/devices |
| Deno Edge Function type-check | **All seven functions pass** | Not a live gateway, Drive or provider call |
| Deno encryption/security tests | **3/3 passed** | Not a production key recovery/security certification |
| Capacitor Android/iOS synchronization | **Passed** with contacts8.0.0 and existing plugins | Not iPhone compilation/signing or actual phone permissions |
| Electron Linux smoke | **Passed**: launch, owner/Admin login, isolated Node, version3.2.0 IPC, Settings | Not Windows BAT execution on a physical Windows PC |
| Preview | HTTP200 on port8080 for app and main script | Local preview is not a hosted backend connection |
| Android release compilation | See build result below | Unsigned compilation cannot make a compatible signed update or prove runtime behavior |

## Scope of financial/database tests

Real SQL executes in PGlite (PostgreSQL engine). Tests cover fresh schema001–009, rerunnable additive migrations, authenticated shop/device permissions, isolation of encrypted providers, contacts import dedupe/outsider denial, stable party link and recipient consent handling, settings revision conflict, committed-event outbox dedupe, service-only once-only dispatch claims, audited amendments and rollback.

Purchase amendment test:1250kg / INR67500 ->1000kg / INR55000 with INR20000 paid and200 reserved preserves existing IDs/payment history and leaves800 available. Order amendment reservation changes are recomputed. Stale revision, completed/delivered locks, invalid protected fields, overpayment/insufficient-stock conditions covered by the tests cannot silently commit the tested changes. This is substantial regression coverage, not a proof of every possible financial edge case or external ledger correctness.

The browser amendment test requires a reason, permits confirmation cancel with no request, and sends only an approved revision-checked patch without rewriting party/payment identities. Financial and browser regressions also exercise existing GST, delivery/cancel, corrections, reports, imports, backup and member permissions.

## New browser checks

- Typing an unmatched selector search does not silently save against a different vendor.
- Telugu briefing requests te-IN even with English interface; visible Stop invokes the mocked native Stop.
- Contact import shows explicit shared-shop/privacy and limited-access review; confirms normalized number; contact lookup/recipient confirmation preserves business names/village. Actual iOS limited-contact permission remains to be tested on-device.
- Admin independently saves Telugu and English message language; manual-first remains false for automatic sending.
- A custom-compatible provider key goes only into an authenticated backend mock request and is absent from localStorage/rendered settings afterward.
- Theme preview/cancel/targeted-save isolation works. Existing phone viewport/navigation/editor/shared-renderer tests remain green.
- CSV downloads are available on contacts/messages/Ideas/vendor/purchase routes rather than unsupported toolbar actions. XLSX ZIP tests verify Telugu/numeric cells, escaped formula-safe text, bold/frozen headers, widths and filter-table markup. CSV tests retain union columns, safe headers/Telugu and numeric negative cash.
- Separate browser contexts synchronize records and targeted settings through a mocked hosted service. This is NOT physical multi-device acceptance.

## Bugs found and fixed during final regression

1. The contact import mock matched the import RPC as the table name and swallowed the request. Fixed exact REST table matching; no import assertion removed.
2. A real duplicate contact-results DOM ID made the contact-link popup search target the background directory. Link popup now has its own query/results IDs and selection context.
3. App entry overwrote a verified sync result with Checking cloud. Preserve the last actual cloud status while still distinguishing pending/conflict/offline; no forced success label.
4. Existing hosted mocks lacked new RLS tables; added their expected endpoints, retained all cross-device assertions.
5. Reused existing ShopCloud polling/Realtime for integration invalidations instead of a competing standalone timer/client.
6. A targeted contacts8.0.0 Swift availability patch guards iOS18 limited authorization while retaining iOS15 deployment support; idempotence/fail-on-upstream-change is unit-tested, but Xcode compilation remains unverified.
7. Speech selection prefers matching OS voices advertised enhanced/premium/natural when available; tests verify language isolation. This does not measure voice quality.
8. Final visual inspection found the new surface font stack bypassed the bundled Telugu font; restored the bundled fallback and added a font-load regression test.
9. Table toolbar now supports actual XLSX/CSV datasets for messages/Ideas and no unsupported dashboard table action; CSV union columns retain separate billed/cash fields.

## Android build and signing boundary

The earlier build environment cache and original private debug keystore did not survive the restored workspace. The old APK still exists, but its public signing certificate cannot recover the missing private key. Expected previous certificate SHA256:

`7b4b5db17296b0bdd3ed9e2c9a18056a8c9c4116a4b2b32cd4c5a625006654cd`

Do NOT generate a different signer and pretend it is a safe in-place update. Do NOT uninstall an app containing unsynced records to bypass the signature check. A compatible3.2 update must be signed with the original key. Source/CI now intentionally produce an unsigned release artifact for explicit original-key signing.

**Final build: SUCCESSFUL**,470 actionable tasks (164 executed,306 up-to-date),42seconds for the final incremental assembly. Earlier attempts exceeded the2GB sandbox memory budget. Final packaging used JDK21/SDK36, one worker, in-process Kotlin and bounded JVM; **Android lintVital tasks were excluded** to fit memory. This is compilation/packaging evidence, not a completed Android lint review or physical runtime test.

Artifact: `Wholesale-Family-3.2.0-Android-UNSIGNED.apk`,6,461,335 bytes. AAPT confirms package com.wholesalefamily.ecosystem, version3.2.0/code6, minimum24/target36. Seven packaged shared JS/CSS/service-worker files match the final tested source byte-for-byte, including the Telugu font fallback, voice selector, entry/export tools and contact/messaging UI. SHA256:

`0c07413cb2611cbb3fd59afb910587649fbba719b18d3de0d9097e03b3d876e2`

It is UNSIGNED and **cannot be installed directly**. Original-key signing is still required for a compatible in-place update. No physical Android runtime is claimed.

## Explicitly unverified / requires private operator or device access

- Applying SQL/functions/secrets in the actual existing hosted Supabase project; existing project/data/connection were not touched.
- Real address-book authorization/import on Android/iPhone (including denied/limited/full permission and shared privacy acceptance).
- Device Telugu voice availability/quality, microphone, notifications, biometrics, attachment/share/print behavior.
- Live AI/gateway compatibility, paid provider account/approved Meta templates, WhatsApp/SMS send/acceptance/delivery, Drive OAuth/backups.
- Physical Windows BAT install/shortcut for this exact3.2 folder. The prior user-confirmed launcher code remains and static launcher tests pass; Linux Electron smoke is separate evidence.
- Any macOS/Xcode compile, signed IPA, Apple provisioning, iPhone install/renew or physical cross-device acceptance.
- Android compatible signed update until the original signing key is supplied privately to the operator/build system.

No connected apps/accounts were available. No database reset, reprovisioning, credential disclosure, real chargeable provider send or historical-ID rewrite was performed. Guides provide same-shop upgrade, native signing/pairing and safe acceptance steps; the remaining live steps must not be inferred from automated checks.
