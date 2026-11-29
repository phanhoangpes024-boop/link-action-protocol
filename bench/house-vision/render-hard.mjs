// A hard test drawing: a CAD floor plan as it looks after printing and scanning. Street at the top, axis grid with
// dimension chains only (no areas, no room sizes, totals on the ground floor only), short room names, furniture
// symbols, door swings, level marks, then a slight tilt, grain and blur.
//   node bench/house-vision/render-hard.mjs [plan-id]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const id = process.argv[2] ?? 'hard-villa-16x24';
const plan = JSON.parse(fs.readFileSync(path.join(HERE, 'plans.json'), 'utf8')).plans.find((p) => p.id === id);
const [W, D] = plan.lot, s = 30, H = plan.height ?? 3.3;
const AXES = 'ABCDEFGHIKLMNOPQRSTUVWXY';
// Where the street runs on the drawing: top (default for these) or left, as the answer key says.
const STREET = plan.street ?? 'top';

function furniture(r, X, Y) {
  // Thin grey symbols, in plan metres, drawn from the room's back-left corner (back = away from the street).
  const g = [], line = 'stroke="#555" stroke-width="1" fill="none"';
  const rect = (x, y, w, d) => g.push(`<rect x="${X(x)}" y="${Math.min(Y(y), Y(y + d))}" width="${w * s}" height="${d * s}" ${line}/>`);
  const circ = (x, y, rr) => g.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="${rr * s}" ${line}/>`);
  const cx = r.x + r.w / 2, back = r.y + r.d;
  switch (r.code) {
    case 'bedroom': if (r.w >= 3 && r.d >= 3) { rect(cx - 0.9, back - 2.2, 1.8, 2); rect(cx - 0.8, back - 0.6, 0.7, 0.4); rect(cx + 0.1, back - 0.6, 0.7, 0.4); rect(r.x + 0.1, r.y + 0.3, 0.6, Math.min(2, r.d - 1)); } break;
    case 'living': rect(cx - 1.4, back - 1.1, 2.8, 0.9); rect(cx - 0.6, back - 2.4, 1.2, 0.7); rect(cx - 1, r.y + 0.2, 2, 0.45); break;
    case 'dining': circ(cx, r.y + r.d / 2, 0.7); for (let k = 0; k < 6; k++) circ(cx + Math.cos(k) * 1.05, r.y + r.d / 2 + Math.sin(k) * 1.05, 0.2); break;
    case 'kitchen': rect(r.x + 0.1, r.y + 0.3, 0.6, r.d - 0.6); circ(r.x + 0.4, r.y + 1.2, 0.18); circ(r.x + 0.4, r.y + 1.7, 0.18); break;
    case 'bath': g.push(`<ellipse cx="${X(r.x + 0.45)}" cy="${Y(back - 0.45)}" rx="${0.2 * s}" ry="${0.3 * s}" ${line}/>`); rect(r.x + r.w - 0.6, back - 0.5, 0.5, 0.4); break;
    case 'garage': rect(cx - 0.9, r.y + 0.6, 1.8, 4.4); rect(cx - 0.75, r.y + 1.6, 1.5, 1.6); break;
    case 'worship': rect(cx - 0.9, back - 0.7, 1.8, 0.6); break;
    case 'office': rect(cx - 0.7, back - 0.8, 1.4, 0.7); circ(cx, back - 1.2, 0.25); break;
    case 'pool': g.push(`<rect x="${X(r.x + 0.5)}" y="${Math.min(Y(r.y + 0.5), Y(r.y + r.d - 0.5))}" width="${(r.w - 1) * s}" height="${(r.d - 1) * s}" stroke="#555" stroke-width="1" fill="url(#water)"/>`); break;
    case 'elevator': g.push(`<path d="M ${X(r.x + 0.2)} ${Y(r.y + 0.2)} L ${X(r.x + r.w - 0.2)} ${Y(r.y + r.d - 0.2)} M ${X(r.x + r.w - 0.2)} ${Y(r.y + 0.2)} L ${X(r.x + 0.2)} ${Y(r.y + r.d - 0.2)}" ${line}/>`); break;
    case 'stairs': {
      // U stairs: two flights and a landing at the back.
      const fw = r.w / 2, run = r.d - fw;
      for (let k = 0; k <= 10; k++) { const y = r.y + (run * k) / 10; g.push(`<line x1="${X(r.x)}" y1="${Y(y)}" x2="${X(r.x + r.w)}" y2="${Y(y)}" stroke="#444" stroke-width="0.8"/>`); }
      g.push(`<line x1="${X(r.x + fw)}" y1="${Y(r.y)}" x2="${X(r.x + fw)}" y2="${Y(r.y + run)}" stroke="#444" stroke-width="1.2"/>`);
      break;
    }
    default:
  }
  return g.join('');
}

function floorSvg(rooms, n, ox, oy) {
  const X = (x) => +(ox + x * s).toFixed(1), Y = (y) => +(oy + y * s).toFixed(1); // street at the top: y grows downwards
  const out = [];
  // One axis grid for every floor (as on real drawings), so the floors can be lined up by their axis names.
  const { xs, ys } = GRID;
  // Axis grid: dash-dot lines past the building, numbered columns, lettered rows.
  xs.forEach((x, i) => { out.push(`<line x1="${X(x)}" y1="${oy - 70}" x2="${X(x)}" y2="${Y(D) + 18}" stroke="#999" stroke-width="0.6" stroke-dasharray="12 3 2 3"/><circle cx="${X(x)}" cy="${oy - 82}" r="10" fill="#fff" stroke="#000"/><text x="${X(x)}" y="${oy - 78}" font-size="11" text-anchor="middle" font-family="Arial">${i + 1}</text>`); });
  ys.forEach((y, i) => { out.push(`<line x1="${ox - 70}" y1="${Y(y)}" x2="${X(W) + 18}" y2="${Y(y)}" stroke="#999" stroke-width="0.6" stroke-dasharray="12 3 2 3"/><circle cx="${ox - 82}" cy="${Y(y)}" r="10" fill="#fff" stroke="#000"/><text x="${ox - 82}" y="${Y(y) + 4}" font-size="11" text-anchor="middle" font-family="Arial">${AXES[i]}</text>`); });
  for (const r of rooms) {
    const open = ['yard', 'balcony', 'terrace', 'pool'].includes(r.code);
    out.push(`<rect x="${X(r.x)}" y="${Y(r.y)}" width="${r.w * s}" height="${r.d * s}" fill="${open ? 'url(#hatch)' : '#fff'}" stroke="#000" stroke-width="${open ? 1.2 : 4}"/>`);
  }
  for (const r of rooms) out.push(furniture(r, X, (y) => Y(y)));
  for (const r of rooms) {
    // Doors: a gap and a swing on the wall towards the street, for closed rooms wide enough.
    if (['yard', 'balcony', 'terrace', 'pool', 'stairs', 'elevator', 'hall'].includes(r.code) || r.w < 1.6) continue;
    const w = 0.9 * s;
    if (STREET === 'left') {
      // Door in the room's left wall, towards the street, swinging in.
      const dx = X(r.x), dy = Y(r.y + 0.3);
      out.push(`<line x1="${dx}" y1="${dy}" x2="${dx}" y2="${dy + w}" stroke="#fff" stroke-width="5"/><line x1="${dx}" y1="${dy}" x2="${dx + w}" y2="${dy}" stroke="#000" stroke-width="1.2"/><path d="M ${dx + w} ${dy} A ${w} ${w} 0 0 1 ${dx} ${dy + w}" stroke="#000" stroke-width="0.8" fill="none" stroke-dasharray="3 2"/>`);
    } else {
      const dx = X(r.x + 0.3), dy = Y(r.y);
      out.push(`<line x1="${dx}" y1="${dy}" x2="${dx + w}" y2="${dy}" stroke="#fff" stroke-width="5"/><line x1="${dx}" y1="${dy}" x2="${dx}" y2="${dy + w}" stroke="#000" stroke-width="1.2"/><path d="M ${dx} ${dy + w} A ${w} ${w} 0 0 0 ${dx + w} ${dy}" stroke="#000" stroke-width="0.8" fill="none" stroke-dasharray="3 2"/>`);
    }
  }
  for (const r of rooms) {
    const fs1 = Math.max(8, Math.min(13, (r.w * s) / 7));
    out.push(`<text x="${X(r.x + r.w / 2)}" y="${Y(r.y + r.d / 2)}" font-size="${fs1}" font-weight="700" text-anchor="middle" font-family="Arial">${r.label}</text>`);
  }
  // Dimension chains between axes (mm) on the top and the left; totals only on the ground floor.
  const tick = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1.4"/>`;
  xs.slice(1).forEach((x, i) => { const a = X(xs[i]), b = X(x), y = oy - 40; out.push(`<line x1="${a}" y1="${y}" x2="${b}" y2="${y}" stroke="#000"/>${tick(a - 4, y + 4, a + 4, y - 4)}${tick(b - 4, y + 4, b + 4, y - 4)}<text x="${(a + b) / 2}" y="${y - 4}" font-size="9" text-anchor="middle" font-family="Arial">${Math.round((x - xs[i]) * 1000)}</text>`); });
  ys.slice(1).forEach((yv, i) => { const a = Y(ys[i]), b = Y(yv), x = ox - 40, m = (a + b) / 2; out.push(`<line x1="${x}" y1="${a}" x2="${x}" y2="${b}" stroke="#000"/>${tick(x - 4, a + 4, x + 4, a - 4)}${tick(x - 4, b + 4, x + 4, b - 4)}<text x="${x - 4}" y="${m}" font-size="9" text-anchor="middle" font-family="Arial" transform="rotate(-90 ${x - 4} ${m})">${Math.round((yv - ys[i]) * 1000)}</text>`); });
  if (n === 1) {
    out.push(`<line x1="${X(0)}" y1="${Y(D) + 40}" x2="${X(W)}" y2="${Y(D) + 40}" stroke="#000"/><text x="${X(W / 2)}" y="${Y(D) + 36}" font-size="11" text-anchor="middle" font-family="Arial">${W * 1000}</text>`);
    out.push(`<line x1="${X(W) + 40}" y1="${Y(0)}" x2="${X(W) + 40}" y2="${Y(D)}" stroke="#000"/><text x="${X(W) + 36}" y="${Y(D / 2)}" font-size="11" text-anchor="middle" font-family="Arial" transform="rotate(-90 ${X(W) + 36} ${Y(D / 2)})">${D * 1000}</text>`);
  }
  if (STREET === 'left') out.push(`<text x="${ox - 112}" y="${Y(D / 2)}" font-size="12" font-weight="700" text-anchor="middle" font-family="Arial" letter-spacing="2" transform="rotate(-90 ${ox - 112} ${Y(D / 2)})">ĐƯỜNG LÊ LỢI (LỘ GIỚI 16M)</text>`);
  else out.push(`<text x="${X(W / 2)}" y="${oy - 108}" font-size="12" font-weight="700" text-anchor="middle" font-family="Arial" letter-spacing="2">ĐƯỜNG QUY HOẠCH 12M</text>`);
  out.push(`<text x="${X(1)}" y="${Y(D / 2)}" font-size="9" font-family="Arial" fill="#333">${n === 1 ? '±0.000' : '+' + ((n - 1) * H).toFixed(3)}</text>`);
  out.push(`<text x="${X(0)}" y="${Y(D) + 70}" font-size="14" font-weight="700" font-family="Arial">MB TẦNG ${n}  -  TL 1:100</text>`);
  return out.join('');
}

