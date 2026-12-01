// LAP Motion vocabulary. One source (INV-9): the ops parser, the runtime, the agent guide, the manifest and the
// pages all read these tables. Shared with the browser as it is, so keep it free of Node APIs.

export const BRAND = 'LAP Motion';
export const VERSION = '0.4.0';

export const LIMITS = {
  link: 8000, ops: 160, nodes: 600, anims: 100, tracks: 600, keys: 400, machines: 8, layers: 12, drawLayers: 40, states: 120,
  inputs: 60, transitions: 300, listeners: 80, binds: 120, constraints: 80, events: 200, pts: 400,
  board: { min: 16, max: 4096 }, dur: 120, text: 400, name: 40, docBytes: 1_000_000, history: 60,
  // An agent posting with a key (or through an MCP) is not limited by URL length.
  post: { chars: 120_000, ops: 3000 },
};

export const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

// Node types. Every node has a pivot (x, y) inside its parent; rotation and scale turn around it.
export const TYPES = {
  group: { vi: 'nhóm', en: 'container without a drawing; move, turn or scale many parts at once' },
  bone: { vi: 'xương', en: 'a joint pointing along its +x axis (rot=90 points down) for length px; rotate it to move what is inside, or skin a shape to it' },
  rect: { vi: 'hình chữ nhật', en: 'rectangle centred on the pivot, radius rounds the corners' },
  ellipse: { vi: 'hình elip', en: 'ellipse centred on the pivot' },
  polygon: { vi: 'đa giác', en: 'regular polygon in a width x height box' },
  star: { vi: 'ngôi sao', en: 'star with sides points, inner = inner radius ratio' },
  path: { vi: 'đường vẽ', en: 'points x/y|x/y|... around the pivot; smooth 0..1 rounds it; closed=0 for an open line' },
  text: { vi: 'chữ', en: 'text centred on the pivot; \\n in the text starts a new line, wrap=WIDTH breaks long lines' },
};
export const TYPE_NAMES = Object.keys(TYPES);

// Property table. kind: num | int | bool | enum | text | paint | pts. Every num, paint and pts value animates.
export const PROPS = {
  x: { kind: 'num', def: 0, about: 'pivot position in the parent (artboard: from the top-left corner), px' },
  y: { kind: 'num', def: 0, about: 'pivot position, y grows downwards' },
  rotation: { kind: 'num', def: 0, about: 'degrees, clockwise' },
  scale_x: { kind: 'num', def: 1 },
  scale_y: { kind: 'num', def: 1 },
  opacity: { kind: 'num', def: 1, min: 0, max: 1 },
  visible: { kind: 'bool', def: true },
  behind: { kind: 'bool', def: false, about: 'draw behind the parent, inside the same draw layer (ears behind a head)' },
  coat: { kind: 'enum', def: 'none', values: ['none', 'base', 'skin', 'clothes'], about: 'base = the bare body, skin = its colours and face, clothes = worn over it; in a draw layer base < skin < clothes. Children take their parent\'s' },
  outfit: { kind: 'ref', def: '', about: 'the outfit this part belongs to (children too); wear:NAME shows that outfit and hides the others' },
  layer: { kind: 'ref', def: '', about: 'the draw layer this part and its children are on (layer:NAME makes one; a new name is added on top); parts without one take their parent layer' },
  offset_x: { kind: 'num', def: 0, about: 'moves the drawing away from the pivot (a limb hangs from its joint: offset_y = half its length)' },
  offset_y: { kind: 'num', def: 0 },
  width: { kind: 'num', def: 100, min: 0, max: 20000 },
  height: { kind: 'num', def: 100, min: 0, max: 20000 },
  radius: { kind: 'num', def: 0, min: 0, max: 10000 },
  sides: { kind: 'int', def: 5, min: 3, max: 64 },
  inner: { kind: 'num', def: 0.5, min: 0.05, max: 1 },
  pts: { kind: 'pts', def: [] },
  smooth: { kind: 'num', def: 0, min: 0, max: 1 },
  closed: { kind: 'bool', def: true },
  length: { kind: 'num', def: 50, min: 0, max: 10000 },
  text: { kind: 'text', def: '' },
  font_size: { kind: 'num', def: 32, min: 1, max: 600 },
  font_weight: { kind: 'int', def: 600, min: 100, max: 900 },
  align: { kind: 'enum', def: 'center', values: ['left', 'center', 'right'] },
  fill: { kind: 'paint', def: 'none' },
  stroke: { kind: 'paint', def: 'none' },
  stroke_width: { kind: 'num', def: 4, min: 0, max: 500 },
  cap: { kind: 'enum', def: 'round', values: ['round', 'butt', 'square'] },
  join: { kind: 'enum', def: 'round', values: ['round', 'miter', 'bevel'] },
  trim_start: { kind: 'num', def: 0, min: 0, max: 1, about: 'draw only part of the outline: 0..1 (animate trim_end 0 to 1 to draw a line on)' },
  trim_end: { kind: 'num', def: 1, min: 0, max: 1 },
  dash_on: { kind: 'num', def: 0, min: 0, max: 2000, about: 'dashed outline: dash=ON/OFF px; animate dash_offset to march it' },
  dash_off: { kind: 'num', def: 0, min: 0, max: 2000 },
  dash_offset: { kind: 'num', def: 0 },
  shadow_x: { kind: 'num', def: 0, about: 'drop shadow: shadow=X/Y/BLUR/COLOR (colour with alpha, like 1f243040)' },
  shadow_y: { kind: 'num', def: 0 },
  shadow_blur: { kind: 'num', def: 0, min: 0, max: 200 },
  shadow_color: { kind: 'paint', def: 'none' },
  blur: { kind: 'num', def: 0, min: 0, max: 200, about: 'blurs the part, in px' },
  clip: { kind: 'ref', def: '', about: 'NAME of a shape: this part and its children only show inside that shape (give the shape visible=0 if it is only a mask)' },
  skin: { kind: 'refs', def: [], about: 'BONE/BONE: the outline bends with these bones; the shape must not be inside them' },
  skin_weights: { kind: 'weights', def: [], about: 'Path point weights, zero-based: 0:1/0|1:0.7/0.3 in skin bone order. Positive rows are normalized. Missing points use automatic weights; none clears.' },
  line_height: { kind: 'num', def: 1.25, min: 0.5, max: 4 },
  wrap: { kind: 'num', def: 0, min: 0, max: 20000, about: 'break text into lines no wider than this (px, 0 = never)' },
};

