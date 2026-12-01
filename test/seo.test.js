// Search and answer engines: robots.txt, sitemap, canonical and hreflang, social cards, structured data,
// the About page and the blog (Markdown files -> list, posts, RSS, sitemap, llms.txt from one source).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../site/src/db.js';
import { createApp } from '../site/src/app.js';
import { DEMOS } from '../site/src/demos.js';
import { ROOT } from '../site/src/config.js';
import { renderMarkdown } from '../site/src/markdown.js';
import { loadPosts } from '../site/src/blog.js';

const BASE = 'https://hub.example';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lap-blog-'));
fs.writeFileSync(path.join(dir, 'first-post.en.md'), '---\ntitle: First post\ndescription: The first one.\ndate: 2026-11-01\ntags: Protocol\n---\n\n## Why\n\nBecause.\n\n## How\n\nLike [this](/protocol).\n');
fs.writeFileSync(path.join(dir, 'first-post.vi.md'), '---\ntitle: Bài đầu tiên\ndescription: Bài đầu.\ndate: 2026-11-01\n---\n\n## Vì sao\n\nVì vậy.\n');
fs.writeFileSync(path.join(dir, 'english-only.en.md'), '---\ntitle: English only\ndescription: Not translated.\ndate: 2026-11-20\n---\n\nText.\n');
fs.writeFileSync(path.join(dir, 'hidden.en.md'), '---\ntitle: Hidden\ndate: 2026-11-25\ndraft: true\n---\n\nSecret.\n');

