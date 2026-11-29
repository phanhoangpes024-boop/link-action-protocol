// Home page: a live maze in the hero that walks itself to the exit, then starts over.
import { mountGame } from '/js/game.js';

const canvas = document.getElementById('hero-canvas');
const data = document.getElementById('level-data');
if (canvas && data && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const game = mountGame(canvas, JSON.parse(data.textContent), { demo: true });
  if (game) canvas.classList.add('on');
}
