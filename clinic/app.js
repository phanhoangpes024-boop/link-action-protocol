import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { bookId, bookUrl, bookingDates, brand, discovery, readId, services as defaultServices, slotsUrl } from './catalog.js';
import { home, page } from './ui.js';
import { createSQLiteStore } from './local-store.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
const anchor = (url, label) => '<a class="slot-link" href="' + esc(url) + '">' + esc(label) + '</a>';
const wantsJson = c => c.req.query('lap') === 'json' || (c.req.header('accept') ?? '').includes('application/vnd.lap+json');
const article = (title, body) => page({ title, content: '<section class="visit-panel"><a href="/">Danh mục khám</a><h1>' + esc(title) + '</h1>' + body + '</section>' });

function openSlots(catalog, date, taken) {
  const occupied = new Set(taken.map(row => row.service + '/' + row.time));
  return catalog.flatMap(s => s.times.filter(t => !occupied.has(s.code + '/' + t)).map(time => ({
    service: s.code, clinic: s.clinic, label: s.name, date, time, url: bookUrl(s.code,date,time)
  })));
}

const declaredParams = { [readId]: ['service','date'], [bookId]: ['service','date','time'] };
// Names that chat apps, ads and share buttons append on their own (ChatGPT adds utm_source=chatgpt.com).
// They carry no meaning for the action, so they are dropped, not reported (PROTOCOL 3.4).
const tracking = /^(utm_[a-z0-9_]*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|mc_cid|mc_eid|_ga|_gl|ref|ref_src|srsltid|si)$/i;

// PROTOCOL 3.4: normalize case and surrounding spaces in codes, and pad H:MM to HH:MM.
function normalize(query, names) {
  const clean = { service: v => v.trim().toLowerCase(), date: v => v.trim(), time: v => v.trim().replace(/^(\d):(\d\d)$/,'0$1:$2') };
  return Object.fromEntries(names.map(k => [k, typeof query[k] === 'string' ? clean[k](query[k]) : undefined]));
}

function evaluate(action, fields, catalog, dates, rows, undeclared = []) {
  const booking = action === bookId;
  const issues = [];
  const svc = catalog.find(s => s.code === fields.service);
  const date = fields.date || dates[0];
  const sameDay = rows.filter(r => r.date === date);
  const options = sameDay.filter(r => !fields.service || r.service === fields.service);
  const suggestionPool = rows.filter(r => (!svc || r.service === svc.code) && (!dates.includes(date) || r.date === date));
  // INV-5: when the asked time is taken, offer the nearest open times first ("chọn giờ gần nhất").
  const minutes = t => /^\d\d:\d\d$/.test(t ?? '') ? Number(t.slice(0,2)) * 60 + Number(t.slice(3)) : null;
  const asked = minutes(fields.time);
  const pool = [...(suggestionPool.length ? suggestionPool : rows)];
  if (asked !== null) pool.sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : 0) || Math.abs(minutes(a.time) - asked) - Math.abs(minutes(b.time) - asked));
  const fallback = pool.slice(0, 4);
  const suggestions = fallback.map(r => ({ label: r.label + ' · ' + r.date + ' · ' + r.time, url: booking ? r.url : slotsUrl(r.service,r.date) }));
  if (!suggestions.length) suggestions.push({ label: 'Xem danh mục lịch khám', url: '/' });
  const issue = (param, code, message) => issues.push({ param, code, message, suggestions });
  if (fields.service && !svc) issue('service','unknown_code','Chuyên khoa chưa có trong danh mục.');
  if (booking && !fields.service) issue('service','missing_param','Hãy chọn chuyên khoa.');
  if (booking && !fields.date) issue('date','missing_param','Hãy chọn ngày khám.');
  // PROTOCOL 3.4: an undeclared name gets an issue naming the declared ones, never a silent default.
  for (const name of undeclared) issue(name,'invalid_param','Tham số "' + name + '" không được hỗ trợ. Dùng: ' + declaredParams[action].join(', ') + '.');
  if (fields.date && !/^\d{4}-\d\d-\d\d$/.test(fields.date)) issue('date','invalid_param','Ngày cần có dạng YYYY-MM-DD.');
  else if (fields.date && !dates.includes(date)) {
    // Appendix B: past_date for days already gone; dates[0] is tomorrow, so today is out_of_range.
    const today = new Date(Date.parse(dates[0]) - 86400000).toISOString().slice(0,10);
    if (date < today) issue('date','past_date','Ngày này đã qua.');
    else issue('date','out_of_range','Ngày này ngoài lịch đang mở.');
  }
  if (booking && !fields.time) issue('time','missing_param','Hãy chọn giờ khám.');
  if (booking && fields.time && svc && !svc.times.includes(fields.time)) issue('time','invalid_param','Giờ này nằm ngoài lịch của chuyên khoa.');
  const slot = options.find(r => r.time === fields.time);
  if (!issues.length && ((booking && !slot) || (!booking && !options.length))) issue('time','unavailable','Đã hết khung giờ phù hợp.');
  let status = 'ready';
  if (issues.length) status = issues.some(i => i.code === 'missing_param') ? 'needs_input' : issues[0].code === 'unavailable' ? 'unavailable' : 'invalid';
  const result = { lap:'1.0', action, risk: booking ? 'R2' : 'R0', status, issues, summary: issues[0]?.message ?? (booking ? 'Xác nhận để giữ một khung giờ mẫu.' : 'Các khung giờ đang còn trống.') };
  if (booking && !issues.length) {
    // INV-3: bind confirmation to the exact published appointment details.
    result.understood = { ...slot, seen_version: JSON.stringify([svc.code, svc.name, svc.clinic, svc.district, date, slot.time]) };
    result.effects = [{ type:'reservation', target: svc.clinic, when:'on_commit', detail:'Giữ khung giờ trong hệ thống minh họa.' }];
    result.commit = { via:'page', consent:'interactive' };
  } else if (!booking) result.understood = { date, slots: options };
  return result;
}

