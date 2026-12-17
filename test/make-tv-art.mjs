import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Renders the Android TV banner (320x180dp @ xhdpi = 640x360) and launcher icons from HTML.
const res = fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url));
const chrome = process.env.ORRERY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: chrome, headless: true });

const bannerHtml = `<!doctype html><html><head><style>
  * { margin: 0; box-sizing: border-box; }
  body { width: 640px; height: 360px; overflow: hidden; background: radial-gradient(120% 150% at 72% 46%, #14283a 0%, #0a151f 46%, #060b11 100%); font-family: Georgia, 'Times New Roman', serif; position: relative; }
  .stars { position: absolute; inset: 0; background-image: radial-gradient(1.2px 1.2px at 12% 22%, #dfe8ffcc 50%, transparent 52%), radial-gradient(1px 1px at 32% 78%, #fff2db99 50%, transparent 52%), radial-gradient(1.4px 1.4px at 46% 14%, #cfe2ffaa 50%, transparent 52%), radial-gradient(1px 1px at 58% 88%, #ffffff88 50%, transparent 52%), radial-gradient(1.2px 1.2px at 88% 16%, #ffe9c6aa 50%, transparent 52%), radial-gradient(1px 1px at 94% 72%, #dfe8ff88 50%, transparent 52%), radial-gradient(1px 1px at 6% 60%, #ffffff77 50%, transparent 52%); }
  .system { position: absolute; right: -70px; top: 50%; width: 420px; height: 420px; transform: translateY(-50%); }
  .ring { position: absolute; left: 50%; top: 50%; border-radius: 50%; border: 1.5px solid rgba(168, 190, 211, .36); transform: translate(-50%, -50%); }
  .r1 { width: 150px; height: 150px; } .r2 { width: 230px; height: 230px; } .r3 { width: 320px; height: 320px; } .r4 { width: 410px; height: 410px; border-color: rgba(168, 190, 211, .22); }
  .sun { position: absolute; left: 50%; top: 50%; width: 86px; height: 86px; border-radius: 50%; transform: translate(-50%, -50%); background: radial-gradient(circle at 38% 34%, #fff0c4 0%, #f6c476 34%, #d98a3f 66%, #8a4a22 100%); box-shadow: 0 0 34px 10px rgba(240, 165, 86, .45), 0 0 90px 30px rgba(240, 150, 70, .2); }
  .planet { position: absolute; border-radius: 50%; box-shadow: inset -3px -3px 5px #0008; }
  .p1 { width: 13px; height: 13px; left: calc(50% + 75px * .72); top: calc(50% - 75px * .69); background: #c9a07c; }
  .p2 { width: 19px; height: 19px; left: calc(50% - 115px * .94); top: calc(50% - 115px * .34); background: linear-gradient(135deg, #7fc0ea, #2c6ea8); }
  .p3 { width: 30px; height: 30px; left: calc(50% + 160px * .48); top: calc(50% + 160px * .88); background: repeating-linear-gradient(12deg, #d9b58d 0 5px, #a97e5c 5px 8px, #e6cba8 8px 12px); }
  .p4 { width: 16px; height: 16px; left: calc(50% - 205px * .84); top: calc(50% + 205px * .54); background: linear-gradient(135deg, #a9e3ea, #3a7f9e); }
  .copy { position: absolute; left: 44px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; }
  .eyebrow { color: #e9b987; font: 700 11px Consolas, monospace; letter-spacing: 2.6px; display: flex; align-items: center; gap: 10px; }
  .eyebrow::before { content: ''; width: 26px; height: 1px; background: #e9b987; opacity: .8; }
  h1 { color: #f5f0e6; font-weight: 400; font-size: 62px; line-height: 1; letter-spacing: -2px; margin: 16px 0 14px; }
  h1 em { color: #e9b987; font-style: italic; }
  .sub { color: #9fb0be; font: 12px Consolas, monospace; letter-spacing: 2.2px; }
</style></head><body>
  <div class="stars"></div>
  <div class="system">
    <div class="ring r4"></div><div class="ring r3"></div><div class="ring r2"></div><div class="ring r1"></div>
    <div class="planet p4"></div><div class="planet p3"></div><div class="planet p2"></div><div class="planet p1"></div>
    <div class="sun"></div>
  </div>
  <div class="copy">
    <div class="eyebrow">A 3D ORRERY</div>
    <h1>Solar<br><em>System</em></h1>
    <div class="sub">FOR ANDROID TV</div>
  </div>
</body></html>`;

const iconHtml = `<!doctype html><html><head><style>
  * { margin: 0; box-sizing: border-box; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #0b1620; }
  .icon { position: relative; width: 100vw; height: 100vh; background: radial-gradient(90% 90% at 50% 50%, #16293a 0%, #0b1620 58%, #070e15 100%); overflow: hidden; }
  .ring { position: absolute; left: 50%; top: 50%; border-radius: 50%; border: .035em solid rgba(168, 190, 211, .55); transform: translate(-50%, -50%); }
  .r1 { width: .62em; height: .62em; } .r2 { width: .94em; height: .94em; border-color: rgba(168, 190, 211, .3); }
  .sun { position: absolute; left: 50%; top: 50%; width: .34em; height: .34em; border-radius: 50%; transform: translate(-50%, -50%); background: radial-gradient(circle at 38% 34%, #fff0c4 0%, #f6c476 36%, #d98a3f 68%, #8a4a22 100%); box-shadow: 0 0 .16em .04em rgba(240, 165, 86, .55), 0 0 .42em .12em rgba(240, 150, 70, .25); }
  .p1 { position: absolute; width: .12em; height: .12em; border-radius: 50%; left: calc(50% + .31em * .66); top: calc(50% - .31em * .75); background: linear-gradient(135deg, #8fd0f2, #2c6ea8); box-shadow: inset -.02em -.02em .03em #0008; }
  .p2 { position: absolute; width: .17em; height: .17em; border-radius: 50%; left: calc(50% - .47em * .86); top: calc(50% + .47em * .5); background: repeating-linear-gradient(12deg, #d9b58d 0 .03em, #a97e5c .03em .045em, #e6cba8 .045em .07em); box-shadow: inset -.03em -.03em .04em #0008; }
  .p3 { position: absolute; width: .09em; height: .09em; border-radius: 50%; left: calc(50% + .47em * .8); top: calc(50% + .47em * .58); background: #c9a07c; }
</style></head><body>
  <div class="icon" style="font-size: 100vmin">
    <div class="ring r2"></div><div class="ring r1"></div>
    <div class="p2"></div><div class="p1"></div><div class="p3"></div>
    <div class="sun"></div>
  </div>
</body></html>`;

const shot = async (html, w, h, out) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  await mkdir(dirname(out), { recursive: true });
  await page.screenshot({ path: out, omitBackground: false });
  await page.close();
  console.log('wrote', out);
};

try {
  await shot(bannerHtml, 640, 360, res + 'drawable-xhdpi/tv_banner.png');
  const icons = [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]];
  for (const [density, px] of icons) await shot(iconHtml, px, px, `${res}mipmap-${density}/ic_launcher.png`);
  // Preview copies for review
  const shots = fileURLToPath(new URL('./shots/', import.meta.url));
  await mkdir(shots, { recursive: true });
  await shot(bannerHtml, 640, 360, shots + 'tv-banner-preview.png');
  await shot(iconHtml, 384, 384, shots + 'tv-icon-preview.png');
} finally { await browser.close(); }
