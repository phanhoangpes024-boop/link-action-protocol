// The checker opens links submitted by strangers: it must block every path into the private network and every way to hang or crash it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { safeFetch, isPublicAddress } from '../site/src/safefetch.js';

let server, base;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/big') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('x'.repeat(2 * 1024 * 1024)); return; }
    if (req.url === '/big-chunked') { res.writeHead(200); const t = setInterval(() => res.write('x'.repeat(64 * 1024)), 1); res.on('close', () => clearInterval(t)); return; }
    if (req.url === '/hang') return; // never answers
    if (req.url === '/loop') { res.writeHead(302, { location: '/loop' }); res.end(); return; }
    if (req.url === '/gzip') { res.writeHead(200, { 'content-encoding': 'gzip' }); res.end('xx'); return; }
    if (req.url === '/creds') { res.writeHead(302, { location: 'http://user:pass@127.0.0.1/' }); res.end(); return; }
    if (req.url === '/to-js') { res.writeHead(302, { location: 'javascript:alert(1)' }); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections?.(); server.close(); });

test('Address classification: private is blocked, public is allowed', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.5', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fc00::1', 'fd12::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '224.0.0.1', '::7f00:1', '::ffff:0:7f00:1', '64:ff9b:1::7f00:1']) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ['1.1.1.1', '8.8.8.8', '9.9.9.9', '2606:4700:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
});

test('Blocked at the URL: http, odd ports, credentials, private IPs and disguised forms', async () => {
  const cases = [
    'http://example.com/', 'https://example.com:8443/', 'https://user:pass@example.com/',
    'https://127.0.0.1/', 'https://0x7f.0.0.1/', 'https://2130706433/', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/',
    'https://10.0.0.1/', 'https://169.254.169.254/latest/meta-data/', 'https://localhost/', 'https://app.localhost/', 'https://printer.local/',
    'ftp://example.com/', 'file:///etc/passwd', 'not a url',
  ];
  for (const u of cases) {
    await assert.rejects(safeFetch(u), (e) => ['bad_url', 'private_address'].includes(e.code), u);
  }
});

test('A host name resolving to a private address is blocked at DNS time (not only by name)', async () => {
  // "localhost." (trailing dot) passes the name check but resolves to 127.0.0.1.
  await assert.rejects(safeFetch('https://localhost./'), (e) => e.code === 'private_address');
});

test('Size limit: a large Content-Length and an endless stream are both cut off', async () => {
  await assert.rejects(safeFetch(base + '/big', { allowPrivate: true, maxBytes: 100000 }), (e) => e.code === 'too_large');
  await assert.rejects(safeFetch(base + '/big-chunked', { allowPrivate: true, maxBytes: 100000 }), (e) => e.code === 'too_large');
});

test('Time limit, redirect limit, compressed responses refused', async () => {
  await assert.rejects(safeFetch(base + '/hang', { allowPrivate: true, timeoutMs: 300 }), (e) => e.code === 'timeout');
  await assert.rejects(safeFetch(base + '/loop', { allowPrivate: true }), (e) => e.code === 'too_many_redirects');
  await assert.rejects(safeFetch(base + '/gzip', { allowPrivate: true }), (e) => e.code === 'encoding');
});

test('Redirects are checked again: targets with credentials or javascript: are blocked', async () => {
  await assert.rejects(safeFetch(base + '/creds', { allowPrivate: true }), (e) => e.code === 'bad_url');
  await assert.rejects(safeFetch(base + '/to-js', { allowPrivate: true }), (e) => e.code === 'bad_url');
});

test('The normal case still works', async () => {
  const r = await safeFetch(base + '/', { allowPrivate: true });
  assert.equal(r.status, 200);
  assert.equal(r.body, 'ok');
});
