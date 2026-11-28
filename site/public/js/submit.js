import { $, getJSON, postJSON, tr } from './common.js';

let solution = null;

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

$('#captcha').addEventListener('click', async () => {
  const btn = $('#captcha');
  if (solution || btn.classList.contains('busy')) return;
  btn.classList.add('busy');
  $('#captcha-text').textContent = tr('Đang kiểm tra...', 'Checking...');
  try {
    const ch = (await getJSON('/api/challenge')).body;
    for (let n = 0; n <= ch.max; n++) {
      if (await sha256hex(ch.salt + n) === ch.challenge) { solution = { ...ch, number: n }; break; }
    }
  } catch { /* the user can click again */ }
  btn.classList.remove('busy');
  btn.classList.toggle('done', !!solution);
  $('#captcha-text').textContent = solution ? tr('Đã xác minh', 'Verified') : tr('Chưa xác minh được, bấm lại', 'Not verified, click again');
  $('#submit').disabled = !solution;
});

function showError(msg) {
  $('#form-error').textContent = msg;
  $('#form-error').hidden = !msg;
}

$('#submit-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  showError('');
  const btn = $('#submit');
  btn.disabled = true;
  btn.textContent = tr('Đang nộp...', 'Submitting...');
  const r = await postJSON('/api/submit', {
    url: $('#f-url').value.trim(), name: $('#f-name').value.trim(), description: $('#f-desc').value.trim(),
    category: $('#f-cat').value, contact: $('#f-contact').value.trim(), captcha: solution,
  }).catch(() => ({ ok: false, body: { message: tr('Mất kết nối, thử lại.', 'Connection lost, try again.') } }));
  if (r.ok || r.body?.link) { location.assign(r.body.link); return; }
  if (r.body?.error === 'captcha_required') { solution = null; $('#captcha').classList.remove('done'); $('#captcha-text').textContent = tr('Tôi không phải robot', 'I am not a robot'); }
  showError(r.body?.message ?? tr('Không nộp được, thử lại.', 'Could not submit, try again.'));
  btn.textContent = tr('Nộp và kiểm tra', 'Submit and check');
  btn.disabled = !solution;
});
