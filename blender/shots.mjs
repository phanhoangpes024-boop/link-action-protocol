// Screenshots of the add-on's preview page for the website. Needs a running server:
//   blender -b scene.blend --factory-startup --python blender/tests/serve.py
// then: node blender/shots.mjs site/public/images/demo
import puppeteer from 'puppeteer-core';
const out = process.argv[2];
const ops = 'material:Desk,preset=walnut;add:laptop,name=Laptop,at=-1.1/1.6/0.75;add:mug,name=Mug,at=-0.6/1.5/0.75;add:lamp,name=Lamp,at=-2.5/2/0;add:plant,name=Plant,at=-2.5/0.6/0;world:sky=sunset;light:area,at=0/-2/2.8,aim=Desk,power=400';
const url = (lang) => `http://127.0.0.1:8795/edit?lang=${lang}&title=${encodeURIComponent(lang === 'vi' ? 'Góc làm việc buổi chiều' : 'An evening study')}&ops=${ops}`;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
for (const [name, w, h, scale] of [['desktop', 1280, 800, 1], ['mobile', 390, 780, 2]]) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.goto(url('vi'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.frame.done').length === 2, { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 500));
  if (name === 'mobile') await page.evaluate(() => window.scrollTo(0, document.querySelector('.shots').offsetTop - 70));
  await page.screenshot({ path: `${out}/blender-${name}.webp`, type: 'webp', quality: 82 });
  console.log('shot', name);
}
await browser.close();
