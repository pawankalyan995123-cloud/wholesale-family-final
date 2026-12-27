import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const lock = JSON.parse(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
test('get-stream requests the published pump 3.0 range compatible with locked pump', () => {
  assert.equal(lock.packages['node_modules/get-stream'].dependencies.pump, '^3.0.0');
  assert.equal(lock.packages['node_modules/pump'].version, '3.0.4');
});
test('glob requests published path-scurry 3.0 range compatible with locked package', () => {
  assert.equal(lock.packages['node_modules/rimraf/node_modules/glob'].dependencies['path-scurry'], '^3.0.0');
  assert.equal(lock.packages['node_modules/path-scurry'].version, '3.0.3');
});
test('release version change preserves the complete original third-party lock graph', () => {
  const thirdParty = Object.entries(lock.packages).filter(([name]) => name !== '');
  const digest = createHash('sha256').update(JSON.stringify(thirdParty)).digest('hex');
  assert.equal(digest, '2c47219953f8058a87e924670fd8959800488e33f154165222a047686044c143');
  assert.equal(lock.version, '3.4.0');
  assert.equal(lock.packages[''].version, '3.4.0');
  assert.equal(lock.packages['node_modules/@electron/get/node_modules/env-paths'].version, '3.0.0');
});
