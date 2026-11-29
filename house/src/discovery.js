// INV-9: the manifest, the agent guide (home page and llms.txt) and the read page come from this one config.
import { BRAND, LIMITS, NUMBERS, OPENING_KINDS, OPTIONS, ROOFS, ROOMS, ROOM_CODES, STREETS, WALLS } from './core.js';

export const ACTION = 'plan.render';

// Sample houses for the home page, /examples.txt and the manifest examples.
export const SAMPLES = [
  { title: 'Nhà ống 3 tầng', note: 'Lô 5x20, xếp phòng tự động', fields: { lot: '5x20', f1: 'garage:5x4;living:5x5;stairs;kitchen:5x4;bath:2x2', f2: 'bedroom;bath;stairs;bedroom;balcony', f3: 'worship;stairs;terrace', wall: 'cream' } },
  { title: 'Nhà phố theo bản vẽ', note: 'Lô 6x15, mỗi phòng có tọa độ như trên bản vẽ', fields: { lot: '6x15', f1: 'garage:0,0,6,4;living:0,4,6,5;stairs:0,9,2,4;kitchen:2,9,4,4;bath:0,13,2,2;laundry:2,13,4,2', f2: 'balcony:0,0,6,1.2;bedroom:0,1.2,6,4.3;hall:0,5.5,4,3.5;bath:4,5.5,2,3.5;stairs:0,9,2,4;bedroom:2,9,4,6;storage:0,13,2,2', wall: 'white' } },
  { title: 'Nhà vườn mái dốc', note: 'Lô 10x14, một tầng, mái hai mái', fields: { lot: '10x14', f1: 'living:6x5;kitchen:4x5;bedroom:5x4;bedroom:5x4;bath:2x3;yard:10x2', roof: 'gable', wall: 'terracotta' } },
  { title: 'Biệt thự sân vườn', note: 'Lô 14x26: hồ bơi, thang máy, thang chữ U, ốp đá, rào cổng, mái ngói nâu', fields: { lot: '14x26', f1: 'yard:14x4;garage:6x6;living:8x6;stairs;elevator;kitchen:7x5;dining:7x5;bath:3x3;laundry:4x3;worship:7x3;pool:14x5', f2: 'balcony:14x1.5;bedroom:7x5;bedroom:7x5;stairs;elevator;bedroom:6x5;bath:3x5;office:5x5;terrace:14x4', roof: 'hip', roof_color: 'brown', facade: 'stone', flooring: 'wood', windows: 'large', stair_type: 'u', fence: 'full', canopy: 'yes', wall: 'cream' } },
  { title: 'Biệt thự hai tầng', note: 'Lô 12x16, mái bốn mái', fields: { lot: '12x16', f1: 'garage:5x6;living:7x6;stairs;kitchen:6x4;dining:6x4;yard', f2: 'bedroom:6x5;bedroom:6x5;stairs;bedroom:5x4;bath:3x4;office:4x4;balcony', roof: 'hip', wall: 'grey' } },
];

const ORDER = ['lot', 'street', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'roof', ...Object.keys(NUMBERS), ...Object.keys(OPTIONS), 'wall', 'wall_t', 'height', 'title'];
/** A plan link; ';', ':' and ',' stay readable so agents can copy the format. */
export function planUrl(fields) {
  const params = ORDER.filter((k) => fields[k] !== undefined && fields[k] !== '').map((k) => [k, String(fields[k])]);
  return '/plan?' + new URLSearchParams(params).toString().replaceAll('%3B', ';').replaceAll('%3A', ':').replaceAll('%2C', ',');
}

