import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Simulates an Android TV: 1366x768 layout (the wrapper's virtual viewport) driven only by remote keys.
const base = (process.env.ORRERY_URL || 'http://127.0.0.1:8765/') + '?tv=1';
const shot = name => fileURLToPath(new URL('./shots/' + name, import.meta.url));
await mkdir(new URL('./shots/', import.meta.url), { recursive: true });
const chrome = process.env.ORRERY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [], failed = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('BROWSER ERROR', m.text().slice(0, 400)); } });
page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
const wait = ms => page.waitForTimeout(ms);
const state = () => page.evaluate(() => {
  const o = window.__orrery, focus = document.querySelector('.tv-focus');
  return {
    controls: o.tv.controls, selected: o.selectedId, follow: o.follow, playing: o.playing, speed: o.speed, lang: o.lang,
    focus: focus ? (focus.id || focus.className.replace(' tv-focus', '')) : null,
    focusLabel: focus ? (focus.getAttribute('aria-label') || focus.textContent.trim().replace(/\s+/g, ' ').slice(0, 22)) : null,
    hint: document.querySelector('#tv-hint').classList.contains('is-visible') ? document.querySelector('#tv-hint').innerText.replace(/\s+/g, ' ') : '(hidden)',
    followText: document.querySelector('#follow-button span').textContent,
  };
});
const press = async (key, times = 1, gap = 170) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await wait(gap); } };
// Walk the control bar with ▶ until the focused control matches `match` (string = id, RegExp = aria-label).
async function walkTo(match, max = 24) {
  for (let i = 0; i < max; i++) {
    const s = await state();
    if (typeof match === 'string' ? s.focus === match : match.test(s.focusLabel || '')) return s;
    await press('ArrowRight');
  }
  throw new Error('walkTo: could not reach ' + match + ' — last ' + JSON.stringify(await state()));
}
let failures = 0;
const expect = (label, cond, detail) => { console.log((cond ? 'PASS ' : 'FAIL ') + label + (cond ? '' : ' — ' + detail)); if (!cond) failures++; };
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__orrery?.ready, null, { timeout: 45000 });
  await wait(1500);
  let s = await state();
  console.log('1 initial', JSON.stringify(s));
  console.log('  layout', JSON.stringify(await page.evaluate(() => ({
    htmlClass: document.documentElement.className, viewport: document.querySelector('#viewport-meta').content,
    zoomVisible: getComputedStyle(document.querySelector('#zoom-in-button')).display,
    kbRows: getComputedStyle(document.querySelector('.shortcut-list.kb-only')).display,
    docOverflowX: document.documentElement.scrollWidth - innerWidth, docOverflowY: document.documentElement.scrollHeight - innerHeight,
    bottomBar: Math.round(document.querySelector('.bottom-bar').getBoundingClientRect().height),
    emptyActions: document.querySelector('.empty-actions.tv-only').innerText.replace(/\s+/g, ' '),
  }))));
  expect('TV flag on', await page.evaluate(() => window.__orrery.tv.active));
  expect('hint visible after load', s.hint.includes('Worlds'), s.hint);
  await page.screenshot({ path: shot('tv-overview.png') });

  // World mode: ◀ ▶ cycle worlds, OK follows, second OK releases.
  await press('ArrowRight'); s = await state(); expect('▶ selects Sun', s.selected === 'sun', JSON.stringify(s));
  await press('ArrowRight'); s = await state(); expect('▶ selects Mercury', s.selected === 'mercury', JSON.stringify(s));
  await press('ArrowLeft'); s = await state(); expect('◀ back to Sun', s.selected === 'sun', JSON.stringify(s));
  await press('ArrowRight'); await wait(900);
  await press('Enter'); s = await state(); expect('OK follows', s.follow === true && /Stop/.test(s.followText), JSON.stringify(s));
  await wait(600); await page.screenshot({ path: shot('tv-follow.png') });
  await press('Enter'); s = await state(); expect('OK releases follow', s.follow === false, JSON.stringify(s));

  // ▼ opens the control bar with the active world highlighted.
  await press('ArrowDown'); s = await state();
  expect('▼ opens control bar on active world', s.controls && /View Mercury/.test(s.focusLabel) && s.hint.includes('Move'), JSON.stringify(s));
  await wait(400); await page.screenshot({ path: shot('tv-controls-world.png') });

  // Walk to play/pause.
  s = await walkTo(/Pause orbits/); await press('Enter'); s = await state();
  expect('play button pauses, bar stays open', s.playing === false && s.controls === true && /Resume orbits/.test(s.focusLabel), JSON.stringify(s));
  await press('Enter'); s = await state(); expect('play button resumes', s.playing === true, JSON.stringify(s));
  // Speed cycles through 0.25 steps.
  await press('ArrowRight'); s = await state(); expect('speed focused', s.focus === 'speed-wrap', JSON.stringify(s));
  await press('Enter'); s = await state(); expect('speed 1 → 1.25', s.speed === 1.25, JSON.stringify(s));
  await wait(250); await page.screenshot({ path: shot('tv-controls-speed.png') });
  // Zoom out / in with the remote (measure from the selected body, since the camera is parked on Mercury).
  await press('ArrowRight'); s = await state(); expect('zoom-out focused', s.focus === 'zoom-out-button', JSON.stringify(s));
  const camDist = () => page.evaluate(() => { const o = window.__orrery, b = o.bodies.get(o.selectedId).body.getWorldPosition(new (o.camera.position.constructor)()); return o.camera.position.distanceTo(b); });
  const dist0 = await camDist();
  await press('Enter'); await wait(250); const dist1 = await camDist();
  expect('zoom-out moves camera back', dist1 > dist0 * 1.15, `${dist0} → ${dist1}`);
  await press('ArrowRight'); s = await state(); expect('zoom-in focused', s.focus === 'zoom-in-button', JSON.stringify(s));
  await press('Enter'); await wait(250); const dist2 = await camDist();
  expect('zoom-in moves camera closer', dist2 < dist1 * .9, `${dist1} → ${dist2}`);
  // Language switch via remote.
  await press('ArrowRight'); s = await state(); expect('overview focused', s.focus === 'overview-button', JSON.stringify(s));
  await press('ArrowRight'); s = await state(); expect('ambient sound focused', s.focus === 'audio-button', JSON.stringify(s));
  await press('ArrowRight'); s = await state(); expect('narration focused', s.focus === 'audiobook-button', JSON.stringify(s));
  await press('ArrowRight'); s = await state(); expect('help focused', s.focus === 'help-button', JSON.stringify(s));
  await press('ArrowRight'); s = await state(); expect('language switch focused', /lang-switch/.test(s.focus || ''), JSON.stringify(s));
  await press('Enter'); await wait(600); s = await state();
  expect('OK toggles to Burmese, bar stays open', s.lang === 'my' && s.controls === true && /ရွှေ့ရန်/.test(s.hint), JSON.stringify(s));
  await wait(300); await page.screenshot({ path: shot('tv-controls-burmese.png') });
  await press('Enter'); await wait(500); s = await state(); expect('OK toggles back to English', s.lang === 'en', JSON.stringify(s));

  // Help dialog: OK opens, OK closes; ▲ leaves the bar.
  await press('ArrowLeft'); s = await state(); expect('back on help', s.focus === 'help-button', JSON.stringify(s));
  await press('Enter'); await wait(500);
  const help = await page.evaluate(() => ({ open: document.querySelector('#help-dialog').open, rows: [...document.querySelectorAll('.shortcut-list.tv-only li')].map(li => li.innerText.replace(/\s+/g, ' ')), kbDisplay: getComputedStyle(document.querySelector('.shortcut-list.kb-only')).display, tip: document.querySelector('.shortcuts-dialog p.tv-only').innerText.slice(0, 40) }));
  console.log('  help', JSON.stringify(help));
  expect('help opens with TV rows only', help.open && help.rows.length === 5 && help.kbDisplay === 'none', JSON.stringify(help));
  await page.screenshot({ path: shot('tv-help.png') });
  await press('Enter'); await wait(300); expect('OK closes help', await page.evaluate(() => !document.querySelector('#help-dialog').open));
  await press('ArrowUp'); s = await state(); expect('▲ leaves control bar', s.controls === false && s.focus === null && s.hint.includes('Worlds'), JSON.stringify(s));

  // Select Earth from the bar, then reach its Moon chip.
  await press('ArrowDown'); await walkTo(/View Earth/); await press('Enter'); await wait(900); s = await state();
  expect('OK on Earth selects it and closes bar', s.selected === 'earth' && s.controls === false, JSON.stringify(s));
  await press('ArrowDown'); s = await state(); expect('bar reopens on Earth', s.controls && /View Earth/.test(s.focusLabel), JSON.stringify(s));
  s = await walkTo(/View Moon/); expect('Moon chip reachable with ▶', /View Moon/.test(s.focusLabel), JSON.stringify(s));
  await press('Enter'); await wait(900); s = await state(); expect('OK on Moon chip selects earth.luna', s.selected === 'earth.luna' && s.controls === false, JSON.stringify(s));
  await wait(1200); await page.screenshot({ path: shot('tv-moon.png') });

  // Back handling: selection → overview, bar → sky, idle → native exit.
  expect('tvBack closes selection', await page.evaluate(() => window.__orrery.tvBack())); await wait(1300);
  s = await state(); expect('selection cleared', s.selected === null, JSON.stringify(s));
  await press('ArrowDown'); s = await state(); expect('bar open again', s.controls === true, JSON.stringify(s));
  expect('tvBack closes bar', await page.evaluate(() => window.__orrery.tvBack())); s = await state();
  expect('bar closed', s.controls === false, JSON.stringify(s));
  expect('tvBack idle returns false (wrapper exits)', (await page.evaluate(() => window.__orrery.tvBack())) === false);
  await page.evaluate(() => window.__orrery.tvRemote('playpause')); await wait(200); s = await state();
  expect('media key pauses', s.playing === false, JSON.stringify(s));
  await page.evaluate(() => window.__orrery.tvRemote('playpause'));

  console.log('Failures:', failures, 'errors', errors, 'failed', failed);
  if (failures || errors.length || failed.length) process.exitCode = 1;
} finally { await browser.close(); }