const COMMON = ['x', 'y', 'rotation', 'scale_x', 'scale_y', 'opacity', 'visible', 'behind', 'clip', 'layer', 'coat', 'outfit'];
const FX = ['shadow_x', 'shadow_y', 'shadow_blur', 'shadow_color', 'blur'];
const PAINT = ['fill', 'stroke', 'stroke_width', 'cap', 'join', 'offset_x', 'offset_y', 'trim_start', 'trim_end', 'dash_on', 'dash_off', 'dash_offset', ...FX, 'skin'];
export const TYPE_PROPS = {
  group: COMMON,
  bone: [...COMMON, 'length'],
  rect: [...COMMON, ...PAINT, 'width', 'height', 'radius'],
  ellipse: [...COMMON, ...PAINT, 'width', 'height'],
  polygon: [...COMMON, ...PAINT, 'width', 'height', 'sides'],
  star: [...COMMON, ...PAINT, 'width', 'height', 'sides', 'inner'],
  path: [...COMMON, ...PAINT, 'pts', 'smooth', 'closed', 'skin_weights'],
  text: [...COMMON, 'fill', 'stroke', 'stroke_width', 'offset_x', 'offset_y', ...FX, 'text', 'font_size', 'font_weight', 'align', 'line_height', 'wrap'],
};

// Default looks on add, so a bare shape is visible.
export const ADD_DEFAULTS = {
  rect: { fill: '9aa5b1' }, ellipse: { fill: '9aa5b1' }, polygon: { fill: '9aa5b1' }, star: { fill: 'f7c948' },
  path: { fill: '9aa5b1' }, text: { fill: '1f2430', text: 'Text' },
};

// Shorthands: one param that sets two properties.
export const SHORT = {
  at: ['x', 'y'], size: ['width', 'height'], scale: ['scale_x', 'scale_y'], offset: ['offset_x', 'offset_y'], rot: ['rotation'],
  dash: ['dash_on', 'dash_off'], shadow: ['shadow_x', 'shadow_y', 'shadow_blur', 'shadow_color'],
};

export const COLORS = {
  white: 'ffffff', black: '111111', ink: '1f2430', grey: '9aa5b1', silver: 'd5dbe3', red: 'e5484d', orange: 'f2994a',
  yellow: 'f7c948', gold: 'e0a526', green: '3fb27f', mint: '9be3c4', teal: '2bb3a3', sky: '9fd3f2', blue: '3b82f6',
  navy: '1e3a8a', purple: '8b5cf6', lilac: 'c9b6f2', pink: 'f472b6', blush: 'f7a8b8', brown: '8b5a3c', skin: 'f2c6a0',
  cream: 'fdf6e3', sand: 'ecd9b0',
};

