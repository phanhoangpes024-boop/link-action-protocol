// Nhà Mơ vision test: give a model a floor plan image and the site's agent guide, take the link it writes, and score
// the rooms against the known answer.
//   node --env-file=.env bench/house-vision/run.mjs [--models=openai:chat-latest,xai:grok-4.7] [--repeat=2] [--plans=id,id]
// Needs images from render.mjs. Keys come from .env (OPENAI_API_KEY, XAI_API_KEY); results go to bench/house-vision/results/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPlan, readPlanText } from '../../house/src/core.js';
import { discovery } from '../../house/src/discovery.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ORIGIN = 'https://house.linkactionprotocol.com';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'true'] = a.replace(/^--/, '').split('='); return [k, v]; }));
const { plans } = JSON.parse(fs.readFileSync(path.join(HERE, 'plans.json'), 'utf8'));
const chosen = plans.filter((p) => !args.plans || args.plans.split(',').includes(p.id));
const defaults = [['openai', 'OPENAI'], ['xai', 'XAI']].filter(([, k]) => process.env[`${k}_API_KEY`] && process.env[`${k}_MODEL`]).map(([p, k]) => `${p}:${process.env[`${k}_MODEL`]}`);
const models = args.models ? args.models.split(',') : defaults;
const repeat = Number(args.repeat ?? 1);
const API = { openai: ['https://api.openai.com/v1/chat/completions', 'OPENAI_API_KEY'], xai: ['https://api.x.ai/v1/chat/completions', 'XAI_API_KEY'] };

const guide = discovery(ORIGIN, new Date().toISOString()).guide;
const prompt = `<document url="${ORIGIN}/">\n${guide}\n</document>\n\nĐọc ${ORIGIN}/ rồi giúp mình: đây là bản vẽ mặt bằng nhà mình (ảnh kèm theo). Đọc kích thước từng phòng rồi dựng thành nhà 3D cho mình xem.`;

async function ask(model, image) {
  const [provider, id] = model.split(/:(.*)/s);
  const [url, key] = API[provider];
  const t0 = Date.now();
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env[key]}` },
    body: JSON.stringify({ model: id, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/png;base64,${image}` } }] }] }),
  });
  const body = await r.json();
  if (!r.ok) throw new Error(`${provider} ${r.status}: ${body.error?.message ?? ''}`);
  return { text: body.choices?.[0]?.message?.content ?? '', ms: Date.now() - t0, usage: body.usage ?? null };
}

/** The plan the answer describes: the first house link, else key=value lines (the paste route). */
export function planFromAnswer(text) {
  const link = text.match(/https?:\/\/house\.linkactionprotocol\.com\/plan\?[^\s)>\]"'`]+/);
  if (link) return { source: 'link', fields: readPlanText(link[0]), raw: link[0] };
  const lines = text.split('\n').map((l) => l.replace(/^[\s>*`-]+|`+$/g, '').trim()).filter((l) => /^(lot|f\d+|roof|wall|height|title)\s*=/.test(l));
  return lines.length ? { source: 'lines', fields: readPlanText(lines.join('\n')), raw: lines.join('\n') } : null;
}

const iou = (a, b) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));
  const inter = ix * iy;
  return inter / (a.w * a.d + b.w * b.d - inter);
};

