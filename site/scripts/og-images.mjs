// Social card images (1200x630) for the site and each demo app, drawn from HTML in headless Chrome.
// Run after changing a demo's name, tagline or screenshot:  node site/scripts/og-images.mjs
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { DEMOS } from '../src/demos.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(here, '..', 'public');
const out = path.join(pub, 'images', 'og');
mkdirSync(out, { recursive: true });
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome not found: set CHROME_PATH');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dataUrl = (p) => `data:image/webp;base64,${readFileSync(path.join(pub, p)).toString('base64')}`;
const logo = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m10 14 4-4m-5 6-1.4 1.4a3.5 3.5 0 0 1-5-5L7 9a3.5 3.5 0 0 1 5 0m0 6a3.5 3.5 0 0 0 5 0l4.4-4.4a3.5 3.5 0 0 0-5-5L15 7"/></svg>';

const css = `*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#f6f5f1;color:#16181d;font-family:Inter,"Segoe UI",system-ui,sans-serif;overflow:hidden}
.card{position:relative;width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;font-weight:800;font-size:26px;letter-spacing:-.01em}.brand span{color:#6b6f78;font-weight:600;font-size:20px}
.eyebrow{margin-top:auto;font:600 20px ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#6b6f78}
h1{margin:14px 0 0;font-size:76px;line-height:1.02;letter-spacing:-.045em;font-weight:800;max-width:980px}
.hl{background:linear-gradient(transparent 60%,#c8f04a 60%);padding:0 .06em}
p{margin:22px 0 0;font-size:28px;line-height:1.4;color:#3b3f47;max-width:900px}
.url{position:absolute;right:72px;top:68px;font:600 20px ui-monospace,Consolas,monospace;color:#3157ff}
.link{margin-top:30px;display:inline-flex;align-self:flex-start;background:#16181d;color:#c8f04a;font:600 22px ui-monospace,Consolas,monospace;padding:12px 18px;border-radius:12px}
.demo{display:grid;grid-template-columns:1fr 560px;gap:44px;align-items:center;height:100%}
.demo h1{font-size:54px}.demo p{font-size:23px}.demo .eyebrow{margin-top:auto;font-size:16px;letter-spacing:.1em}.demo .link{margin-top:26px}.demo>div:first-child{padding-bottom:6px}
.shot{border-radius:16px;overflow:hidden;border:1px solid #e3e1da;box-shadow:0 30px 60px rgba(22,24,29,.16);background:#fff}
.bar{height:30px;background:#efeee8;display:flex;align-items:center;gap:7px;padding:0 12px}.bar i{width:10px;height:10px;border-radius:50%;background:#d6d3ca}
.shot img{display:block;width:100%;aspect-ratio:8/5;object-fit:cover}`;

const pages = [
  { file: 'default.jpg', html: `<div class="card"><div class="brand">${logo} LAP <span>Link Action Protocol</span></div><div class="url">linkactionprotocol.com</div>
    <p class="eyebrow">Open protocol · AI agents</p><h1>Any AI gets things done on the web by <span class="hl">writing a link</span>.</h1>
    <p>No API keys, no plugins. The website shows what will happen, and the person decides.</p>
    <span class="link">clinic.example/book?service=checkup&amp;date=…</span></div>` },
  ...DEMOS.map((d) => ({ file: `demo-${d.slug}.jpg`, html: `<div class="card"><div class="demo"><div style="display:flex;flex-direction:column;height:100%">
    <div class="brand">${logo} LAP <span>Demo app</span></div><p class="eyebrow">${esc((d.host ?? new URL(d.origin).host))}</p>
    <h1>${esc(d.name.en)}</h1><p>${esc(d.tagline.en)}</p><span class="link" style="font-size:19px">Made from one link</span></div>
    <div class="shot"><div class="bar"><i></i><i></i><i></i></div><img src="${dataUrl(d.preview.desktop)}" alt=""></div></div></div>` })),
];

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
for (const p of pages) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${p.html}`, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(out, p.file), type: 'jpeg', quality: 86 });
  console.log('wrote', p.file);
}
await browser.close();