const all = plan.floors.flat();
const GRID = {
  xs: [...new Set([0, W, ...all.flatMap((r) => [r.x, r.x + r.w])])].sort((a, b) => a - b),
  ys: [...new Set([0, D, ...all.flatMap((r) => [r.y, r.y + r.d])])].sort((a, b) => a - b),
};
const fw = W * s, fh = D * s, gap = 190;
const width = plan.floors.length * (fw + gap) + (STREET === 'left' ? 90 : 60), height = fh + 330;
const left0 = STREET === 'left' ? 160 : 130;
const body = plan.floors.map((rooms, i) => floorSvg(rooms, i + 1, left0 + i * (fw + gap), 195)).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#aaa" stroke-width="1"/></pattern>
<pattern id="water" width="16" height="8" patternUnits="userSpaceOnUse"><path d="M0 4 Q4 0 8 4 T16 4" stroke="#777" fill="none" stroke-width="0.8"/></pattern></defs>
<rect width="${width}" height="${height}" fill="#fff"/>${body}
<text x="60" y="34" font-size="18" font-weight="700" font-family="Arial">NHÀ Ở GIA ĐÌNH 3 TẦNG - MẶT BẰNG KIẾN TRÚC</text>
<text x="60" y="54" font-size="11" font-family="Arial">Kích thước theo trục, đơn vị mm. Cao tầng ${Math.round(H * 1000)}.</text></svg>`;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: width + 40, height: height + 40, deviceScaleFactor: 1.4 });
// The "scan": a slight tilt, grain and blur on paper-coloured background.
await page.setContent(`<html><body style="margin:0;background:#efede6"><div style="padding:20px;transform:rotate(1.5deg);filter:blur(0.45px) grayscale(1) contrast(1.08)">${svg}</div>
<canvas id="grain" width="${width + 40}" height="${height + 40}" style="position:absolute;left:0;top:0;opacity:0.18;mix-blend-mode:multiply"></canvas>
<script>const c=document.getElementById('grain'),g=c.getContext('2d');for(let i=0;i<${Math.round((width * height) / 18)};i++){const v=Math.random()*255|0;g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(Math.random()*c.width,Math.random()*c.height,1.4,1.4);}</script></body></html>`);
const out = path.join(HERE, 'images', `${id}.png`);
await page.screenshot({ path: out });
await page.screenshot({ path: out.replace(/\.png$/, '.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
console.log('wrote', path.relative(process.cwd(), out), `${width}x${height}`);
