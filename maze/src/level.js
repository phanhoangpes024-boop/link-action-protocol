// Resolve a /play link into a level (PROTOCOL 5.2). Read-only: nothing is stored, the link is the level (INV-1).
import { BRAND, EXTRAS, EXTRA_CODES, GEN, KEYS, LEGEND, LIMITS, THEMES, THEME_CODES, compactMoves, expandMoves, find, generate, levelPlan, medal, publicMap, repairGrid, replay, solve } from './core.js';

export const PLAY = { id: 'maze.play', check: 'maze.check' };
export const PARAMS = ['seed', 'level', 'size', 'theme', 'keys', 'rooms', 'extras', 'title', 'grid', 'moves', 'gen'];
// PROTOCOL 3.4: names chat apps append on their own (ChatGPT adds utm_source=chatgpt.com) are ignored.
export const TRACKING = /^(utm_[a-z0-9_]*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|mc_cid|mc_eid|_ga|_gl|ref|ref_src|srsltid|si)$/i;

/** Link for a level; ':' and ',' stay readable so agents can copy the format. */
export function playUrl(fields) {
  const order = ['seed', 'level', 'size', 'theme', 'keys', 'rooms', 'extras', 'title', 'grid', 'moves'];
  const params = order.filter((k) => fields[k] !== undefined && fields[k] !== '' && !(Array.isArray(fields[k]) && !fields[k].length)).map((k) => [k, String(fields[k])]);
  return '/play?' + new URLSearchParams(params).toString().replaceAll('%2C', ',');
}

