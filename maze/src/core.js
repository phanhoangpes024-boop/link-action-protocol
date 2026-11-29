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
  rooms: { min: 0, max: 6, default: 0 },
  level: { min: 1, max: 50 },
};

// Optional mechanics (PROTOCOL 3.4: English codes). Each one only adds to the layout, so links without it are unchanged.
export const EXTRAS = {
  plates: { name: 'tấm nén mở song sắt', en: 'a floor plate that lifts a gate' },
  teleport: { name: 'cổng dịch chuyển', en: 'a pair of teleport pads' },
  secret: { name: 'tường bí mật', en: 'secret walls you can walk through' },
};
export const EXTRA_CODES = Object.keys(EXTRAS);

// Keys a, b, c open doors A, B, C.
export const KEYS = [
  { key: 'a', door: 'A', name: 'vàng', color: '#ffcf3a' },
  { key: 'b', door: 'B', name: 'đỏ', color: '#ff5a5a' },
  { key: 'c', door: 'C', name: 'xanh', color: '#4aa8ff' },
];

// Every lock the solver knows: three coloured keys and the floor plate that lifts gate G (bit 3).
export const LOCKS = [...KEYS, { key: 'p', door: 'G', name: 'tấm nén', color: '#b9c2cf' }];

export const LEGEND = 'x wall, . floor, s start, e exit, * star (bonus), a/b/c keys, A/B/C doors opened by the key of the same letter, p floor plate, G gate lifted by stepping on p, t/T teleport pads (step on one, arrive on the other); some x may be secret passages';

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
const doorOf = (ch) => LOCKS.findIndex((k) => k.door === ch);
const keyOf = (ch) => LOCKS.findIndex((k) => k.key === ch);
const partner = (grid, ch) => (ch === 't' ? find(grid, 'T') : ch === 'T' ? find(grid, 't') : null);

/** The map as a player sees it before exploring: secret passages (h) look like walls. */
export const publicMap = (grid) => grid.map((row) => row.replaceAll('h', 'x'));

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
  const id = (r, c, m) => (r * w + c) * 16 + m;
  const pads = { t: find(grid, 'T'), T: find(grid, 't') };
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
      // A pad sends you to its partner in the same step.
      const [lr, lc] = pads[ch] ?? [nr, nc];
      const next = id(lr, lc, nm);
      if (prev.has(next)) continue;
      prev.set(next, { from: id(r, c, m), move, cell: [lr, lc] });
      queue.push([lr, lc, nm]);
    }
  }
  return null;
}

/** Build a maze from a seed: recursive backtracker, a few loops, exit at the farthest room, keys and doors on bridges. */
export function generate({ seed, size = LIMITS.size.default, keys = 0, rooms = 0, extras = [] }) {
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
  const locked = keys || extras.includes('plates');
  const loops = locked ? 0 : Math.floor(n * n * 0.06);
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
  // Everything below uses its own random stream, so a level without these options keeps its gen 1 layout.
  const stream = (name) => mulberry32(hash(GEN + '|' + seed + '|' + size + '|' + name));
  const wantedLocks = [...LOCKS.slice(0, keys), ...(extras.includes('plates') ? [LOCKS[3]] : [])];
  const placed = placeKeys(g, wantedLocks, stream('keys'));
  // Rooms come after the locks and are kept only when every door still stands in the way.
  if (rooms) carveRooms(g, rooms, stream('rooms'));
  const teleport = extras.includes('teleport') && placeTeleport(g);
  const secrets = extras.includes('secret') ? placeSecrets(g, stream('secret')) : 0;
  const stars = placeStars(g, stream('stars'));
  return {
    grid: g.map((row) => row.join('')),
    keys: placed.filter((l) => l.key !== 'p').length,
    plates: placed.some((l) => l.key === 'p'),
    teleport: !!teleport, secrets, stars,
  };
}

