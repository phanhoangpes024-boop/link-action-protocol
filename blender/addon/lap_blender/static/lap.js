// LAP for Blender: small helpers for the local pages. No data leaves the computer.
// Copy buttons.
document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const box = document.getElementById(btn.dataset.copy);
    box.select();
    try { await navigator.clipboard.writeText(box.value); } catch { document.execCommand('copy'); }
    const label = btn.textContent;
    btn.textContent = btn.dataset.done;
    setTimeout(() => { btn.textContent = label; }, 1600);
  });
});

// Preview images: fade in when rendered, show the reason when the render failed.
document.querySelectorAll('[data-shot] img').forEach((img) => {
  const frame = img.closest('.frame');
  const done = () => frame.classList.add('done');
  if (img.complete && img.naturalWidth) done();
  img.addEventListener('load', async () => {
    done();
    try {
      const res = await fetch(img.src, { method: 'HEAD' });
      if (res.headers.get('X-LAP-Temp-Light') === '1') document.querySelector('[data-temp-light]')?.removeAttribute('hidden');
    } catch { /* the note is optional */ }
  });
  img.addEventListener('error', () => {
    frame.classList.add('fail');
    frame.querySelector('.wait').textContent = img.dataset.fail;
  });
});

// One click applies once: the button waits for Blender.
document.querySelectorAll('form[data-busy]').forEach((form) => {
  form.addEventListener('submit', () => {
    const btn = form.querySelector('button');
    btn.disabled = true;
    btn.textContent = form.dataset.busy;
  });
});
