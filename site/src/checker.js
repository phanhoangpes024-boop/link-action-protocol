// Automated check of a website before it is listed (PROTOCOL 12.2, the parts testable from outside).
// GET only, through safeFetch; opens only the example links the website declares, at most 8 per check.
// The result is advice for the reviewer; a reviewer always makes the final approval.
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { ROOT } from './config.js';
import { safeFetch } from './safefetch.js';

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validateManifest = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'spec', 'lap.schema.json'), 'utf8')));

export const LEVELS = {
  autonomous: { label: 'WFA Autonomous', rank: 5, note: 'Has actions that run from signed intents (self-declared, signatures not verified)' },
  action_plus: { label: 'WFA Action+', rank: 4, note: 'Proposes actions with machine-readable previews (lap=json) and JSON receipts' },
  action: { label: 'WFA Action', rank: 3, note: 'Proposes actions: preview page, user confirmation, receipt' },
  tool: { label: 'WFA Tool', rank: 2, note: 'Tools that run in the browser straight from a link' },
  read: { label: 'WFA Read', rank: 1, note: 'Information lookup through links' },
};

// Parameters that must never appear in a link (INV-2): passwords, OTP codes, cards, ID documents, tokens, history...
// Includes common Vietnamese spellings (mat_khau, so_the, cccd, stk...) so local sites are covered too.
const SENSITIVE = /(^|_)(pass(word)?|pwd|mat_?khau|otp|cvv|cvc|pin|card|so_?the|cccd|cmnd|ssn|passport|token|secret|api_?key|stk|so_?tk|account(_?number)?|bank_?account|lich_?su|history|cookie|session)($|_)/i;
const PHONE = /(?:^|[^\d])(?:\+\d{9,15}|0\d{9,10})(?:$|[^\d])/;
const EMAIL = /[^\s@=&?]+@[^\s@=&?]+\.[a-z]{2,}/i;

const short = (s, n = 200) => (String(s ?? '').length > n ? String(s).slice(0, n - 1) + '…' : String(s ?? ''));

export function computeLevel(manifest) {
  const acts = manifest?.actions ?? [];
  if (acts.some((a) => a.kind === 'execute')) return 'autonomous';
  if (acts.some((a) => a.kind === 'propose' && a.resolve?.json && a.receipt?.json)) return 'action_plus';
  if (acts.some((a) => a.kind === 'propose')) return 'action';
  if (acts.some((a) => a.kind === 'render')) return 'tool';
  if (acts.some((a) => a.kind === 'read')) return 'read';
  return null;
}

export function suggestCategory(manifest) {
  const acts = manifest?.actions ?? [];
  const profiles = new Set([...(manifest?.profiles ?? []), ...acts.map((a) => a.profile).filter(Boolean)]);
  if (profiles.has('device')) return 'devices';
  if (profiles.has('publish')) return 'publishing';
  if (acts.some((a) => a.kind === 'propose')) return 'bookings';
  if (acts.some((a) => a.kind === 'render')) return 'tools';
  return 'lookup';
}

/** Lint a manifest for what the schema cannot catch (same origin, personal data, sensitive params). */
export function lintManifest(m, origin) {
  const errors = [];
  const warnings = [];
  let providerOrigin = null;
  try { providerOrigin = new URL(m.provider.url).origin; } catch { errors.push('provider.url is not an absolute URL.'); }
  if (providerOrigin && providerOrigin !== origin) errors.push(`provider.url (${providerOrigin}) differs from the submitted origin (${origin}).`);
  for (const a of m.actions ?? []) {
    const tpl = String(a.url_template ?? '');
    if (!(tpl.startsWith(origin + '/') || tpl === origin || tpl.startsWith('/'))) errors.push(`${a.id}: url_template must belong to ${origin}.`);
    for (const name of Object.keys(a.params ?? {})) if (SENSITIVE.test(name)) errors.push(`${a.id}: parameter "${name}" looks like sensitive data and must not be in a link (INV-2).`);
    for (const name of Object.keys(a.fragment?.keys ?? {})) if (SENSITIVE.test(name)) errors.push(`${a.id}: fragment key "${name}" looks like sensitive data (INV-2).`);
    for (const ex of a.examples ?? []) {
      let u;
      try { u = new URL(ex.url, origin); } catch { errors.push(`${a.id}: example "${short(ex.url, 80)}" is not a valid URL.`); continue; }
      if (u.origin !== origin) errors.push(`${a.id}: example points outside the domain (${u.origin}).`);
      const q = decodeURIComponent(u.search.replace(/\+/g, ' '));
      if (PHONE.test(q) || EMAIL.test(q)) errors.push(`${a.id}: example puts a phone number or email in the query; personal data may only appear after # (INV-2).`);
    }
    if (a.kind === 'propose' && !a.receipt) errors.push(`${a.id}: a propose action must declare a receipt.`);
  }
  if (!(m.actions ?? []).length) errors.push('The manifest declares no actions.');
  if (!m.docs?.llms_txt) warnings.push('Declare docs.llms_txt so general AI assistants can read it.');
  return { errors, warnings };
}

/**
 * Check one website. Returns a report to store and display (structured, truncated data only).
 * @param {string} input any URL of the website (its origin is used)
 */
