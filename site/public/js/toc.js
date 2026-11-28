// "On this page": highlight the section being read and slide a marker to it. Clicking a link scrolls smoothly
// (CSS scroll-behavior) and the marker follows.
const nav = document.querySelector('.docs-toc nav');
if (nav) {
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const targets = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
  const marker = document.createElement('span');
  marker.className = 'toc-marker';
  nav.append(marker);
  let current = -1;

  const show = (i) => {
    if (i === current || !links[i]) return;
    current = i;
    links.forEach((a, j) => a.classList.toggle('is-active', j === i));
    const a = links[i];
    marker.style.setProperty('--y', `${a.offsetTop}px`);
    marker.style.setProperty('--h', `${a.offsetHeight}px`);
  };

  // The active section is the last one whose top has passed a reading line a third of the way down. Near the end
  // of the page the line slides down, so short last sections light up too.
  let lockUntil = 0;
  const update = () => {
    if (Date.now() < lockUntil) return;
    const h = window.innerHeight;
    const remaining = document.documentElement.scrollHeight - (window.scrollY + h);
    const line = h * 0.33 + Math.max(0, h * 0.6 - remaining);
    let i = 0;
    targets.forEach((t, j) => { if (t.getBoundingClientRect().top <= line) i = j; });
    show(i);
  };

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', () => { current = -1; update(); });
  // A click shows its section at once and keeps it while the page scrolls there.
  links.forEach((a, i) => a.addEventListener('click', () => { show(i); lockUntil = Date.now() + 900; }));
  update();
}