const app = createApp({ db: openDb(':memory:'), config: { dbPath: ':memory:', publicBaseUrl: BASE, sessionSecret: 's' }, checker: async () => ({}), blogDir: dir });
const get = (p) => app.request(p);
const text = async (p) => (await get(p)).text();
const ldOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('robots.txt allows search and answer crawlers, blocks private areas and points to the sitemap', async () => {
  const res = await get('/robots.txt');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/plain/);
  const body = await res.text();
  for (const bot of ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Googlebot', 'Bingbot']) assert.match(body, new RegExp(`User-agent: ${bot}\\nAllow: /`));
  assert.match(body, /Disallow: \/api\//);
  assert.match(body, /Disallow: \/admin/);
  assert.ok(body.includes(`Sitemap: ${BASE}/sitemap.xml`));
});

test('The sitemap lists every public page in both languages with alternates, and no drafts', async () => {
  const res = await get('/sitemap.xml');
  assert.match(res.headers.get('content-type'), /xml/);
  const xml = await res.text();
  const paths = ['/', '/protocol', '/protocol/origins', '/showcase', ...DEMOS.map((d) => `/showcase/${d.slug}`), '/directory', '/blog', '/blog/first-post', '/blog/english-only', '/submit'];
  for (const p of paths) for (const lang of ['vi', 'en']) assert.ok(xml.includes(`<loc>${BASE}${p}?lang=${lang}</loc>`), `${p} ${lang}`);
  assert.ok(xml.includes(`hreflang="x-default" href="${BASE}/directory"`));
  assert.ok(!xml.includes('/about'));
  assert.ok(!xml.includes('/blog/hidden'));
  assert.ok(xml.includes('<lastmod>2026-11-01</lastmod>'));
});

test('Indexable pages carry a canonical per language, hreflang alternates, a social card and valid JSON-LD', async () => {
  for (const p of ['/', '/protocol', '/showcase', `/showcase/${DEMOS[0].slug}`, '/directory', '/blog', '/blog/first-post']) {
    for (const lang of ['vi', 'en']) {
      const html = await text(`${p}?lang=${lang}`);
      assert.ok(html.includes(`<link rel="canonical" href="${BASE}${p}?lang=${lang}">`), `${p} ${lang} canonical`);
      assert.ok(html.includes(`hreflang="x-default" href="${BASE}${p}"`), `${p} x-default`);
      assert.match(html, /<meta property="og:image" content="https:\/\/hub\.example\/images\/og\/[a-z-]+\.jpg">/, `${p} og:image`);
      assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
      assert.ok(ldOf(html).length >= 1, `${p} JSON-LD`);
    }
  }
  // Every social image the pages name exists on disk.
  for (const d of DEMOS) assert.ok(fs.existsSync(path.join('site', 'public', 'images', 'og', `demo-${d.slug}.jpg`)), d.slug);
  assert.ok(fs.existsSync(path.join('site', 'public', 'images', 'og', 'default.jpg')));
});

test('Search results and pages that are not public are not indexed', async () => {
  assert.match(await text('/directory?q=booking'), /<meta name="robots" content="noindex/);
  assert.match(await text('/nope'), /<meta name="robots" content="noindex/);
  assert.doesNotMatch(await text('/nope'), /rel="canonical"/);
});

test('The home page is the intro: flow, the MCP idea, facts, questions, no demo apps; /about redirects to it', async () => {
  const html = await text('/?lang=en');
  assert.match(html, /<h1>Any AI can get things done on the web/);
  assert.ok(html.includes('landing-flow'));
  for (const d of DEMOS) assert.ok(!html.includes(`href="/showcase/${d.slug}"`), d.slug);
  assert.ok(html.includes('href="/mcp"') && html.includes('N × M'));
  assert.ok(html.includes('Hoang Phan'));
  const types = ldOf(html).flatMap((g) => g['@graph'] ?? [g]).map((n) => n['@type']);
  for (const t of ['WebSite', 'Organization', 'Person', 'WebPage', 'FAQPage']) assert.ok(types.includes(t), t);
  assert.match(await text('/?lang=vi'), /<h1>Bất kỳ AI nào cũng làm được việc trên web/);
  const r = await get('/about?lang=vi');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/?lang=vi');
});

test('Menu order: intro, protocol, MCP, showcase, directory, blog', async () => {
  const nav = /<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/.exec(await text('/blog?lang=en'))[1];
  assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['/', '/protocol', '/mcp', '/showcase', '/directory', '/blog']);
});

test('Blog: list, post with table of contents, fallback language, drafts hidden, 404 for unknown posts', async () => {
  const list = await text('/blog?lang=en');
  assert.ok(list.indexOf('English only') < list.indexOf('First post'), 'newest first');
  assert.ok(!list.includes('Hidden'));
  const post = await text('/blog/first-post?lang=en');
  assert.match(post, /<h2 id="why">Why<\/h2>/);
  assert.match(post, /<a href="#how">How<\/a>/);
  const ld = ldOf(post).flatMap((g) => g['@graph'] ?? [g]).find((n) => n['@type'] === 'BlogPosting');
  assert.equal(ld.headline, 'First post');
  assert.equal(ld.datePublished, '2026-11-01');
  assert.match(post, /<meta property="og:type" content="article">/);
  assert.match(await text('/blog/first-post?lang=vi'), /Bài đầu tiên/);
  const fallback = await text('/blog/english-only?lang=vi');
  assert.match(fallback, /class="post-note"/);
  assert.match(fallback, /<div class="post-body" lang="en">/);
  assert.equal((await get('/blog/hidden')).status, 404);
  assert.equal((await get('/blog/../app.js')).status, 404);
});

test('RSS and llms.txt list the posts from the same files', async () => {
  const rss = await (await get('/blog/feed.xml?lang=en')).text();
  assert.match(rss, /<rss version="2.0"/);
  assert.ok(rss.includes(`<link>${BASE}/blog/first-post?lang=en</link>`));
  assert.ok(!rss.includes('Hidden'));
  const llms = await text('/llms.txt');
  assert.ok(llms.startsWith('# '), 'guide still comes first');
  assert.ok(llms.includes(`- First post: ${BASE}/blog/first-post`));
  assert.ok(llms.includes(`${BASE}/directory?category=bookings`));
});

test('Markdown is escaped and only safe links survive', () => {
  const { html, headings } = renderMarkdown('## Tiêu đề có dấu\n\n<script>x</script> [a](javascript:alert(1)) [b](https://x.example/?a=1&b=2) `<b>`\n\n| A | B |\n|---|--:|\n| 1 | 2 |');
  assert.equal(headings[0].id, 'tieu-de-co-dau');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('href="#"'));
  assert.ok(html.includes('href="https://x.example/?a=1&amp;b=2"'));
  assert.ok(html.includes('<code>&lt;b&gt;</code>'));
  assert.ok(html.includes('<td style="text-align:right">2</td>'));
});

test('The real blog posts parse and exist in both languages', () => {
  for (const p of loadPosts()) {
    for (const lang of ['vi', 'en']) assert.ok(p.versions[lang], `${p.slug} ${lang}`);
    for (const v of Object.values(p.versions)) assert.ok(v.description.length >= 50 && v.description.length <= 200, `${p.slug} ${v.lang} description length ${v.description.length}`);
  }
});

test('LAP MCP: the page in both languages, the download is the repository file, and every surface links to it', async () => {
  const vi = await text('/mcp?lang=vi');
  assert.match(vi, /<h1>Một MCP duy nhất cho/);
  for (const tool of ['lap_site', 'lap_read', 'lap_check', 'lap_post', 'lap_undo', 'lap_key']) assert.ok(vi.includes(tool), tool);
  assert.match(await text('/mcp?lang=en'), /<h1>One MCP server for/);
  const r = await get('/downloads/lap-mcp.mjs');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /javascript/);
  assert.equal(await r.text(), fs.readFileSync(path.join(ROOT, 'mcp', 'lap-mcp.mjs'), 'utf8'));
  assert.ok((await text('/llms.txt')).includes('/mcp'));
  assert.ok((await text('/sitemap.xml')).includes('/mcp'));
});
