import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// End-to-end check of the wrapper path: the Java AssetServer (same code as the APK) serves
// public/ on 127.0.0.1, and the page is opened at ?tv=1 in a 1366x768 viewport — the layout
// the Android TV WebView produces from the width=1366 viewport meta.
const root = fileURLToPath(new URL('..', import.meta.url));
const java = process.env.ORRERY_JAVA || 'C:/Users/CAE_CS4/AppData/Local/TVBuildTools/jdk/jdk17.0.21_1/bin/java.exe';
const chrome = process.env.ORRERY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const child = spawn(java, ['-cp', 'android/test/out', 'com.solarsystem.tv.ServerHarness', 'public', 'serve'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((resolve, reject) => {
  let buf = '';
  const timer = setTimeout(() => reject(new Error('server did not start: ' + buf)), 15000);
  child.stdout.on('data', d => { buf += d; const m = buf.match(/PORT=(\d+)/); if (m) { clearTimeout(timer); resolve(Number(m[1])); } });
  child.on('exit', code => reject(new Error('server exited ' + code + ': ' + buf)));
});
const base = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const errors = [], failed = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('BROWSER ERROR', m.text().slice(0, 300)); } });
page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
try {
  await page.goto(base + 'index.html?tv=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__orrery?.ready, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => ({
    origin: location.origin, tv: window.__orrery.tv.active, bodies: window.__orrery.bodies.size,
    texturesLoaded: [...window.__orrery.bodies.values()].filter(b => b.mesh && b.mesh.material && b.mesh.material.map).length,
    htmlClass: document.documentElement.className, hint: document.querySelector('#tv-hint').innerText.replace(/\s+/g, ' '),
    loadingHidden: document.querySelector('#loading-screen').hidden, lang: document.documentElement.lang,
  }));
  console.log('loaded via AssetServer', JSON.stringify(info));
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1400);
  const sel = await page.evaluate(() => ({ selected: window.__orrery.selectedId, name: document.querySelector('#planet-name').textContent, panelHidden: document.querySelector('#planet-panel').hidden }));
  console.log('remote ▶▶ selects', JSON.stringify(sel));
  await page.screenshot({ path: fileURLToPath(new URL('./shots/apk-e2e-mercury.png', import.meta.url)) });
  const ok = info.tv && info.bodies === 22 && info.texturesLoaded > 15 && info.loadingHidden && sel.selected === 'mercury' && !sel.panelHidden && errors.length === 0 && failed.length === 0;
  console.log(ok ? 'E2E PASS' : 'E2E FAIL', 'errors', errors, 'failed', failed);
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
  child.kill();
}
