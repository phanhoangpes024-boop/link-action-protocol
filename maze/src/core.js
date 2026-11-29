// Mê Lộ core: shared by the server (resolve, discovery, tests) and the browser (the game).
// Pure functions, no dependencies, no DOM. INV-9: themes and limits live here and nowhere else.

// A shared link IS the level, so the generator is frozen per version: gen=1 must build the same maze forever.
// A changed algorithm gets GEN 2 and keeps this one.
export const GEN = 1;

export const BRAND = 'Mê Lộ';

// Theme codes are English (PROTOCOL 3.4); names are for people.
export const THEMES = {
  castle: { name: 'Lâu đài', en: 'Castle', sky: '#120d0a', fog: '#120d0a', fogDensity: 0.16, wall: '#8d8173', wall2: '#5e544a', floor: '#463b31', floor2: '#2c241e', light: '#ffb062', exit: '#79f2ff', ceiling: true },
  forest: { name: 'Rừng', en: 'Forest', sky: '#9fc1a3', fog: '#9fc1a3', fogDensity: 0.11, wall: '#2f6a3b', wall2: '#1b4426', floor: '#6b5a3a', floor2: '#4f4229', light: '#fff0c8', exit: '#ffd84a', ceiling: false },
  neon: { name: 'Neon', en: 'Neon', sky: '#07051a', fog: '#07051a', fogDensity: 0.12, wall: '#151032', wall2: '#ff3fd2', floor: '#0b0920', floor2: '#36e6ff', light: '#8f6bff', exit: '#3dffb0', ceiling: true },
  ice: { name: 'Băng', en: 'Ice', sky: '#d8eef8', fog: '#d8eef8', fogDensity: 0.1, wall: '#b4dcef', wall2: '#e8f7fd', floor: '#eef8fc', floor2: '#c5e3f1', light: '#ffffff', exit: '#ff6f4f', ceiling: false },
};
export const THEME_CODES = Object.keys(THEMES);

export const LIMITS = {
  size: { min: 3, max: 20, default: 8 }, // rooms per side; the grid is 2 * size + 1 cells
  keys: { min: 0, max: 3, default: 0 },
  seed: 40,
  title: 40,
  grid: { min: 3, max: 15 },
  moves: 2000,
};

// Keys a, b, c open doors A, B, C.
export const KEYS = [
  { key: 'a', door: 'A', name: 'vàng', color: '#ffcf3a' },
  { key: 'b', door: 'B', name: 'đỏ', color: '#ff5a5a' },
  { key: 'c', door: 'C', name: 'xanh', color: '#4aa8ff' },
];

export const LEGEND = 'x wall, . floor, s start, e exit, a/b/c keys, A/B/C doors opened by the key of the same letter';

// Moves are absolute: U up (row - 1), D down, L left, R right.
export const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };

function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isWall = (ch) => ch === 'x' || ch === undefined;
const doorOf = (ch) => KEYS.findIndex((k) => k.door === ch);
const keyOf = (ch) => KEYS.findIndex((k) => k.key === ch);

/** Find a cell by its character. Returns [row, col] or null. */
export function find(grid, ch) {
  for (let r = 0; r < grid.length; r++) { const c = grid[r].indexOf(ch); if (c >= 0) return [r, c]; }
  return null;
}

/** Breadth-first distances over open cells; `blocked(ch)` decides what stops movement. */
function distances(grid, from, blocked = isWall) {
  const h = grid.length, w = grid[0].length;
  const dist = Array.from({ length: h }, () => Array(w).fill(-1));
  const queue = [from];
  dist[from[0]][from[1]] = 0;
  for (let i = 0; i < queue.length; i++) {
    const [r, c] = queue[i];
    for (const [dr, dc] of Object.values(DIRS)) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= h || nc >= w || dist[nr][nc] >= 0 || blocked(grid[nr][nc])) continue;
      dist[nr][nc] = dist[r][c] + 1;
      queue.push([nr, nc]);
    }
  }
  return dist;
}

/**
 * Shortest solution honouring keys and doors: BFS over (cell, keys held).
 * Returns { moves: 'RRDD...', cells: [[r,c],...] } or null when there is no way out.
 */
