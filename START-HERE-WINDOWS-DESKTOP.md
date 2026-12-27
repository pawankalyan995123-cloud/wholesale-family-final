> Current release:3.2.0. Read UPGRADE_AND_SETUP_3_2.md and TEST_REPORT_3_2.md first. Retained Windows launcher; no real Windows execution of this exact release is claimed.

# Wholesale Family 3.2 — Windows source desktop setup

## What this package is
The complete existing 3.2 source/setup project, with revised Windows desktop launchers. It includes the shared app, Electron desktop code, Android/iOS source projects, SQL migrations, Edge Functions, workflows, guides and tests. It does NOT contain a precompiled Windows EXE, preinstalled dependencies, SDKs, signing keys, shop credentials or personal financial records. Native mobile builds still need their platform tools.

The previous chat exceeded its 128 MB saved-workspace limit with a large installer bundle. This source package avoids the large EXE. It downloads the Electron runtime and locked npm dependencies onto YOUR computer on first setup. This is the same Electron app architecture, not a browser shortcut or a hosted website.

## Requirements for this Windows launcher
- A supported 64-bit Windows PC (Windows 10/11; keep your OS supported and updated).
- Node.js 22.12 or newer, including npm and the installer option to add it to PATH. Download from https://nodejs.org/ . A currently supported compatible LTS release is recommended. The launcher's check rejects older Node versions.
- Built-in Windows PowerShell and permission to run the supplied scripts. If organization policy blocks scripts, contact your administrator; do not disable organizational security controls. Launchers use a process-only execution-policy setting, not a permanent machine policy change.
- Working internet for npm dependencies/Electron download on initial setup and when the lockfile changes. Normal cloud/AI/Drive features also need internet and their existing authorization.
- Several GB of free disk space is advisable for dependencies and build files, plus your own documents/backups. This small ZIP does not represent installed disk usage.
- Write access to the extracted folder and your desktop. Running this project as Administrator is not normally required. Installing Node.js itself may require administrator approval depending on your PC.

## Exact steps
1. In your EXISTING app, finish cloud sync and make verified backups. Do not uninstall it or clear data.
2. Download the new complete-source ZIP. Right-click it and choose **Extract All**. Do not run a BAT from the ZIP preview.
3. Move the extracted `wholesale-family-3.2` folder to a permanent simple location, for example `C:\Users\YOUR-NAME\Wholesale-Family-3.2`. Do not move it after making the shortcut. Avoid a temporary or network folder.
4. Install Node.js if needed, with npm and Add to PATH enabled. Close any old command/PowerShell windows afterwards so new windows receive PATH changes.
5. Open the extracted project folder. You should see `package.json`, `scripts`, `desktop`, and the desktop BAT files together.
6. Double-click **Check-Windows-Requirements.bat**. Read the result. This only checks prerequisites; it does not launch the app. The window deliberately stays open. Close it when done.
7. Double-click **Install-Windows-Desktop-App-Icon.bat**. It checks files/Node/npm; runs `npm ci` if dependencies are not ready; builds the web assets; then creates your desktop shortcut. The first run may take several minutes. Wait for **SETUP COMPLETE**. It does NOT open the app automatically. If a previous desktop shortcut exists, the helper preserves a copy before replacing it.
8. Close the setup window after success. Double-click the **Wholesale Family** desktop shortcut, or double-click **Open-Wholesale-Family.bat** in the project folder.
9. A console stays open while the application runs and after it exits so errors are readable. Do not close that console while using the app. Close it after finishing.
10. Connect to the SAME existing authorized shop if a sign-in/connection is needed. A source-based Electron run may use a different local data/session location than the installed app. This package does not automatically copy unsynced desktop data. Do NOT initialize your shop again just because the new launch starts at the profile/setup screen.

## If double-clicking still does not work
Open the extracted project folder in File Explorer, click its address bar, type `cmd`, then press Enter. In the command window type:

```bat
powershell.exe -NoLogo -NoProfile -NoExit -ExecutionPolicy Bypass -File ".\scripts\windows-desktop.ps1" -Mode Setup
```

This keeps PowerShell open even when setup fails. Send the exact visible error or a screenshot. Do not repeatedly reinstall the shop.

The setup saves a timestamped log in:

```text
%LOCALAPPDATA%\WholesaleFamily-Launcher-Logs
```

Press Windows+R, paste that path and press Enter. Send the newest `Desktop-...-Setup.txt` or `Desktop-...-Launch.txt`. Review logs for personal information before sharing. If PowerShell is blocked before the script starts, no log may exist: send the displayed policy/error message instead.

### Common results
- **Node.js/npm not found:** install Node.js with npm/PATH, close windows and rerun. In a fresh Command Prompt, `node --version` and `npm.cmd --version` should work.
- **Node too old:** install a compatible Node version, reopen the command window and confirm the new version is on PATH.
- **Missing project files:** extract the entire ZIP. Do not copy only the BAT to the desktop.
- **npm/Electron download/network error:** keep the full message/log; check your internet and authorized proxy configuration. Do not disable antivirus or install unknown packages. Setup will retry if its dependency stamp was never completed.
- **Desktop icon missing:** after successful setup you can still use `Open-Wholesale-Family.bat`. A managed desktop/OneDrive restriction can require local administrator assistance.
- **App already running:** check the taskbar and existing windows. Electron permits one instance.
- **App starts but pairing fails with403/42501:** the launcher has worked; use the backend upgrade steps below. Reinstalling Node does not fix server permissions.

## Existing shop backend update (separate from Windows setup)
Read WHATS_NEW_3_1.md and BEGINNER_MASTER_GUIDE.md. Back up first. Apply UPDATE_EXISTING_3_0.sql (005 to007) in the SAME Supabase project used by your app/function. Deploy `device-link` from your properly linked project with `npx supabase functions deploy device-link --no-verify-jwt`. Keep the function's own Auth/membership checks. Use Admin Advanced setup diagnostics and verify four permission checks before generating a fresh one-use member invitation.

Do not run fresh setup-shop provisioning, recreate historical members, reinitialize existing records, disable RLS, expose service-role keys or share Admin tokens. This launcher does not apply SQL, deploy functions or configure cloud secrets automatically.

## Verification and honest limits
- This update changes launch/setup scripts and documentation, not financial runtime logic.
- The web build and99/99 Node/PostgreSQL tests were rerun successfully while preparing this package.
- The Node prerequisite checker correctly rejected20.20.2 and accepted22.23.5 in this environment.
- ZIP integrity and required project/launcher/asset files are checked.
- The new BAT/PowerShell scripts have NOT been executed on a Windows PC here. Keeping the window open and writing logs makes failures diagnosable; it does not prove the unknown failure on your PC is fixed.
- Earlier43-browser-test evidence applies to the application and uses mocked hosted services; it is not physical-device/live-Supabase proof.
- Windows/Android physical-device acceptance, hosted repair, gateway/Drive operation and iPhone compilation/signing remain unverified. Existing broader feature limits remain in WHATS_NEW_3_1.md.
