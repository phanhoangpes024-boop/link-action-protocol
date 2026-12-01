// Fetch a URL submitted by a stranger, safely.
// SSRF protection: https on port 443 only; resolve DNS and refuse if ANY address is private;
// connect to exactly the address that was checked (DNS rebinding); check again after every redirect.
// Limits: time, size, redirect count; compressed responses are refused (zip bombs).
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const BLOCK = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) BLOCK.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [
  // ::/96 (IPv4-compatible), ::ffff:0:0:0/96 (SIIT) and 64:ff9b:1::/48 (local NAT64) can all carry an IPv4 address.
  ['::', 96], ['::1', 128], ['::ffff:0:0:0', 96], ['64:ff9b:1::', 48], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32], ['64:ff9b::', 96], ['100::', 64], ['2002::', 16],
]) BLOCK.addSubnet(ip, bits, 'ipv6');

export class FetchError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** true if the IP address is a public internet address. */
export function isPublicAddress(ip) {
  const fam = net.isIP(ip);
  if (!fam) return false;
  if (fam === 6) {
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (m) return isPublicAddress(m[1]);
    return !BLOCK.check(ip, 'ipv6');
  }
  return !BLOCK.check(ip, 'ipv4');
}

function makeLookup(allowPrivate) {
  return (hostname, options, cb) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
      if (err) return cb(new FetchError('dns', `Could not resolve ${hostname}`));
      if (!addrs.length) return cb(new FetchError('dns', `${hostname} has no address`));
      if (!allowPrivate && addrs.some((a) => !isPublicAddress(a.address))) {
        return cb(new FetchError('private_address', `${hostname} points to a private address, not allowed`));
      }
      const chosen = addrs[0];
      if (options && options.all) return cb(null, [{ address: chosen.address, family: chosen.family }]);
      return cb(null, chosen.address, chosen.family);
    });
  };
}

function checkUrl(u, allowPrivate) {
  if (u.username || u.password) throw new FetchError('bad_url', 'URL must not contain a username or password');
  if (!allowPrivate) {
    if (u.protocol !== 'https:') throw new FetchError('bad_url', 'Only https:// is accepted');
    if (u.port && u.port !== '443') throw new FetchError('bad_url', 'Only port 443 is accepted');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && !isPublicAddress(host)) throw new FetchError('private_address', 'Private address, not allowed');
    if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new FetchError('private_address', 'Private host name, not allowed');
  } else if (!/^https?:$/.test(u.protocol)) {
    throw new FetchError('bad_url', 'Only http(s) is accepted');
  }
}

function once(u, { timeoutMs, maxBytes, accept, allowPrivate, userAgent, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, {
      method,
      lookup: makeLookup(allowPrivate),
      headers: { ...headers, 'user-agent': userAgent, accept, 'accept-encoding': 'identity', ...(body !== null ? { 'content-length': Buffer.byteLength(body) } : {}) },
      timeout: timeoutMs,
    });
    const timer = setTimeout(() => req.destroy(new FetchError('timeout', `No response within ${timeoutMs / 1000} seconds`)), timeoutMs);
    req.on('socket', (sock) => {
      sock.on('connect', () => {
        // Final check: the address actually connected to.
        if (!allowPrivate && sock.remoteAddress && !isPublicAddress(sock.remoteAddress)) {
          req.destroy(new FetchError('private_address', 'Connection to a private address blocked'));
        }
      });
    });
    req.on('timeout', () => req.destroy(new FetchError('timeout', `No response within ${timeoutMs / 1000} seconds`)));
    req.on('error', (e) => { clearTimeout(timer); reject(e instanceof FetchError ? e : new FetchError('network', e.message)); });
    req.on('response', (res) => {
      const enc = String(res.headers['content-encoding'] ?? 'identity').toLowerCase();
      if (enc !== 'identity' && enc !== '') { req.destroy(); clearTimeout(timer); return reject(new FetchError('encoding', 'Server sent compressed data although none was requested')); }
      const len = Number(res.headers['content-length'] ?? 0);
      if (len > maxBytes) { req.destroy(); clearTimeout(timer); return reject(new FetchError('too_large', `Response too large (${len} bytes)`)); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) { req.destroy(new FetchError('too_large', `Response exceeds ${maxBytes} bytes`)); return; }
        chunks.push(c);
      });
      res.on('end', () => {
        clearTimeout(timer);
        const bytes = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, body: bytes.toString('utf8'), bytes });
      });
      res.on('error', (e) => { clearTimeout(timer); reject(e instanceof FetchError ? e : new FetchError('network', e.message)); });
    });
    req.end(body ?? undefined);
  });
}

/**
 * @returns {Promise<{status:number, headers:object, body:string, bytes:Buffer, url:string}>}
 */
export async function safeFetch(input, {
  timeoutMs = 6000, maxBytes = 512 * 1024, maxRedirects = 3, accept = '*/*',
  allowPrivate = false, userAgent = 'LAP-Checker/0.1 (Works For AI directory)', method = 'GET', headers = {}, body = null,
} = {}) {
  let u;
  try { u = new URL(input); } catch { throw new FetchError('bad_url', 'Invalid URL'); }
  for (let hop = 0; hop <= maxRedirects; hop++) {
    checkUrl(u, allowPrivate);
    const r = await once(u, { timeoutMs, maxBytes, accept, allowPrivate, userAgent, method, headers, body });
    // Only reads follow redirects; a POST answers with its own status (a commit is never replayed elsewhere).
    if (method === 'GET' && r.status >= 300 && r.status < 400 && r.headers.location) {
      try { u = new URL(r.headers.location, u); } catch { throw new FetchError('bad_redirect', 'Redirect to an invalid URL'); }
      continue;
    }
    return { ...r, url: u.toString() };
  }
  throw new FetchError('too_many_redirects', `More than ${maxRedirects} redirects`);
}
