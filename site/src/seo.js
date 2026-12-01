// Search engines and AI answer engines: canonical URLs, language alternates, social cards, structured data,
// robots.txt and the sitemap. Facts about the project come from one place (PROJECT) so every surface agrees (INV-9).
import { LANGS } from './i18n.js';

export const PROJECT = {
  name: 'Link Action Protocol (LAP)',
  short: 'LAP',
  author: { name: 'Hoang Phan', url: 'https://github.com/phanhoangpes024-boop' },
  // Published on purpose by the author, to be reached by people who want to build with LAP.
  contact: { email: 'phanhoangpes024@gmail.com', phone: '+84977644018', phoneLocal: '0977 644 018' },
  repo: 'https://github.com/phanhoangpes024-boop/link-action-protocol',
  issues: 'https://github.com/phanhoangpes024-boop/link-action-protocol/issues',
  published: '2026-11-28',
  licenses: { spec: 'CC BY 4.0', code: 'Apache-2.0' },
  image: '/images/og/default.jpg',
};

// Search and answer crawlers named explicitly, so the intent is clear even to readers of the file.
// Everything is open: the project wants to be found, quoted and learned from.
export const CRAWLERS = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'DuckDuckBot'];

/** Absolute URL of a page in one language (the canonical form), or without lang for x-default. */
export function pageUrl(base, pathname, lang) {
  return `${base || ''}${pathname}${lang ? `?lang=${lang}` : ''}`;
}

/** <link> tags for canonical and hreflang alternates. Every language version points at itself. */
export function alternateTags(base, pathname, lang, esc) {
  return [
    `<link rel="canonical" href="${esc(pageUrl(base, pathname, lang))}">`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(pageUrl(base, pathname, l))}">`),
    `<link rel="alternate" hreflang="x-default" href="${esc(pageUrl(base, pathname))}">`,
  ].join('\n');
}

const OG_LOCALE = { vi: 'vi_VN', en: 'en_US' };

/** Open Graph and Twitter card tags: the preview people see when a link is pasted into a chat or a post. */
export function socialTags({ base, pathname, lang, title, description, image, type = 'website', published, modified }, esc) {
  const img = /^https?:/.test(image ?? '') ? image : `${base || ''}${image || PROJECT.image}`;
  return [
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${esc(PROJECT.name)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(pageUrl(base, pathname, lang))}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:locale" content="${OG_LOCALE[lang] ?? 'en_US'}">`,
    ...LANGS.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`),
    ...(published ? [`<meta property="article:published_time" content="${esc(published)}">`] : []),
    ...(modified ? [`<meta property="article:modified_time" content="${esc(modified)}">`] : []),
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`,
  ].join('\n');
}

/** JSON-LD block. "<" is escaped so no text inside can close the script element. */
export function jsonLd(data) {
  const list = (Array.isArray(data) ? data : [data]).filter(Boolean);
  if (!list.length) return '';
  const graph = list.length === 1 ? { '@context': 'https://schema.org', ...list[0] } : { '@context': 'https://schema.org', '@graph': list };
  return `<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, '\\u003c')}</script>`;
}

// Reusable schema.org nodes, referenced by @id so every page describes the same project and author.
export const ids = (base) => ({ site: `${base}/#website`, org: `${base}/#project`, person: `${base}/about#author` });

export function personNode(base) {
  return { '@type': 'Person', '@id': ids(base).person, name: PROJECT.author.name, url: `${base}/about`, sameAs: [PROJECT.author.url] };
}

export function projectNodes(base, description) {
  const id = ids(base);
  return [
    { '@type': 'WebSite', '@id': id.site, url: `${base}/`, name: PROJECT.name, alternateName: PROJECT.short, description, inLanguage: LANGS, publisher: { '@id': id.org } },
    { '@type': 'Organization', '@id': id.org, name: PROJECT.name, alternateName: PROJECT.short, url: `${base}/`, logo: `${base}/favicon.svg`, sameAs: [PROJECT.repo], founder: { '@id': id.person } },
    personNode(base),
  ];
}

export function breadcrumb(base, lang, items) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: pageUrl(base, p, lang) })) };
}

export function robotsTxt(base) {
  const rules = ['Allow: /', 'Disallow: /api/', 'Disallow: /admin'];
  return [
    '# Link Action Protocol directory. Search engines, answer engines and AI assistants are welcome.',
    `# Guide for AI assistants: ${base}/llms.txt`,
    '',
    ...CRAWLERS.flatMap((bot) => [`User-agent: ${bot}`, ...rules, '']),
    'User-agent: *',
    ...rules,
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

/** entries: [{ path, lastmod?, langs? }]. Each language version is listed with all its alternates. */
export function sitemapXml(base, entries) {
  const urls = entries.flatMap(({ path, lastmod, langs = LANGS }) => langs.map((lang) => `  <url>
    <loc>${xml(pageUrl(base, path, lang))}</loc>
${lastmod ? `    <lastmod>${xml(lastmod)}</lastmod>\n` : ''}${langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xml(pageUrl(base, path, l))}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${xml(pageUrl(base, path))}"/>
  </url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

export function rssXml({ base, lang, title, description, posts }) {
  const items = posts.map((p) => `    <item>
      <title>${xml(p.title)}</title>
      <link>${xml(pageUrl(base, `/blog/${p.slug}`, lang))}</link>
      <guid isPermaLink="false">${xml(`${base}/blog/${p.slug}#${lang}`)}</guid>
      <pubDate>${new Date(p.date + 'T00:00:00Z').toUTCString()}</pubDate>
      <description>${xml(p.description)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(title)}</title>
    <link>${xml(pageUrl(base, '/blog', lang))}</link>
    <atom:link href="${xml(`${base}/blog/feed.xml?lang=${lang}`)}" rel="self" type="application/rss+xml"/>
    <description>${xml(description)}</description>
    <language>${lang}</language>
${items}
  </channel>
</rss>
`;
}
