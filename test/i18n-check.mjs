import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = process.env.ORRERY_URL || 'http://127.0.0.1:8765/';
const shot = name => fileURLToPath(new URL('./shots/' + name, import.meta.url));
await mkdir(new URL('./shots/', import.meta.url), { recursive: true });
const chrome = process.env.ORRERY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [], failed = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('BROWSER ERROR', m.text().slice(0, 400)); } });
page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
const wait = ms => page.waitForTimeout(ms);
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__orrery?.ready, null, { timeout: 45000 });
  await wait(1200);
  console.log('EN initial', await page.evaluate(() => JSON.stringify({ lang: document.documentElement.lang, title: document.title, name: window.__orrery.bodies.get('saturn').label.textContent, hero: document.querySelector('#hero-heading').innerText.replace(/\n/g, ' | ') })));
  await page.screenshot({ path: shot('i18n-en-overview.png') });

  // Switch using the visible control
  await page.click('.lang-option[data-lang="my"]');
  await wait(700);
  console.log('MY overview', await page.evaluate(() => JSON.stringify({
    lang: document.documentElement.lang, stored: localStorage.getItem('orrery-lang'), title: document.title,
    hero: document.querySelector('#hero-heading').innerText.replace(/\n/g, ' | '),
    sunLabel: window.__orrery.bodies.get('sun').label.textContent,
    rail: [...document.querySelectorAll('#planet-rail .nav-item')].map(b => b.textContent),
    status: document.querySelector('#status-label').textContent,
    overviewBtn: document.querySelector('#overview-button').innerText.replace(/\n/g, ' '),
    scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
    overflow: [...document.querySelectorAll('.masthead, .hero-copy, .empty-panel, .bottom-bar, .view-actions, .playback-controls')].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className + ':' + el.scrollWidth + '>' + el.clientWidth),
  })));
  await page.screenshot({ path: shot('i18n-my-overview.png') });

  // Saturn in Burmese
  await page.evaluate(() => window.__orrery.select('saturn'));
  await wait(1800);
  console.log('MY saturn', await page.evaluate(() => {
    const p = document.querySelector('#planet-panel');
    return JSON.stringify({
      name: document.querySelector('#planet-name').textContent,
      kicker: document.querySelector('#panel-kicker').textContent,
      epithet: document.querySelector('#planet-epithet').textContent,
      desc: document.querySelector('#planet-description').textContent.slice(0, 60),
      stats: [...document.querySelectorAll('.stats-grid > div')].map(d => d.innerText.replace(/\n/g, ' = ')),
      note: document.querySelector('#stat-note').textContent.slice(0, 50),
      moons: [...document.querySelectorAll('.moon-button')].map(b => b.textContent),
      count: document.querySelector('#moon-count').textContent,
      observed: document.querySelector('#observed-title').textContent,
      follow: document.querySelector('#follow-button span').textContent,
      next: document.querySelector('#panel-next span').textContent,
      source: document.querySelector('#source-link').innerText.replace(/\n/g, ' '),
      panelOverflowX: p.scrollWidth - p.clientWidth, panelScroll: [p.scrollHeight, p.clientHeight],
    });
  }));
  await page.screenshot({ path: shot('i18n-my-saturn.png') });

  // Moon (Earth's Moon) in Burmese
  await page.evaluate(() => window.__orrery.select('earth.luna'));
  await wait(1500);
  console.log('MY luna', await page.evaluate(() => JSON.stringify({
    name: document.querySelector('#planet-name').textContent,
    kicker: document.querySelector('#panel-kicker').textContent,
    stats: [...document.querySelectorAll('.stats-grid > div')].map(d => d.innerText.replace(/\n/g, ' = ')),
    note: document.querySelector('#stat-note').textContent.slice(0, 46),
    observed: document.querySelector('#observed-title').textContent,
    moonsCount: document.querySelector('#moon-count').textContent,
    moonsEmpty: document.querySelector('.moon-empty')?.textContent.slice(0, 30),
  })));

  // Sun in Burmese (no moons)
  await page.evaluate(() => window.__orrery.select('sun'));
  await wait(1400);
  await page.screenshot({ path: shot('i18n-my-sun.png') });

  // Paused status + help dialog in Burmese
  await page.evaluate(() => window.__orrery.reset());
  await page.click('#play-button');
  await page.click('#help-button');
  await wait(500);
  await page.screenshot({ path: shot('i18n-my-help.png') });
  console.log('MY paused/help', await page.evaluate(() => JSON.stringify({
    status: document.querySelector('#status-label').textContent,
    playAria: document.querySelector('#play-button').getAttribute('aria-label'),
    dialogTitle: document.querySelector('#help-title').textContent,
    shortcuts: [...document.querySelectorAll('.shortcut-list li')].map(li => li.innerText.replace(/\n/g, ' ')).slice(0, 3),
    tip: document.querySelector('.shortcuts-dialog > p').textContent.slice(0, 40),
  })));
  await page.click('.close-dialog');
  await page.click('#play-button');

  // Mobile Burmese
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(900);
  await page.screenshot({ path: shot('i18n-my-mobile-overview.png') });
  await page.evaluate(() => window.__orrery.select('jupiter'));
  await wait(1700);
  console.log('MY mobile jupiter', await page.evaluate(() => {
    const p = document.querySelector('#planet-panel');
    return JSON.stringify({
      name: document.querySelector('#planet-name').textContent,
      panel: [Math.round(p.getBoundingClientRect().top), Math.round(p.getBoundingClientRect().bottom), p.scrollHeight, p.clientHeight],
      panelOverflowX: p.scrollWidth - p.clientWidth,
      docOverflowX: document.documentElement.scrollWidth - innerWidth,
      bottom: document.querySelector('.bottom-bar').getBoundingClientRect().toJSON(),
      heroHidden: document.querySelector('.hero-copy').classList.contains('is-tucked'),
    });
  }));
  await page.screenshot({ path: shot('i18n-my-mobile-jupiter.png') });
  await page.evaluate(() => window.__orrery.reset());
  await wait(700);
  await page.screenshot({ path: shot('i18n-my-mobile-empty.png') });

  // Reload keeps Burmese; switch back to English and verify.
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__orrery?.ready, null, { timeout: 45000 });
  await wait(900);
  console.log('After reload', await page.evaluate(() => JSON.stringify({ lang: document.documentElement.lang, pressed: [...document.querySelectorAll('.lang-option')].map(b => b.dataset.lang + ':' + b.getAttribute('aria-pressed')), rail: [...document.querySelectorAll('#planet-rail .nav-item')].slice(0, 3).map(b => b.textContent) })));
  await page.click('.lang-option[data-lang="en"]');
  await wait(700);
  await page.evaluate(() => window.__orrery.select('saturn'));
  await wait(1600);
  console.log('Back to EN', await page.evaluate(() => JSON.stringify({
    lang: document.documentElement.lang,
    name: document.querySelector('#planet-name').textContent,
    kicker: document.querySelector('#panel-kicker').textContent,
    stats: [...document.querySelectorAll('.stats-grid > div')].map(d => d.innerText.replace(/\n/g, ' = ')),
    follow: document.querySelector('#follow-button span').textContent,
    hero: document.querySelector('#hero-heading').innerText.replace(/\n/g, ' | '),
    rail: [...document.querySelectorAll('#planet-rail .nav-item')].map(b => b.textContent),
  })));
  await page.screenshot({ path: shot('i18n-en-saturn.png') });

  console.log('Success?', errors.length === 0 && failed.length === 0, 'errors', errors, 'failed', failed);
  if (errors.length || failed.length) process.exitCode = 1;
} finally { await browser.close(); }
