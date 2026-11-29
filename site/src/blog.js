// Blog: Markdown files in site/content/blog, one per language: <slug>.<lang>.md with a short front matter.
// The list page, each post, the RSS feed, the sitemap and llms.txt are all generated from these files (INV-9).
//
// ---
// title: What LAP is, in one minute
// description: One or two sentences that answer the question; shown in search results and on social cards.
// date: 2026-11-29
// updated: 2026-12-02          (optional)
// tags: protocol, mcp          (optional)
// image: /images/og/default.jpg (optional, 1200x630)
// draft: true                  (optional: hidden everywhere)
// ---
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';
import { LANGS } from './i18n.js';
import { renderMarkdown, plainText } from './markdown.js';

export const BLOG_DIR = path.join(ROOT, 'site', 'content', 'blog');
const FILE = /^([a-z0-9][a-z0-9-]{0,79})\.([a-z]{2})\.md$/;

function parse(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  const meta = {};
  if (!m) return { meta, body: text };
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line.trim());
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  return { meta, body: m[2] };
}

/** All published posts, newest first: [{ slug, date, updated, versions: { vi: {...}, en: {...} } }]. */
export function loadPosts(dir = BLOG_DIR) {
  if (!fs.existsSync(dir)) return [];
  const bySlug = new Map();
  for (const name of fs.readdirSync(dir)) {
    const f = FILE.exec(name);
    if (!f || !LANGS.includes(f[2])) continue;
    const { meta, body } = parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    if (meta.draft === 'true' || !meta.title || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date ?? '')) continue;
    const { html, headings } = renderMarkdown(body);
    const words = plainText(body).split(' ').filter(Boolean).length;
    const post = bySlug.get(f[1]) ?? { slug: f[1], versions: {} };
    post.versions[f[2]] = {
      lang: f[2], title: meta.title, description: meta.description ?? '', date: meta.date,
      updated: /^\d{4}-\d{2}-\d{2}$/.test(meta.updated ?? '') ? meta.updated : null,
      tags: (meta.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      image: meta.image || null, html, headings, words, minutes: Math.max(1, Math.round(words / 220)),
    };
    bySlug.set(f[1], post);
  }
  const posts = [...bySlug.values()].map((p) => {
    const all = Object.values(p.versions);
    return { ...p, date: all.map((v) => v.date).sort()[0], updated: all.map((v) => v.updated ?? v.date).sort().at(-1) };
  });
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** The version of a post for a language, falling back to another language when it is not translated yet. */
export function versionFor(post, lang) {
  return post.versions[lang] ?? post.versions.en ?? Object.values(post.versions)[0];
}