// Easing for the segment that starts at a key. bezier:x1/y1/x2/y2 is CSS cubic-bezier.
export const EASES = {
  linear: 'constant speed', hold: 'jump at the next key', in: 'slow start', out: 'slow end', inout: 'slow start and end (default)',
  back: 'overshoots a little, then settles', elastic: 'springs past the value and wobbles back', bounce: 'bounces at the end',
};
export const DEFAULT_EASE = 'inout';
export const LOOPS = { loop: 'repeat', once: 'play once and hold the last frame', pingpong: 'forwards then backwards' };
export const INPUT_TYPES = { bool: 'true/false', number: 'a number', trigger: 'fires once', text: 'a line of text (bind it to a text part)' };
const INPUT_LABELS = new Map(Object.entries({
  fast: 'Bay nhanh', fire: 'Phun lửa', spout: 'Phun nước', eclipse: 'Tạo nhật thực',
  twilight: 'Đổi ngày đêm', talk: 'Nói', wave: 'Vẫy tay', happy: 'Nhảy vui', walk: 'Đi bộ',
  lookX: 'Nhìn ngang', lookY: 'Nhìn dọc', caption: 'Lời thoại', grab: 'Kẹp',
}));
export const inputLabel = (input) => input.label || INPUT_LABELS.get(input.name) || input.name;
export const CONSTRAINTS = {
  ik: 'two-bone IK on a bone and its parent: the bone tip reaches the target (bend=1 or -1 picks the elbow side)',
  aim: 'turns the part so its +x axis points at the target (angle=DEGREES adds a turn)',
  follow: 'moves the part onto the target (rotation=1 also copies its turn)',
  limit: 'keeps the rotation between min and max degrees',
};
export const EVENTS = { click: 'pointer click', down: 'pointer pressed', up: 'pointer released', enter: 'pointer enters', leave: 'pointer leaves', move: 'pointer moves (use follow=inX/inY)' };

// Ready-made motions: each writes ordinary keys into an animation, so the result stays editable.
export const PRESETS = {
  blink: { about: 'eyes close and open (scale_y)', params: { every: 4 } },
  breathe: { about: 'slow up-down stretch from the pivot', params: { amount: 0.03, dur: 3 } },
  bob: { about: 'floats up and down', params: { amount: 8, dur: 1.6 } },
  sway: { about: 'rocks side to side (rotation)', params: { amount: 6, dur: 2.4 } },
  talk: { about: 'mouth opens and closes (scale_y)', params: { amount: 0.85, dur: 0.36 } },
  wave: { about: 'a limb waves (rotation, give the bone)', params: { amount: 35, dur: 1.4 } },
  spin: { about: 'one full turn', params: { dur: 2 } },
  pulse: { about: 'grows and shrinks', params: { amount: 0.12, dur: 1 } },
  shake: { about: 'quick shake left-right', params: { amount: 8, dur: 0.5 } },
  jump: { about: 'squash, jump, land (y and scale)', params: { amount: 60, dur: 0.9 } },
  pop: { about: 'appears with a bounce (scale 0 to 1)', params: { dur: 0.5 } },
  fade: { about: 'fades in (opacity 0 to 1)', params: { dur: 0.6 } },
  draw: { about: 'draws the outline on (trim_end 0 to 1)', params: { dur: 1.2 } },
};

