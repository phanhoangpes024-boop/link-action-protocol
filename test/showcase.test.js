// Showcase and demo app pages: generated from site/src/demos.js, bilingual, prompts open in assistants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';
import { DEMOS } from '../site/src/demos.js';

const app = createApp({ db: openDb(':memory:'), config: { dbPath: ':memory:', publicBaseUrl: 'https://hub.example', sessionSecret: 's' }, checker: async () => ({}) });
const html = async (p) => (await app.request(p)).text();
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

test('Showcase lists every demo app with a link to its page, in both languages', async () => {
  for (const lang of ['vi', 'en']) {
    const page = await html(`/showcase?lang=${lang}`);
    for (const d of DEMOS) {
      assert.ok(page.includes(`href="/showcase/${d.slug}"`), `${lang}: card for ${d.slug}`);
      assert.ok(unescape(page).includes(d.name[lang]), `${lang}: name of ${d.slug}`);
    }
  }
});

test('The home page shows every demo app with a link to its page, and hides them while searching', async () => {
  for (const lang of ['vi', 'en']) {
    const page = unescape(await html(`/?lang=${lang}`));
    assert.ok(page.includes('class="home-demos"'), lang);
    for (const d of DEMOS) {
      assert.ok(page.includes(`href="/showcase/${d.slug}"`), `${lang}: ${d.slug}`);
      assert.ok(page.includes(d.name[lang]), `${lang}: name of ${d.slug}`);
    }
  }
  assert.ok(!(await html('/?q=shop')).includes('class="home-demos"'));
});

test('A demo page has the walkthrough, every prompt with copy and open buttons, and links to the app', async () => {
  for (const d of DEMOS) {
    for (const lang of ['vi', 'en']) {
      const page = unescape(await html(`/showcase/${d.slug}?lang=${lang}`));
      assert.match(page, /class="phone"/);
      for (const s of d.steps) assert.ok(page.includes(s[lang]), `step ${s[lang]}`);
      for (const [i, p] of d.prompts.entries()) {
        assert.ok(page.includes(`id="prompt-${i}">${p.prompt[lang]}<`), `prompt ${i} text`);
        assert.ok(page.includes(`data-copy="prompt-${i}"`), `prompt ${i} copy button`);
        assert.ok(page.includes(`https://chatgpt.com/?q=${encodeURIComponent(p.prompt[lang])}`), `prompt ${i} opens in ChatGPT`);
        assert.ok(page.includes(`https://claude.ai/new?q=${encodeURIComponent(p.prompt[lang])}`), `prompt ${i} opens in Claude`);
        assert.ok(p.prompt[lang].includes(d.origin), 'every prompt names the app address, so the agent reads it first');
      }
      assert.ok(page.includes(`href="${d.origin}"`), 'button to open the app');
      assert.match(page, /<script type="module" src="\/js\/showcase.js"><\/script>/);
    }
  }
  assert.equal((await app.request('/showcase/nope')).status, 404);
});

test('Demo prompts keep personal data out of links: the hold prompt is answered with a fragment, not a query', () => {
  // The prompt gives a sample name and phone; the shop's own guide tells agents to put them after #.
  const hold = DEMOS[0].prompts.find((p) => /0901234567/.test(p.prompt.en));
  assert.ok(hold, 'a hold prompt with a sample phone exists');
  assert.match(hold.expect.en, /after #/);
});
