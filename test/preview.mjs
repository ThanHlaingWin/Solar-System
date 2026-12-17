import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// Set ORRERY_URL to test another hosted/local build. Screenshots are written to ./shots.
const base = process.env.ORRERY_URL || 'http://127.0.0.1:8765/';
const out = new URL('./shots/', import.meta.url);
await mkdir(out, { recursive: true });
const shot = name => fileURLToPath(new URL('./shots/' + name, import.meta.url));
const chrome = process.env.ORRERY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [], warnings = [], failed = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', m => {
  if (m.type() === 'error') { errors.push(m.text()); console.log('BROWSER ERROR', m.text().slice(0, 600)); }
  if (m.type() === 'warning') warnings.push(m.text());
});
page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
const wait = ms => page.waitForTimeout(ms);
async function ready() {
  await page.waitForFunction(() => window.__orrery?.ready, null, { timeout: 45000 });
  await wait(1000);
}
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await ready();
  console.log('Overview metrics', await page.evaluate(() => JSON.stringify({ bodies: window.__orrery.bodies.size, webgl: window.__orrery.renderer.getContext().getError(), dimensions: [innerWidth, innerHeight, document.documentElement.scrollWidth] })));
  await page.screenshot({ path: shot('desktop-overview.png') });
  await page.evaluate(() => window.__orrery.select('saturn'));
  await wait(1700);
  await page.screenshot({ path: shot('desktop-saturn.png') });
  console.log('Saturn metrics', await page.evaluate(() => JSON.stringify({ measure: window.__orrery.measure('saturn'), title: document.querySelector('#planet-name').textContent, rect: document.querySelector('#planet-panel').getBoundingClientRect().toJSON(), scrollHeight: document.querySelector('#planet-panel').scrollHeight, clientHeight: document.querySelector('#planet-panel').clientHeight })));
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(2000);
  await page.screenshot({ path: shot('mobile-saturn.png') });
  console.log('Mobile Saturn metrics', await page.evaluate(() => JSON.stringify({ measure: window.__orrery.measure('saturn'), rect: document.querySelector('#planet-panel').getBoundingClientRect().toJSON(), scrollHeight: document.querySelector('#planet-panel').scrollHeight, clientHeight: document.querySelector('#planet-panel').clientHeight, bottom: document.querySelector('.bottom-bar').getBoundingClientRect().toJSON() })));
  await page.evaluate(() => window.__orrery.reset());
  await wait(1200);
  await page.screenshot({ path: shot('mobile-overview.png') });
  console.log('Success?', errors.length === 0 && failed.length === 0, 'errors', errors, 'failed', failed, 'warnings', [...new Set(warnings)].slice(0, 8));
  if (errors.length) process.exitCode = 1;
} finally { await browser.close(); }