export function discovery(origin, updated, samples = SAMPLES) {
  const floorParam = (n) => ({ type: 'string', description: `Tầng ${n}: các phòng nối bằng dấu ;. Mỗi phòng: mã, mã:rộngxsâu, hoặc mã:x,y,rộng,sâu (mét, gốc ở góc trước bên trái lô, y tăng dần vào trong).` });
  const params = {
    lot: { type: 'string', required: true, pattern: '^[0-9.]+x[0-9.]+$', description: `Lô đất rộng x sâu (mét), ${LIMITS.lot.min} đến ${LIMITS.lot.max} m mỗi cạnh. Có street thì là rộng x cao của bản vẽ.` },
    street: { type: 'enum', enum: Object.keys(STREETS), default: 'front', meaning: STREETS, description: 'Chép bản vẽ: đường nằm phía nào; tọa độ đo từ góc trên bên trái của bản vẽ như nó đang nằm, trang tự xoay.' },
    ...Object.fromEntries(Array.from({ length: LIMITS.floors }, (_, i) => [`o${i + 1}`, { type: 'string', description: `Cửa tầng ${i + 1} đúng như bản vẽ: kind:x,y[,rộng] nối bằng dấu ;, kind là ${Object.keys(OPENING_KINDS).join(', ')}. Có o thì trang không tự thêm cửa ở tầng đó.` }])),
    wall_t: { type: 'string', pattern: '^[0-9.]+,[0-9.]+$', description: 'Độ dày tường ngoài,trong (mét hoặc mm), ví dụ 0.22,0.11.' },
    ...Object.fromEntries(Array.from({ length: LIMITS.floors }, (_, i) => [`f${i + 1}`, floorParam(i + 1)])),
    roof: { type: 'enum', enum: Object.keys(ROOFS), default: 'flat', meaning: Object.fromEntries(Object.entries(ROOFS).map(([k, v]) => [k, v.name])) },
    wall: { type: 'enum', enum: Object.keys(WALLS), default: 'white', meaning: Object.fromEntries(Object.entries(WALLS).map(([k, v]) => [k, v.name])) },
    ...Object.fromEntries(Object.entries(NUMBERS).map(([k, v]) => [k, { type: 'number', minimum: v.min, maximum: v.max, default: v.default, description: k === 'pitch' ? 'Độ dốc mái (độ).' : 'Độ vươn mái ra ngoài tường (mét).' }])),
    ...Object.fromEntries(Object.entries(OPTIONS).map(([k, v]) => [k, { type: 'enum', enum: Object.keys(v.codes), default: v.default, meaning: v.codes }])),
    height: { type: 'number', minimum: LIMITS.height.min, maximum: LIMITS.height.max, default: LIMITS.height.default, description: 'Chiều cao mỗi tầng (mét).' },
    title: { type: 'text', description: `Tên ngôi nhà, tối đa ${LIMITS.title} ký tự.` },
  };
  const action = {
    id: ACTION, kind: 'render', risk: 'R0', profile: 'render',
    summary: 'Dựng ngôi nhà từ một bản thiết kế trong link: mặt bằng từng tầng, mặt đứng và nhà 3D. Mở là xem, không cần xác nhận.',
    url_template: origin + `/plan{?${ORDER.join(',')}}`, params, resolve: { json: true },
    examples: samples.map((s) => ({ utterance: `${s.title}: ${s.note}.`, url: origin + planUrl({ ...s.fields, title: s.title }) })),
  };
  const manifest = {
    lap: '1.0', updated,
    provider: { name: BRAND, url: origin, locale: 'vi', description: 'Bản thiết kế nhà trong một đường link thành bản vẽ 2D và nhà 3D. Bản vẽ minh họa, không dùng để thi công.' },
    docs: { llms_txt: origin + '/llms.txt' },
    rules: ['Drawings are illustrations, not construction documents; say so if the user plans to build from them.'],
    data: { examples: { url: origin + '/examples.txt', describes: 'Sample houses with ready links' } },
    profiles: ['render'],
    actions: [action],
  };
  const codes = ROOM_CODES.map((c) => `${c} (${ROOMS[c].name})`).join(', ');
  // Agents read the start most carefully: link formats first, details after (PROTOCOL 7.2).
  const guide = [
    `Updated ${updated} | ${BRAND}: a house plan in a link, shown as floor plans, a front elevation and a 3D house`,
    'Write the link; the user opens it and sees the house at once. Nothing to confirm.',
    `From a description: ${origin}/plan?lot=5x20&f1=garage;living;stairs;kitchen;bath&f2=bedroom;bath;stairs;bedroom;balcony&roof=flat`,
    `From a drawing: give every room its place in metres, origin at the front-left corner of the lot (street side), y going back: ${origin}/plan?lot=6x15&f1=living:0,0,6,5;kitchen:0,5,4,4;bath:4,5,2,2`,
    `Copying a drawing as it lies: add street=top|bottom|left|right (where the street is on the drawing) and give lot as drawing width x height and every room's x,y,w,d from the drawing's top-left corner (x to the right, y down). The page turns it; do not mirror anything yourself.`,
    `  Keep the drawing's names: code:x,y,w,d:LABEL (hall:3,12,2,2.6:S.CHUNG; family is a common living room, P.SHC). Doors and windows as drawn: o1=front:x,y,w;garage:x,y,w;door:x,y;window:x,y,w;glass:x,y,w (points on the walls, same frame as the rooms). Wall thickness: wall_t=0.22,0.11.`,
    `  lot=WIDTHxDEPTH (metres). f1..f${LIMITS.floors} = floors, rooms joined by ; as code, code:WxD or code:x,y,w,d. roof: ${Object.keys(ROOFS).join(' | ')}. wall: ${Object.keys(WALLS).join(' | ')}. height: floor height (default ${LIMITS.height.default}). title: a name.`,
    `Room codes: ${codes}.`,
    `Optional looks (defaults first): pitch ${NUMBERS.pitch.min}-${NUMBERS.pitch.max} degrees (${NUMBERS.pitch.default}), overhang ${NUMBERS.overhang.min}-${NUMBERS.overhang.max} m (${NUMBERS.overhang.default}), ${Object.entries(OPTIONS).map(([k, v]) => `${k}: ${Object.keys(v.codes).join(' | ')}`).join('; ')}.`,
    'Every floor below the top needs stairs at the same place. The page checks overlaps, rooms outside the lot and stairs that do not line up, fixes what it can and says so; the plan tab gives the corrected plan to copy.',
    `Long plans (over about 1,500 characters): give the plan as lines (lot=..., f1=..., f2=...) and the link ${origin}/paste where the user pastes them; the plan stays in their browser.`,
    'The drawings are illustrations, not construction documents.',
    `If a link will not open, read ${origin}/ again, then open it once more. Retry once only; if it still fails, give the user the link.`,
    ...action.examples.slice(0, 2).map((e) => `Example: ${e.url}`),
    `Sample houses: ${origin}/examples.txt`,
    `Manifest: ${origin}/.well-known/lap.json`,
  ].join('\n');
  const examples = [`${BRAND} sample houses | updated ${updated}`, ...samples.map((s) => `${s.title} | ${s.note} | ${origin + planUrl({ ...s.fields, title: s.title })}`)].join('\n');
  return { manifest, guide, examples };
}
