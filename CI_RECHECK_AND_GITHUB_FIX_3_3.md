> Historical 3.3 baseline report/instructions. For the current **3.3.1 / build8 voice update**, start with `START_HERE_3_3_1.md` and `TEST_REPORT_3_3_1.md` (151 Node /72 browser tests).

# Wholesale Family 3.3 — complete CI recheck and safe GitHub update

## What your latest log means

**62 passed** means the browser tests succeeded. The subsequent `kill: (...) - No such process` came from the legacy shell cleanup, not a failed app assertion. Playwright already owns and stops its test server. Keeping the old `SERVER_PID` / `trap "kill $SERVER_PID" EXIT` wrapper creates two server owners and can turn successful tests into a failed job.

The corrected workflow has one browser step:

```yaml
      - name: Browser tests (Playwright starts and waits for the app server)
        run: npm run test:browser
```

There is no background Python command, `SERVER_PID`, `trap` or `kill` anywhere in `.github/workflows/test.yml`. Do not merely add `|| true` to hide cleanup errors. Replace the stale workflow with the included version.

## Changes included together

1. `playwright.config.js` — Playwright starts Python, waits for an HTTP response on port 5173 (up to 60 seconds), and shuts it down. CI requires a fresh server. Local development can reuse an existing server.
2. `.github/workflows/test.yml` — removes the old background-server/kill wrapper; retains Node/database tests, web build, browser suite and Deno checks/tests.
3. `tests/browser/integrations32.spec.js` — retains the earlier contact-save synchronization fix, exact recipient/consent checks and deliberately delayed mock-save regression.
4. `tests/ci-workflow.test.js` — five new regression checks. In particular, `npm test` now rejects a mixed/legacy server-ownership workflow before browser tests run.

No app JavaScript, financial calculations, database rules, IDs, memberships, secrets, native source, dependencies or working Windows launchers were changed by this CI repair. The source checksum note was refreshed from a stale 3.2 reference; the included report and handbook were updated with actual recheck results.

## Recheck results actually observed

| Check | Result |
|---|---|
| Node / PGlite database / source regressions | **130/130 passed** |
| Chromium browser suite, `CI=true npm run test:browser` | **62/62 passed; shell exit code 0** |
| Old shell-workflow regression | **Correctly rejected by the new guard** |
| Previously failing route test from a cold server | **Passed** |
| Earlier startup stress run, 3-second intentional server delay | **62/62 passed** |
| Seven Supabase Edge Function entrypoints | **All type-checks passed** |
| Edge crypto / endpoint / approval / template policy tests | **5/5 passed** |
| Web production bundle and Android/iOS source sync/configuration | **Passed** |
| Linux Electron desktop launch/login/Settings/Node isolation | **Passed** |
| Android `assembleRelease`, including release vital lint | **BUILD SUCCESSFUL**, 566 tasks; none of the lintVital tasks excluded |
| Android `:app:lintRelease` | **BUILD SUCCESSFUL**, zero errors, **32 warnings remain** |
| Production dependency advisory check (`npm audit --omit=dev`) | **0 reported vulnerabilities**, exit code 0; advisory coverage is not a security guarantee |
| All three workflow YAML files; package/config JSON and iOS version plist | **Parse/version checks passed** |
| Nine selected APK/web-bundle assets | **9/9 byte-identical** |
| Five prior working Windows launcher/support files | **Unchanged from delivered 3.2** |

The Android warnings concern manifest ordering, Android backup-configuration guidance, newer available build/dependency versions, unused template resources, and icon/splash sizing/duplicates. They were not suppressed. Passing lint does not imply there are no warnings or that every possible bug has been found. Avoiding an unrelated dependency/native rewrite preserves the working app and lockfile.

Detailed logs and Android lint XML are included in `verification/ci-recheck/`. The rebuilt unsigned APK is byte-identical to the previous 3.3 APK (SHA256 `07bf7d4ed0e109efac26df8b59d4f0aeab06fca2f68289b7652e564e1bf50be0`); no new APK is needed for these test-only changes.

## Update your existing repository — novice-safe steps

1. Download the NEW complete-source ZIP provided with this report. Do not reuse the earlier ZIP or an old extracted patch.
2. In Windows Explorer, right-click it, choose **Extract All**, then open its `wholesale-family-3.3` folder.
3. Open **GitHub Desktop**. Select **wholesale-family-iphone**, not your unrelated app. Click **Repository > Show in Explorer**.
4. Replace the repository's **`playwright.config.js`** with the extracted file of that name.
5. Open the extracted **`.github > workflows`** folder. Copy **`test.yml`** into the repository's **`.github > workflows`** folder. Choose **Replace**. Preserve `build-apps.yml` and your other workflows; do not replace/delete the entire directory.
6. Copy extracted **`tests > browser > integrations32.spec.js`** to the same location in the repository; replace it.
7. Copy extracted **`tests > ci-workflow.test.js`** into the repository's **`tests`** folder. This is a new file.
8. These four files are the complete CI repair. If you previously applied part of it, GitHub Desktop may show fewer changed files, but `test.yml` must no longer have the old wrapper. Other updated release docs/verification files in the complete source are optional to copy to your repository; they are not required for CI.
9. In GitHub Desktop, open the diff for **`.github/workflows/test.yml`**. Confirm the deleted red lines include `SERVER_PID`, `trap` and `kill`, and the browser step is the short step shown above. If that workflow isn't listed because it already matches, open the file and verify it directly.
10. Review all selected changes. Leave unrelated work unchecked and review it separately. Enter commit summary **Fix CI server ownership and add regression checks**. Click **Commit to [branch]**, then **Push origin**.
11. If using a non-main branch, merge into `main` for the automatic check, or manually run **Test wholesale ecosystem** on the patched branch. Do not paste private keys, Apple credentials, backups or service-role secrets into GitHub.
12. Open GitHub **Actions > Test wholesale ecosystem**. Inspect the **new run for the new commit**. Check its commit/branch at the top. **Do not use Re-run jobs on the old failed run**: that reuses the old commit/workflow.
13. The `npm test` step should report **130 passed**. The browser step should report **62 passed** and end successfully without a shell `kill` error. Edge checks/tests must pass afterward before the overall check is green.
14. After that new check succeeds, select **Build Windows Android and iPhone apps > Run workflow**. Choose the branch with these corrections, platform **iphone**, then **Run workflow**.
15. When the iPhone build succeeds, download **iPhone-Unsigned-IPA-Requires-Signing** under that run's Artifacts. The IPA still requires Apple signing; this test repair does not sign or install it.

## Limits and data safety

This is a rerun of all available project automated test suites and the additional build/static checks listed above, not proof that every possible bug is absent. No remote GitHub files were edited or pushed here. The user's new remote check/iPhone Xcode build must still be observed.

Physical Windows/Android/iPhone behavior, Apple signing/provisioning/renewal, actual contacts/voice/notifications, hosted SQL/function deployment, real multi-device sync, Drive authorization/backups and provider delivery require the real devices/accounts. Tests labeled mock remain mocks. No real contacts, shop transactions, live API sends, destructive resets, membership recreation or migration deployment occurred during this recheck. Do not uninstall an app, clear its storage or replace its shop to fix a CI failure.
