const path = require('node:path');
const {defineConfig} = require('@playwright/test');
const target = process.env.MATCH_URL;
const baseURL = target || 'http://127.0.0.1:5277';
module.exports = defineConfig({
  testDir: __dirname, timeout: 25000, workers: 2, fullyParallel: true,
  reporter: 'dot', retries: 0,
  use: {baseURL, channel: process.env.MATCH_BROWSER || 'chrome', reducedMotion:'reduce',
    serviceWorkers:'block', viewport:{width:1280,height:900}, screenshot:'off',trace:'off'},
  webServer: target ? undefined : {
    command: 'python -B "'+path.join(__dirname,'preview.py')+'"',
    cwd: path.resolve(__dirname,process.env.MATCH_ROOT || '..'),
    url: baseURL, stderr:'ignore', reuseExistingServer:false
  }
});
