// Nhà Mơ core: read a house plan from a link, lay it out, check it and turn it into walls, doors and windows.
// Shared by the server (resolve, drawings, tests) and the browser (3D view, pasted plans). No dependencies, no DOM.
// INV-9: room types, colours and limits live here and nowhere else.

export const BRAND = 'Nhà Mơ';

// Room codes are English (PROTOCOL 3.4); names are for people.
// hub: rooms that open onto their neighbours (doors go there); open: no walls of its own, a railing at the edge.
export const ROOMS = {
  living: { name: 'Phòng khách', color: '#f1e2c4', hub: true, window: true, size: [5, 5] },
  family: { name: 'Phòng sinh hoạt chung', color: '#efe0c8', hub: true, window: true, size: [5, 4] },
  kitchen: { name: 'Bếp', color: '#f4d8bb', hub: true, window: true, size: [4, 4] },
  dining: { name: 'Phòng ăn', color: '#f3dcc2', hub: true, window: true, size: [4, 3.5] },
  bedroom: { name: 'Phòng ngủ', color: '#d8e5f4', window: true, size: [4, 4] },
  bath: { name: 'Vệ sinh', color: '#d2ecec', size: [2, 2.2] },
  garage: { name: 'Gara', color: '#e1e1e1', hub: true, size: [5, 5] },
  stairs: { name: 'Cầu thang', color: '#e7dfd2', hub: true, window: true, size: [0, 3] },
  hall: { name: 'Hành lang', color: '#eee8dd', hub: true, size: [1.2, 4] },
  worship: { name: 'Phòng thờ', color: '#f1d6cf', window: true, size: [4, 4] },
  office: { name: 'Phòng làm việc', color: '#e3ecd8', window: true, size: [3.5, 3.5] },
  storage: { name: 'Kho', color: '#e5e0d6', size: [2, 2] },
  laundry: { name: 'Giặt phơi', color: '#dce8ee', size: [3, 2] },
  balcony: { name: 'Ban công', color: '#e8eee2', open: true, size: [0, 1.4] },
  terrace: { name: 'Sân thượng', color: '#e8eee2', open: true, size: [0, 4] },
  yard: { name: 'Sân', color: '#deead4', open: true, hub: true, size: [0, 3] },
  pool: { name: 'Hồ bơi', color: '#a7d8ee', open: true, size: [6, 3] },
  elevator: { name: 'Thang máy', color: '#d7d8de', size: [2.2, 2.4] },
};
export const ROOM_CODES = Object.keys(ROOMS);
// Words agents often write instead of the declared codes; answered with an issue naming the right one (PROTOCOL 3.4).
export const ALIASES = { wc: 'bath', toilet: 'bath', bathroom: 'bath', bed: 'bedroom', master: 'bedroom', lounge: 'living', parlor: 'living', stair: 'stairs', staircase: 'stairs', corridor: 'hall', altar: 'worship', study: 'office', garden: 'yard', patio: 'yard', carport: 'garage', roof: 'terrace', lift: 'elevator', swimming: 'pool', swimmingpool: 'pool', shc: 'family', familyroom: 'family' };

export const ROOFS = {
  flat: { name: 'Mái bằng, tường chắn mái' }, gable: { name: 'Mái dốc hai mái' }, hip: { name: 'Mái dốc bốn mái' },
  shed: { name: 'Mái lệch một mái' }, mansard: { name: 'Mái mansard (dốc gãy bốn phía)' }, gambrel: { name: 'Mái gãy hai mái (gambrel)' },
};
// Optional looks and fittings; every one has a default, so a link only names what it changes.
export const OPTIONS = {
  ridge: { default: 'auto', codes: { auto: 'Theo cạnh dài', width: 'Nóc chạy ngang mặt tiền', depth: 'Nóc chạy dọc vào trong' } },
  roof_material: { default: 'tile', codes: { tile: 'Ngói', metal: 'Tôn', slate: 'Ngói phẳng' } },
  roof_color: { default: 'red', codes: { red: 'Đỏ', brown: 'Nâu', grey: 'Xám', blue: 'Xanh dương', green: 'Xanh lá', black: 'Đen' }, colors: { red: '#b5482f', brown: '#7a4a32', grey: '#6d7177', blue: '#3c5f86', green: '#4c6f4a', black: '#2c2e31' } },
  facade: { default: 'paint', codes: { paint: 'Sơn', brick: 'Gạch trần', stone: 'Ốp đá', wood: 'Ốp gỗ' } },
  flooring: { default: 'tile', codes: { tile: 'Gạch men', wood: 'Sàn gỗ', marble: 'Đá hoa' } },
  windows: { default: 'normal', codes: { small: 'Cửa sổ nhỏ', normal: 'Cửa sổ vừa', large: 'Cửa sổ lớn', full: 'Cửa kính kịch trần' } },
  stair_type: { default: 'straight', codes: { straight: 'Thang thẳng một vế', u: 'Thang chữ U hai vế, có chiếu nghỉ' } },
  fence: { default: 'none', codes: { none: 'Không', low: 'Tường rào thấp', full: 'Tường rào cao có cổng sắt' } },
  canopy: { default: 'no', codes: { no: 'Không', yes: 'Có ô văng che cửa' } },
};
// Window sizes: width cap, sill and head heights (metres).
export const WINDOW_SIZES = { small: [0.9, 1.1, 2.0], normal: [1.6, 0.9, 2.2], large: [2.4, 0.6, 2.4], full: [3, 0.05, 2.6] };
export const NUMBERS = { pitch: { min: 5, max: 60, default: 30, unit: '°' }, overhang: { min: 0, max: 1.5, default: 0.6, unit: 'm' } };
export const WALLS = { white: { name: 'Trắng', color: '#f4f1ea' }, cream: { name: 'Kem', color: '#efe2c6' }, grey: { name: 'Xám', color: '#c9c9c4' }, sage: { name: 'Xanh rêu nhạt', color: '#c8d3bf' }, terracotta: { name: 'Đất nung', color: '#d49a76' } };