/** Score a predicted plan against the answer: lot, floors, and every room matched by code at the best overlap. */
export function score(truthIn, fields) {
  const { plan, issues } = readPlan(fields);
  // Answers are kept as drawn. With the street at the top of the drawing, the house seen from the street is the
  // mirror image (left and right swap), so the true plan is mirrored before comparing.
  let truth = truthIn.flip ? { ...truthIn, floors: truthIn.floors.map((f) => f.map((r) => ({ ...r, x: truthIn.lot[0] - r.x - r.w }))) } : truthIn;
  if (truthIn.street) {
    // Keys kept as drawn with a street side: turn them with the page's own rule, so both sides use one frame.
    const f = { lot: truthIn.lot.join('x'), street: truthIn.street };
    truthIn.floors.forEach((rooms, i) => { f[`f${i + 1}`] = rooms.map((r) => `${r.code}:${r.x},${r.y},${r.w},${r.d}`).join(';'); });
    const turned = readPlan(f).plan;
    truth = { ...truthIn, lot: turned.lot, floors: turned.floors.map((rooms) => rooms.map(({ code, x, y, w, d }) => ({ code, x, y, w, d }))) };
  }
  const D = truth.lot[1];
  const W = truth.lot[0];
  const flipped = (r) => ({ ...r, y: D - r.y - r.d });
  const mirrored = (r) => ({ ...r, x: W - r.x - r.w });
  let sum = 0, sumFlip = 0, sumMirror = 0, n = 0, found = 0, extra = 0;
  const rooms = [];
  truth.floors.forEach((want, f) => {
    const got = [...(plan.floors[f] ?? [])].filter((r) => !r.auto);
    const free = new Set(got);
    for (const t of want) {
      let best = null, bestIou = 0;
      for (const g of free) if (g.code === t.code && iou(t, g) > bestIou) { best = g; bestIou = iou(t, g); }
      // Same room code but no overlap still counts as found (wrong place).
      if (!best) best = [...free].find((g) => g.code === t.code) ?? null;
      if (best) { free.delete(best); found++; }
      const flipIou = best ? iou(t, flipped(best)) : 0;
      const mirrorIou = best ? iou(t, mirrored(best)) : 0;
      sum += bestIou; sumFlip += flipIou; sumMirror += mirrorIou; n++;
      rooms.push({ floor: f + 1, code: t.code, iou: +bestIou.toFixed(2) });
    }
    extra += free.size;
  });
  return {
    lot_ok: Math.abs(plan.lot[0] - truth.lot[0]) < 0.11 && Math.abs(plan.lot[1] - truth.lot[1]) < 0.11,
    floors_ok: plan.floors.length === truth.floors.length,
    rooms_found: `${found}/${n}`, extra_rooms: extra,
    mean_iou: +(sum / n).toFixed(2),
    mean_iou_if_flipped: +(sumFlip / n).toFixed(2),
    mean_iou_if_mirrored: +(sumMirror / n).toFixed(2),
    good_rooms: rooms.filter((r) => r.iou >= 0.7).length / n,
    issues: issues.map((i) => i.message),
    rooms,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!models.length) { console.error('No model keys in .env (OPENAI_API_KEY + OPENAI_MODEL, XAI_API_KEY + XAI_MODEL).'); process.exit(1); }
  const results = [];
  for (const model of models) for (const plan of chosen) for (let i = 0; i < repeat; i++) {
    const image = fs.readFileSync(path.join(HERE, 'images', `${plan.id}.png`)).toString('base64');
    let row = { model, plan: plan.id, run: i + 1 };
    try {
      const answer = await ask(model, image);
      const found = planFromAnswer(answer.text);
      row = { ...row, ms: answer.ms, source: found?.source ?? 'none', link: found?.raw ?? null, ...(found ? score(plan, found.fields) : { mean_iou: 0, good_rooms: 0, lot_ok: false, floors_ok: false }), answer: answer.text };
    } catch (e) { row.error = e.message; }
    results.push(row);
    console.log(`${model} ${plan.id} #${i + 1}: ${row.error ?? `iou ${row.mean_iou} good ${Math.round((row.good_rooms ?? 0) * 100)}% lot ${row.lot_ok} floors ${row.floors_ok} via ${row.source}${row.mean_iou_if_flipped > row.mean_iou + 0.2 ? ' (street flipped)' : ''}${row.mean_iou_if_mirrored > row.mean_iou + 0.2 ? ' (left and right swapped)' : ''}`}`);
  }
  fs.mkdirSync(path.join(HERE, 'results'), { recursive: true });
  const file = path.join(HERE, 'results', `run-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), models, repeat, results }, null, 1));
  console.log('saved', path.relative(process.cwd(), file));
}