export function solve(grid) {
  const start = find(grid, 's'), exit = find(grid, 'e');
  if (!start || !exit) return null;
  const h = grid.length, w = grid[0].length;
  const id = (r, c, m) => (r * w + c) * 8 + m;
  const prev = new Map([[id(start[0], start[1], 0), null]]);
  const queue = [[start[0], start[1], 0]];
  for (let i = 0; i < queue.length; i++) {
    const [r, c, m] = queue[i];
    if (r === exit[0] && c === exit[1]) {
      const moves = [], cells = [];
      for (let at = id(r, c, m); prev.get(at); at = prev.get(at).from) { moves.push(prev.get(at).move); cells.push(prev.get(at).cell); }
      return { moves: moves.reverse().join(''), cells: [start, ...cells.reverse()] };
    }
    for (const [move, [dr, dc]] of Object.entries(DIRS)) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= h || nc >= w) continue;
      const ch = grid[nr][nc];
      if (isWall(ch)) continue;
      const door = doorOf(ch);
      if (door >= 0 && !(m & (1 << door))) continue;
      const key = keyOf(ch);
      const nm = key >= 0 ? m | (1 << key) : m;
      const next = id(nr, nc, nm);
      if (prev.has(next)) continue;
      prev.set(next, { from: id(r, c, m), move, cell: [nr, nc] });
      queue.push([nr, nc, nm]);
    }
  }
  return null;
}

/** Build a maze from a seed: recursive backtracker, a few loops, exit at the farthest room, keys and doors on bridges. */
export function generate({ seed, size = LIMITS.size.default, keys = 0 }) {
  const rand = mulberry32(hash(GEN + '|' + seed + '|' + size));
  const n = size, W = 2 * n + 1;
  const g = Array.from({ length: W }, () => Array(W).fill('x'));
  const seen = Array.from({ length: n }, () => Array(n).fill(false));
  const stack = [[0, 0]];
  seen[0][0] = true;
  g[1][1] = '.';
  while (stack.length) {
    const [cy, cx] = stack[stack.length - 1];
    const options = Object.values(DIRS).map(([dy, dx]) => [cy + dy, cx + dx, dy, dx])
      .filter(([y, x]) => y >= 0 && x >= 0 && y < n && x < n && !seen[y][x]);
    if (!options.length) { stack.pop(); continue; }
    const [y, x, dy, dx] = options[Math.floor(rand() * options.length)];
    seen[y][x] = true;
    g[2 * cy + 1 + dy][2 * cx + 1 + dx] = '.';
    g[2 * y + 1][2 * x + 1] = '.';
    stack.push([y, x]);
  }
  // A few loops so a first-person walk has real choices, not one long corridor.
  // Levels with keys stay loop-free: every cell of the way out is then a cell every route must cross, so doors cannot be skipped.
  const loops = keys ? 0 : Math.floor(n * n * 0.06);
  for (let i = 0, tries = 0; i < loops && tries < loops * 20; tries++) {
    const r = 1 + Math.floor(rand() * (W - 2)), c = 1 + Math.floor(rand() * (W - 2));
    if (g[r][c] !== 'x' || (r % 2) === (c % 2)) continue;
    const across = r % 2 === 1 ? g[r][c - 1] === '.' && g[r][c + 1] === '.' : g[r - 1][c] === '.' && g[r + 1][c] === '.';
    if (across) { g[r][c] = '.'; i++; }
  }
  g[1][1] = 's';
  const dist = distances(g, [1, 1]);
  let exit = [1, 1];
  for (let r = 1; r < W; r += 2) for (let c = 1; c < W; c += 2) if (dist[r][c] > dist[exit[0]][exit[1]]) exit = [r, c];
  g[exit[0]][exit[1]] = 'e';
  const placed = placeKeys(g, keys, mulberry32(hash(GEN + '|' + seed + '|' + size + '|keys')));
  return { grid: g.map((row) => row.join('')), keys: placed };
}