// The op list, in the order the guide shows it. params: name -> short description.
export const OPS = {
  board: { vi: 'Khung hình', target: 'none', params: { name: 'title', size: 'W/H px', bg: 'colour or none' }, example: 'board:name=Hello,size=500/500,bg=cream' },
  skeleton: { vi: 'Bộ xương', target: 'template', params: { at: 'X/Y of the feet', height: 'px, feet to head top', build: 'human: mascot|kid|adult', facing: 'front|right|left', segments: 'snake: 3..24', name: 'root group (Char)', prefix: 'names of a second character', body: '1 = simple shapes to start from' }, example: 'skeleton:human,at=250/480,height=420,build=mascot' },
  part: { vi: 'Vẽ lên xương', target: 'bone', params: { name: 'part name', shape: 'capsule|ellipse|rect|path', thick: 'px across', over: 'px past each joint', pts: 'path: x/y|..., x along the bone', '+': 'fill, stroke, layer...' }, example: 'part:ElbowL,name=ForearmL,shape=capsule,thick=34,fill=skin,stroke=ink' },
  wear: { vi: 'Mặc đồ', target: 'outfit', params: {}, example: 'wear:School' },
  layer: { vi: 'Lớp vẽ', target: 'name', params: { above: 'another layer', below: 'another layer', to: 'front | back', visible: '0 | 1', opacity: '0..1', rename: 'new name' }, example: 'layer:ArmR,below=Body' },
  add: { vi: 'Thêm', target: 'type', params: { name: 'unique name', parent: 'parent name' }, example: 'add:ellipse,name=Head,at=250/200,size=160/150,fill=skin' },
  set: { vi: 'Sửa', target: 'node', params: {}, example: 'set:Head,fill=f2c6a0,stroke=ink,stroke_width=4' },
  delete: { vi: 'Xóa', target: 'name', params: { kind: 'node (default) | anim | machine | state | input | go | on | bind' }, example: 'delete:Hat' },
  rename: { vi: 'Đổi tên', target: 'node or anim', params: { to: 'new name' }, example: 'rename:Head,to=Face' },
  copy: { vi: 'Nhân bản', target: 'node', params: { name: 'name of the copy', mirror: 'x: flip around the parent pivot' }, example: 'copy:EyeL,name=EyeR,mirror=x' },
  order: { vi: 'Đổi lớp', target: 'node', params: { to: 'front | back | up | down', above: 'sibling', below: 'sibling' }, example: 'order:Hat,to=front' },
  parent: { vi: 'Đổi cha', target: 'node', params: { to: 'parent name or board' }, example: 'parent:Hat,to=Head' },
  anim: { vi: 'Hoạt ảnh', target: 'name', params: { dur: 'seconds', loop: 'loop | once | pingpong' }, example: 'anim:Blink,dur=4,loop=loop' },
  key: { vi: 'Khóa hình', target: 'anim', params: { ease: 'default ease', 'T=V': 'time in seconds = value, ~ease after a value' }, example: 'key:Blink,EyeL.scale_y,0=1,3.8=1,3.9=0.1~linear,4=1' },
  unkey: { vi: 'Bỏ khóa', target: 'anim', params: { at: 'one time only' }, example: 'unkey:Blink,EyeL.scale_y' },
  preset: { vi: 'Chuyển động có sẵn', target: 'preset', params: { node: 'node', anim: 'animation (made if missing)' }, example: 'preset:blink,node=Eyes,anim=Blink' },
  gait: { vi: 'Dáng đi', target: 'anim', params: { type: 'walk|run|fly|slither', skeleton: 'found from the bones', prefix: 'skeleton prefix', dur: 's per cycle', stride: 'px', lift: 'px', bob: 'px' }, example: 'gait:Walk,type=walk,dur=0.8' },
  spring: { vi: 'Lắc theo quán tính', target: 'anim', params: { node: 'first bone of a chain', stiff: '0..1', damp: '0..1', amount: '0..3' }, example: 'spring:Walk,node=Tail1,stiff=0.4' },
  machine: { vi: 'State machine', target: 'name', params: {}, example: 'machine:Main' },
  input: { vi: 'Đầu vào', target: 'machine', params: { type: 'bool | number | trigger | text', value: 'start value', label: 'optional display label, up to 80 characters' }, example: 'input:Main,talk,type=bool,label=Nói' },
  state: { vi: 'Trạng thái', target: 'machine', params: { anim: 'animation', layer: 'layer name (default base)', speed: 'play speed', blend: 'input:Anim@value|Anim@value', entry: '1 = start here', enter: 'event fired when the state starts' }, example: 'state:Main,Talk,anim=Talk,layer=mouth' },
  go: { vi: 'Chuyển trạng thái', target: 'machine', params: { when: 'condition, repeat for AND', fade: 'blend seconds', exit: '0..1 of the animation before it may leave' }, example: 'go:Main,Idle>Talk,when=talk,fade=0.15' },
  on: { vi: 'Bắt chuột', target: 'node or board', params: { machine: 'machine', fire: 'trigger', set: 'input:value', follow: 'inX/inY (move)', emit: 'event name' }, example: 'on:Body,click,fire=wave' },
  bind: { vi: 'Gắn đầu vào', target: 'node.prop', params: { input: 'number, bool or text input', from: 'in min/max', to: 'value min/max', mode: 'set | add', machine: 'machine' }, example: 'bind:Pupils.x,input=lookX,from=-1/1,to=-6/6,mode=add' },
  constrain: { vi: 'Ràng buộc', target: 'node', params: { type: 'ik | aim | follow | limit', target: 'part to reach, look at or follow', strength: '0..1', bend: 'ik: 1 or -1', angle: 'aim: extra degrees', rotation: 'follow: 1 copies rotation', min: 'limit: degrees', max: 'limit: degrees' }, example: 'constrain:Lower,type=ik,target=Goal' },
  event: { vi: 'Sự kiện', target: 'anim', params: { at: 'seconds', name: 'event name' }, example: 'event:Wave,at=0.3,name=hello' },
};
export const OP_NAMES = Object.keys(OPS);
export const DELETE_KINDS = ['node', 'anim', 'machine', 'state', 'input', 'go', 'on', 'bind', 'constraint', 'event', 'layer'];
