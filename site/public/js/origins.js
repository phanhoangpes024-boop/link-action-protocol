// Origins chapter: reading progress and the active milestone in the sticky timeline.
// Pure enhancement: without this script the page and every anchor link still work.
const strip = document.querySelector('.doc-timeline');
const article = document.querySelector('.docs-article');
if (strip && article) {
  const bar = strip.querySelector('.doc-progress span');
  const list = strip.querySelector('ol');
  const links = [...strip.querySelectorAll('a[data-anchor]')];
  const targets = links.map((a) => document.getElementById(a.dataset.anchor)).filter(Boolean);

  const progress = () => {
    const rect = article.getBoundingClientRect();
    const total = rect.height - innerHeight;
    const done = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
    bar.style.transform = `scaleX(${done})`;
  };

  let active = null;
  const setActive = (id) => {
    if (id === active) return;
    active = id;
    for (const a of links) {
      const on = a.dataset.anchor === id;
      a.classList.toggle('is-active', on);
      if (on) {
        a.setAttribute('aria-current', 'true');
        // Keep the active milestone visible inside the strip without moving the page.
        const left = a.offsetLeft - list.clientWidth / 2 + a.clientWidth / 2;
        list.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      } else a.removeAttribute('aria-current');
    }
  };

  // The milestone whose block is nearest above the reading line is the active one.
  const update = () => {
    progress();
    const line = innerHeight * 0.35;
    // Milestones are chronological but the page is thematic, so pick the closest block above the line.
    let current = null;
    let best = -Infinity;
    for (const t of targets) {
      const top = t.getBoundingClientRect().top - line;
      if (top <= 0 && top > best) { best = top; current = t.id; }
    }
    setActive(current);
  };
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } }, { passive: true });
  addEventListener('resize', update);
  update();
}