// Doors go on bridges of the shortest path (cells every route must cross), so each key is needed.
// Key i lies where the player can reach with doors i and later still closed.
function placeKeys(g, wanted, rand) {
  if (!wanted) return 0;
  const grid = () => g.map((row) => row.join(''));
  const path = solve(grid()).cells.slice(1, -1);
  const reachable = (blockedCell) => {
    const copy = g.map((row) => row.slice());
    copy[blockedCell[0]][blockedCell[1]] = 'x';
    return distances(copy.map((row) => row.join('')), find(grid(), 's'))[find(grid(), 'e')[0]][find(grid(), 'e')[1]] >= 0;
  };
  const corridor = ([r, c]) => (g[r - 1][c] !== 'x' && g[r + 1][c] !== 'x' && g[r][c - 1] === 'x' && g[r][c + 1] === 'x') ||
    (g[r][c - 1] !== 'x' && g[r][c + 1] !== 'x' && g[r - 1][c] === 'x' && g[r + 1][c] === 'x');
  const bridges = path.map((cell, i) => ({ cell, i })).filter(({ cell }) => corridor(cell) && !reachable(cell));
  const count = Math.min(wanted, Math.floor(bridges.length / 2));
  let placedCount = 0, last = -1;
  for (let k = 0; k < count; k++) {
    const target = Math.floor((path.length * (k + 1)) / (count + 1));
    const choice = bridges.filter((b) => b.i > last + 2).sort((a, b) => Math.abs(a.i - target) - Math.abs(b.i - target))[0];
    if (!choice) break;
    g[choice.cell[0]][choice.cell[1]] = KEYS[k].door;
    last = choice.i;
    // Region open to the player before door k: earlier doors open, door k and later closed.
    const region = distances(grid(), find(grid(), 's'), (ch) => isWall(ch) || doorOf(ch) >= k);
    const cells = [];
    for (let r = 0; r < g.length; r++) for (let c = 0; c < g.length; c++) {
      if (region[r][c] > 0 && g[r][c] === '.') cells.push({ r, c, d: region[r][c], end: [g[r - 1][c], g[r + 1][c], g[r][c - 1], g[r][c + 1]].filter((x) => x !== 'x').length === 1 });
    }
    const pool = cells.filter((x) => x.end).length ? cells.filter((x) => x.end) : cells;
    pool.sort((a, b) => b.d - a.d);
    const pick = pool[Math.floor(rand() * Math.min(pool.length, 4))];
    if (!pick) { g[choice.cell[0]][choice.cell[1]] = '.'; break; }
    g[pick.r][pick.c] = KEYS[k].key;
    placedCount++;
  }
  return placedCount;
}

/**
 * Read a hand-drawn grid ("xxxxx-xs.ex-xxxxx") and repair what is broken so it always plays.
 * Returns { grid, problems: [{ code, message }] }; a non-empty `problems` means the grid was changed.
 */
export function repairGrid(text) {
  const problems = [];
  const note = (code, message) => problems.push({ code, message });
  let rows = String(text).trim().toLowerCase().split(/[-_,/|\n]+/).filter(Boolean);
  const { min, max } = LIMITS.grid;
  if (rows.length > max || rows.some((r) => r.length > max)) { note('out_of_range', `Mê cung tự vẽ tối đa ${max}x${max} ô; phần thừa đã bị cắt. Muốn to hơn hãy dùng seed.`); rows = rows.slice(0, max).map((r) => r.slice(0, max)); }
  let cells = rows.map((r) => [...r].map((ch) => (ch === 'o' || ch === '0' || ch === ' ' ? '.' : ch === '#' || ch === '1' || ch === 'w' ? 'x' : ch)));
  if (cells.some((r) => r.some((ch) => !'x.se'.includes(ch)))) { note('invalid_param', 'Chỉ dùng x (tường), . (lối đi), s (xuất phát), e (lối ra); ký tự khác đã thành tường.'); cells = cells.map((r) => r.map((ch) => ('x.se'.includes(ch) ? ch : 'x'))); }
  const width = Math.max(min, ...cells.map((r) => r.length));
  if (cells.length < min || cells.some((r) => r.length !== width)) note('invalid_param', 'Các hàng chưa dài bằng nhau hoặc quá nhỏ; đã thêm tường cho đủ.');
  while (cells.length < min) cells.push([]);
  cells = cells.map((r) => [...r, ...Array(width - r.length).fill('x')]);
  const all = (ch) => cells.flatMap((r, i) => r.map((v, j) => (v === ch ? [i, j] : null))).filter(Boolean);
  const starts = all('s'), exits = all('e');
  if (starts.length > 1) { note('invalid_param', 'Có nhiều chữ s; giữ cái đầu tiên.'); starts.slice(1).forEach(([r, c]) => (cells[r][c] = '.')); }
  if (exits.length > 1) { note('invalid_param', 'Có nhiều chữ e; giữ cái cuối cùng.'); exits.slice(0, -1).forEach(([r, c]) => (cells[r][c] = '.')); }
  if (!starts.length) {
    const first = all('.')[0] ?? [0, 0];
    cells[first[0]][first[1]] = 's';
    note('missing_param', 'Chưa có điểm xuất phát s; đã đặt ở ô trống đầu tiên.');
  }
  const start = find(cells.map((r) => r.join('')), 's');
  if (!exits.length) {
    const dist = distances(cells.map((r) => r.join('')), start);
    let far = null;
    dist.forEach((row, r) => row.forEach((d, c) => { if (d > 0 && (!far || d > dist[far[0]][far[1]])) far = [r, c]; }));
    far ??= [cells.length - 1, width - 1];
    cells[far[0]][far[1]] = 'e';
    note('missing_param', 'Chưa có lối ra e; đã đặt ở ô xa nhất.');
  }
  if (!solve(cells.map((r) => r.join('')))) {
    carve(cells, start, find(cells.map((r) => r.join('')), 'e'));
    note('invalid_param', 'Không có đường từ s tới e; đã phá ít tường nhất để mở lối.');
  }
  return { grid: cells.map((r) => r.join('')), problems };
}