export const LIMITS = { lot: { min: 3, max: 40 }, floors: 6, rooms: 20, height: { min: 2.6, max: 4.5, default: 3.3 }, title: 50 };
export const WALL_T = { outer: 0.2, inner: 0.11 };
// Where the street is on a copied drawing: front means coordinates already measured from the street corner.
export const STREETS = { front: 'Tọa độ tính từ góc trước bên trái lô', top: 'Đường ở phía trên bản vẽ', bottom: 'Đường ở phía dưới bản vẽ', left: 'Đường ở bên trái bản vẽ', right: 'Đường ở bên phải bản vẽ' };
export const OPENING_KINDS = { door: 'Cửa đi', window: 'Cửa sổ', front: 'Cửa chính', garage: 'Cửa gara', glass: 'Cửa kính' };
const LABEL_MAX = 30;
export const EPS = 0.01;

const round = (v) => Math.round(v * 100) / 100;
const num = (s) => (/^\d+(\.\d+)?$/.test(String(s).trim()) ? Number(s) : NaN);

/** "5x20" -> [5, 20]; null when it cannot be read. */
export function readSize(text) {
  const m = String(text ?? '').trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*[x*×]\s*(\d+(?:\.\d+)?)$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * One floor: "garage:5x5;living:0,5,5,6;stairs" (code, then nothing, WxD, or x,y,w,d in metres; origin at the
 * front-left corner of the lot, y grows away from the street).
 */
export function readFloor(text, floor, issue) {
  const rooms = [];
  const parts = String(text ?? '').split(/[;|]/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts.slice(0, LIMITS.rooms)) {
    // code[:size or x,y,w,d][:Label] - the label keeps the drawing's own name for the room.
    const [rawCode, spec = '', ...rest] = part.split(':');
    const custom = rest.join(':').replace(/[;|<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
    let code = rawCode.trim().toLowerCase();
    if (!ROOMS[code]) {
      const fix = ALIASES[code];
      issue(`f${floor}`, 'unknown_code', fix ? `"${code}" không có trong danh mục; dùng "${fix}".` : `Loại phòng "${code}" chưa có. Dùng: ${ROOM_CODES.join(', ')}.`, code);
      if (!fix) continue;
      code = fix;
    }
    const room = { code, floor, ...(custom ? { custom } : {}) };
    const nums = spec.split(',').map((s) => s.trim()).filter(Boolean);
    const size = readSize(spec);
    if (nums.length === 4 && nums.every((v) => !Number.isNaN(num(v)))) [room.x, room.y, room.w, room.d] = nums.map(Number);
    else if (size) [room.w, room.d] = size;
    else if (spec.trim()) issue(`f${floor}`, 'invalid_param', `Không đọc được kích thước "${part}". Viết ${code}:4x5 hoặc ${code}:x,y,rộng,sâu (mét).`, part);
    rooms.push(room);
  }
  if (parts.length > LIMITS.rooms) issue(`f${floor}`, 'out_of_range', `Mỗi tầng tối đa ${LIMITS.rooms} phòng.`);
  return rooms;
}

/**
 * Automatic layout for rooms without coordinates: rows from the street to the back, each row stretched to the lot
 * width. Returns rows [{ items: [{ r, w }], depth }] without positions yet.
 */
function buildRows(rooms, lotW, withStairs = false) {
  const rows = [];
  let row = null;
  for (const r of rooms) {
    if ((r.code === 'stairs' || r.code === 'elevator') && !withStairs) continue;
    const [dw, dd] = ROOMS[r.code].size;
    // Default widths: a narrow lot (under 1.6 rooms wide) gives the room the whole width.
    let w = r.w ?? (dw && lotW >= dw * 1.6 ? dw : lotW), d = r.d ?? dd;
    if (w > lotW) { d = round((w * d) / lotW); w = lotW; }
    if (!row || row.used + w > lotW + EPS) { row = { items: [], depth: 0, used: 0, first: rooms.indexOf(r) }; rows.push(row); }
    row.items.push({ r, w });
    row.used += w;
    row.depth = Math.max(row.depth, d);
  }
  return rows;
}

function placeRows(rows, y0, scale, lotW, end) {
  let y = y0;
  for (const row of rows) {
    // The last row ends exactly at `end` when given, so rounding never pushes a room into the stairs.
    const depth = end !== undefined && row === rows[rows.length - 1] ? round(end - y) : round(row.depth * scale);
    let x = 0;
    for (const it of row.items) {
      const w = round((it.w / row.used) * lotW);
      Object.assign(it.r, { x: round(x), y: round(y), w, d: depth });
      x += w;
    }
    const last = row.items[row.items.length - 1].r;
    last.w = round(lotW - last.x); // the last room absorbs rounding so the row ends on the lot edge
    y = round(y + depth);
  }
  return y;
}

/**
 * Lay out one automatic floor. With stairs, rows before them fill [0, stairsY] exactly, the stairs take a full-width
 * band, rows after fill the rest. Too deep for the lot: rows shrink evenly (never below 1.5 m), with an issue.
 */
function layoutFloor(rooms, lotW, lotD, stairs, order, issue, n, front = 0) {
  // Without a floor above, stairs are just a room in the rows.
  const rows = buildRows(rooms, lotW, !stairs);
  // A row with 1.5 m or more left over gets a hall there instead of stretching a small room across the lot.
  for (const row of rows) {
    const rest = round(lotW - row.used);
    if (rest >= 1.5) {
      const hall = { code: 'hall', floor: n, auto: true };
      rooms.push(hall);
      row.items.push({ r: hall, w: rest });
      row.used = lotW;
    }
  }
  const total = (list) => list.reduce((t, r) => t + r.depth, 0);
  // Upper floors start over the ground floor's front wall (no rooms floating over the front yard);
  // a first row of balconies may stick out in front of it by its own depth.
  const openRow = rows[0]?.items.every((it) => ROOMS[it.r.code].open);
  const y0 = round(Math.max(0, front - (openRow ? rows[0].depth : 0)));
  const s = rooms.find((r) => r.code === 'stairs');
  if (!s || !stairs) {
    const need = total(rows), room = lotD - y0;
    const scale = need > room ? room / need : 1;
    if (scale < 1) issue(`f${n}`, 'out_of_range', `Các phòng tầng ${n} cần ${round(need)} m chiều sâu, chỉ còn ${round(room)} m; đã thu nhỏ đều cho vừa.`);
    placeRows(rows, y0, scale, lotW);
    return;
  }
  // Which rows go in front of the stairs: the list order on the floor that sets the stairs depth, else the split closest to it.
  let split;
  if (order) split = rows.filter((row) => row.first < rooms.indexOf(s)).length;
  else {
    split = 0;
    let best = Infinity, cum = y0;
    for (let k = 0; k <= rows.length; k++) {
      if (Math.abs(cum - stairs.y) < best) { best = Math.abs(cum - stairs.y); split = k; }
      cum += rows[k]?.depth ?? 0;
    }
    if (split === 0 && stairs.y > EPS && rows.length) split = 1;
  }
  if (stairs.y - y0 < 1) split = 0; // no room in front of the stairs on this floor
  const before = rows.slice(0, split), after = rows.slice(split);
  if (before.length) placeRows(before, y0, (stairs.y - y0) / total(before), lotW, stairs.y);
  const lift = rooms.find((r) => r.code === 'elevator');
  const liftW = lift ? Math.min(2.4, lotW * 0.4) : 0;
  Object.assign(s, { x: 0, y: stairs.y, w: round(lotW - liftW), d: stairs.d });
  if (lift) Object.assign(lift, { x: round(lotW - liftW), y: stairs.y, w: round(liftW), d: stairs.d });
  const room = lotD - (stairs.y + stairs.d), need = total(after);
  let scale = 1;
  if (need > room + EPS) {
    scale = Math.max(room, 0) / need;
    issue(`f${n}`, 'out_of_range', `Các phòng tầng ${n} sau cầu thang cần ${round(need)} m, chỉ còn ${round(Math.max(room, 0))} m; đã thu nhỏ đều cho vừa.`);
  }
  if (after.length) placeRows(after, stairs.y + stairs.d, Math.max(scale, 1.5 / Math.max(...after.map((r) => r.depth))), lotW);
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));

/**
 * Read a whole plan from link fields: lot, f1..f6, roof, wall, height, title.
 * Returns { plan, issues, fixed } where fixed holds corrected text for a suggestion link.
 */
export function readPlan(fields) {
  const issues = [];
  const issue = (param, code, message, value) => issues.push({ code, param, message, ...(value !== undefined ? { value } : {}) });
  let lot = readSize(fields.lot ?? '');
  if (!lot) { if (fields.lot !== undefined) issue('lot', 'invalid_param', 'lot là rộng x sâu (mét), ví dụ lot=5x20.', fields.lot); else issue('lot', 'missing_param', 'Cần lot=rộng x sâu (mét), ví dụ lot=5x20.'); lot = [5, 20]; }
  const clampLot = (v) => Math.min(LIMITS.lot.max, Math.max(LIMITS.lot.min, v));
  if (lot.some((v) => v !== clampLot(v))) { issue('lot', 'out_of_range', `Mỗi cạnh lô đất từ ${LIMITS.lot.min} đến ${LIMITS.lot.max} m.`, fields.lot); lot = lot.map(clampLot); }
  let street = String(fields.street ?? 'front').trim().toLowerCase();
  if (!STREETS[street]) { issue('street', 'unknown_code', `street chọn: ${Object.keys(STREETS).join(', ')}.`, fields.street); street = 'front'; }
  // With the street on the left or right of the drawing, the lot's sides swap: lot is always drawing width x height.
  const [dw, dh] = lot;
  const [lotW, lotD] = street === 'left' || street === 'right' ? [dh, dw] : [dw, dh];
  const turnRect = (r) => {
    const { x, y, w, d } = r;
    if (street === 'top') return { x: round(dw - x - w), y, w, d };
    if (street === 'bottom') return { x, y: round(dh - y - d), w, d };
    if (street === 'left') return { x: y, y: x, w: d, d: w };
    if (street === 'right') return { x: round(dh - y - d), y: round(dw - x - w), w: d, d: w };
    return r;
  };
  const turnPoint = ([x, y]) => (street === 'top' ? [round(dw - x), y] : street === 'bottom' ? [x, round(dh - y)] : street === 'left' ? [y, x] : street === 'right' ? [round(dh - y), round(dw - x)] : [x, y]);

  const floorKeys = Object.keys(fields).filter((k) => /^f\d+$/.test(k)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const floors = [];
  for (const key of floorKeys) {
    const n = Number(key.slice(1));
    if (n < 1 || n > LIMITS.floors) { issue(key, 'out_of_range', `Tối đa ${LIMITS.floors} tầng: f1 đến f${LIMITS.floors}.`); continue; }
    floors[n - 1] = readFloor(fields[key], n, issue);
  }
  if (street !== 'front') for (const r of floors.flat()) if (r && r.x !== undefined) Object.assign(r, turnRect(r));
  if (!floors.length) issue('f1', 'missing_param', 'Cần ít nhất tầng 1, ví dụ f1=garage:5x5;living;kitchen;bath.');
  for (let i = 0; i < floors.length; i++) if (!floors[i]) { issue(`f${i + 1}`, 'missing_param', `Thiếu tầng ${i + 1}; đã để trống.`); floors[i] = []; }

  let height = LIMITS.height.default;
  if (fields.height !== undefined) {
    const h = num(fields.height);
    if (Number.isNaN(h) || h < LIMITS.height.min || h > LIMITS.height.max) issue('height', 'out_of_range', `Chiều cao tầng từ ${LIMITS.height.min} đến ${LIMITS.height.max} m.`, fields.height);
    else height = h;
  }
  let roof = (fields.roof ?? 'flat').trim().toLowerCase();
  if (!ROOFS[roof]) { issue('roof', 'unknown_code', `Mái chưa có. Chọn: ${Object.keys(ROOFS).join(', ')}.`, fields.roof); roof = 'flat'; }
  let wall = (fields.wall ?? 'white').trim().toLowerCase();
  if (!WALLS[wall]) { issue('wall', 'unknown_code', `Màu tường chưa có. Chọn: ${Object.keys(WALLS).join(', ')}.`, fields.wall); wall = 'white'; }
  const options = {};
  for (const [key, spec] of Object.entries(OPTIONS)) {
    let v = String(fields[key] ?? spec.default).trim().toLowerCase();
    if (key === 'canopy') v = { 1: 'yes', true: 'yes', 0: 'no', false: 'no' }[v] ?? v;
    if (!spec.codes[v]) { issue(key, 'unknown_code', `${key} chưa có giá trị "${fields[key]}". Chọn: ${Object.keys(spec.codes).join(', ')}.`, fields[key]); v = spec.default; }
    options[key] = v;
  }
  for (const [key, spec] of Object.entries(NUMBERS)) {
    options[key] = spec.default;
    if (fields[key] === undefined) continue;
    const v = num(fields[key]);
    if (Number.isNaN(v) || v < spec.min || v > spec.max) issue(key, 'out_of_range', `${key} từ ${spec.min} đến ${spec.max}${spec.unit}.`, fields[key]);
    else options[key] = v;
  }
  // Doors and windows as drawn: o1..o6 = kind:x,y[,width]; points on a wall, in the same frame as the rooms.
  const openings = [];
  for (const key of Object.keys(fields).filter((k) => /^o\d+$/.test(k))) {
    const n = Number(key.slice(1));
    if (n < 1 || n > LIMITS.floors) { issue(key, 'out_of_range', `Cửa chỉ cho tầng o1 đến o${LIMITS.floors}.`); continue; }
    const list = [];
    for (const part of String(fields[key]).split(/[;|]/).map((x) => x.trim()).filter(Boolean)) {
      const [kind, spec = ''] = part.split(':');
      const v = spec.split(',').map((x) => num(x));
      if (!OPENING_KINDS[kind?.trim().toLowerCase()] || v.length < 2 || v.slice(0, 3).some(Number.isNaN)) { issue(key, 'invalid_param', `Không đọc được cửa "${part}". Viết kind:x,y hoặc kind:x,y,rộng với kind là ${Object.keys(OPENING_KINDS).join(', ')}.`, part); continue; }
      const [x, y] = turnPoint([v[0], v[1]]);
      list.push({ kind: kind.trim().toLowerCase(), x, y, width: v[2] ?? null });
    }
    openings[n - 1] = list;
  }
  let wallT = { ...WALL_T };
  if (fields.wall_t !== undefined) {
    const v = String(fields.wall_t).split(',').map((x) => num(x)).map((x) => (x > 2 ? x / 1000 : x));
    if (v.length !== 2 || v.some((x) => Number.isNaN(x) || x < 0.05 || x > 0.5)) issue('wall_t', 'invalid_param', 'wall_t là độ dày tường ngoài,trong bằng mét (0.22,0.11) hoặc mm (220,110).', fields.wall_t);
    else wallT = { outer: v[0], inner: v[1] };
  }
  let title = String(fields.title ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (title.length > LIMITS.title) { issue('title', 'out_of_range', `Tên tối đa ${LIMITS.title} ký tự; đã cắt bớt.`); title = title.slice(0, LIMITS.title); }

  // Multi-storey: every floor below the top needs stairs; add them where missing.
  if (floors.length > 1) {
    floors.forEach((rooms, i) => {
      if (i < floors.length - 1 && !rooms.some((r) => r.code === 'stairs')) {
        const positioned = rooms.some((r) => r.x !== undefined);
        rooms.unshift({ code: 'stairs', floor: i + 1, auto: true });
        issue(`f${i + 1}`, 'missing_param', `Tầng ${i + 1} chưa có cầu thang lên tầng trên; đã thêm${positioned ? ' (hãy ghi vị trí cho khớp bản vẽ)' : ''}.`);
      }
    });
  }

  // Stairs depth: positioned stairs set it; otherwise the first automatic floor with stairs, in its list order.
  const placedStairs = floors.flat().find((r) => r.code === 'stairs' && r.x !== undefined);
  let stairs = placedStairs ? { y: placedStairs.y, d: placedStairs.d } : null;
  let orderFloor = -1;
  if (!stairs) {
    orderFloor = floors.findIndex((rooms) => rooms.some((r) => r.code === 'stairs'));
    if (orderFloor >= 0) {
      const rooms = floors[orderFloor], s = rooms.find((r) => r.code === 'stairs');
      const before = buildRows(rooms.filter((r) => rooms.indexOf(r) < rooms.indexOf(s)), lotW);
      const d = s.d ?? 3;
      stairs = { y: round(Math.min(before.reduce((t, r) => t + r.depth, 0), Math.max(0, lotD - d))), d };
    }
  }

  floors.forEach((rooms, i) => {
    const n = i + 1;
    const free = rooms.filter((r) => r.x === undefined);
    const placed = rooms.filter((r) => r.x !== undefined);
    if (free.length && placed.length) {
      issue(`f${n}`, 'missing_param', `Tầng ${n} có phòng có tọa độ và phòng không có; phòng không có tọa độ được xếp phía sau.`);
      let y = Math.max(...placed.map((r) => r.y + r.d));
      for (const r of free) {
        const w = Math.min(r.w ?? lotW, lotW), d = r.d ?? (ROOMS[r.code].size[1] || 3);
        Object.assign(r, { x: 0, y: round(y), w, d });
        y += d;
      }
    } else if (free.length) {
      const ground = (floors[0] ?? []).filter((r) => !ROOMS[r.code].open && r.x !== undefined);
      const front = i > 0 && ground.length ? Math.min(...ground.map((r) => r.y)) : 0;
      layoutFloor(rooms, lotW, lotD, floors.length > 1 ? stairs : null, i === orderFloor, issue, n, front);
    }
    // Inside the lot.
    for (const r of rooms) {
      if (r.x < -EPS || r.y < -EPS || r.x + r.w > lotW + EPS || r.y + r.d > lotD + EPS) {
        issue(`f${n}`, 'out_of_range', `${ROOMS[r.code].name} tầng ${n} nằm ngoài lô đất ${lotW}x${lotD} m; đã cắt cho vừa.`);
        r.x = Math.max(0, r.x); r.y = Math.max(0, r.y);
        r.w = round(Math.max(0.5, Math.min(r.w, lotW - r.x))); r.d = round(Math.max(0.5, Math.min(r.d, lotD - r.y)));
      }
    }
    for (let a = 0; a < rooms.length; a++) for (let b = a + 1; b < rooms.length; b++) {
      if (overlap(rooms[a], rooms[b]) > 0.05) issue(`f${n}`, 'invalid_param', `Tầng ${n}: ${ROOMS[rooms[a].code].name} chồng lên ${ROOMS[rooms[b].code].name}.`);
    }
  });

  // Stairs and the lift must line up from one floor to the next.
  for (const code of ['stairs', 'elevator']) for (let i = 0; i + 1 < floors.length; i++) {
    const a = floors[i].find((r) => r.code === code), b = floors[i + 1].find((r) => r.code === code);
    if (a && b && overlap(a, b) < Math.min(a.w * a.d, b.w * b.d) * 0.5) issue(`f${i + 2}`, 'invalid_param', `${ROOMS[code].name} tầng ${i + 1} và tầng ${i + 2} không thẳng hàng.`);
  }

  // Names: bedroom 1, bedroom 2... so drawings and the 3D labels read well.
  const count = {};
  for (const r of floors.flat()) {
    count[r.code] = (count[r.code] ?? 0) + 1;
    r.area = round(r.w * r.d);
  }
  const seen = {};
  for (const r of floors.flat()) { seen[r.code] = (seen[r.code] ?? 0) + 1; r.label = r.custom || ROOMS[r.code].name + (count[r.code] > 1 && r.code !== 'stairs' ? ' ' + seen[r.code] : ''); r.id = `${r.floor}-${r.code}-${seen[r.code]}`; }

  const plan = { lot: [lotW, lotD], floors, height, roof, wall, title, ...options, ...(openings.length ? { openings } : {}), wallT };
  // Every door or window must sit on a wall of its floor.
  openings.forEach((list, i) => {
    if (!list || !plan.floors[i]) return;
    for (const miss of floorWalls(plan, i).missed ?? []) issue(`o${i + 1}`, 'invalid_param', `Cửa ở (${miss.x}; ${miss.y}) tầng ${i + 1} không nằm trên bức tường nào; đã bỏ qua.`);
  });
  return { plan, issues };
}

/** The plan written back as link fields (every room with coordinates): what an agent copies to edit it. */
export function planFields(plan) {
  const out = { lot: `${plan.lot[0]}x${plan.lot[1]}` };
  plan.floors.forEach((rooms, i) => { out[`f${i + 1}`] = rooms.map((r) => `${r.code}:${round(r.x)},${round(r.y)},${round(r.w)},${round(r.d)}${r.custom ? ':' + r.custom : ''}`).join(';'); });
  (plan.openings ?? []).forEach((list, i) => { if (list?.length) out[`o${i + 1}`] = list.map((o) => `${o.kind}:${round(o.x)},${round(o.y)}${o.width ? ',' + round(o.width) : ''}`).join(';'); });
  if (plan.wallT && (plan.wallT.outer !== WALL_T.outer || plan.wallT.inner !== WALL_T.inner)) out.wall_t = `${plan.wallT.outer},${plan.wallT.inner}`;
  if (plan.roof !== 'flat') out.roof = plan.roof;
  if (plan.wall !== 'white') out.wall = plan.wall;
  if (plan.height !== LIMITS.height.default) out.height = String(plan.height);
  for (const [key, spec] of Object.entries(OPTIONS)) if (plan[key] && plan[key] !== spec.default) out[key] = plan[key];
  for (const [key, spec] of Object.entries(NUMBERS)) if (plan[key] !== undefined && plan[key] !== spec.default) out[key] = String(plan[key]);
  if (plan.title) out.title = plan.title;
  return out;
}

// ---------- walls, doors and windows ----------
const connects = (a, b) => {
  if (!a || !b) return false;
  const A = ROOMS[a.code], B = ROOMS[b.code];
  if (A.hub || B.hub) return !(a.code === 'garage' && b.code === 'bath');
  const pair = [a.code, b.code].sort().join('+');
  return ['bath+bedroom', 'balcony+bedroom', 'bedroom+terrace', 'bath+office', 'laundry+terrace', 'laundry+yard', 'balcony+office', 'balcony+worship', 'terrace+worship'].includes(pair);
};

/**
 * Walls of one floor as segments with the rooms on each side and their openings.
 * A segment: { x1, y1, x2, y2, horizontal, outer, a, b, openings: [{ at, width, kind, sill, top }] }
 * a is the room on the low side (smaller y or x), b on the high side; kind: door, front, garage, glass, window, railing.
 */
export function floorWalls(plan, index) {
  const [lotW, lotD] = plan.lot;
  const rooms = plan.floors[index];
  const enclosed = (r) => r && !ROOMS[r.code].open;
  const at = (x, y) => rooms.find((r) => x > r.x + EPS && x < r.x + r.w - EPS && y > r.y + EPS && y < r.y + r.d - EPS) ?? null;
  const lines = { h: new Map(), v: new Map() };
  const add = (map, key, from, to) => { const k = round(key); (map.get(k) ?? map.set(k, []).get(k)).push(from, to); };
  for (const r of rooms) {
    add(lines.h, r.y, r.x, r.x + r.w); add(lines.h, r.y + r.d, r.x, r.x + r.w);
    add(lines.v, r.x, r.y, r.y + r.d); add(lines.v, r.x + r.w, r.y, r.y + r.d);
  }
  const segments = [];
  for (const [horizontal, map] of [[true, lines.h], [false, lines.v]]) {
    for (const [k, points] of map) {
      const cuts = [...new Set(points.map(round))].sort((p, q) => p - q);
      let current = null;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const t0 = cuts[i], t1 = cuts[i + 1], mid = (t0 + t1) / 2;
        const lo = horizontal ? at(mid, k - 0.05) : at(k - 0.05, mid);
        const hi = horizontal ? at(mid, k + 0.05) : at(k + 0.05, mid);
        const wall = enclosed(lo) || enclosed(hi);
        const railing = !wall && (lo || hi) && (!lo || !hi);
        const kind = wall ? 'wall' : railing ? 'railing' : null;
        if (kind && current && current.kind === kind && current.a === lo && current.b === hi && Math.abs(current.t1 - t0) < EPS) { current.t1 = t1; continue; }
        if (current) segments.push(current);
        current = kind ? { kind, horizontal, k, t0, t1, a: lo, b: hi } : null;
      }
      if (current) segments.push(current);
    }
  }
  const walls = segments.map((s) => {
    const onLot = s.horizontal ? s.k < EPS || s.k > lotD - EPS : s.k < EPS || s.k > lotW - EPS;
    const outer = onLot || !s.a || !s.b || !enclosed(s.a) || !enclosed(s.b);
    return {
      horizontal: s.horizontal, outer, railing: s.kind === 'railing', a: s.a?.id ?? null, b: s.b?.id ?? null, ra: s.a, rb: s.b,
      x1: s.horizontal ? round(s.t0) : s.k, y1: s.horizontal ? s.k : round(s.t0), x2: s.horizontal ? round(s.t1) : s.k, y2: s.horizontal ? s.k : round(s.t1),
      length: round(s.t1 - s.t0), openings: [],
    };
  });

  const floorNo = index + 1;
  const frontY = Math.min(...rooms.filter((r) => !ROOMS[r.code].open).map((r) => r.y), Infinity);
  const party = lotW <= 8; // narrow tube house: the side walls touch the neighbours, so no windows there
  const door = (w, width, kind = 'door') => { if (w.length >= width + 0.3) w.openings.push({ at: round(w.length / 2), width, kind, sill: kind === 'window' ? 0.9 : 0, top: kind === 'garage' ? 2.6 : 2.2 }); };
  const explicit = plan.openings?.[index];
  if (explicit?.length) {
    // Snap each drawn opening to the nearest wall within 0.6 m; widths default by kind.
    const [, wsill, wtop] = WINDOW_SIZES[plan.windows ?? 'normal'];
    const widthOf = { door: 0.9, window: 1.4, front: 1.2, garage: 3, glass: 1.6 };
    walls.missed = [];
    for (const o of explicit) {
      let best = null;
      for (const w of walls) {
        if (w.railing) continue;
        const dist = w.horizontal ? Math.abs(o.y - w.y1) : Math.abs(o.x - w.x1);
        const t = w.horizontal ? o.x - w.x1 : o.y - w.y1;
        if (t < -0.05 || t > w.length + 0.05 || dist > 0.6) continue;
        if (!best || dist < best.dist) best = { w, t, dist };
      }
      if (!best) { walls.missed.push({ x: o.x, y: o.y }); continue; }
      const width = round(Math.min(o.width ?? widthOf[o.kind], best.w.length - 0.1));
      const at = round(Math.min(Math.max(best.t, width / 2 + 0.05), best.w.length - width / 2 - 0.05));
      best.w.openings.push({ at, width, kind: o.kind, sill: o.kind === 'window' ? wsill : 0, top: o.kind === 'window' ? wtop : o.kind === 'garage' ? 2.6 : o.kind === 'glass' ? 2.4 : 2.2 });
    }
    for (const w of walls) { delete w.ra; delete w.rb; }
    return walls;
  }
  // Inside doors between rooms that connect, the longest shared wall first.
  const linked = new Set();
  for (const w of [...walls].sort((p, q) => q.length - p.length)) {
    if (w.railing || w.outer || !connects(w.ra, w.rb)) continue;
    const key = [w.a, w.b].sort().join('|');
    if (linked.has(key)) continue;
    linked.add(key);
    door(w, 0.9);
  }
  // Outside: the front door (or garage door) on the street, glass doors to balconies, windows elsewhere.
  for (const w of walls) {
    if (w.railing || !w.outer) continue;
    const inside = enclosed(w.ra) ? w.ra : enclosed(w.rb) ? w.rb : null;
    const outside = inside === w.ra ? w.rb : w.ra;
    if (!inside) continue;
    // The street face: the frontmost wall of the ground floor, on the street or on a front yard.
    const street = floorNo === 1 && w.horizontal && Math.abs(w.y1 - frontY) < EPS && (!outside || outside.code === 'yard') && outside !== inside;
    const side = !w.horizontal && (w.x1 < EPS || w.x1 > lotW - EPS);
    if (!street && outside && ROOMS[outside.code].open) { if (inside.code !== 'bath' && inside.code !== 'storage') door(w, Math.min(1.6, w.length - 0.4), 'glass'); continue; }
    if (street && floorNo === 1) { if (inside.code === 'garage') door(w, Math.min(3, w.length - 0.4), 'garage'); else door(w, 1.2, 'front'); continue; }
    if (side && party) continue;
    const [cap, sill, top] = WINDOW_SIZES[plan.windows ?? 'normal'];
    if (ROOMS[inside.code].window && w.length >= 1.4) w.openings.push({ at: round(w.length / 2), width: round(Math.min(cap, w.length - 0.6)), kind: 'window', sill, top });
    else if (inside.code === 'bath' && w.length >= 1) door(w, 0.6, 'window');
  }
  // Every room must be reachable: a room with no door gets one to any neighbour.
  const reach = new Set();
  const doorsOf = (id) => walls.filter((w) => w.openings.some((o) => ['door', 'glass', 'front', 'garage'].includes(o.kind)) && (w.a === id || w.b === id));
  const start = rooms.find((r) => (floorNo === 1 && r.y < EPS) || r.code === 'stairs') ?? rooms[0];
  const visit = (r) => { if (!r || reach.has(r.id)) return; reach.add(r.id); for (const w of doorsOf(r.id)) visit(w.a === r.id ? w.rb : w.ra); };
  visit(start);
  for (const r of rooms) {
    if (reach.has(r.id) || ROOMS[r.code].open) continue;
    const w = walls.filter((s) => !s.outer && !s.railing && (s.a === r.id || s.b === r.id) && !s.openings.length).sort((p, q) => q.length - p.length)[0];
    if (w) { door(w, 0.9); visit(r); }
  }
  for (const w of walls) { delete w.ra; delete w.rb; }
  return walls;
}

/** Numbers for people and agents: area per floor and in total, building footprint. */
export function summary(plan) {
  const floors = plan.floors.map((rooms, i) => ({
    floor: i + 1,
    area: round(rooms.filter((r) => !ROOMS[r.code].open).reduce((s, r) => s + r.area, 0)),
    rooms: rooms.map((r) => ({ id: r.id, code: r.code, name: r.label, x: r.x, y: r.y, w: r.w, d: r.d, area: r.area })),
  }));
  const ground = plan.floors[0] ?? [];
  const footprint = round(ground.filter((r) => !ROOMS[r.code].open).reduce((s, r) => s + r.area, 0));
  return { lot: plan.lot, lot_area: round(plan.lot[0] * plan.lot[1]), floors, total_area: round(floors.reduce((s, f) => s + f.area, 0)), footprint, coverage: round((footprint / (plan.lot[0] * plan.lot[1])) * 100) };
}

export const fmt = (v) => String(round(v)).replace('.', ',');

/** Plan text for people and agents: one key=value per line (lot=5x20, f1=..., f2=...). */
export function planText(fields) {
  return Object.entries(fields).map(([k, v]) => `${k}=${v}`).join('\n');
}

/**
 * Read pasted text into link fields. Accepts key=value lines, a whole link, or a query string; spaces and line breaks
 * inside a floor are tolerated. Unknown keys are kept so the resolver can name them in an issue.
 */
export function readPlanText(text) {
  let body = String(text ?? '').trim();
  const q = body.indexOf('?');
  if (/^https?:\/\//i.test(body) && q >= 0) body = body.slice(q + 1);
  const hash = body.indexOf('#');
  if (hash >= 0) body = body.slice(0, hash);
  const parts = body.includes('\n') ? body.split(/\r?\n/) : body.split('&');
  const fields = {};
  let last = null;
  for (const raw of parts) {
    const line = raw.trim();
    if (!line) continue;
    // "key=value" starts a field; "living:5x5" alone is a room, so ':' only counts for the known keys.
    const m = line.match(/^([a-z][a-z0-9_]*)\s*(=|:)\s*(.*)$/i);
    const key = m?.[1].toLowerCase();
    const known = key && (/^f\d+$/.test(key) || ['lot', 'roof', 'wall', 'height', 'title'].includes(key));
    if (m && (m[2] === '=' || known)) {
      last = key;
      let value;
      try { value = decodeURIComponent(m[3].replace(/\+/g, ' ')); } catch { value = m[3]; }
      fields[last] = value.trim();
    } else if (last) {
      fields[last] += (fields[last].endsWith(';') ? '' : ';') + line; // a floor continued on the next line
    }
  }
  return fields;
}

/**
 * Flights of the stairs in a stair room going up one floor (plan metres). Straight: one flight along the right side.
 * U: two flights side by side with a half landing at the back, when the room is at least 2.2 x 2.6 m.
 * Returns { flights: [{ x, y, w, d, up: 1 | -1, from, to }], landing, opening } where up is the direction along y,
 * from/to the share of the floor height, and opening the hole the flights need in the floor above.
 */
export function stairFlights(r, height, type = 'straight') {
  const steps = Math.max(6, Math.round(height / 0.17));
  if (type === 'u' && r.w >= 2.2 && r.d >= 2.6) {
    const fw = Math.min(1.2, r.w / 2), right = r.x + r.w;
    const run = Math.min(r.d - fw, (steps / 2) * 0.27);
    return {
      steps,
      flights: [
        { x: right - fw, y: r.y, w: fw, d: run, up: 1, from: 0, to: 0.5 },
        { x: right - 2 * fw, y: r.y, w: fw, d: run, up: -1, from: 0.5, to: 1 },
      ],
      landing: { x: right - 2 * fw, y: r.y + run, w: 2 * fw, d: fw, at: 0.5 },
      opening: { x: right - 2 * fw, y: r.y, w: 2 * fw, d: run },
    };
  }
  const fw = Math.min(1.2, r.w), run = Math.min(r.d, steps * 0.27);
  return { steps, flights: [{ x: r.x + r.w - fw, y: r.y, w: fw, d: run, up: 1, from: 0, to: 1 }], landing: null, opening: { x: r.x + r.w - fw, y: r.y, w: fw, d: run } };
}
