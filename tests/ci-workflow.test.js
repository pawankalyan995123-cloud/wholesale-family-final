import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import config from '../playwright.config.js';

const workflow = fs.readFileSync(new URL('../.github/workflows/test.yml', import.meta.url), 'utf8');

test('CI gives Playwright sole ownership of the browser-test server (no legacy kill trap)', () => {
  assert.match(workflow, /run: npm run test:browser/);
  assert.doesNotMatch(workflow, /SERVER_PID|\btrap\b|\bkill\b|http\.server/, 'Replace .github/workflows/test.yml too: do not mix the old background-server/kill trap with Playwright webServer.');
  assert.equal((workflow.match(/npm run test:browser/g) || []).length, 1);
});

test('browser server readiness uses the same HTTP address as browser navigation', () => {
  assert.equal(config.use.baseURL, 'http://127.0.0.1:5173');
  assert.equal(config.webServer.url, config.use.baseURL + '/');
  assert.equal(config.webServer.command, 'python3 -m http.server 5173 --bind 0.0.0.0');
  assert.ok(config.webServer.timeout >= 30000, 'Allow a slow server to become ready before tests start.');
});

test('CI requires a fresh managed server instead of silently reusing another process', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', "import config from './playwright.config.js'; console.log(JSON.stringify(config.webServer));"], {
    cwd: new URL('..', import.meta.url), env: {...process.env, CI: 'true'}, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).reuseExistingServer, false);
});

test('readiness fix does not hide browser failures with retries or a shell success fallback', () => {
  assert.equal(config.retries ?? 0, 0);
  assert.doesNotMatch(workflow, /continue-on-error:\s*true|test:browser[^\n]*\|\|/);
  assert.match(workflow, /deno check supabase\/functions\/\*\/index\.ts/);
  assert.match(workflow, /deno test --allow-env tests\/edge/);
});

test('CI prepares Python and Chromium before the managed-server browser tests', () => {
  const browser = workflow.indexOf('run: npm run test:browser');
  for (const setup of ['actions/setup-python@', 'run: npm ci', 'run: npm run build:web', 'npx playwright install --with-deps chromium']) {
    assert.ok(workflow.indexOf(setup) >= 0 && workflow.indexOf(setup) < browser, setup + ' must precede browser tests');
  }
});
