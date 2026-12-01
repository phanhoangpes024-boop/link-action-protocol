// LAP MCP, hosted: the same tools as mcp/lap-mcp.mjs over MCP Streamable HTTP (stateless JSON responses), so web
// and phone clients (claude.ai custom connectors) can add it by URL. Two differences from the local server:
// every request goes through safeFetch (public https addresses only: SSRF rules of the directory checker), and no
// key is stored: lap_post and lap_undo take the person's key on each call and send it only to the URL it is for.
import { createLap, VERSION } from '../../mcp/lap-mcp.mjs';
import { safeFetch } from './safefetch.js';
import { RateLimiter, log } from './util.js';

export const MCP_ENDPOINT = '/mcp/server';

/** The fetch the tools use, over safeFetch, in the shape lap-mcp.mjs expects. */
function guardedHttp(allowPrivate, hub) {
  return async (url, init = {}) => {
    const headers = { ...(init.headers ?? {}) };
    // The hub secret goes only to the LAP apps that share it, never to another site.
    if (hub.secret && hub.origins.includes(new URL(url).origin)) headers['x-lap-hub'] = hub.secret;
    const accept = headers.Accept ?? headers.accept ?? '*/*';
    delete headers.Accept;
    delete headers.accept;
    const r = await safeFetch(url, {
      method: init.method ?? 'GET', headers, body: init.body ?? null, accept, allowPrivate,
      timeoutMs: 20000, maxBytes: 5_000_000, maxRedirects: 3, userAgent: `lap-mcp-hosted/${VERSION} (+https://linkactionprotocol.com/mcp)`,
    });
    const type = String(r.headers['content-type'] ?? '').toLowerCase();
    let json = null;
    if (type.includes('json')) { try { json = JSON.parse(r.body); } catch { /* keep the text */ } }
    return { status: r.status, ok: r.status >= 200 && r.status < 300, url: r.url, type, buf: r.bytes, json, text: () => r.body };
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, accept, authorization, mcp-protocol-version, mcp-session-id',
  'Access-Control-Expose-Headers': 'mcp-session-id',
};

/** Mount POST /mcp/server (JSON-RPC in, JSON out), GET (405: no event stream) and OPTIONS (CORS). */
export function mountRemoteMcp(app, { allowPrivate = false, ipOf, hubSecret = '', hubOrigins = [] }) {
  const lap = createLap({ http: guardedHttp(allowPrivate, { secret: hubSecret, origins: hubOrigins }), keys: false });
  // Web clients share their servers' addresses, so the per-address limit is generous; calls in flight are capped.
  const limiter = new RateLimiter(600, 60_000);
  const MAX_IN_FLIGHT = 48;
  let inFlight = 0;
  const withCors = (c) => { for (const [k, v] of Object.entries(CORS)) c.header(k, v); c.header('Cache-Control', 'no-store'); };
  const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

  app.options(MCP_ENDPOINT, (c) => { withCors(c); return c.body(null, 204); });
  app.get(MCP_ENDPOINT, (c) => { withCors(c); c.header('Allow', 'POST'); return c.json(rpcError(null, -32000, 'POST JSON-RPC messages here; this server has no event stream. Guide: https://linkactionprotocol.com/mcp'), 405); });
  app.post(MCP_ENDPOINT, async (c) => {
    withCors(c);
    if (!limiter.take('ip:' + ipOf(c))) return c.json(rpcError(null, -32000, 'Too many requests; wait a minute.'), 429);
    if (inFlight >= MAX_IN_FLIGHT) return c.json(rpcError(null, -32000, 'The server is busy; try again in a few seconds.'), 503);
    if (Number(c.req.header('content-length') ?? 0) > 1_000_000) return c.json(rpcError(null, -32600, 'Request too large.'), 413);
    let msg;
    try { msg = JSON.parse(await c.req.text()); } catch { return c.json(rpcError(null, -32700, 'Parse error'), 400); }
    const one = async (m) => {
      if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return rpcError(m?.id, -32600, 'Invalid Request');
      try {
        const result = await lap.handle(m);
        if (m.id === undefined) return undefined; // a notification: nothing to answer
        if (m.method === 'tools/call') log('mcp.call', { tool: m.params?.name, error: Boolean(result?.isError) });
        return { jsonrpc: '2.0', id: m.id, result };
      } catch (err) {
        return m.id === undefined ? undefined : rpcError(m.id, err.code ?? -32603, err.message);
      }
    };
    inFlight++;
    try {
      if (Array.isArray(msg)) {
        const out = (await Promise.all(msg.slice(0, 20).map(one))).filter(Boolean);
        return out.length ? c.json(out) : c.body(null, 202);
      }
      const out = await one(msg);
      return out ? c.json(out) : c.body(null, 202);
    } finally { inFlight--; }
  });
}