const clean = (text) => String(text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
const REASON = { wall: 'đụng tường', door: 'gặp cửa khóa hoặc song sắt khi chưa mở', not_exit: 'chưa tới lối ra' };

/**
 * query: the URL search params as an object of strings.
 * Returns { resolution, level } where level is what the game draws (null when there is nothing to draw).
 */
export function resolvePlay(query, origin, { samples = [] } = {}) {
  const issues = [];
  const fixed = {}; // corrected values, used to build the suggestion link
  const issue = (param, code, message, value) => issues.push({ code, param, message, ...(value !== undefined ? { value } : {}) });

  for (const name of Object.keys(query)) {
    if (name !== 'lap' && !PARAMS.includes(name) && !TRACKING.test(name)) {
      issue(name, 'invalid_param', `Tham số "${name}" không được hỗ trợ. Dùng: ${PARAMS.slice(0, 10).join(', ')}.`);
    }
  }
  if (query.gen !== undefined && query.gen.trim() !== String(GEN)) issue('gen', 'invalid_param', `Chỉ có phiên bản gen=${GEN}.`, query.gen);

  // Theme: a code; unknown codes fall back to castle with an issue naming the real ones.
  let theme = (query.theme ?? 'castle').trim().toLowerCase();
  if (!THEMES[theme]) { issue('theme', 'unknown_code', `Chủ đề chưa có. Chọn: ${THEME_CODES.join(', ')}.`, query.theme); theme = 'castle'; fixed.theme = theme; }

  const int = (name, { min, max, default: def }) => {
    const raw = query[name];
    if (raw === undefined || raw.trim() === '') return def;
    const value = Number(raw.trim());
    if (!Number.isInteger(value)) { issue(name, 'invalid_param', `${name} phải là số nguyên từ ${min} đến ${max}.`, raw); fixed[name] = def; return def; }
    if (value < min || value > max) { const v = Math.min(max, Math.max(min, value)); issue(name, 'out_of_range', `${name} từ ${min} đến ${max}.`, raw); fixed[name] = v; return v; }
    return value;
  };

  let title = query.title === undefined ? '' : clean(query.title);
  if (title.length > LIMITS.title) { issue('title', 'out_of_range', `Tên màn tối đa ${LIMITS.title} ký tự; đã cắt bớt.`); title = title.slice(0, LIMITS.title).trim(); fixed.title = title; }

  let mode, grid, seed, size, keys = 0, rooms = 0, extras = [], level, built = null;
  if (query.grid !== undefined && query.grid.trim() !== '') {
    mode = 'grid';
    if (query.seed !== undefined) issue('seed', 'invalid_param', 'Đã có grid nên seed bị bỏ qua. Dùng một trong hai.');
    const repaired = repairGrid(query.grid);
    grid = repaired.grid;
    for (const p of repaired.problems) issue('grid', p.code, p.message);
    if (repaired.problems.length) fixed.grid = grid.join('-');
  } else if (query.seed !== undefined && clean(query.seed) !== '') {
    mode = 'seed';
    seed = clean(query.seed);
    if (seed.length > LIMITS.seed) { issue('seed', 'out_of_range', `seed tối đa ${LIMITS.seed} ký tự; đã cắt bớt.`); seed = seed.slice(0, LIMITS.seed); fixed.seed = seed; }
    if (query.level !== undefined) {
      // Level chain: the level number decides size, rooms, keys and mechanics.
      level = int('level', { ...LIMITS.level, default: 1 });
      for (const name of ['size', 'keys', 'rooms', 'extras']) if (query[name] !== undefined) issue(name, 'invalid_param', `Đã có level nên ${name} do level quyết định.`);
      ({ size, keys, rooms, extras } = levelPlan(level));
    } else {
      size = int('size', LIMITS.size);
      keys = int('keys', LIMITS.keys);
      rooms = int('rooms', LIMITS.rooms);
      const asked = (query.extras ?? '').toLowerCase().split(/[\s,;+|]+/).filter(Boolean);
      const unknown = asked.filter((x) => !EXTRAS[x]);
      if (unknown.length) issue('extras', 'unknown_code', `extras chỉ nhận: ${EXTRA_CODES.join(', ')}.`, query.extras);
      extras = EXTRA_CODES.filter((x) => asked.includes(x));
      if (unknown.length) fixed.extras = extras.join(',');
    }
    built = generate({ seed: level ? `${seed}/L${level}` : seed, size, keys, rooms, extras });
    grid = built.grid;
    if (built.keys < keys) {
      issue('keys', 'out_of_range', `Mê cung size=${size} chỉ đủ chỗ cho ${built.keys} chìa khóa. Tăng size để có thêm.`, String(keys));
      if (!level) fixed.keys = built.keys;
    }
    if (extras.includes('plates') && !built.plates) issue('extras', 'out_of_range', 'Mê cung này không còn chỗ cho tấm nén. Tăng size hoặc bớt keys.');
    if (extras.includes('teleport') && !built.teleport) issue('extras', 'out_of_range', 'Mê cung này nhỏ quá cho cổng dịch chuyển. Tăng size.');
    keys = built.keys;
  } else {
    issue('seed', 'missing_param', 'Cần seed (một từ bất kỳ) để tạo mê cung, hoặc grid để tự vẽ.');
  }

  const base = mode === 'seed'
    ? (level ? { seed: fixed.seed ?? seed, level: fixed.level ?? level, theme, title: title || undefined }
      : { seed: fixed.seed ?? seed, size: fixed.size ?? size, theme, keys: (fixed.keys ?? keys) || undefined, rooms: (fixed.rooms ?? rooms) || undefined, extras: (fixed.extras ?? extras.join(',')) || undefined, title: title || undefined })
    : { theme, title: title || undefined, grid: grid?.join('-') };
  const link = (extra = {}) => origin + playUrl({ ...base, ...extra });

  // A solution to check (maze.check). The page replays it; the agent's claim decides nothing (INV-3).
  let result;
  if (query.moves !== undefined && grid) {
    const moves = expandMoves(query.moves);
    if (!moves) issue('moves', 'invalid_param', 'moves gồm U (lên), D (xuống), L (trái), R (phải), số phía sau là số bước, ví dụ R3D2L.', query.moves);
    else if (moves.length > LIMITS.moves) issue('moves', 'out_of_range', `Tối đa ${LIMITS.moves} bước.`);
    else result = replay(grid, moves);
  }

  const shown = grid ? publicMap(grid) : null; // secret passages stay walls until walked through
  const best = grid ? solve(grid) : null;
  const par = grid ? (solve(shown) ?? best).moves.length : 0;
  if (result?.solved) result.medal = medal(result.steps, par).code;
  const stars = grid ? grid.join('').split('*').length - 1 : 0;
  const ready = !issues.length;
  const suggestions = [];
  if (grid && !ready) suggestions.push({ label: 'Mở bản đã sửa', url: link(query.moves !== undefined && result ? { moves: compactMoves(expandMoves(query.moves).join('')) } : {}) });
  if (!grid) for (const s of samples.slice(0, 3)) suggestions.push({ label: s.title, url: origin + playUrl(s) });
  if (issues.some((i) => i.param === 'theme')) for (const code of THEME_CODES) suggestions.push({ label: 'Chủ đề ' + THEMES[code].name, url: link({ theme: code }) });

  const features = grid ? [
    keys && `${keys} chìa khóa`,
    built?.plates && 'tấm nén và song sắt',
    built?.teleport && 'cổng dịch chuyển',
    built?.secrets && `${built.secrets} tường bí mật`,
    stars && `${stars} ngôi sao`,
  ].filter(Boolean) : [];
  const describe = () => {
    if (!grid) return 'Chưa có mê cung: thêm seed hoặc grid vào link.';
    let text = [`Mê cung ${grid.length}x${grid[0].length}${level ? `, màn ${level}` : ''}`, `chủ đề ${THEMES[theme].name}`, ...features, `đường ngắn nhất ${par} bước`].join(', ') + '.';
    if (result?.solved) text = `Lời giải đúng: thoát sau ${result.steps} bước, huy chương ${medal(result.steps, par).name} (ngắn nhất ${par}). ` + text;
    else if (result) text = `Lời giải sai: ${REASON[result.reason]} ở bước ${result.step}. ` + text;
    return text;
  };

  const resolution = {
    lap: '1.0',
    action: query.moves !== undefined ? PLAY.check : PLAY.id,
    status: ready ? 'ready' : !grid ? 'needs_input' : 'invalid',
    summary: describe(),
    ...(grid ? {
      understood: {
        mode, ...(seed ? { seed } : {}), ...(level ? { level } : {}), ...(size ? { size } : {}), theme, keys,
        ...(rooms ? { rooms } : {}), ...(extras.length ? { extras } : {}), ...(title ? { title } : {}),
        rows: grid.length, cols: grid[0].length,
        // The map an agent reads to solve; the shortest path itself is never given away.
        map: shown, legend: LEGEND, moves_format: 'U up, D down, L left, R right; a number after a letter repeats it (R3 = RRR)',
        start: find(grid, 's'), exit: find(grid, 'e'), shortest: par, stars,
        medals: 'gold within 110% of shortest, silver within 150%, bronze otherwise',
        ...(result ? { result } : {}),
      },
    } : {}),
    issues: issues.map((i) => ({ ...i, ...(suggestions.length ? { suggestions } : {}) })),
    risk: 'R0',
    ...(grid && ready ? { canonical_url: link(query.moves !== undefined ? { moves: compactMoves(expandMoves(query.moves).join('')) } : {}) } : {}),
    ...(level && level < LIMITS.level.max ? { next: [{ label: `Màn ${level + 1}`, url_template: link({ level: level + 1 }) }] } : {}),
  };
  const level3d = grid ? {
    brand: BRAND, title: title || (level ? `${seed} · màn ${level}` : mode === 'seed' ? 'Mê cung ' + seed : 'Mê cung tự vẽ'),
    theme, map: grid, keys: KEYS.slice(0, 3), shortest: par, stars, features,
    level: level ?? null, next: level && level < LIMITS.level.max ? link({ level: level + 1 }) : null,
    moves: result && query.moves !== undefined ? expandMoves(query.moves).join('') : null, result: result ?? null, link: link(),
  } : null;
  return { resolution, level: level3d };
}