/**
 * PROTOCOL 3.4: chat apps append their own names to links (ChatGPT adds utm_source=chatgpt.com).
 * A ready example must stay ready with such a name added; otherwise every link the assistant writes fails.
 */
async function checkTrackingNames(ex, get, report) {
  const status = async (url) => {
    url.searchParams.set('lap', 'json');
    const r = await get(url.href, 'application/vnd.lap+json');
    try { return JSON.parse(r.body).status; } catch { return null; }
  };
  const plain = await status(new URL(ex.url));
  if (plain !== 'ready') return;
  const tracked = new URL(ex.url);
  tracked.searchParams.set('utm_source', 'chatgpt.com');
  const after = await status(tracked);
  if (after !== 'ready') report.warnings.push(`${ex.id}: the example stops working when a chat app adds utm_source=chatgpt.com (status "${after}"). Ignore tracking names such as utm_*, fbclid and gclid (PROTOCOL 3.4).`);
}

export async function checkSite(input, { fetchImpl = safeFetch, fetchOptions = {}, maxExamples = 8 } = {}) {
  const report = { checked_at: new Date().toISOString(), origin: null, ok: false, level: null, errors: [], warnings: [], provider: null, actions: [], llms_txt: false, suggested_category: null };
  let origin;
  try { origin = new URL(input).origin; } catch { report.errors.push('Invalid URL.'); return report; }
  report.origin = origin;
  const get = (url, accept) => fetchImpl(url, { accept, ...fetchOptions });

  // 1. Discovery file
  let manifest;
  try {
    const r = await get(origin + '/.well-known/lap.json', 'application/json');
    if (r.status !== 200) { report.errors.push(`/.well-known/lap.json returned HTTP ${r.status}. The website must publish the LAP discovery file.`); }
    else {
      try { manifest = JSON.parse(r.body); } catch { report.errors.push('/.well-known/lap.json is not valid JSON.'); }
      if (!/json/i.test(String(r.headers['content-type'] ?? ''))) report.warnings.push('lap.json should be served with Content-Type: application/json.');
      if (!/no-cache/i.test(String(r.headers['cache-control'] ?? ''))) report.warnings.push('lap.json should be served with Cache-Control: no-cache (SEC-10).');
    }
  } catch (e) {
    report.errors.push(`Could not load /.well-known/lap.json: ${e.message}`);
  }

  if (manifest) {
    if (!validateManifest(manifest)) {
      for (const err of (validateManifest.errors ?? []).slice(0, 8)) report.errors.push(`Schema: ${err.instancePath || '(root)'} ${err.message}`);
    } else {
      const lint = lintManifest(manifest, origin);
      report.errors.push(...lint.errors);
      report.warnings.push(...lint.warnings);
    }
    report.provider = { name: short(manifest.provider?.name, 80), description: short(manifest.provider?.description, 280) };
    // Keep only same-origin http(s) example links (blocks javascript:, data: and external links).
    const sameOriginUrl = (raw) => {
      try { const u = new URL(raw, origin); return /^https?:$/.test(u.protocol) && u.origin === origin ? short(u.toString(), 600) : null; } catch { return null; }
    };
    const KINDS = ['read', 'render', 'propose', 'execute'];
    const RISKS = ['R0', 'R1', 'R2', 'R3'];
    report.actions = (Array.isArray(manifest.actions) ? manifest.actions : []).slice(0, 20).map((a) => ({
      id: short(a?.id, 60), kind: KINDS.includes(a?.kind) ? a.kind : 'read', risk: RISKS.includes(a?.risk) ? a.risk : 'R0', summary: short(a?.summary, 200),
      example: a?.examples?.[0]?.url ? sameOriginUrl(a.examples[0].url) : null,
    }));
    report.level = computeLevel(manifest);
    report.suggested_category = suggestCategory(manifest);

    // 2. Open the example links (GET is safe by INV-1), same origin only.
    if (!report.errors.length) {
      const examples = [];
      for (const a of manifest.actions) for (const [i, ex] of (a.examples ?? []).entries()) examples.push({ id: a.id, url: new URL(ex.url, origin), json: i === 0 && a.resolve?.json === true });
      for (const ex of examples.slice(0, maxExamples)) {
        try {
          const r = await get(ex.url.origin + ex.url.pathname + ex.url.search, 'text/html,application/json');
          if (new URL(r.url).origin !== origin) report.errors.push(`${ex.id}: example redirects outside the domain.`);
          else if (r.status >= 400) report.errors.push(`${ex.id}: example ${ex.url.pathname}${ex.url.search} returned HTTP ${r.status}.`);
          else if (ex.json) await checkTrackingNames(ex, get, report);
        } catch (e) {
          report.errors.push(`${ex.id}: could not open the example (${e.message}).`);
        }
      }
      if (examples.length > maxExamples) report.warnings.push(`Only ${maxExamples} of ${examples.length} example links were tried.`);
    }
  }

  // 3. llms.txt (optional, but helps general assistants)
  try {
    const r = await get(origin + '/llms.txt', 'text/plain');
    report.llms_txt = r.status === 200 && r.body.length > 20;
  } catch { /* ignore */ }
  if (!report.llms_txt) report.warnings.push('No /llms.txt yet for AI assistants that cannot read JSON.');

  report.ok = !!manifest && report.errors.length === 0 && !!report.level;
  if (!report.ok) report.level = report.errors.length ? null : report.level;
  return report;
}