function showIssues(result) {
  return '<div role="status">' + result.issues.map(i => '<p>' + esc(i.message) + '</p>').join('') + '</div><p>Chọn lịch khác</p><div class="slot-list">' +
    (result.issues[0]?.suggestions ?? []).map(s => anchor(s.url,s.label)).join(' ') + '</div>';
}

function bookingForm(slot) {
  const hidden = ['service','date','time','seen_version'].map(k => '<input type="hidden" name="' + k + '" value="' + esc(slot[k]) + '">').join('');
  return '<p>' + esc(slot.clinic) + ' · ' + esc(slot.label) + '</p><h2>' + esc(slot.time) + ' · ' + esc(slot.date) + '</h2>' +
    '<p>Bạn đang giữ một khung giờ trong lịch minh họa. Cơ sở thật sẽ không nhận được yêu cầu.</p>' +
    '<form method="post" action="/book">' + hidden + '<input type="hidden" name="idempotency_key" value="' + crypto.randomUUID() + '">' +
    '<label for="name">Tên mẫu (tùy chọn)</label><input id="name" name="name" maxlength="80" autocomplete="off" placeholder="Ví dụ: Khách Mộc"><small id="prefill" hidden>Tên đã được điền từ liên kết, bạn hãy kiểm tra lại.</small>' +
    '<button type="submit">Xác nhận đặt lịch mẫu</button></form>' +
    '<script>if(location.hash){const alias=new URLSearchParams(location.hash.slice(1)).get("name");if(alias){document.querySelector("#name").value=alias.slice(0,80);document.querySelector("#prefill").hidden=false}history.replaceState(null,"",location.pathname+location.search)}</script>';
}

// Demo bookings give their slot back after this many minutes, so visitors always find open times to try.
export const HOLD_MINUTES = 15;

// New bookings one address may make per hour (the demo has only a few dozen slots).
export const BOOKINGS_PER_HOUR = 6;

// SEC-6/7: counters expire; no addresses or aliases appear in storage, receipts or logs.
function makeLimiter(windowMs = 60000) {
  const windows = new Map();
  return (key, limit) => {
    const now = Date.now();
    if (windows.size > 1000) for (const [k, v] of windows) if (v.until <= now) windows.delete(k);
    let window = windows.get(key);
    if (!window || window.until <= now) { window = { until: now + windowMs, count: 0 }; windows.set(key,window); }
    return ++window.count <= limit;
  };
}

// SEC-7: the Worker sits behind Cloudflare; the node server passes its own reader (proxy header or socket).
const workerAddress = c => c.req.header('cf-connecting-ip') || 'local';

