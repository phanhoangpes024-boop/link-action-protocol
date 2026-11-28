// Review page: submitter data is only ever shown as plain text through h() (textContent), never innerHTML.
import { $, h, getJSON, postJSON, toast, tr } from './common.js';

let data = { sites: [], categories: [], status_text: {} };
let tab = sessionStorage.getItem('admin:tab') ?? 'pending';
const TABS = ['pending', 'checking', 'approved', 'hidden', 'rejected', 'reported'];

async function load() {
  const r = await getJSON('/api/admin/sites');
  if (r.status === 401) return showLogin();
  if (!r.ok) return toast(tr('Không tải được', 'Could not load'));
  data = r.body;
  $('#login').hidden = true;
  $('#board').hidden = false;
  render();
}
function showLogin() { $('#board').hidden = true; $('#login').hidden = false; $('#pw').focus(); }

$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await postJSON('/api/admin/login', { password: $('#pw').value });
  $('#pw').value = '';
  if (r.ok) return load();
  $('#login-error').textContent = r.status === 429 ? tr('Sai quá nhiều lần, thử lại sau 15 phút.', 'Too many attempts, try again in 15 minutes.') : tr('Sai mật khẩu.', 'Wrong password.');
  $('#login-error').hidden = false;
});
$('#logout').addEventListener('click', async () => { await postJSON('/api/admin/logout', {}); showLogin(); });

async function act(s, action, body = {}) {
  const r = await postJSON(`/api/admin/sites/${s.id}/${action}`, body);
  if (r.status === 401) return showLogin();
  if (!r.ok) return toast(r.body?.message ?? tr('Không làm được', 'Could not do that'));
  toast(tr('Đã cập nhật', 'Updated'));
  setTimeout(load, action === 'recheck' ? 2500 : 0);
}

function render() {
  const count = (k) => (k === 'reported' ? data.sites.filter((s) => s.reports.length).length : data.sites.filter((s) => s.status === k).length);
  $('#tabs').replaceChildren(...TABS.map((k) => h('button', { type: 'button', class: 'chip' + (k === tab ? ' on' : ''), onclick: () => { tab = k; sessionStorage.setItem('admin:tab', k); render(); } },
    k === 'reported' ? tr('Có báo cáo', 'Reported') : (data.status_text[k] ?? k), ' ', h('b', {}, count(k)))));
  const list = data.sites.filter((s) => (tab === 'reported' ? s.reports.length : s.status === tab));
  $('#list').replaceChildren(...(list.length ? list.map(card) : [h('p', { class: 'muted' }, tr('Không có website nào.', 'No websites here.'))]));
}

function card(s) {
  const r = s.report ?? {};
  const sel = h('select', { 'aria-label': tr('Danh mục', 'Category') }, data.categories.map((c) => h('option', { value: c.key, selected: c.key === s.category }, `${c.icon} ${c.label}`)));
  return h('article', { class: 'card admin-card' },
    h('div', { class: 'card-head' },
      h('div', {}, h('h3', {}, h('a', { href: `/site/${s.slug}`, target: '_blank', rel: 'noopener' }, s.name)), h('p', { class: 'mono domain' }, s.origin))),
    h('p', { class: 'desc' }, s.description),
    s.contact ? h('p', { class: 'muted small' }, tr('Liên hệ: ', 'Contact: '), s.contact) : null,
    (r.errors ?? []).length ? h('div', { class: 'notice bad' }, h('b', {}, tr('Lỗi kiểm tra:', 'Check errors:')), h('ul', {}, r.errors.map((x) => h('li', {}, x)))) : r.checked_at ? h('div', { class: 'notice ok' }, tr('Đạt kiểm tra tự động', 'Passes the automated checks')) : h('div', { class: 'notice info' }, tr('Chưa kiểm tra', 'Not checked yet')),
    (r.warnings ?? []).length ? h('div', { class: 'notice warn' }, h('ul', {}, r.warnings.map((x) => h('li', {}, x)))) : null,
    (r.actions ?? []).length ? h('ul', { class: 'acts' }, r.actions.map((a) => h('li', {}, h('code', {}, a.id), ` ${a.kind} ${a.risk} `, a.example ? h('a', { href: a.example, target: '_blank', rel: 'nofollow noopener noreferrer' }, tr('thử link', 'try link')) : ''))) : null,
    s.reports.length ? h('div', { class: 'notice warn' }, h('b', {}, `${s.reports.length} ${tr('báo cáo', 'report(s)')}:`), h('ul', {}, s.reports.map((x) => h('li', {}, x.reason))),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => act(s, 'resolve-reports') }, tr('Đã xử lý', 'Mark resolved'))) : null,
    h('div', { class: 'admin-actions' },
      sel,
      h('button', { class: 'btn small', type: 'button', onclick: () => {
        if (!s.level && !confirm(tr('Website chưa đạt kiểm tra tự động. Vẫn duyệt?', 'This website has not passed the automated check. Approve anyway?'))) return;
        act(s, 'approve', { category: sel.value, skip_check: !s.level });
      } }, tr('Duyệt', 'Approve')),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => { const reason = prompt(tr('Lý do từ chối:', 'Reason for rejecting:'), tr('Chưa có /.well-known/lap.json hợp lệ', 'No valid /.well-known/lap.json yet')); if (reason !== null) act(s, 'reject', { reason }); } }, tr('Từ chối', 'Reject')),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => act(s, 'recheck') }, tr('Kiểm tra lại', 'Check again')),
      s.status === 'approved' ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => act(s, 'showcase', { on: !s.showcase }) }, s.showcase ? tr('Bỏ khỏi ứng dụng mẫu', 'Remove from showcase') : tr('⭐ Đưa vào ứng dụng mẫu', '⭐ Add to showcase')) : null,
      s.status === 'approved' ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => act(s, 'hide') }, tr('Tạm ẩn', 'Hide')) : null,
      h('button', { class: 'btn small danger', type: 'button', onclick: () => { if (confirm(tr(`Xoá hẳn ${s.origin}? Không hoàn tác được.`, `Delete ${s.origin} permanently? This cannot be undone.`))) act(s, 'delete'); } }, tr('Xoá', 'Delete'))));
}

load();
