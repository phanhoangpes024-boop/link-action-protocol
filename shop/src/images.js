// Product pictures. If a real photo exists in shop/public/img/products/ (CODE-color.webp, .jpg or .png) it is used;
// otherwise a flat SVG drawing in the right shape and color is generated, so the demo works without photos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLORS, CATEGORIES } from './catalog-data.js';
import { PRODUCT } from './catalog.js';

const PHOTO_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'img', 'products');
const EXT = ['webp', 'jpg', 'png'];

/** Photo of an item the customer already owns (white-sneakers, leather-shoes), if one was added; otherwise null. */
const OWNED_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'img', 'owned');
export function ownedImageUrl(key) {
  for (const ext of EXT) if (fs.existsSync(path.join(OWNED_DIR, `${key}.${ext}`))) return `/img/owned/${key}.${ext}`;
  return null;
}

export function imageUrl(productCode, color) {
  for (const ext of EXT) if (fs.existsSync(path.join(PHOTO_DIR, `${productCode}-${color}.${ext}`))) return `/img/products/${productCode}-${color}.${ext}`;
  return `/img/drawn/${productCode}-${color}.svg`;
}

const SHAPES = {
  shirt: 'M60 40 L100 24 Q120 40 140 24 L180 40 L206 96 L180 106 L172 88 L172 236 L68 236 L68 88 L60 106 L34 96 Z M120 40 L120 236',
  tee: 'M62 44 L100 26 Q120 42 140 26 L178 44 L204 86 L176 100 L168 84 L168 236 L72 236 L72 84 L64 100 L36 86 Z',
  polo: 'M62 44 L100 26 L120 56 L140 26 L178 44 L204 86 L176 100 L168 84 L168 236 L72 236 L72 84 L64 100 L36 86 Z',
  blouse: 'M70 46 L102 30 Q120 44 138 30 L170 46 L196 104 L172 112 L162 90 L166 210 L74 210 L78 90 L68 112 L44 104 Z',
  jacket: 'M58 40 L100 22 L120 70 L140 22 L182 40 L208 112 L184 120 L174 96 L176 240 L64 240 L66 96 L56 120 L32 112 Z M120 70 L120 240',
  pants: 'M76 30 L164 30 L176 240 L134 240 L120 96 L106 240 L64 240 Z',
  shorts: 'M74 50 L166 50 L178 170 L132 176 L120 110 L108 176 L62 170 Z',
  skirt: 'M88 40 L152 40 L192 230 L48 230 Z',
  dress: 'M92 24 L104 24 L112 60 L128 60 L136 24 L148 24 L156 90 L196 240 L44 240 L84 90 Z',
  accessory: 'M70 100 Q120 40 170 100 L180 200 Q120 230 60 200 Z',
};
const ACCESSORY_SHAPES = {
  'belt': 'M30 110 L210 110 L210 138 L30 138 Z M150 104 L182 104 L182 144 L150 144 Z',
  bag: 'M62 96 L178 96 L190 220 L50 220 Z M90 96 Q120 40 150 96',
  hat: 'M70 120 Q120 50 170 120 L200 140 Q120 160 40 140 Z',
  socks: 'M96 40 L136 40 L136 170 Q170 180 168 206 L110 210 Q92 206 96 180 Z',
  scarf: 'M50 60 L190 60 L190 200 L50 200 Z M50 60 L190 200',
  sunglasses: 'M46 120 a30 30 0 1 0 60 0 a30 30 0 1 0 -60 0 M134 120 a30 30 0 1 0 60 0 a30 30 0 1 0 -60 0 M106 116 Q120 104 134 116',
  'leather-shoes': 'M40 170 Q60 120 120 130 L180 150 Q206 160 200 186 L44 190 Z',
  sandal: 'M48 180 L196 180 L196 192 L48 192 Z M80 180 L110 130 M120 180 L150 130 M150 130 L170 180',
};

export function productSvg(productCode, color) {
  const p = PRODUCT[productCode];
  if (!p || !COLORS[color]) return null;
  const cat = CATEGORIES[p.cat];
  const accTag = p.tags.find((t) => ACCESSORY_SHAPES[t]);
  const d = cat.slot === 'accessory' ? (ACCESSORY_SHAPES[accTag] ?? SHAPES.accessory) : SHAPES[cat.shape];
  const fill = COLORS[color].hex;
  const line = COLORS[color].light > 60 ? 'rgba(40,40,40,.35)' : 'rgba(255,255,255,.25)';
  const strokeOnly = ['sunglasses', 'sandal'].includes(accTag);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260" role="img" aria-label="${p.name}">
<rect width="240" height="260" fill="#efe9de"/>
<path d="${d}" fill="${strokeOnly ? 'none' : fill}" stroke="${strokeOnly ? fill : line}" stroke-width="${strokeOnly ? 9 : 2}" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;
}