export function createClinicApp({store, origin, services = defaultServices, now = () => new Date(), clientAddress = workerAddress, holdMinutes = HOLD_MINUTES}) {
  const app = new Hono();
  const allowed = makeLimiter();
  // SEC-7: a per-minute limit alone lets one script take every demo slot in two minutes; cap new bookings per hour too.
  const allowedHourly = makeLimiter(3600000);
  // Bookings made before this instant no longer hold their slot.
  const releasedBefore = () => new Date(new Date(now()).getTime() - holdMinutes * 60000).toISOString();
  const view = async () => {
    const stamp = new Date(now());
    const dates = bookingDates(stamp);
    const rows = (await Promise.all(dates.map(async d => openSlots(services,d,await store.list(d,releasedBefore()))))).flat();
    return { dates, rows, updated: stamp.toISOString() };
  };
  const base = c => origin || new URL(c.req.url).origin;
  app.use('*', async (c,next) => {
    c.header('Cache-Control','no-cache, no-store');
    c.header('Referrer-Policy','no-referrer');
    c.header('X-Content-Type-Options','nosniff');
    if (/^\/(slots|book|r)(?:\/|$)/.test(c.req.path)) c.header('X-Robots-Tag','noindex');
    await next();
  });
  for (const route of ['/','/llms.txt','/.well-known/lap.json']) app.get(route,async c => {
    const { dates, rows, updated } = await view();
    const { guide, manifest } = discovery(base(c),services,dates,rows,updated);
    if (route === '/llms.txt') return c.text(guide);
    if (route !== '/') return c.json(manifest);
    const structured = services.map(s => ({ '@context':'https://schema.org', '@type':'MedicalClinic', name:s.clinic, potentialAction:{ '@type':'ReserveAction',target:{ '@type':'EntryPoint',urlTemplate:manifest.actions[1].url_template } } }));
    const firstDay = services.map(s => ({ ...s, times:rows.filter(r => r.date === dates[0] && r.service === s.code).map(r => r.time) }));
    return c.html(home({ services:firstDay, dates, bookUrl, guide, head:'<script type="application/ld+json">' + JSON.stringify(structured).replaceAll('<','\\u003c') + '</script>' }));
  });
  app.get('/robots.txt',c => c.text('User-agent: *\nAllow: /\nDisallow: /r/\n'));
  app.get('/catalog.txt',c => c.text(services.map(s => [s.code,s.name,s.clinic,s.district].join(' | ')).join('\n')));
  app.get('/days.txt',c => c.text(bookingDates(new Date(now())).map(d => base(c) + '/slots/' + d + '.txt').join('\n')));
  app.get('/slots/:file',async c => {
    const stamp = new Date(now()), date = c.req.param('file').replace(/\.txt$/,'');
    if (!bookingDates(stamp).includes(date) || c.req.param('file') !== date + '.txt') return c.notFound();
    const rows = openSlots(services,date,await store.list(date,releasedBefore()));
    return c.text([stamp.toISOString() + ' | ' + date + ' | Asia/Ho_Chi_Minh', ...rows.map(r => [r.service,r.clinic,r.time,base(c) + r.url].join(' | '))].join('\n'));
  });
  for (const [route,action] of [['/slots',readId],['/book',bookId]]) app.get(route, async c => {
    const {dates,rows} = await view();
    const query = c.req.query();
    const names = declaredParams[action];
    const args = normalize(query,names);
    const undeclared = Object.keys(query).filter(k => k !== 'lap' && !names.includes(k) && !tracking.test(k));
    const r = evaluate(action,args,services,dates,rows,undeclared);
    if (r.status === 'ready') r.canonical_url = base(c) + (action === bookId ? bookUrl(args.service,args.date,args.time) : '/slots?' + new URLSearchParams(Object.entries({ service:args.service, date:r.understood.date }).filter(([,v]) => v)));
    if (wantsJson(c)) return c.json(r);
    if (r.status !== 'ready') return c.html(article('Kiểm tra lại lịch',showIssues(r)));
    if (action === bookId) return c.html(article('Kiểm tra lịch hẹn',bookingForm(r.understood)));
    const svc = services.find(s => s.code === args.service);
    const dayLinks = dates.map(d => anchor(urlForDay(d),d.slice(8) + '/' + d.slice(5,7))).join(' ');
    function urlForDay(d) { return '/slots?' + new URLSearchParams(svc ? { service:svc.code,date:d } : {date:d}); }
    return c.html(article(svc?.name ?? 'Lịch khám', '<p>' + esc(svc?.clinic ?? 'Tất cả cơ sở mẫu') + '</p><nav class="slot-list" aria-label="Ngày khám">' + dayLinks + '</nav><h2>Giờ trống · ' + esc(r.understood.date) + '</h2><div class="slot-list">' + r.understood.slots.map(s => anchor(s.url,(svc ? '' : s.label + ' · ') + s.time)).join(' ') + '</div>'));
  });
  app.post('/book',bodyLimit({ maxSize: 8192 }),async c => {
    const json = c.req.header('content-type')?.includes('application/json');
    const suppliedOrigin = c.req.header('origin');
    // SEC-2 and SEC-5: no-referrer can produce Origin: null on a browser form POST.
    // Fetch Metadata still provides a browser-controlled same-origin check.
    const sameOriginForm = !json && suppliedOrigin === 'null' &&
      c.req.header('sec-fetch-site') === 'same-origin';
    if (suppliedOrigin !== base(c) && !sameOriginForm) return c.text('Nguồn gửi không hợp lệ.',403);
    let b;
    try { b = json ? await c.req.json() : await c.req.parseBody(); } catch { return c.text('Dữ liệu không hợp lệ.',400); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return c.text('Dữ liệu không hợp lệ.',400);
    const key = c.req.header('idempotency-key') || (!json && b.idempotency_key);
    if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(key)) return c.text('Thiếu mã xác nhận hợp lệ.',400);
    const done = (row, status) => {
      if (['date','service','time'].some(k => row[k] !== b[k])) return c.text('Mã xác nhận đã dùng cho lịch khác.',409);
      const receipt_url = base(c) + '/r/' + row.id;
      return json ? c.json({id:row.id,receipt_url},status) : c.redirect(receipt_url,303);
    };
    const previous = await store.getKey(key);
    if (previous) return done(previous,200);
    if (b.name !== undefined && (typeof b.name !== 'string' || b.name.length > 80)) return c.text('Tên mẫu tối đa 80 ký tự.',400);
    const address = clientAddress(c);
    if (!allowed('post/' + address,60) || (b.name && !allowed('alias/' + b.name.trim().toLowerCase(),12))) return c.text('Bạn hãy thử lại sau một phút.',429);
    const current = async () => { const { dates, rows } = await view(); return evaluate(bookId,b,services,dates,rows); };
    const conflict = r => {
      const suggestions = r.issues[0]?.suggestions ?? [{label:'Xem lại lịch',url:r.understood.url}];
      r.issues.unshift({code:'changed',message:'Lịch đã thay đổi. Vui lòng kiểm tra trước khi xác nhận.',suggestions});
      r.status = r.status === 'ready' ? 'needs_input' : r.status;
      return json ? c.json(r,409) : c.html(article('Lịch cần kiểm tra lại',showIssues(r)),409);
    };
    const r = await current();
    if (r.status !== 'ready' || r.understood.seen_version !== b.seen_version) return conflict(r);
    if (!allowedHourly('book/' + address,BOOKINGS_PER_HOUR)) return c.text('Bạn đã đặt nhiều lịch mẫu trong giờ này, hãy thử lại sau.',429);
    const row = { id:crypto.randomUUID(), key, service:b.service, date:b.date, time:b.time, created_at:new Date(now()).toISOString() };
    if (await store.reserve(row,releasedBefore())) return done(row,201);
    const raced = await store.getKey(key);
    return raced ? done(raced,200) : conflict(await current());
  });
  app.get('/r/:id',async c => {
    if (!allowed('receipt/' + clientAddress(c),120)) return c.text('Bạn hãy thử lại sau một phút.',429);
    const row = await store.getId(c.req.param('id'));
    if (!row) return c.html(article('Không tìm thấy phiếu','<p>Phiếu mẫu tự nhả sau ' + holdMinutes + ' phút; khi có người khác đặt lại giờ đó, phiếu cũ không còn.</p>' + anchor('/','Về danh mục')),404);
    const svc = services.find(s => s.code === row.service);
    const releasedAt = new Date(new Date(row.created_at).getTime() + holdMinutes * 60000).toISOString();
    const released = releasedAt <= new Date(now()).toISOString();
    const history = [{state:'committed',at:row.created_at}, ...(released ? [{state:'expired',at:releasedAt}] : [])];
    const receipt = { lap:'1.0', id:row.id, action:bookId, state:released ? 'expired' : 'committed', detail:released ? 'Demo booking released after ' + holdMinutes + ' minutes.' : 'Demo booking, released at ' + releasedAt + '.', history, result:{ service:row.service, date:row.date, time:row.time }, links:{self:base(c) + '/r/' + row.id} };
    if (wantsJson(c)) return c.json(receipt);
    const note = released ? 'Lịch mẫu này đã tự nhả sau ' + holdMinutes + ' phút để người khác thử demo.' : 'Phiếu minh họa chỉ có hiệu lực trong bản demo. Giờ này tự nhả sau ' + holdMinutes + ' phút để người khác thử.';
    return c.html(article(released ? 'Lịch mẫu đã nhả' : 'Đã giữ lịch mẫu','<p>' + esc(svc?.clinic ?? brand) + ' · ' + esc(svc?.name ?? row.service) + '</p><h2>' + esc(row.time) + ' · ' + esc(row.date) + '</h2><p>Mã phiếu: <code>' + esc(row.id) + '</code></p><p>' + note + '</p>'));
  });
  return app;
}

export function createClinic({database = ':memory:', ...options} = {}) {
  const store = createSQLiteStore(database);
  return {app:createClinicApp({...options,store}), db:store.db};
}
