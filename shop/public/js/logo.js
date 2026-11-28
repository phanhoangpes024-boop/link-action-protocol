// The logo folds like cloth when touched, hovered or focused (CSS in shop.css). Restarting the class replays it
// from the start, so every touch plays the whole fold. Plays once on the first page of a visit.
for (const logo of document.querySelectorAll('.logo')) {
  const play = () => {
    logo.classList.remove('play');
    void logo.offsetWidth; // restart the CSS animation
    logo.classList.add('play');
  };
  logo.addEventListener('pointerenter', play);
  logo.addEventListener('pointerdown', play);
  logo.addEventListener('focus', play);
  logo.addEventListener('animationend', (ev) => { if (ev.target.matches('.logo-word b')) logo.classList.remove('play'); });
}

try {
  if (!sessionStorage.getItem('nep:logo')) {
    sessionStorage.setItem('nep:logo', '1');
    const first = document.querySelector('.nav .logo');
    if (first) setTimeout(() => first.dispatchEvent(new Event('pointerenter')), 450);
  }
} catch { /* storage blocked: skip the welcome fold */ }
