// Demo app page.
// 1. The walkthrough: step buttons jump to their moment and pause there; prev, next and play/pause control it.
//    Every part of the phone runs on the same CSS timeline, so moving all of them together keeps them in sync.
// 2. Prompt copy buttons with clear feedback, and a fallback when the clipboard is not allowed.

const stage = document.querySelector('.stage');
if (stage) {
  const LOOP = 13000;
  const anims = () => document.getAnimations().filter((a) => a.effect?.getComputedTiming().duration === LOOP && stage.contains(a.effect.target));
  const marks = [...stage.querySelectorAll('[data-mark]')].map((b) => Number(b.dataset.mark));
  const toggle = stage.querySelector('[data-ctl="toggle"]');
  const label = toggle?.querySelector('span');
  const setPaused = (paused) => {
    stage.classList.toggle('is-paused', paused);
    if (label) label.textContent = paused ? toggle.dataset.play : toggle.dataset.pause;
  };
  const now = () => { const a = anims()[0]; return a ? (a.currentTime % LOOP) / LOOP : 0; };
  const seek = (fraction) => {
    for (const a of anims()) { a.pause(); a.currentTime = fraction * LOOP; }
    setPaused(true);
  };
  const play = () => { for (const a of anims()) a.play(); setPaused(false); };

  stage.querySelectorAll('[data-mark]').forEach((b) => b.addEventListener('click', () => seek(Number(b.dataset.mark))));
  stage.querySelector('[data-ctl="prev"]')?.addEventListener('click', () => {
    const t = now();
    const before = marks.filter((m) => m < t - 0.02);
    seek(before.length ? before[before.length - 1] : marks[marks.length - 1]);
  });
  stage.querySelector('[data-ctl="next"]')?.addEventListener('click', () => {
    const t = now();
    seek(marks.find((m) => m > t + 0.02) ?? marks[0]);
  });
  toggle?.addEventListener('click', () => (stage.classList.contains('is-paused') ? play() : seek(now())));
}

const status = document.getElementById('copy-status');
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.className = 'sr-only';
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}

for (const button of document.querySelectorAll('[data-copy]')) {
  const text = button.querySelector('span');
  const label = text.textContent;
  let timer;
  button.addEventListener('click', async () => {
    const node = document.getElementById(button.dataset.copy);
    if (!node) return;
    const card = button.closest('.prompt-card');
    clearTimeout(timer);
    if (await copyText(node.textContent)) {
      button.classList.add('is-done');
      text.textContent = button.dataset.done;
      card?.classList.remove('is-copied');
      void card?.offsetWidth;
      card?.classList.add('is-copied');
      if (status) status.textContent = button.dataset.done;
      timer = setTimeout(() => { button.classList.remove('is-done'); text.textContent = label; }, 2200);
    } else {
      // Clipboard blocked: select the prompt so the person can copy it by hand.
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      text.textContent = button.dataset.hint;
      timer = setTimeout(() => { text.textContent = label; }, 3500);
    }
  });
}
