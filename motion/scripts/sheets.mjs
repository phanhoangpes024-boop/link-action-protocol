// Builds the two sample sheets the draw and import pages offer: a body sheet (the bare body of Bi, bald and
// faceless, with Bi's eyes, brows and mouths) and a clothes sheet (Bi's hair and hoodie with drawn sleeves, trouser
// legs and shoes). Bi's pieces come from the traced single sheet (public/img/sheet-sample.png); the rest is drawn
// here as flat shapes with black outlines, the way the prompts ask an image model to draw them.
// Run: node motion/scripts/sheets.mjs   (writes motion/public/img/sheet-body.png and sheet-clothes.png)
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { traceLineArt } from '../src/core/trace.js';
import { SHEET_PARTS } from '../src/core/rig.js';
import { decodePng } from '../src/images.js';

const here = (p) => new URL(p, import.meta.url);
const bi = traceLineArt(decodePng(readFileSync(here('../public/img/sheet-sample.png'))));
const part = Object.fromEntries(SHEET_PARTS.map((role, i) => [role, bi.parts[i]]));
const INK = '#1f2430', SW = 7;

/** A traced part redrawn with its centre at (x, y), scaled by k. */
function traced(role, x, y, k = 1) {
  const p = part[role], cx = (p.box[0] + p.box[2]) / 2, cy = (p.box[1] + p.box[3]) / 2;
  return p.shapes.map((s) => `<path d="M${s.pts.map(([px, py]) => `${(x + (px - cx) * k).toFixed(1)} ${(y + (py - cy) * k).toFixed(1)}`).join('L')}Z" fill="${s.ink ? INK : '#' + (s.color ?? 'ffffff')}"/>`).join('');
}
const shape = (d, fill, x, y, k = 1) => `<path d="${d}" transform="translate(${x} ${y}) scale(${k})" fill="${fill}" stroke="${INK}" stroke-width="${SW / k}" stroke-linejoin="round"/>`;
const capsule = (w, h, fill, x, y, k = 1) => `<rect x="${x - (w * k) / 2}" y="${y - (h * k) / 2}" width="${w * k}" height="${h * k}" rx="${(w * k) / 2}" fill="${fill}" stroke="${INK}" stroke-width="${SW}"/>`;
const oval = (w, h, fill, x, y) => `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${INK}" stroke-width="${SW}"/>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`;

const SKIN = '#ffd8b5';
const TORSO = 'M-35 -135L35 -135L35 -112C82 -112 96 -92 96 -42L90 88C88 124 60 132 0 132C-60 132 -88 124 -90 88L-96 -42C-96 -92 -82 -112 -35 -112Z';
const forearm = (x, y, k = 1) => capsule(56, 130, SKIN, x, y - 35 * k, k) + oval(84 * k, 84 * k, SKIN, x, y + 60 * k);
const leg = (x, y, k = 1) => capsule(92, 220, SKIN, x, y - 20 * k, k) + oval(130 * k, 60 * k, SKIN, x, y + 100 * k);

// The bare body assembled, small, for the reference in the last row.
function bodyRef(x, y) {
  const k = 0.42;
  return [leg(x - 22, y + 50, k), leg(x + 22, y + 50, k), capsule(64, 150, SKIN, x - 50, y - 38, k), capsule(64, 150, SKIN, x + 50, y - 38, k),
    forearm(x - 54, y + 22, k), forearm(x + 54, y + 22, k), shape(TORSO, SKIN, x, y - 20, k), traced('Head', x, y - 108, k)].join('');
}

const body = svg(1536, 1400, [
  traced('Head', 230, 215), shape(TORSO, SKIN, 640, 215), capsule(64, 150, SKIN, 950, 215), capsule(64, 150, SKIN, 1180, 215),
  forearm(200, 545), forearm(460, 545), leg(800, 545), leg(1120, 545),
  ...['EyeL', 'EyeR', 'ShutL', 'ShutR', 'BrowL', 'BrowR'].map((r, i) => traced(r, 130 + i * 250, 805)),
  ...['MouthRest', 'MouthA', 'MouthE', 'MouthO', 'MouthSmile', 'MouthM'].map((r, i) => traced(r, 130 + i * 250, 975)),
  bodyRef(768, 1250),
].join(''));

const YELLOW = '#ffcf3f', CUFF = '#f2b300', BLUE = '#4a78c2', RED = '#e64b4b';
const sleeve = (x, y) => capsule(82, 262, YELLOW, x, y) + `<rect x="${x - 41}" y="${y + 88}" width="82" height="34" rx="12" fill="${CUFF}" stroke="${INK}" stroke-width="${SW}"/>`;
const PANTS = 'M-60 -110L60 -110L54 100C53 108 48 112 40 112L-40 112C-48 112 -53 108 -54 100Z';
const SHOE = 'M-66 30C-70 -10 -40 -36 0 -36C40 -36 70 -10 66 30Z';
const shoe = (x, y) => shape(SHOE, RED, x, y) + `<rect x="${x - 70}" y="${y + 24}" width="140" height="18" rx="9" fill="#ffffff" stroke="${INK}" stroke-width="${SW}"/>`;

const clothes = svg(1536, 1180, [
  traced('HairBack', 240, 210), traced('Bangs', 700, 200), traced('Torso', 1180, 210),
  sleeve(200, 560), sleeve(460, 560), shape(PANTS, BLUE, 820, 560), shape(PANTS, BLUE, 1120, 560),
  shoe(560, 820), shoe(960, 820),
  traced('Reference', 768, 1040),
].join(''));

for (const [file, text] of [['sheet-body.png', body], ['sheet-clothes.png', clothes]]) {
  writeFileSync(here(`../public/img/${file}`), new Resvg(text).render().asPng());
  const t = traceLineArt(decodePng(readFileSync(here(`../public/img/${file}`))));
  console.log(file, `${t.parts.length} parts in rows ${t.rows.join(', ')}`);
}
