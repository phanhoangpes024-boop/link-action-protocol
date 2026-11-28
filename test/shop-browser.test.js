// Real browser end to end (Chrome via puppeteer-core): intent link with a fragment, prefill, hash removed,
// confirm, receipt; the receipt and the shared tee design reopen correctly after reload.
// Skipped when no Chrome is installed (set CHROME_PATH to point at one).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serve } from '@hono/node-server';
import { createShop } from '../shop/src/app.js';

const CANDIDATES = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const chromePath = CANDIDATES.find((p) => p && fs.existsSync(p));
let server, origin, browser, puppeteer;

before(async () => {
  if (!chromePath) return;
  puppeteer = (await import('puppeteer-core')).default;
  const app = createShop({});
  await new Promise((resolve) => { server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => { origin = `http://127.0.0.1:${info.port}`; resolve(); }); });
  browser = await puppeteer.launch({ executablePath: chromePath, headless: true, args: ['--no-first-run', '--no-default-browser-check'] });
});
after(async () => { await browser?.close(); server?.close(); });

test('Intent link to receipt in a real browser', { skip: !chromePath && 'Chrome not found' }, async () => {
  const page = await browser.newPage();
  await page.goto(`${origin}/giu?mon=SM01-be-M,QK01-xanh-reu-M&cn=Q3#ten=Lan%20Th%E1%BB%AD&sdt=0901234567`, { waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('#ten', (el) => el.value), 'Lan Thử', 'name prefilled from the fragment');
  assert.equal(await page.$eval('#sdt', (el) => el.value), '0901234567');
  assert.equal(await page.evaluate(() => location.hash), '', 'fragment removed from the address bar');
  assert.equal(await page.$eval('.prefill-note', (el) => el.hidden), false, 'prefill is flagged');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('#hold-form button')]);
  assert.match(page.url(), /\/giu\/GIU-/);
  assert.match(await page.$eval('main', (el) => el.innerText), /Đang giữ/);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.match(await page.$eval('main', (el) => el.innerText), /Đang giữ/, 'receipt reopens after reload');
  await page.close();
});

test('Shared tee design link reopens the same design with an instant quote', { skip: !chromePath && 'Chrome not found' }, async () => {
  const page = await browser.newPage();
  const link = `${origin}/ao-nhom#nen=den&chu=trang&truoc=12A3&vt=nguc-trai&co=nho&sau=08&cosau=lon&sl=32`;
  await page.goto(link, { waitUntil: 'networkidle0' });
  const read = () => page.evaluate(() => ({ front: document.querySelector('#tee-front text')?.textContent, back: document.querySelector('#tee-back text')?.textContent, price: document.getElementById('tee-price').textContent, color: document.querySelector('[name=nen]').value }));
  const first = await read();
  assert.deepEqual([first.front, first.back, first.color], ['12A3', '08', 'den']);
  assert.match(first.price, /4\.608\.000đ/);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.deepEqual(await read(), first, 'same design after reload');
  await page.close();
});
