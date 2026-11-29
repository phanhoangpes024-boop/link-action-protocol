// INV-9: the manifest, the agent guide (home page and llms.txt) and the read page come from this one config.
import { BRAND, EXTRAS, EXTRA_CODES, LIMITS, THEMES, THEME_CODES, compactMoves, repairGrid, solve } from './core.js';
import { PLAY, playUrl } from './level.js';

// Sample levels for the home page gallery, /levels.txt and the manifest examples.
export const SAMPLES = [
  { seed: 'lau-dai-dau-tien', size: 6, theme: 'castle', title: 'Lâu đài đầu tiên' },
  { seed: 'rung-xanh', size: 9, theme: 'forest', keys: 1, title: 'Khu rừng có cửa khóa' },
  { seed: 'neon-dem', size: 12, theme: 'neon', keys: 2, title: 'Thành phố neon' },
  { seed: 'cung-bang', size: 14, theme: 'ice', keys: 2, rooms: 4, extras: 'plates,teleport,secret', title: 'Cung điện băng' },
  { seed: 'hanh-trinh', level: 1, theme: 'castle', title: 'Hành trình 50 màn' },
  { grid: 'xxxxxxxxx-xs..x...x-x.x.x.x.x-x.x...x.x-x.xxxxx.x-x.....xex-xxxxxxxxx', theme: 'castle', title: 'Màn tự vẽ mẫu' },
];

