import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('Windows setup explicitly installs the Electron runtime before checking it or stamping success', () => {
  const script = fs.readFileSync(new URL('../scripts/windows-desktop.ps1', import.meta.url), 'utf8');
  const npm = script.indexOf("Run-Checked -Program $npm -Arguments @('ci'");
  const installer = script.indexOf('Run-Checked -Program $node -Arguments @($electronInstaller)');
  const check = script.indexOf("if (!(Test-Path -LiteralPath $electron))", installer);
  const stamp = script.indexOf('Set-Content -LiteralPath $stamp', installer);
  assert.ok(npm >= 0 && installer > npm && check > installer && stamp > check);
  assert.ok(script.includes('node_modules\\electron\\install.js'));
});
