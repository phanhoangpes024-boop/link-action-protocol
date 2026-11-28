// Fixture servers that play the websites submitted to the directory (127.0.0.1, tests enable allowPrivate).
import http from 'node:http';

export function goodManifest(origin, over = {}) {
  return {
    lap: '1.0', updated: '2026-11-27T00:00:00Z',
    provider: { name: 'Test Studio', url: origin + '/', description: 'Fictional studio used in tests' },
    docs: { llms_txt: origin + '/llms.txt' },
    actions: [{
      id: 'booking.create', kind: 'propose', risk: 'R2',
      summary: 'Prepare a booking for the user to confirm.',
      url_template: origin + '/book{?slot}',
      params: { slot: { type: 'code', required: true } },
      fragment: { prefill: { name: 'full_name', phone: 'tel' }, consent_required: true },
      commit: { consent: 'interactive', idempotency: true },
      receipt: { url_template: origin + '/r/{id}' },
      examples: [{ utterance: 'Book slot A', url: origin + '/book?slot=A#full_name=Lan&tel=0912345678' }],
    }],
    ...over,
  };
}

/** One server cannot host several "websites" by path prefix: each scenario gets its own server. */
export async function fixtureServer(handler) {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    handler(req, res, origin);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, hits, close: () => { server.closeAllConnections?.(); server.close(); } };
}

export function siteHandler(manifestFn, { llms = true, exampleStatus = 200 } = {}) {
  return (req, res, origin) => {
    if (req.url === '/.well-known/lap.json') {
      const m = manifestFn(origin);
      if (m === null) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' });
      res.end(typeof m === 'string' ? m : JSON.stringify(m));
      return;
    }
    if (req.url === '/llms.txt' && llms) { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('# Test Studio\nA long enough guide for AI assistants.'); return; }
    if (req.url.startsWith('/book')) { res.writeHead(exampleStatus, { 'content-type': 'text/html' }); res.end('<h1>Preview</h1>'); return; }
    res.writeHead(404); res.end();
  };
}
