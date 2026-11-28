// Website icons for the directory. The directory never loads images from other origins (CSP img-src 'self'),
// so the icon is fetched once at check time through safeFetch (SSRF limits, size limit), identified by its
// bytes rather than by headers, stored, and served from the directory's own origin with a sandbox CSP.
import { safeFetch } from './safefetch.js';

const MAX_BYTES = 100 * 1024;

/** Image type from the first bytes, or null. SVG must really be SVG markup. */
export function sniffImage(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  const head = buf.slice(0, 1024).toString('utf8').replace(/^﻿/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

/** Icon URLs declared on the home page, best first, then the usual locations. */
export function iconCandidates(html, origin) {
  const found = [];
  for (const tag of String(html ?? '').match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /\brel\s*=\s*["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? '';
    const href = /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
    if (!href || !/(^|\s)(icon|shortcut icon|apple-touch-icon)(\s|$)/.test(rel)) continue;
    try { found.push({ url: new URL(href.replace(/&amp;/g, '&'), origin + '/').toString(), svg: /svg/i.test(tag) || /\.svg(\?|$)/i.test(href) }); } catch { /* ignore */ }
  }
  found.sort((a, b) => Number(b.svg) - Number(a.svg)); // vector first: sharp at any size
  const urls = [...found.map((f) => f.url), `${origin}/favicon.svg`, `${origin}/favicon.ico`, `${origin}/favicon.png`];
  return [...new Set(urls)].filter((u) => u.startsWith('https://') || u.startsWith('http://'));
}

/** Returns { type, bytes } or null. Never throws. */
export async function fetchFavicon(origin, { fetchImpl = safeFetch, fetchOptions = {} } = {}) {
  let html = '';
  try { html = (await fetchImpl(origin + '/', { accept: 'text/html', ...fetchOptions })).body ?? ''; } catch { /* use the usual locations */ }
  for (const url of iconCandidates(html, origin).slice(0, 6)) {
    try {
      const r = await fetchImpl(url, { accept: 'image/*', maxBytes: MAX_BYTES, ...fetchOptions });
      if (r.status !== 200) continue;
      const bytes = r.bytes ?? Buffer.from(r.body ?? '', 'utf8');
      const type = sniffImage(bytes);
      if (type && bytes.length <= MAX_BYTES) return { type, bytes };
    } catch { /* try the next one */ }
  }
  return null;
}

/** Fetch and store a site's icon; keeps the previous one when the new fetch finds nothing. */
export async function refreshIcon(db, row, options = {}) {
  const icon = await fetchFavicon(row.origin, options);
  if (icon) db.prepare('UPDATE sites SET icon = ?, icon_type = ? WHERE id = ?').run(icon.bytes, icon.type, row.id);
  return icon;
}
