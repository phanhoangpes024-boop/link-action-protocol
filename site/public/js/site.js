import { $, postJSON, tr } from './common.js';

const recheck = $('#recheck');
if (recheck) {
  recheck.addEventListener('click', async () => {
    recheck.disabled = true;
    const r = await postJSON(`/api/recheck/${recheck.dataset.slug}`, {});
    $('#recheck-msg').textContent = r.body?.message ?? (r.ok ? tr('Đang kiểm tra lại.', 'Rechecking.') : tr('Chưa kiểm tra lại được.', 'Could not recheck yet.'));
    if (r.ok) setTimeout(() => location.reload(), 4000);
  });
}

const form = $('#report-form');
if (form) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = await postJSON(`/api/report/${form.dataset.slug}`, { reason: $('#reason').value.trim() });
    $('#report-msg').textContent = r.body?.message ?? (r.ok ? tr('Đã gửi.', 'Sent.') : tr('Không gửi được.', 'Could not send.'));
    if (r.ok) $('#reason').value = '';
  });
}

// While the automated check is still running, reload until a result is available.
if (document.querySelector('.notice[data-status="checking"]')) {
  setTimeout(() => location.reload(), 3000);
}
