"""Create a bounded, complete source/setup ZIP. No SDK, runtime, real data or secrets."""
from pathlib import Path
import hashlib
import zipfile

root = Path(__file__).resolve().parents[1]
version = '3.4.0'
archive = root.parent / f'Wholesale-Family-{version}-Complete-Source-and-Setup.zip'
prefix = Path('wholesale-family-3.4.0')
folders = ['js', 'css', 'fonts', 'assets', 'src', 'desktop', 'android', 'ios', 'scripts', 'supabase', 'tests', '.github', 'screenshots', 'verification']
excluded = {'node_modules', 'build', '.gradle', '__pycache__', '.idea', 'test-results', 'DerivedData', 'xcuserdata', '.git', '.temp'}
forbidden = {'local.properties', 'secrets.env', '.env', '.DS_Store', 'google-services.json', 'key.properties'}

def safe(p):
    rel = p.relative_to(root)
    if any(x in excluded for x in rel.parts):
        return False
    if p.name in forbidden or p.suffix.lower() in {'.keystore', '.jks', '.p12', '.mobileprovision', '.apk', '.ipa', '.exe'}:
        return False
    if p.name.startswith('.env') and p.name != '.env.example':
        return False
    if 'public' in rel.parts and rel.parts[0] in {'android', 'ios'}:
        return False  # regenerated from the included shared source
    return p.is_file() and not p.is_symlink()

paths = {}
for p in root.iterdir():
    if safe(p) and (p.suffix.lower() in {'.html', '.md', '.sql', '.bat', '.webmanifest', '.svg', '.txt'} or p.name in {'.gitignore', '.env.example', 'sw.js', 'playwright.config.js', 'package.json', 'package-lock.json', 'capacitor.config.json'}):
        paths[str(prefix / p.name)] = p
for folder in folders:
    for p in (root / folder).rglob('*'):
        if safe(p):
            paths[str(prefix / p.relative_to(root))] = p
for p in (root / 'web-bundle').rglob('*'):
    if p.is_file():
        paths[str(prefix / 'website' / p.relative_to(root / 'web-bundle'))] = p
required = ['tests/device-dashboard.test.js','tests/browser/family34.spec.js','START_HERE_3_4.md','TEST_REPORT_3_4.md','UPDATE_EXISTING_3_3.sql','css/family-ui.css','js/device-dashboard.js','js/workspace.js','START_HERE_3_3_1.md','TEST_REPORT_3_3_1.md','js/command-draft.js','js/command-ui.js','js/manual-speech.js','tests/command-draft.test.js','tests/manual-speech.test.js','tests/browser/voice-command.spec.js','Install-Windows-Desktop-App-Icon.bat', 'Open-Wholesale-Family.bat', 'Check-Windows-Requirements.bat', 'Deploy-3-3-Backend.bat', 'scripts/windows-desktop.ps1', 'scripts/install-windows-desktop-icon.ps1', 'scripts/check-windows-node.cjs', 'package-lock.json', 'REPAIR_AND_INSTALL_3_3.md', 'PHONE_INSTALL_AND_CONNECTION_GUIDE_3_3.md','UPDATE_EXISTING_3_2.sql','TEST_REPORT_3_3.md', 'UPDATE_EXISTING_3_1.sql', 'UPDATE_EXISTING_3_0.sql', '.github/workflows/build-apps.yml', 'android/gradlew.bat', 'ios/App/App.xcodeproj/project.pbxproj']
for name in required:
    assert str(prefix / name) in paths, 'Missing required source file: ' + name
size = sum(p.stat().st_size for p in paths.values())
assert size < 100 * 1024 * 1024, 'Source content exceeds safe size budget'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=8) as z:
    for name, p in sorted(paths.items()):
        z.write(p, name)
    manifest = '\n'.join(hashlib.sha256(p.read_bytes()).hexdigest() + '  ' + name for name, p in sorted(paths.items())) + '\n'
    z.writestr(str(prefix / 'SOURCE_SHA256.txt'), manifest)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None, 'ZIP CRC verification failed'
assert archive.stat().st_size < 32 * 1024 * 1024, 'ZIP exceeds download budget'
print(f'{archive}\n{archive.stat().st_size} bytes compressed; {size} bytes source; {len(paths)} files + checksum manifest')
print('SHA256 ' + hashlib.sha256(archive.read_bytes()).hexdigest())
