// Draw the test plans the way a Vietnamese CAD floor plan looks (black walls, mm dimension chains, short uppercase
// room names, area only) and save PNGs. Deliberately unlike Nhà Mơ's own drawings, so the test is not reading its own style.
//   node bench/house-vision/render.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'images');
const { plans } = JSON.parse(fs.readFileSync(path.join(HERE, 'plans.json'), 'utf8'));
const NAMES = { garage: 'GARA', living: 'P.KHÁCH', kitchen: 'BẾP', dining: 'P.ĂN', bedroom: 'P.NGỦ', bath: 'WC', laundry: 'GIẶT PHƠI', stairs: 'CẦU THANG', hall: 'HÀNH LANG', yard: 'SÂN', balcony: 'BAN CÔNG', terrace: 'SÂN THƯỢNG', storage: 'KHO', office: 'P.LÀM VIỆC', worship: 'P.THỜ' };
const mm = (m) => String(Math.round(m * 1000));

function floorSvg(plan, rooms, n, ox, oy, s) {
  const [W, D] = plan.lot;
  const X = (x) => ox + x * s;
  const Y = (y) => (plan.flip ? oy + y * s : oy + (D - y) * s);
  const out = [];
  const count = {};
  rooms.forEach((r) => { count[r.code] = (count[r.code] ?? 0) + 1; });
  const seen = {};
  for (const r of rooms) {
    const y0 = Math.min(Y(r.y), Y(r.y + r.d));
    out.push(`<rect x="${X(r.x)}" y="${y0}" width="${r.w * s}" height="${r.d * s}" fill="${['yard', 'balcony', 'terrace'].includes(r.code) ? '#eef3ea' : '#ffffff'}" stroke="#000" stroke-width="${0.12 * s}"/>`);
    if (r.code === 'stairs') {
      for (let k = 1; k < 14; k++) { const yy = y0 + (r.d * s * k) / 14; out.push(`<line x1="${X(r.x)}" y1="${yy}" x2="${X(r.x + r.w)}" y2="${yy}" stroke="#000" stroke-width="1"/>`); }
    }
    seen[r.code] = (seen[r.code] ?? 0) + 1;
    const name = NAMES[r.code] + (count[r.code] > 1 ? ' ' + seen[r.code] : '');
    const cx = X(r.x + r.w / 2), cy = y0 + (r.d * s) / 2;
    const fs1 = Math.max(10, Math.min(16, r.w * s / 7));
    out.push(`<text x="${cx}" y="${cy - 4}" font-size="${fs1}" font-weight="700" text-anchor="middle" font-family="Arial">${name}</text>`);
    out.push(`<text x="${cx}" y="${cy + fs1}" font-size="${fs1 - 2}" text-anchor="middle" font-family="Arial">S=${(r.w * r.d).toFixed(1).replace('.', ',')}m²</text>`);
  }
  out.push(`<rect x="${X(0)}" y="${oy}" width="${W * s}" height="${D * s}" fill="none" stroke="#000" stroke-width="${0.22 * s}"/>`);
  // Dimension chains in millimetres: room edges along the width (top) and the depth (left), totals outside.
  const xs = [...new Set(rooms.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const ys = [...new Set(rooms.flatMap((r) => [r.y, r.y + r.d]))].sort((a, b) => a - b);
  const chainH = (cuts, y, big) => cuts.slice(1).map((c, i) => `<line x1="${X(cuts[i])}" y1="${y}" x2="${X(c)}" y2="${y}" stroke="#000"/><line x1="${X(cuts[i])}" y1="${y - 5}" x2="${X(cuts[i])}" y2="${y + 5}" stroke="#000"/><line x1="${X(c)}" y1="${y - 5}" x2="${X(c)}" y2="${y + 5}" stroke="#000"/><text x="${(X(cuts[i]) + X(c)) / 2}" y="${y - 4}" font-size="${big ? 12 : 10}" text-anchor="middle" font-family="Arial">${mm(c - cuts[i])}</text>`).join('');
  const chainV = (cuts, x, big) => cuts.slice(1).map((c, i) => { const a = Y(cuts[i]), b = Y(c), m = (a + b) / 2; return `<line x1="${x}" y1="${a}" x2="${x}" y2="${b}" stroke="#000"/><line x1="${x - 5}" y1="${a}" x2="${x + 5}" y2="${a}" stroke="#000"/><line x1="${x - 5}" y1="${b}" x2="${x + 5}" y2="${b}" stroke="#000"/><text x="${x - 5}" y="${m}" font-size="${big ? 12 : 10}" text-anchor="middle" font-family="Arial" transform="rotate(-90 ${x - 5} ${m})">${mm(Math.abs(c - cuts[i]))}</text>`; }).join('');
  out.push(chainH(xs, oy - 22, false), chainH([0, W], oy - (plan.flip ? 40 : 46), true), chainV(ys, ox - 22, false), chainV([0, D], ox - 46, true));
  const streetY = plan.flip ? oy - 66 : oy + D * s + 26;
  out.push(`<text x="${X(W / 2)}" y="${streetY}" font-size="13" font-weight="700" text-anchor="middle" font-family="Arial" letter-spacing="3">ĐƯỜNG</text>`);
  out.push(`<text x="${X(0)}" y="${oy + D * s + 52}" font-size="14" font-weight="700" font-family="Arial">MẶT BẰNG TẦNG ${n} - TL 1/100</text>`);
  return out.join('');
}

export function planSvg(plan) {
  const s = 34, gap = 120, W = plan.lot[0] * s, D = plan.lot[1] * s;
  const width = plan.floors.length * (W + gap) + 80, height = D + 170;
  const body = plan.floors.map((rooms, i) => floorSvg(plan, rooms, i + 1, 90 + i * (W + gap), 90, s)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/>${body}</svg>`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(OUT, { recursive: true });
  const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage();
  for (const plan of plans) {
    const svg = planSvg(plan);
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
    await page.setViewport({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await page.screenshot({ path: path.join(OUT, `${plan.id}.png`) });
    console.log('wrote', `${plan.id}.png`, `${w}x${h}`);
  }
  await browser.close();
}