export function discovery(origin, updated, samples = SAMPLES) {
  const themeParam = { type: 'enum', enum: THEME_CODES, default: 'castle', description: 'Chủ đề hình ảnh.', meaning: Object.fromEntries(THEME_CODES.map((c) => [c, THEMES[c].name])) };
  const params = {
    seed: { type: 'string', description: `Từ bất kỳ, tối đa ${LIMITS.seed} ký tự. Cùng các tham số là cùng một mê cung. seed=random: trang chọn seed mới rồi chuyển sang link cố định của màn đó.` },
    level: { type: 'integer', minimum: LIMITS.level.min, maximum: LIMITS.level.max, description: 'Chuỗi màn khó dần; level tự chọn size, rooms, keys và extras.' },
    size: { type: 'integer', minimum: LIMITS.size.min, maximum: LIMITS.size.max, default: LIMITS.size.default, description: 'Số phòng mỗi cạnh; lưới là 2*size+1 ô.' },
    theme: themeParam,
    keys: { type: 'integer', minimum: LIMITS.keys.min, maximum: LIMITS.keys.max, default: 0, description: 'Số cặp chìa khóa và cửa khóa.' },
    rooms: { type: 'integer', minimum: LIMITS.rooms.min, maximum: LIMITS.rooms.max, default: 0, description: 'Số phòng rộng có điểm mốc ở giữa.' },
    extras: { type: 'list', enum: EXTRA_CODES, description: 'Cơ chế thêm, nối bằng dấu phẩy.', meaning: Object.fromEntries(EXTRA_CODES.map((c) => [c, EXTRAS[c].name])) },
    title: { type: 'text', description: `Tên màn, tối đa ${LIMITS.title} ký tự.` },
    grid: { type: 'string', pattern: '^[xse.-]+$', description: `Mê cung tự vẽ, ${LIMITS.grid.min} đến ${LIMITS.grid.max} ô mỗi cạnh: x tường, . lối đi, s xuất phát, e lối ra, các hàng nối bằng dấu -. Dùng thay cho seed.` },
  };
  const moves = { type: 'string', required: true, pattern: '^([UDLR][0-9]*)+$', description: 'Lời giải: U lên, D xuống, L trái, R phải; số phía sau là số bước (R3 = RRR).' };
  const sample = (pred) => samples.find(pred) ?? samples[0];
  const first = samples[0], keyed = sample((s) => s.keys && !s.extras), rich = sample((s) => s.extras), chain = sample((s) => s.level), drawn = sample((s) => s.grid);
  const template = '/play{?seed,level,size,theme,keys,rooms,extras,title,grid}';
  const play = {
    id: PLAY.id, kind: 'render', risk: 'R0', profile: 'render',
    summary: 'Tạo một mê cung 3D góc nhìn thứ nhất từ link; người dùng mở là chơi, gửi link cho người khác là gửi màn chơi.',
    url_template: origin + template, params, resolve: { json: true },
    examples: [
      { utterance: 'Tạo cho mình một mê cung lâu đài nhỏ.', url: origin + playUrl(first) },
      { utterance: 'Mê cung neon khó, có hai cửa khóa.', url: origin + playUrl(keyed) },
      { utterance: 'Mê cung có phòng rộng, tấm nén, cổng dịch chuyển và tường bí mật.', url: origin + playUrl(rich) },
      { utterance: 'Cho mình chơi chuỗi màn từ dễ tới khó.', url: origin + playUrl(chain) },
      { utterance: 'Chơi mê cung mình tự vẽ.', url: origin + playUrl(drawn) },
    ],
  };
  const check = {
    id: PLAY.check, kind: 'render', risk: 'R0', profile: 'render',
    summary: 'Kiểm tra một lời giải: trang chạy lại từng bước, báo đúng sai, chấm huy chương và cho xem lại trong 3D.',
    url_template: origin + template.replace('grid}', 'grid,moves}'), params: { ...params, moves }, resolve: { json: true },
    examples: [{ utterance: 'Đây là lời giải của mình cho màn này.', url: origin + playUrl({ ...drawn, moves: compactMoves(solve(repairGrid(drawn.grid).grid).moves) }) }],
  };
  const manifest = {
    lap: '1.0', updated,
    provider: { name: BRAND, url: origin, locale: 'vi', description: 'Mê cung 3D sinh ra từ một đường link. Không lưu gì: link chính là màn chơi.' },
    docs: { llms_txt: origin + '/llms.txt' },
    data: { levels: { url: origin + '/levels.txt', describes: 'Sample levels with ready links' } },
    profiles: ['render'],
    actions: [play, check],
  };
  // Agents read the start most carefully: link formats first, details after (PROTOCOL 7.2).
  const guide = [
    `Updated ${updated} | ${BRAND}: 3D maze game made from a link`,
    'Write the link; the user opens it and plays at once. Nothing to confirm. Sending the link to a friend sends the level.',
    `New maze: ${origin}/play?seed=random&size=8&theme=castle&keys=1&rooms=2&title=TEXT`,
    `Level chain (easy to hard): ${origin}/play?seed=random&level=1 (level ${LIMITS.level.min}-${LIMITS.level.max} picks size, rooms, keys and extras itself).`,
    'seed=random gives a different maze every time: the page picks a seed and moves to that fixed address, which is the link to share. If you write your own seed, add a random number (seed=castle-4821) so the same request does not give the same maze twice.',
    `  seed: random or any word (same parameters = same maze). size: ${LIMITS.size.min}-${LIMITS.size.max} rooms per side. theme: ${THEME_CODES.join(' | ')}. keys: ${LIMITS.keys.min}-${LIMITS.keys.max} locked doors. rooms: ${LIMITS.rooms.min}-${LIMITS.rooms.max} open halls. extras: any of ${EXTRA_CODES.join(',')} (${EXTRA_CODES.map((c) => `${c} = ${EXTRAS[c].en}`).join('; ')}). title: up to ${LIMITS.title} characters. Only seed is required.`,
    `Draw your own (${LIMITS.grid.min}-${LIMITS.grid.max} cells per side): ${origin}/play?grid=xxxxx-xs.ex-xxxxx (x wall, . floor, s start, e exit, rows joined by -). The page repairs a broken drawing.`,
    'Every maze has up to 3 stars on dead ends and a medal for the steps taken (gold within 110% of the shortest way, silver within 150%).',
    'Solve a maze: open the maze link the user gave you; the page shows the text map (rows top to bottom, s start, e exit, a/b/c keys, A/B/C doors, p plate, G gate, t/T teleport pads). Then give the same link plus &moves=R3D2L (U up, D down, L left, R right, a number repeats the step). The page replays it, says whether it reaches the exit and gives the medal.',
    `If a link will not open, read ${origin}/ again, then open it once more. Retry once only; if it still fails, give the user the link.`,
    ...[play, check].flatMap((a) => a.examples.map((e) => `Example ${a.id}: ${e.url}`)),
    `Sample levels: ${origin}/levels.txt`,
    `Manifest: ${origin}/.well-known/lap.json`,
  ].join('\n');
  const levels = [`${BRAND} sample levels | updated ${updated}`, ...samples.map((s) => `${s.title} | ${THEMES[s.theme].name} | ${origin + playUrl(s)}`)].join('\n');
  return { manifest, guide, levels };
}
