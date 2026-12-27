import {defineConfig} from '@playwright/test';

export default defineConfig({
 testDir:'./tests/browser',
 use:{baseURL:'http://127.0.0.1:5173',headless:true},
 reporter:[['list'],['json',{outputFile:'test-results/browser-results.json'}]],
 timeout:30000,
 // Wait for an HTTP response before any browser test navigates to the app.
 // In CI, require a fresh managed server rather than reusing an unknown process.
 webServer:{
  command:'python3 -m http.server 5173 --bind 0.0.0.0',
  url:'http://127.0.0.1:5173/',
  timeout:60000,
  reuseExistingServer:!process.env.CI,
 },
});