// Rooms: open 3x3 (5x5 in big mazes) areas, landmarks to find your way and a break from corridors.
function carveRooms(g, count, rand) {
  const W = g.length;
  const doors = [];
  g.forEach((row, r) => row.forEach((ch, c) => { if (doorOf(ch) >= 0) doors.push([r, c]); }));
  // Each door must still block: with that door shut, the exit is out of reach.
  const doorsHold = () => doors.every(([dr, dc]) => {
    const copy = g.map((row) => row.join(''));
    copy[dr] = copy[dr].slice(0, dc) + 'x' + copy[dr].slice(dc + 1);
    const exit = find(copy, 'e');
    return distances(copy, find(copy, 's'))[exit[0]][exit[1]] < 0;
  });
  for (let i = 0, tries = 0; i < count && tries < count * 6; tries++) {
    const span = W >= 25 && rand() < 0.4 ? 5 : 3;
    const max = Math.floor((W - 1 - span) / 2);
    if (max < 0) return;
    const r = 1 + 2 * Math.floor(rand() * (max + 1)), c = 1 + 2 * Math.floor(rand() * (max + 1));
    const opened = [];
    for (let y = r; y < r + span; y++) for (let x = c; x < c + span; x++) if (g[y][x] === 'x') { g[y][x] = '.'; opened.push([y, x]); }
    if (doors.length && !doorsHold()) { for (const [y, x] of opened) g[y][x] = 'x'; continue; }
    i++;
  }
}

function deadEnds(g, region) {
  const out = [];
  for (let r = 1; r < g.length - 1; r++) for (let c = 1; c < g.length - 1; c++) {
    if (g[r][c] !== '.' || (region && region[r][c] < 0)) continue;
    if ([g[r - 1][c], g[r + 1][c], g[r][c - 1], g[r][c + 1]].filter((x) => x !== 'x').length === 1) out.push([r, c]);
  }
  return out;
}

// Teleport pads: two far dead ends in the part reachable with every lock still closed, so pads never skip a door.
function placeTeleport(g) {
  const grid = () => g.map((row) => row.join(''));
  const closed = (ch) => isWall(ch) || doorOf(ch) >= 0;
  // Try every dead end as one pad; the other is the farthest dead end in the same doorless area.
  let best = null;
  for (const a of deadEnds(g)) {
    const fromA = distances(grid(), a, closed);
    for (const b of deadEnds(g)) {
      const d = fromA[b[0]][b[1]];
      if (d > 0 && (!best || d > best.d)) best = { a, b, d };
    }
  }
  if (!best || best.d < 8) return false;
  g[best.a[0]][best.a[1]] = 't';
  g[best.b[0]][best.b[1]] = 'T';
  return true;
}

// Secret walls: a wall between two corridors that are far apart on foot. Never needed, only a shortcut.
function placeSecrets(g, rand) {
  const grid = () => g.map((row) => row.join(''));
  const open = (ch) => ch !== undefined && ch !== 'x' && doorOf(ch) < 0;
  const found = [];
  for (let r = 1; r < g.length - 1; r++) for (let c = 1; c < g.length - 1; c++) {
    if (g[r][c] !== 'x') continue;
    const pair = open(g[r - 1][c]) && open(g[r + 1][c]) ? [[r - 1, c], [r + 1, c]] : open(g[r][c - 1]) && open(g[r][c + 1]) ? [[r, c - 1], [r, c + 1]] : null;
    if (!pair) continue;
    const d = distances(grid(), pair[0], (ch) => isWall(ch) || doorOf(ch) >= 0)[pair[1][0]][pair[1][1]];
    if (d >= 14) found.push({ r, c, d });
  }
  found.sort((x, y) => y.d - x.d || x.r - y.r || x.c - y.c);
  const shortlist = found.slice(0, 8);
  let placed = 0;
  while (placed < 2 && shortlist.length) {
    const pick = shortlist.splice(Math.floor(rand() * shortlist.length), 1)[0];
    if (g.some((row, r) => row.some((ch, c) => ch === 'h' && Math.abs(r - pick.r) + Math.abs(c - pick.c) < 6))) continue;
    g[pick.r][pick.c] = 'h';
    placed++;
  }
  return placed;
}

