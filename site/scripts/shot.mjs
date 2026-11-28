// Take preview screenshots of a demo app for the showcase (needs Chrome; uses puppeteer-core from devDependencies).
//   node site/scripts/shot.mjs https://shop.linkactionprotocol.com site/public/images/demo/shop
// Writes <out>-desktop.webp (1280 x 800) and <out>-mobile.webp (390 x 780).
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const [url, out] = process.argv.slice(2);
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
if (!url || !out || !chrome) { console.error('Usage: shot.mjs <url> <output prefix> (and Chrome installed)'); process.exit(1); }

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--hide-scrollbars'] });
try {
  for (const [name, w, h, dpr] of [['desktop', 1280, 800, 1], ['mobile', 390, 780, 2]]) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: name === 'mobile' });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); // a still frame, no logo animation
    await page.goto(url, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 800));
    await page.screenshot({ path: `${out}-${name}.webp`, type: 'webp', quality: 82 });
    await page.close();
    console.log('wrote', `${out}-${name}.webp`, fs.statSync(`${out}-${name}.webp`).size, 'bytes');
  }
} finally {
  await browser.close();
}
