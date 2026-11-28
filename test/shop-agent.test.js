// Acceptance 1: a test client that only knows the shop's origin reads the manifest, finds the data source,
// looks up variants and prepares a valid hold request. No SKU, path or parameter value is hard-coded here:
// everything comes from /.well-known/lap.json and the data sources it declares.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShop } from '../shop/src/app.js';

const ORIGIN = 'http://shop.test';

/** Minimal RFC 6570 expansion for "path{?a,b,c}" templates. */
function expand(template, values) {
  return template.replace(/\{\?([^}]+)\}/, (_, names) => {
    const q = new URLSearchParams();
    for (const n of names.split(',')) if (values[n] !== undefined && values[n] !== '') q.set(n, String(values[n]));
    return q.size ? `?${q}` : '';
  });
}

test('An agent that knows only the origin prepares a valid hold for an outdoor wedding outfit', async () => {
  const app = createShop({ publicBaseUrl: ORIGIN });
  const fetchJson = async (url) => (await app.request(url, { headers: { accept: 'application/vnd.lap+json, application/json' } })).json();

  // 1. Discovery.
  const manifest = await fetchJson(`${ORIGIN}/.well-known/lap.json`);
  const action = (id) => manifest.actions.find((a) => a.id === id);
  const catalog = await fetchJson(manifest.data.catalog.url);
  const branches = (await fetchJson(manifest.data.branches.url)).branches;

  // 2. Understand the customer's words through the shop's own vocabulary.
  const branch = branches.find((b) => /Quận 3/.test(b.name)).code;
  const occasion = Object.entries(catalog.occasions).find(([, name]) => /cưới/i.test(name))[0];
  const owned = Object.entries(catalog.owned_items).find(([, name]) => /sneaker trắng/i.test(name))[0];
  const budget = 900000;
  const size = 'M';

  // 3. Compose an outfit from data: a top and a bottom that pair with the owned sneakers, in stock, under budget.
  const slot = (p) => catalog.categories[p.category].slot;
  const candidates = (s) => catalog.products.filter((p) => slot(p) === s && p.occasions.includes(occasion) && p.pairs_with.includes(owned))
    .flatMap((p) => p.variants.filter((v) => v.size === size && v.stock[branch] > 0).map((v) => ({ ...v, price: p.price, product: p })));
  let best = null;
  for (const top of candidates('top')) for (const bottom of candidates('bottom')) {
    if (top.color === bottom.color) continue;
    const total = top.price + bottom.price;
    if (total <= budget && (!best || total > best.total)) best = { items: [top, bottom], total };
  }
  assert.ok(best, 'found an outfit in the data');
  const mon = best.items.map((v) => v.code).join(',');

  // 4. Check it with outfit.view, then prepare hold.create from the templates.
  const view = await fetchJson(expand(action('outfit.view').url_template, { mon, co: owned, cn: branch, ngansach: budget }) + '&lap=json');
  assert.equal(view.status, 'ready', JSON.stringify(view.issues));
  assert.equal(view.understood.total, best.total);
  const holdUrl = expand(action('hold.create').url_template, { mon, cn: branch });
  const hold = await fetchJson(holdUrl);
  assert.equal(hold.status, 'ready', JSON.stringify(hold.issues));
  assert.equal(hold.action, 'hold.create');
  assert.ok(hold.understood.seen_version);
  assert.equal(hold.commit.consent, 'interactive', 'the customer confirms on the page');
  assert.ok(new URL(holdUrl).origin === ORIGIN);
});