// Stars: up to three bonus pickups at dead ends far from the way out, so a detour pays off.
function placeStars(g, rand) {
  const best = solve(g.map((row) => row.join('')));
  if (!best) return 0;
  const W = g.length;
  const dist = Array.from({ length: W }, () => Array(W).fill(-1));
  const queue = best.cells.map(([r, c]) => { dist[r][c] = 0; return [r, c]; });
  for (let i = 0; i < queue.length; i++) {
    const [r, c] = queue[i];
    for (const [dr, dc] of Object.values(DIRS)) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= W || nc >= W || dist[nr][nc] >= 0 || g[nr][nc] === 'x') continue;
      dist[nr][nc] = dist[r][c] + 1;
      queue.push([nr, nc]);
    }
  }
  const ends = deadEnds(g).filter(([r, c]) => dist[r][c] >= 3).sort((a, b) => dist[b[0]][b[1]] - dist[a[0]][a[1]] || a[0] - b[0] || a[1] - b[1]);
  const shortlist = ends.slice(0, 10);
  const chosen = [];
  while (chosen.length < 3 && shortlist.length) {
    const cell = shortlist.splice(Math.floor(rand() * shortlist.length), 1)[0];
    if (chosen.some(([r, c]) => Math.abs(r - cell[0]) + Math.abs(c - cell[1]) < 6)) continue;
    chosen.push(cell);
  }
  for (const [r, c] of chosen) g[r][c] = '*';
  return chosen.length;
}

/** Level chain: level 1 is small and plain; each level adds size, then rooms, keys and mechanics. */
export function levelPlan(level) {
  return {
    size: Math.min(LIMITS.size.max, 3 + level),
    rooms: level >= 2 ? Math.min(LIMITS.rooms.max, Math.floor(level / 2)) : 0,
    keys: level >= 3 ? Math.min(LIMITS.keys.max, Math.floor((level - 1) / 3)) : 0,
    extras: [level >= 4 && 'plates', level >= 6 && 'teleport', level >= 8 && 'secret'].filter(Boolean),
  };
}

/** Medal for a finished run, measured against the shortest way on the public map (secrets only help). */
export function medal(steps, par) {
  if (steps <= Math.ceil(par * 1.1)) return { code: 'gold', name: 'Vàng' };
  if (steps <= Math.ceil(par * 1.5)) return { code: 'silver', name: 'Bạc' };
  return { code: 'bronze', name: 'Đồng' };
}


// Doors go on bridges of the shortest path (cells every route must cross), so each key is needed.
// Key i lies where the player can reach with doors i and later still closed.
function placeKeys(g, locks, rand) {
  const wanted = locks.length;
  if (!wanted) return [];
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
  const placed = [];
  let last = -1;
  for (let k = 0; k < count; k++) {
    const target = Math.floor((path.length * (k + 1)) / (count + 1));
    const choice = bridges.filter((b) => b.i > last + 2).sort((a, b) => Math.abs(a.i - target) - Math.abs(b.i - target))[0];
    if (!choice) break;
    g[choice.cell[0]][choice.cell[1]] = locks[k].door;
    last = choice.i;
    // Region open to the player before door k: earlier doors open, door k and later closed.
    const region = distances(grid(), find(grid(), 's'), (ch) => isWall(ch) || locks.findIndex((l) => l.door === ch) >= k);
    const cells = [];
    for (let r = 0; r < g.length; r++) for (let c = 0; c < g.length; c++) {
      if (region[r][c] > 0 && g[r][c] === '.') cells.push({ r, c, d: region[r][c], end: [g[r - 1][c], g[r + 1][c], g[r][c - 1], g[r][c + 1]].filter((x) => x !== 'x').length === 1 });
    }
    const pool = cells.filter((x) => x.end).length ? cells.filter((x) => x.end) : cells;
    pool.sort((a, b) => b.d - a.d);
    const pick = pool[Math.floor(rand() * Math.min(pool.length, 4))];
    if (!pick) { g[choice.cell[0]][choice.cell[1]] = '.'; break; }
    g[pick.r][pick.c] = locks[k].key;
    placed.push(locks[k]);
  }
  return placed;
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
    if (door >= 0 && !(held & (1 << door))) return { solved: false, reason: 'door', door: LOCKS[door].door, step: i + 1, at: [r, c] };
    r += dr; c += dc;
    const key = keyOf(ch);
    if (key >= 0) held |= 1 << key;
    const pad = partner(grid, ch);
    if (pad) [r, c] = pad;
    if (ch === 'e') return { solved: true, steps: i + 1, extra: moves.length - i - 1 };
  }
  return { solved: false, reason: 'not_exit', step: moves.length, at: [r, c] };
}
