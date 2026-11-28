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
  await page.goto(`${origin}/hold?items=SM01-beige-M,QK01-olive-M&branch=Q3#name=Lan%20Th%E1%BB%AD&phone=0901234567`, { waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('#name', (el) => el.value), 'Lan Thử', 'name prefilled from the fragment');
  assert.equal(await page.$eval('#phone', (el) => el.value), '0901234567');
  assert.equal(await page.evaluate(() => location.hash), '', 'fragment removed from the address bar');
  assert.equal(await page.$eval('.prefill-note', (el) => el.hidden), false, 'prefill is flagged');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('#hold-form button')]);
  assert.match(page.url(), /\/hold\/HOLD-/);
  assert.match(await page.$eval('main', (el) => el.innerText), /Đang giữ/);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.match(await page.$eval('main', (el) => el.innerText), /Đang giữ/, 'receipt reopens after reload');
  await page.close();
});

test('Shared tee design link reopens the same design with an instant quote', { skip: !chromePath && 'Chrome not found' }, async () => {
  const page = await browser.newPage();
  const link = `${origin}/tee#shirt_color=black&text_color=white&front_text=12A3&position=left-chest&front_size=small&back_text=08&back_size=large&qty=32`;
  await page.goto(link, { waitUntil: 'networkidle0' });
  const read = () => page.evaluate(() => ({ front: document.querySelector('#tee-front text')?.textContent, back: document.querySelector('#tee-back text')?.textContent, price: document.getElementById('tee-price').textContent, color: document.querySelector('[name=shirt_color]').value }));
  const first = await read();
  assert.deepEqual([first.front, first.back, first.color], ['12A3', '08', 'black']);
  assert.match(first.price, /4\.608\.000đ/);
  await page.reload({ waitUntil: 'networkidle0' });
  assert.deepEqual(await read(), first, 'same design after reload');
  await page.close();
});
test('C-19 catalog images decode in Chrome and search returns the selected color', { skip: !chromePath && 'Chrome not found' }, async () => {
  const manifest = await (await fetch(origin + '/.well-known/lap.json')).json();
  const { products } = await (await fetch(manifest.data.catalog.url)).json();
  const search = manifest.actions.find((action) => action.id === 'catalog.search');
  const searchUrl = new URL(search.url_template.split('{')[0], origin);
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    for (const product of products) {
      assert.equal(product.images.filter((image) => image.primary).length, 1);
      for (const variant of product.variants) {
        assert.equal(product.images.find((image) => image.color === variant.color)?.url, variant.image);
      }
      for (const { url } of product.images) {
        assert.equal(new URL(url).origin, origin);
        assert.ok(await page.evaluate(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return image.naturalWidth > 0;
        }, url), url);
      }
    }
    const target = products.find((p) => p.code === 'KH01');
    const selected = target.images.find((image) => !image.primary);
    searchUrl.search = new URLSearchParams({ color: selected.color, lap: 'json' });
    const { results } = await (await fetch(searchUrl)).json();
    assert.deepEqual(results.find((r) => r.code === target.code).images, [selected]);
    await page.goto(target.url + '?color=' + selected.color);
    assert.equal(await page.$eval('.product-img img', (img) => img.src), selected.url);
  } finally {
    await page.close();
  }
});

test('Listing cards use the catalog image and deep link for the same color', { skip: !chromePath && 'Chrome not found' }, async () => {
  const { products } = await (await fetch(origin + '/data/catalog.json')).json();
  const page = await browser.newPage();
  try {
    for (const path of ['/search', '/search?color=light-gray', '/search?color=unknown']) {
      await page.goto(origin + path);
      const cards = await page.$$eval('.card-img', (links) => links.map((link) => ({
        href: link.href, image: link.querySelector('img').src,
      })));
      assert.ok(cards.length);
      for (const card of cards) {
        const url = new URL(card.href);
        const product = products.find((p) => p.code === url.pathname.split('/').pop());
        const expected = product.images.find((i) => i.color === url.searchParams.get('color'));
        assert.equal(card.image, expected?.url, card.href);
      }
    }
  } finally {
    await page.close();
  }
});

test('Product stock table and form resolve the selected variant without JavaScript or catalog access', { skip: !chromePath && 'Chrome not found' }, async () => {
  const page = await browser.newPage();
  try {
    await page.setJavaScriptEnabled(false);
    await page.goto(origin + '/product/DM01?color=white');
    const sku = 'DM01-white-M';
    const target = await page.$eval('tr:has(a[href*="DM01-white-M"]) a[href$="branch=Q3"]', (a) => a.href);
    const preview = await (await fetch(target + '&lap=json')).json();
    assert.equal(preview.status, 'ready');
    assert.equal(preview.understood.items[0].variant, sku);
    assert.equal(preview.understood.branch, 'Q3');
    await page.select('.hold-form select[name=items]', sku);
    await page.select('.hold-form select[name=branch]', 'Q3');
    await Promise.all([page.waitForNavigation(), page.click('.hold-form button')]);
    assert.equal(new URL(page.url()).searchParams.get('items'), sku);
    assert.equal(new URL(page.url()).searchParams.get('branch'), 'Q3');
    assert.ok(await page.$('#hold-form'));
  } finally {
    await page.close();
  }
});