// 0-1 BFS: walls cost 1, floor costs 0; opens the cheapest line of walls between start and exit.
function carve(cells, from, to) {
  const h = cells.length, w = cells[0].length;
  const cost = Array.from({ length: h }, () => Array(w).fill(Infinity));
  const back = new Map();
  const deque = [from];
  cost[from[0]][from[1]] = 0;
  while (deque.length) {
    const [r, c] = deque.shift();
    for (const [dr, dc] of Object.values(DIRS)) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= h || nc >= w) continue;
      const step = cells[nr][nc] === 'x' ? 1 : 0;
      if (cost[r][c] + step >= cost[nr][nc]) continue;
      cost[nr][nc] = cost[r][c] + step;
      back.set(nr * w + nc, [r, c]);
      step ? deque.push([nr, nc]) : deque.unshift([nr, nc]);
    }
  }
  for (let at = to; at && !(at[0] === from[0] && at[1] === from[1]); at = back.get(at[0] * w + at[1])) {
    if (cells[at[0]][at[1]] === 'x') cells[at[0]][at[1]] = '.';
  }
}

/** "R3D2L" or "RRRDDL" (also N/S/E/W) into ['R','R','R','D','D','L']; null when it cannot be read. */
export function expandMoves(text) {
  const clean = String(text).toUpperCase().replace(/[\s,;.]+/g, '').replace(/N/g, 'U').replace(/S/g, 'D').replace(/E/g, 'R').replace(/W/g, 'L');
  if (!/^([UDLR]\d{0,4})+$/.test(clean)) return null;
  const out = [];
  for (const [, dir, count] of clean.matchAll(/([UDLR])(\d*)/g)) {
    for (let i = 0; i < (count === '' ? 1 : Number(count)); i++) { out.push(dir); if (out.length > LIMITS.moves) return out; }
  }
  return out;
}

/** "RRRDDL" into "R3D2L": fewer tokens for agents and fewer counting mistakes. */
export function compactMoves(moves) {
  return String(moves).replace(/([UDLR])\1*/g, (run) => run[0] + (run.length > 1 ? run.length : ''));
}

/** Play a list of moves; the page, not the agent, decides whether a solution is right (INV-3). */
export function replay(grid, moves) {
  let [r, c] = find(grid, 's');
  let held = 0;
  for (let i = 0; i < moves.length; i++) {
    const [dr, dc] = DIRS[moves[i]];
    const ch = grid[r + dr]?.[c + dc];
    if (isWall(ch)) return { solved: false, reason: 'wall', step: i + 1, at: [r, c] };
    const door = doorOf(ch);
    if (door >= 0 && !(held & (1 << door))) return { solved: false, reason: 'door', door: KEYS[door].door, step: i + 1, at: [r, c] };
    r += dr; c += dc;
    const key = keyOf(ch);
    if (key >= 0) held |= 1 << key;
    if (ch === 'e') return { solved: true, steps: i + 1, extra: moves.length - i - 1 };
  }
  return { solved: false, reason: 'not_exit', step: moves.length, at: [r, c] };
}
