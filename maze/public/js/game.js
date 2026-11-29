// Mê Lộ: first-person 3D maze. The level comes from the page (#level-data), built by the server from the link.
// ?v= changes whenever the bundle gains new parts: browsers that cached the old one under a long max-age fetch it again.
import * as THREE from '/vendor/three.js?v=2';
import { KEYS, LOCKS, THEMES, compactMoves, medal, solve } from '/js/core.js';

const FACING = ['U', 'R', 'D', 'L']; // facing index -> absolute move letter
const STEP = { U: [-1, 0], R: [0, 1], D: [1, 0], L: [0, -1] };
const WALL_H = 1.25, EYE = 0.56;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- procedural textures: no image files, every theme drawn on a canvas ----------
function canvasTexture(draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  draw(g, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};
function noise(g, s, color, count, size, alpha) {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) { g.globalAlpha = Math.random() * alpha; g.fillRect(Math.random() * s, Math.random() * s, size, size); }
  g.globalAlpha = 1;
}

const PAINT = {
  castle: {
    wall: (t) => (g, s) => {
      g.fillStyle = shade(t.wall2, 0.8); g.fillRect(0, 0, s, s);
      const rows = 8, h = s / rows;
      for (let r = 0; r < rows; r++) for (let x = (r % 2) * -32; x < s; x += 64) {
        g.fillStyle = shade(t.wall, 0.75 + Math.random() * 0.4);
        g.fillRect(x + 3, r * h + 3, 58, h - 6);
      }
      noise(g, s, '#000', 2500, 2, 0.25); noise(g, s, '#fff', 600, 1, 0.15);
    },
    floor: (t) => (g, s) => {
      g.fillStyle = shade(t.floor2, 0.9); g.fillRect(0, 0, s, s);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = shade(t.floor, 0.8 + Math.random() * 0.35); g.fillRect(x * 128 + 4, y * 128 + 4, 120, 120); }
      noise(g, s, '#000', 3000, 2, 0.3);
    },
    ceiling: (t) => (g, s) => { g.fillStyle = shade(t.wall2, 0.35); g.fillRect(0, 0, s, s); noise(g, s, '#000', 2000, 3, 0.4); },
  },
  forest: {
    wall: (t) => (g, s) => {
      g.fillStyle = shade(t.wall2, 1); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = shade(t.wall, 0.6 + Math.random() * 0.8);
        g.beginPath(); g.ellipse(Math.random() * s, Math.random() * s, 4 + Math.random() * 7, 3 + Math.random() * 4, Math.random() * 3, 0, 7); g.fill();
      }
    },
    floor: (t) => (g, s) => {
      g.fillStyle = t.floor; g.fillRect(0, 0, s, s);
      noise(g, s, shade(t.floor2, 0.8), 5000, 3, 0.6); noise(g, s, '#5d8a3c', 1500, 2, 0.6);
    },
  },
  neon: {
    wall: (t) => (g, s) => {
      g.fillStyle = t.wall; g.fillRect(0, 0, s, s);
      g.strokeStyle = t.wall2; g.lineWidth = 5; g.strokeRect(4, 4, s - 8, s - 8);
      g.lineWidth = 2; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(0, s * 0.62); g.lineTo(s, s * 0.62); g.stroke(); g.globalAlpha = 1;
    },
    floor: (t) => (g, s) => {
      g.fillStyle = t.floor; g.fillRect(0, 0, s, s);
      g.strokeStyle = t.floor2; g.lineWidth = 3; g.globalAlpha = 0.7; g.strokeRect(1.5, 1.5, s - 3, s - 3); g.globalAlpha = 1;
    },
    ceiling: (t) => (g, s) => { g.fillStyle = '#05040f'; g.fillRect(0, 0, s, s); g.strokeStyle = t.wall2; g.globalAlpha = 0.25; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); },
    // Glow maps: black with the lines only, so the lines shine and the panels stay dark.
    wallGlow: (t) => (g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
      g.strokeStyle = t.wall2; g.lineWidth = 5; g.strokeRect(4, 4, s - 8, s - 8);
      g.lineWidth = 2; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(0, s * 0.62); g.lineTo(s, s * 0.62); g.stroke(); g.globalAlpha = 1;
    },
    floorGlow: (t) => (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.strokeStyle = t.floor2; g.lineWidth = 3; g.globalAlpha = 0.7; g.strokeRect(1.5, 1.5, s - 3, s - 3); },
    ceilingGlow: (t) => (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.strokeStyle = t.wall2; g.globalAlpha = 0.25; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); },
  },
  ice: {
    wall: (t) => (g, s) => {
      const grad = g.createLinearGradient(0, 0, 0, s); grad.addColorStop(0, t.wall2); grad.addColorStop(1, t.wall);
      g.fillStyle = grad; g.fillRect(0, 0, s, s);
      g.strokeStyle = '#ffffff'; g.globalAlpha = 0.6;
      for (let i = 0; i < 7; i++) { g.lineWidth = 1 + Math.random() * 1.5; g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70; g.lineTo(x, y); } g.stroke(); }
      g.globalAlpha = 1;
    },
    floor: (t) => (g, s) => { g.fillStyle = t.floor; g.fillRect(0, 0, s, s); noise(g, s, t.floor2, 1800, 4, 0.5); },
  },
};

// ---------- tiny sound effects (off until the player turns them on) ----------
// ---------- tiny sound effects (off until the player turns them on) ----------
function makeSound() {
  let ctx = null, on = false;
  const tone = (freq, dur, type = 'sine', gain = 0.06, at = 0, slide = 0) => {
    if (!on) return;
    ctx ??= new AudioContext();
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime + at);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, ctx.currentTime + at + dur);
    v.gain.setValueAtTime(gain, ctx.currentTime + at);
    v.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    o.connect(v).connect(ctx.destination);
    o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + dur);
  };
  return {
    toggle() { on = !on; if (on) { ctx ??= new AudioContext(); ctx.resume(); } return on; },
    step: () => tone(140 + Math.random() * 20, 0.06, 'triangle', 0.03),
    bump: () => tone(70, 0.15, 'sawtooth', 0.05),
    key: () => { tone(880, 0.18); tone(1320, 0.25, 'sine', 0.05, 0.09); },
    star: () => [988, 1319, 1760].forEach((f, i) => tone(f, 0.18, 'sine', 0.05, i * 0.06)),
    door: () => tone(220, 0.4, 'square', 0.03, 0, 0.5),
    plate: () => { tone(90, 0.25, 'square', 0.05); tone(180, 0.3, 'triangle', 0.03, 0.12); },
    teleport: () => tone(300, 0.45, 'sine', 0.06, 0, 4),
    secret: () => tone(60, 0.6, 'sawtooth', 0.04, 0, 0.6),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.11)),
  };
}

// Deterministic randomness for decoration, from the map itself (grid mode has no seed).
function seeded(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Zones: the maze is split into areas of about 7x7 cells, each with its own colour, so a banner or a glow tells you where you are.
export const ZONE_COLORS = ['#e2513f', '#3f7fe2', '#3fb36a', '#e2b53f', '#a35fe2', '#3fc9c9'];
const ZONE = 7;
const zoneOf = (r, c, W) => (Math.floor(r / ZONE) * 7 + Math.floor(c / ZONE) * 3 + Math.floor(W / ZONE)) % ZONE_COLORS.length;

const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // same order as FACING
const PAD_COLOR = '#c77dff';
const STAR_COLOR = '#ffd24a';

function starShape() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.055 : 0.13, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).center();
}

// KayKit Dungeon Remastered (CC0, Kay Lousberg): real models for the castle theme, loaded after the maze is playable.
const KAYKIT = '/assets/kaykit/';
let loaderPromise = null;
function loadModels(names) {
  loaderPromise ??= Promise.resolve(new THREE.GLTFLoader());
  return loaderPromise.then((loader) => Promise.all(names.map((n) => loader.loadAsync(KAYKIT + n + '.glb').then((g) => [n, g.scene]).catch(() => [n, null]))))
    .then((list) => Object.fromEntries(list));
}
function fitTo(model, height) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = height / Math.max(size.y, 1e-6);
  model.scale.setScalar(k);
  return { k, box };
}

/** Mount a maze on a canvas. opts.demo: no input, the camera walks the shortest path in a loop. */
export function mountGame(canvas, level, opts = {}) {
  const theme = THEMES[level.theme] ?? THEMES.castle;
  const paint = PAINT[level.theme] ?? PAINT.castle;
  const base = level.map.map((row) => [...row]);
  const H = base.length, W = base[0].length;
  const cellAt = (r, c) => (r < 0 || c < 0 || r >= H || c >= W ? 'x' : base[r][c]);
  const solid = (ch) => ch === 'x' || ch === 'h';
  const findCell = (ch) => { for (let r = 0; r < H; r++) { const c = base[r].indexOf(ch); if (c >= 0) return [r, c]; } return null; };
  const startCell = findCell('s') ?? [1, 1];
  const exitCell = findCell('e');
  const pads = { t: findCell('T'), T: findCell('t') };
  const rand = seeded(level.map.join('-'));

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 80);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // Lights: soft sky fill plus a torch carried by the player.
  scene.add(new THREE.HemisphereLight(theme.light, theme.floor, theme.ceiling ? 0.35 : 1.1));
  const torchPower = theme.ceiling ? 6 : 2.5;
  const torch = new THREE.PointLight(theme.light, torchPower, 7.5, 1.4);
  torch.position.set(0.15, 0.05, 0.1);
  camera.add(torch);

  const glow = (name, repeat) => {
    if (!paint[name + 'Glow']) return {};
    const tex = canvasTexture(paint[name + 'Glow'](theme));
    if (repeat) tex.repeat.set(...repeat);
    return { emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 1.4 };
  };
  const tmp = new THREE.Object3D();
  const color = new THREE.Color();

  // ---------- walls, floor, ceiling ----------
  const wallTex = canvasTexture(paint.wall(theme));
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: level.theme === 'ice' ? 0.55 : 0.9, metalness: level.theme === 'ice' ? 0.05 : 0, ...glow('wall') });
  const walls = [];
  for (let r = -1; r <= H; r++) for (let c = -1; c <= W; c++) {
    if (cellAt(r, c) !== 'x') continue;
    const open = SIDES.some(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr >= 0 && cc >= 0 && rr < H && cc < W && cellAt(rr, cc) !== 'x'; });
    if (open) walls.push([r, c]);
  }
  const wallBox = new THREE.BoxGeometry(1, WALL_H, 1);
  const wallMesh = new THREE.InstancedMesh(wallBox, wallMat, walls.length);
  walls.forEach(([r, c], i) => { tmp.position.set(c, WALL_H / 2, r); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); wallMesh.setMatrixAt(i, tmp.matrix); });
  scene.add(wallMesh);

  // Secret walls look almost like the others: a slightly different tint for players who look closely.
  const secretMat = wallMat.clone();
  secretMat.color = new THREE.Color('#d9cfc4');
  const secrets = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (base[r][c] === 'h') {
    const m = new THREE.Mesh(wallBox, secretMat.clone());
    m.position.set(c, WALL_H / 2, r);
    m.material.transparent = true;
    scene.add(m);
    secrets.push({ r, c, mesh: m, fading: 0 });
  }

  const floorTex = canvasTexture(paint.floor(theme));
  floorTex.repeat.set(W + 2, H + 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: level.theme === 'ice' ? 0.15 : 0.95, metalness: level.theme === 'ice' ? 0.2 : 0, ...glow('floor', [W + 2, H + 2]) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((W - 1) / 2, 0, (H - 1) / 2);
  scene.add(floor);
  if (theme.ceiling && paint.ceiling) {
    const ceilTex = canvasTexture(paint.ceiling(theme));
    ceilTex.repeat.set(W + 2, H + 2);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1, ...glow('ceiling', [W + 2, H + 2]) }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set((W - 1) / 2, WALL_H, (H - 1) / 2);
    scene.add(ceil);
  }

  // ---------- landmarks: zone-coloured decoration on the walls, a glowing crystal in every hall ----------
  const spinners = [];
  const decor = { faces: [] };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (solid(base[r][c])) continue;
    SIDES.forEach(([dr, dc], side) => { if (cellAt(r + dr, c + dc) === 'x' && rand() < 0.16) decor.faces.push({ r, c, side, zone: zoneOf(r, c, W) }); });
  }
  // Place an object flat against the wall on `side` of cell (r, c).
  const onWall = (o, r, c, side, y, out = 0.47) => {
    const [dr, dc] = SIDES[side];
    o.position.set(c + dc * out, y, r + dr * out);
    o.rotation.set(0, Math.atan2(-dc, -dr), 0); // face back into the corridor
  };
  function instanced(geometry, material, items, place) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach((it, i) => { place(tmp, it); tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix); mesh.setColorAt(i, color.set(it.color ?? ZONE_COLORS[it.zone])); });
    scene.add(mesh);
    return mesh;
  }
  const wallDecor = [];
  const flagTex = canvasTexture((g, s) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#00000055'; g.fillRect(0, 0, s, 18); g.fillRect(0, s - 30, s, 30);
    g.fillStyle = '#ffffffcc'; g.beginPath(); g.moveTo(s / 2, 70); g.lineTo(s / 2 + 42, s / 2); g.lineTo(s / 2, s - 70); g.lineTo(s / 2 - 42, s / 2); g.fill();
    g.strokeStyle = '#00000044'; g.lineWidth = 8; g.stroke();
  });
  const flames = decor.faces.filter((f, i) => i % 2 === 0), flags = decor.faces.filter((f, i) => i % 2 === 1);
  if (level.theme === 'castle') {
    wallDecor.push(instanced(new THREE.BoxGeometry(0.04, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: '#3a2a1c' }), flames.map((f) => ({ ...f, color: '#3a2a1c' })), (o, f) => onWall(o, f.r, f.c, f.side, 0.72, 0.44)));
    wallDecor.push(instanced(new THREE.ConeGeometry(0.045, 0.12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }), flames.map((f) => ({ ...f, color: '#ffb04a' })), (o, f) => onWall(o, f.r, f.c, f.side, 0.85, 0.31)));
    wallDecor.push(instanced(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }), flames.map((f) => ({ ...f, color: '#ff8a2a' })), (o, f) => onWall(o, f.r, f.c, f.side, 0.84, 0.31)));
    wallDecor.push(instanced(new THREE.PlaneGeometry(0.34, 0.62), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 }), flags, (o, f) => onWall(o, f.r, f.c, f.side, 0.72, 0.485)));
  } else if (level.theme === 'forest') {
    // Glowing mushrooms at the foot of the hedge, coloured by zone.
    wallDecor.push(instanced(new THREE.CylinderGeometry(0.018, 0.025, 0.1, 8), new THREE.MeshStandardMaterial({ color: '#efe6d2' }), decor.faces.map((f) => ({ ...f, color: '#efe6d2' })), (o, f) => onWall(o, f.r, f.c, f.side, 0.05, 0.4)));
    wallDecor.push(instanced(new THREE.SphereGeometry(0.065, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), decor.faces, (o, f) => onWall(o, f.r, f.c, f.side, 0.1, 0.4)));
    wallDecor.push(instanced(new THREE.PlaneGeometry(0.3, 0.6), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }), flags, (o, f) => onWall(o, f.r, f.c, f.side, 0.75, 0.49)));
  } else if (level.theme === 'neon') {
    const sign = canvasTexture((g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.strokeStyle = '#fff'; g.lineWidth = 14;
      g.strokeRect(20, 20, s - 40, s - 40); g.beginPath(); g.arc(s / 2, s / 2, 60, 0, 7); g.stroke();
    });
    wallDecor.push(instanced(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: sign, blending: THREE.AdditiveBlending, transparent: true, side: THREE.DoubleSide }), decor.faces, (o, f) => onWall(o, f.r, f.c, f.side, 0.7, 0.485)));
  } else {
    // Ice: crystals at the foot of the wall and icicles from the top, tinted by zone.
    wallDecor.push(instanced(new THREE.ConeGeometry(0.07, 0.34, 6), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, transparent: true, opacity: 0.85 }), decor.faces, (o, f) => { onWall(o, f.r, f.c, f.side, 0.17, 0.4); o.rotation.z = 0.25; }));
    wallDecor.push(instanced(new THREE.ConeGeometry(0.04, 0.26, 6), new THREE.MeshStandardMaterial({ color: '#e8f8ff', roughness: 0.1 }), flags.map((f) => ({ ...f, color: '#e8f8ff' })), (o, f) => { onWall(o, f.r, f.c, f.side, WALL_H - 0.13, 0.44); o.rotation.x = Math.PI; }));
  }

  // Halls: cells whose 8 neighbours are all open. A floating crystal in each is visible from afar.
  const halls = [];
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
    let open = true;
    for (let dr = -1; dr <= 1 && open; dr++) for (let dc = -1; dc <= 1; dc++) if (solid(cellAt(r + dr, c + dc))) { open = false; break; }
    if (open && !halls.some((h) => Math.abs(h.r - r) + Math.abs(h.c - c) < 4)) halls.push({ r, c, zone: zoneOf(r, c, W) });
  }
  for (const h of halls) {
    const tint = new THREE.Color(ZONE_COLORS[h.zone]);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: tint }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.55 }));
    gem.position.set(h.c, 0.95, h.r); halo.position.copy(gem.position);
    ring.rotation.x = Math.PI / 2; ring.position.set(h.c, 0.02, h.r);
    scene.add(gem, halo, ring);
    spinners.push({ mesh: gem, speed: 0.8, bob: 0.95 });
  }

  // ---------- exit portal: ring, disc and a beam you can spot down a corridor or over the hedges ----------
  const exitGroup = new THREE.Group();
  if (exitCell) {
    const glowColor = new THREE.Color(theme.exit);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 12, 48), new THREE.MeshBasicMaterial({ color: glowColor }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 40), new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    const tall = theme.ceiling ? WALL_H : 9;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, tall, 24, 1, true), new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: theme.ceiling ? 0.14 : 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    ring.position.y = disc.position.y = 0.55;
    beam.position.y = tall / 2;
    const light = new THREE.PointLight(glowColor, 3, 4.5, 1.2);
    light.position.y = 0.6;
    exitGroup.add(ring, disc, beam, light);
    exitGroup.userData.spin = [ring, disc];
    exitGroup.position.set(exitCell[1], 0, exitCell[0]);
    scene.add(exitGroup);
  }

  // ---------- keys, doors, plate and gate, stars, teleport pads ----------
  const keyItems = [], doorItems = [], starItems = [], padItems = [];
  let plateItem = null;
  const starGeo = starShape();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = base[r][c];
    const k = LOCKS.findIndex((x) => x.key === ch), d = LOCKS.findIndex((x) => x.door === ch);
    if (k >= 0 && k < 3) {
      const tint = new THREE.Color(LOCKS[k].color);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.9, roughness: 0.3 }));
      const light = new THREE.PointLight(tint, 1.2, 2.2, 1.5);
      const item = new THREE.Group(); item.add(gem, light);
      item.position.set(c, 0.5, r);
      scene.add(item);
      keyItems.push({ index: k, r, c, item, gem });
    }
    if (ch === 'p') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), new THREE.MeshStandardMaterial({ color: '#8b93a1', emissive: new THREE.Color('#ffcf3a'), emissiveIntensity: 0.25, metalness: 0.6, roughness: 0.4 }));
      plate.position.set(c, 0.025, r);
      scene.add(plate);
      plateItem = { r, c, mesh: plate };
    }
    if (d >= 0) {
      const across = !solid(cellAt(r, c - 1)) && !solid(cellAt(r, c + 1));
      let mesh;
      if (d < 3) {
        const tint = new THREE.Color(LOCKS[d].color);
        mesh = new THREE.Mesh(new THREE.BoxGeometry(across ? 0.1 : 1, WALL_H, across ? 1 : 0.1), new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.55, transparent: true, opacity: 0.7, roughness: 0.2 }));
        mesh.position.set(c, WALL_H / 2, r);
      } else {
        // The gate: iron bars that sink into the floor when the plate is pressed.
        mesh = new THREE.Group();
        const bar = new THREE.CylinderGeometry(0.025, 0.025, WALL_H, 8), iron = new THREE.MeshStandardMaterial({ color: '#59616d', metalness: 0.8, roughness: 0.35 });
        for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(bar, iron); b.position.set(across ? 0 : -0.42 + i * 0.168, 0, across ? -0.42 + i * 0.168 : 0); mesh.add(b); }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(across ? 0.06 : 1, 0.06, across ? 1 : 0.06), iron);
        rail.position.y = 0.2; mesh.add(rail);
        mesh.position.set(c, WALL_H / 2, r);
      }
      scene.add(mesh);
      doorItems.push({ index: d, r, c, mesh });
    }
    if (ch === '*') {
      const star = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: STAR_COLOR, emissive: new THREE.Color(STAR_COLOR), emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.3 }));
      star.position.set(c, 0.5, r);
      scene.add(star);
      starItems.push({ r, c, mesh: star, taken: 0 });
    }
    if (ch === 't' || ch === 'T') {
      const tint = new THREE.Color(PAD_COLOR);
      const group = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 40), new THREE.MeshBasicMaterial({ color: tint }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.03;
      const swirl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.9, 20, 1, true), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      swirl.position.y = 0.45;
      group.add(ring, swirl);
      group.position.set(c, 0, r);
      scene.add(group);
      padItems.push({ r, c, group, swirl });
    }
  }

  // Breadcrumbs for "give up": small glowing dots along the shortest path.
  let crumbs = null;
  const showPath = (cells) => {
    if (crumbs) scene.remove(crumbs);
    crumbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: theme.exit }), Math.max(1, cells.length));
    cells.forEach(([r, c], i) => { tmp.position.set(c, 0.08, r); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); crumbs.setMatrixAt(i, tmp.matrix); });
    scene.add(crumbs);
  };

  let placedModels = 0;
  // ---------- castle: swap the simple torches and banners for KayKit models once they arrive ----------
  if (level.theme === 'castle' && !opts.demo) {
    const bannerNames = ['banner_patternA_red', 'banner_patternA_blue', 'banner_patternA_green', 'banner_patternA_yellow'];
    loadModels(['torch_mounted', ...bannerNames, 'barrel_large', 'crates_stacked']).then((models) => {
      if (!models.torch_mounted || bannerNames.some((n) => !models[n])) return;
      // The model torch is unlit: keep the drawn flame and glow (wallDecor 1 and 2), hide the drawn stick and banner.
      for (const i of [0, 3]) if (wallDecor[i]) wallDecor[i].visible = false;
      const place = (model, height, r, c, side, y, out) => {
        placedModels++;
        const o = model.clone(true);
        fitTo(o, height);
        const holder = new THREE.Group(); holder.add(o);
        onWall(holder, r, c, side, y, out);
        scene.add(holder);
      };
      for (const f of flames) place(models.torch_mounted, 0.42, f.r, f.c, f.side, 0.55, 0.42);
      for (const f of flags) place(models[bannerNames[f.zone % 4]], 0.95, f.r, f.c, f.side, 0.2, 0.47);
      // Barrels and crates at empty dead ends: something to see where the corridor stops.
      const props = [models.barrel_large, models.crates_stacked].filter(Boolean);
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        if (base[r][c] !== '.' || !props.length) continue;
        const openSides = SIDES.map(([dr, dc], s) => (!solid(cellAt(r + dr, c + dc)) ? s : -1)).filter((s) => s >= 0);
        if (openSides.length !== 1 || rand() > 0.55) continue;
        const back = (openSides[0] + 2) % 4;
        place(props[Math.floor(rand() * props.length)], 0.42, r, c, back, 0, 0.26);
      }
      // Real flickering light for a few torches near the start keeps the cost low.
    });
  }

  // ---------- state ----------
  const firstFacing = () => {
    for (const f of [1, 2, 3, 0]) { const [dr, dc] = STEP[FACING[f]]; if (!solid(cellAt(startCell[0] + dr, startCell[1] + dc))) return f; }
    return 0;
  };
  const state = { r: 0, c: 0, facing: 0, held: 0, steps: 0, log: [], seen: new Set(), revealed: new Set(), stars: 0, started: 0, finished: false, gaveUp: false, path: null };
  const pose = { x: 0, z: 0, yaw: 0 };
  const look = { yaw: 0, pitch: 0, dragging: false };
  let tween = null, holdAction = null, running = false, flash = 0;
  const queue = [];
  const listeners = {};
  const emit = (name, data) => listeners[name]?.forEach((fn) => fn(data));

  const yawOf = (f) => -f * (Math.PI / 2);
  const lockOpen = (ch) => { const d = LOCKS.findIndex((k) => k.door === ch); return d >= 0 && (state.held & (1 << d)) !== 0; };
  function look_() {
    // Mark what the player can see: straight down each corridor until a wall.
    const mark = (r, c) => state.seen.add(r * W + c);
    mark(state.r, state.c);
    for (const [dr, dc] of SIDES) {
      for (let r = state.r, c = state.c, i = 0; i < 40; i++) {
        r += dr; c += dc;
        mark(r, c);
        const ch = cellAt(r, c);
        if (ch === 'x' || (ch === 'h' && !state.revealed.has(r * W + c)) || (LOCKS.some((k) => k.door === ch) && !lockOpen(ch))) break;
      }
    }
  }

  function reset() {
    Object.assign(state, { r: startCell[0], c: startCell[1], facing: firstFacing(), held: 0, steps: 0, log: [], seen: new Set(), revealed: new Set(), stars: 0, started: 0, finished: false });
    for (const k of keyItems) k.item.visible = true;
    for (const d of doorItems) { d.mesh.visible = true; d.mesh.position.y = WALL_H / 2; d.opening = 0; }
    for (const s of starItems) { s.mesh.visible = true; s.mesh.scale.setScalar(1); s.taken = 0; }
    for (const s of secrets) { s.mesh.visible = true; s.mesh.material.opacity = 1; s.fading = 0; }
    if (plateItem) { plateItem.mesh.position.y = 0.025; plateItem.mesh.material.emissiveIntensity = 0.25; }
    Object.assign(pose, { x: state.c, z: state.r, yaw: yawOf(state.facing) });
    tween = null; queue.length = 0;
    look_();
    emit('change', state);
  }

  function animate(to, ms, done) {
    const from = { ...pose };
    const dur = reduceMotion ? 1 : ms;
    let dy = to.yaw - from.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    tween = { from, to: { ...to, yaw: from.yaw + dy }, t0: performance.now(), dur, done };
  }

  function bump(message) {
    const [dr, dc] = STEP[FACING[state.facing]];
    const back = { ...pose };
    animate({ x: pose.x + dc * 0.12, z: pose.z + dr * 0.12, yaw: pose.yaw }, 90, () => animate(back, 120, () => { tween = null; next(); }));
    sound.bump();
    if (message) emit('toast', message);
  }

  function arrive(r, c, ch, letter) {
    state.r = r; state.c = c; state.steps++; state.log.push(letter);
    sound.step();
    const k = LOCKS.findIndex((x) => x.key === ch);
    const key = keyItems.find((x) => x.r === r && x.c === c && x.item.visible);
    if (key) {
      key.item.visible = false;
      state.held |= 1 << key.index;
      sound.key();
      emit('toast', `Đã nhặt chìa khóa ${KEYS[key.index].name}.`);
      for (const d of doorItems) if (d.index === key.index) { d.opening = performance.now(); sound.door(); }
    }
    if (k === 3 && !(state.held & 8)) {
      state.held |= 8;
      plateItem.mesh.position.y = 0.008;
      plateItem.mesh.material.emissiveIntensity = 1.2;
      sound.plate();
      emit('toast', 'Cạch! Song sắt đã hạ xuống.');
      for (const d of doorItems) if (d.index === 3) d.opening = performance.now();
    }
    const star = starItems.find((s) => s.r === r && s.c === c && s.mesh.visible && !s.taken);
    if (star) { star.taken = performance.now(); state.stars++; sound.star(); emit('toast', `Ngôi sao ${state.stars}/${starItems.length}!`); }
    if (ch === 'h' && !state.revealed.has(r * W + c)) state.revealed.add(r * W + c);
    if (pads[ch]) {
      // Teleport: a flash, then you stand on the other pad facing the same way.
      const [pr, pc] = pads[ch];
      state.r = pr; state.c = pc;
      pose.x = pc; pose.z = pr;
      flash = performance.now();
      sound.teleport();
      emit('toast', 'Vèo! Bạn đã được dịch chuyển.');
    }
    look_();
    if (ch === 'e' && !state.finished) {
      state.finished = true;
      sound.win();
      const par = level.shortest || state.steps;
      emit('win', { steps: state.steps, ms: state.started ? performance.now() - state.started : 0, moves: compactMoves(state.log.join('')), gaveUp: state.gaveUp, stars: state.stars, totalStars: starItems.length, medal: medal(state.steps, par) });
    }
    emit('change', state);
  }

  function go(letter, speed) {
    const [dr, dc] = STEP[letter];
    const r = state.r + dr, c = state.c + dc;
    const ch = cellAt(r, c);
    if (ch === 'x') return bump();
    const door = LOCKS.findIndex((k) => k.door === ch);
    if (door >= 0 && !(state.held & (1 << door))) return bump(door < 3 ? `Cửa khóa ${KEYS[door].name}: cần chìa khóa ${KEYS[door].name}.` : 'Song sắt đang chắn. Tìm tấm nén trên sàn.');
    if (ch === 'h' && !state.revealed.has(r * W + c)) {
      const s = secrets.find((x) => x.r === r && x.c === c);
      if (s) s.fading = performance.now();
      sound.secret();
      emit('toast', 'Một lối đi bí mật!');
    }
    if (!state.started && !opts.demo) state.started = performance.now();
    animate({ x: c, z: r, yaw: pose.yaw }, speed, () => { tween = null; arrive(r, c, ch, letter); next(); });
  }

  function turn(delta, speed) {
    state.facing = (state.facing + delta + 4) % 4;
    animate({ x: pose.x, z: pose.z, yaw: yawOf(state.facing) }, speed, () => { tween = null; emit('change', state); next(); });
  }

  const MOVE_MS = 170, RUN_MS = 105, TURN_MS = 150;
  function run(action) {
    const fast = running && !action.replay;
    const speed = action.speed ?? (fast ? RUN_MS : MOVE_MS);
    if (action.type === 'left') return turn(-1, action.speed ?? TURN_MS);
    if (action.type === 'right') return turn(1, action.speed ?? TURN_MS);
    if (action.type === 'up') return go(FACING[state.facing], speed);
    if (action.type === 'down') return go(FACING[(state.facing + 2) % 4], speed);
    if (action.type === 'abs') {
      // Replays use absolute moves: face that way first, then step.
      const want = FACING.indexOf(action.move);
      if (want !== state.facing) {
        const delta = ((want - state.facing + 4) % 4) === 3 ? -1 : 1;
        queue.unshift(action);
        return turn(delta, speed * 0.8);
      }
      return go(action.move, speed);
    }
  }
  // Holding a key keeps walking: when one step ends and nothing is queued, the held action repeats.
  function next() {
    if (tween) return;
    if (queue.length) return run(queue.shift());
    if (holdAction && !state.finished) run({ type: holdAction });
  }
  function push(action) {
    if (state.finished && !action.replay) return;
    if (queue.length < 3) queue.push(action);
    next();
  }

  const sound = opts.demo ? new Proxy({}, { get: () => () => {} }) : makeSound();

  // ---------- render loop ----------
  let slowFrames = 0, frames = 0, last = performance.now();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  function frame(now) {
    const dt = now - last; last = now;
    if (frames < 120) { frames++; if (dt > 34) slowFrames++; if (frames === 120 && slowFrames > 60) renderer.setPixelRatio(1); }
    if (tween) {
      const k = Math.min(1, (now - tween.t0) / tween.dur);
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      pose.x = tween.from.x + (tween.to.x - tween.from.x) * ease;
      pose.z = tween.from.z + (tween.to.z - tween.from.z) * ease;
      pose.yaw = tween.from.yaw + (tween.to.yaw - tween.from.yaw) * ease;
      if (k >= 1) { pose.yaw = tween.to.yaw; tween.done?.(); }
    }
    // Mouse look eases back to the grid heading when the button is released.
    if (!look.dragging) { look.yaw *= 0.86; look.pitch *= 0.86; }
    const moving = tween && (tween.from.x !== tween.to.x || tween.from.z !== tween.to.z);
    const bob = reduceMotion || !moving ? 0 : Math.sin(now / (running ? 55 : 75)) * 0.014;
    camera.position.set(pose.x, EYE + bob, pose.z);
    camera.rotation.y = pose.yaw + look.yaw;
    camera.rotation.x = look.pitch;
    const t = now / 1000;
    if (!reduceMotion) {
      torch.intensity = torchPower * (level.theme === 'castle' ? 0.92 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03 : 1);
      exitGroup.userData.spin?.forEach((m) => (m.rotation.y = t * 1.4));
      for (const k of keyItems) { k.gem.rotation.y = t * 2; k.item.position.y = 0.5 + Math.sin(t * 2.4 + k.c) * 0.06; }
      for (const s of spinners) { s.mesh.rotation.y = t * s.speed; s.mesh.position.y = s.bob + Math.sin(t * 1.6) * 0.05; }
      for (const p of padItems) p.swirl.rotation.y = -t * 2.2;
    }
    for (const s of starItems) {
      if (s.taken) {
        const k = Math.min(1, (now - s.taken) / 400);
        s.mesh.scale.setScalar(1 + k * 0.8); s.mesh.position.y = 0.5 + k * 0.5;
        if (k >= 1) s.mesh.visible = false;
      } else if (!reduceMotion) { s.mesh.rotation.y = t * 2.5; s.mesh.position.y = 0.5 + Math.sin(t * 2 + s.r) * 0.05; }
    }
    for (const d of doorItems) {
      if (!d.opening) continue;
      const k = Math.min(1, (now - d.opening) / 700);
      d.mesh.position.y = WALL_H / 2 + (d.index === 3 ? -k * WALL_H : k * WALL_H);
      if (k >= 1) { d.mesh.visible = false; d.opening = 0; }
    }
    for (const s of secrets) {
      if (!s.fading) continue;
      const k = Math.min(1, (now - s.fading) / 350);
      s.mesh.material.opacity = 1 - k;
      if (k >= 1) { s.mesh.visible = false; s.fading = 0; }
    }
    // Teleport flash: the fog briefly glows in the pad colour.
    if (flash) {
      const k = Math.min(1, (now - flash) / 500);
      scene.fog.color.set(theme.fog).lerp(color.set(PAD_COLOR), 1 - k);
      scene.background.copy(scene.fog.color);
      if (k >= 1) flash = 0;
    }
    renderer.render(scene, camera);
    emit('frame', pose.yaw + look.yaw);
    requestAnimationFrame(frame);
  }

  reset();
  resize();
  requestAnimationFrame(frame);

  // Demo: walk the shortest path, pause at the exit, start again.
  if (opts.demo) {
    const best = solve(level.map);
    const loop = () => {
      reset();
      if (!best) return;
      for (const m of best.moves) queue.push({ type: 'abs', move: m, speed: 420, replay: true });
      next();
    };
    listeners.win = [() => setTimeout(loop, 1600)];
    setTimeout(loop, 600);
  }

  return {
    state, base, W, H, startCell, exitCell, keyItems, doorItems, starItems, padItems, plateItem, cellAt, halls,
    on(name, fn) { (listeners[name] ??= []).push(fn); },
    input(type) { push({ type }); },
    hold(type) { holdAction = type; if (type) next(); },
    setRun(on) { running = on; },
    lookBy(dx, dy) { look.yaw = Math.max(-1.1, Math.min(1.1, look.yaw - dx * 0.005)); look.pitch = Math.max(-0.45, Math.min(0.45, look.pitch - dy * 0.004)); },
    setDragging(on) { look.dragging = on; },
    replay(moves) { holdAction = null; reset(); for (const m of moves) queue.push({ type: 'abs', move: m, speed: 150, replay: true }); next(); },
    reset,
    giveUp() { state.gaveUp = true; state.path = solve(level.map)?.cells ?? []; showPath(state.path); emit('change', state); },
    toggleSound: () => sound.toggle(),
    // Test helper: stand on a cell looking at one side (used by screenshots and the browser test).
    standAt(r, c, facing) { Object.assign(state, { r, c, facing }); Object.assign(pose, { x: c, z: r, yaw: yawOf(facing) }); look_(); emit('change', state); },
    faces: () => decor.faces.map(({ r, c, side, zone }) => ({ r, c, side, zone })),
    debug: () => ({ faces: decor.faces.length, models: placedModels, queue: queue.length, tween: !!tween, hold: holdAction, steps: state.steps, r: state.r, c: state.c, facing: state.facing }),
  };
}

// ---------- play page: HUD, controls, minimap, sharing ----------
function drawMinimap(mini, game, theme, full) {
  const g = mini.getContext('2d');
  const size = mini.width;
  const cell = Math.floor(size / Math.max(game.W, game.H));
  const ox = Math.floor((size - cell * game.W) / 2), oy = Math.floor((size - cell * game.H) / 2);
  g.clearRect(0, 0, size, size);
  g.fillStyle = 'rgba(8,6,14,0.72)';
  g.fillRect(0, 0, size, size);
  const dot = (r, c, fill, k = 0.38) => { g.fillStyle = fill; g.beginPath(); g.arc(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, Math.max(2, cell * k), 0, 7); g.fill(); };
  for (let r = 0; r < game.H; r++) for (let c = 0; c < game.W; c++) {
    if (!full && !game.state.seen.has(r * game.W + c)) continue;
    const ch = game.cellAt(r, c);
    const hidden = ch === 'h' && !game.state.revealed.has(r * game.W + c);
    const door = LOCKS.findIndex((k) => k.door === ch);
    if (ch === 'x' || hidden) g.fillStyle = theme.wall;
    else if (door >= 0 && !(game.state.held & (1 << door))) g.fillStyle = door < 3 ? LOCKS[door].color : '#59616d';
    else {
      // Floors carry a hint of their zone colour, the same as the banners on the walls.
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      g.fillStyle = ZONE_COLORS[zoneOf(r, c, game.W)] + '55';
    }
    g.fillRect(ox + c * cell, oy + r * cell, cell, cell);
    if (ch === 'p') dot(r, c, '#59616d', 0.3);
    if (ch === 't' || ch === 'T') dot(r, c, PAD_COLOR, 0.42);
  }
  for (const k of game.keyItems) if (k.item.visible && (full || game.state.seen.has(k.r * game.W + k.c))) dot(k.r, k.c, LOCKS[k.index].color);
  for (const s of game.starItems) if (s.mesh.visible && !s.taken && (full || game.state.seen.has(s.r * game.W + s.c))) dot(s.r, s.c, STAR_COLOR, 0.32);
  if (game.exitCell && (full || game.state.seen.has(game.exitCell[0] * game.W + game.exitCell[1]))) {
    g.fillStyle = theme.exit;
    g.fillRect(ox + game.exitCell[1] * cell, oy + game.exitCell[0] * cell, cell, cell);
  }
  if (game.state.path?.length) {
    g.strokeStyle = theme.exit; g.lineWidth = Math.max(1, cell * 0.3); g.beginPath();
    game.state.path.forEach(([r, c], i) => g[i ? 'lineTo' : 'moveTo'](ox + (c + 0.5) * cell, oy + (r + 0.5) * cell));
    g.stroke();
  }
  const cx = ox + (game.state.c + 0.5) * cell, cy = oy + (game.state.r + 0.5) * cell, a = game.state.facing * (Math.PI / 2);
  const s = Math.max(3, cell * 0.7);
  g.fillStyle = '#ffcf3a';
  g.beginPath();
  g.moveTo(cx + Math.sin(a) * s, cy - Math.cos(a) * s);
  g.lineTo(cx + Math.sin(a + 2.5) * s * 0.7, cy - Math.cos(a + 2.5) * s * 0.7);
  g.lineTo(cx + Math.sin(a - 2.5) * s * 0.7, cy - Math.cos(a - 2.5) * s * 0.7);
  g.fill();
}

const HEADING = ['Bắc', 'Đông', 'Nam', 'Tây'];

function playPage() {
  const canvas = document.getElementById('game');
  const level = JSON.parse(document.getElementById('level-data').textContent);
  const theme = THEMES[level.theme] ?? THEMES.castle;
  const game = mountGame(canvas, level);
  if (!game) { document.getElementById('nogl').hidden = false; canvas.hidden = true; return; }
  const $ = (id) => document.getElementById(id);
  const mini = $('minimap');
  let full = false, showMini = !matchMedia('(max-width: 640px)').matches, toastTimer;
  mini.hidden = !showMini;
  const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const needle = $('compass').querySelector('i'), headingText = $('compass').querySelector('b');

  const update = () => {
    $('steps').textContent = `${game.state.steps} bước`;
    $('stars').textContent = `★ ${game.state.stars}/${game.starItems.length}`;
    $('stars').hidden = !game.starItems.length;
    $('held').innerHTML = '';
    KEYS.forEach((k, i) => { if (game.state.held & (1 << i)) { const pill = document.createElement('i'); pill.className = 'pill k' + i; pill.title = 'Chìa ' + k.name; $('held').append(pill); } });
    headingText.textContent = HEADING[game.state.facing];
    if (showMini) drawMinimap(mini, game, theme, full || game.state.gaveUp);
  };
  game.on('change', update);
  game.on('frame', (yaw) => { needle.style.transform = `rotate(${(yaw * 180) / Math.PI}deg)`; });
  game.on('toast', (text) => { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); });
  setInterval(() => { if (game.state.started && !game.state.finished) $('clock').textContent = fmt(performance.now() - game.state.started); }, 250);

  const shareText = (extra = '') => `Thử mê cung "${level.title}" trên ${level.brand}${extra}`;
  async function share(text, url) {
    try {
      if (navigator.share) { await navigator.share({ title: level.title, text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      $('toast').textContent = 'Đã chép link, dán gửi bạn bè nhé.';
      $('toast').classList.add('show');
    } catch { /* the user closed the share sheet */ }
  }
  let lastWin = null;
  game.on('win', (w) => {
    lastWin = w;
    game.hold(null);
    $('win-title').textContent = level.title;
    $('win-medal').className = 'medal ' + w.medal.code;
    $('win-medal').textContent = w.gaveUp ? 'Đã xem đường' : `Huy chương ${w.medal.name}`;
    $('win-stats').textContent = `${w.steps} bước · ${fmt(w.ms)} · ngắn nhất ${level.shortest} bước${w.totalStars ? ` · ★ ${w.stars}/${w.totalStars}` : ''}`;
    const solution = new URL(level.link); solution.searchParams.set('moves', w.moves);
    $('win-moves').innerHTML = '';
    const a = document.createElement('a'); a.href = solution.pathname + solution.search; a.textContent = 'Link lời giải của bạn (người khác xem chạy lại được)';
    $('win-moves').append(a);
    const nextLink = $('next-level');
    if (level.next) { const n = new URL(level.next); nextLink.href = n.pathname + n.search; nextLink.textContent = `Màn ${level.level + 1}`; nextLink.classList.add('primary'); }
    else {
      const n = new URL(level.link);
      if (n.searchParams.has('seed')) { n.searchParams.set('seed', n.searchParams.get('seed') + '-' + Math.floor(Math.random() * 900 + 100)); nextLink.href = n.pathname + n.search; }
    }
    setTimeout(() => { $('win').hidden = false; }, reduceMotion ? 0 : 500);
  });

  const act = {
    map: () => { if (!showMini) { showMini = true; mini.hidden = false; } else if (!full) full = true; else { full = false; showMini = false; mini.hidden = true; } update(); },
    sound: (btn) => btn.setAttribute('aria-pressed', String(game.toggleSound())),
    giveup: () => { game.giveUp(); showMini = true; mini.hidden = false; update(); },
    share: () => share(lastWin ? shareText(`: mình thoát sau ${lastWin.steps} bước, huy chương ${lastWin.medal.name}. Bạn thử không?`) : shareText(', ai thoát nhanh hơn?'), level.link),
    restart: () => { $('win').hidden = true; game.reset(); },
    replay: () => { $('win').hidden = true; if (level.moves) game.replay([...level.moves]); canvas.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); },
  };
  document.addEventListener('click', (ev) => { const btn = ev.target.closest('[data-act]'); if (btn) act[btn.dataset.act]?.(btn); });

  // Keyboard: arrows or WASD; holding keeps walking, Shift runs.
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const down = new Set();
  const holdNow = () => game.hold([...down].map((code) => KEYMAP[code]).pop() ?? null);
  window.addEventListener('keydown', (ev) => {
    if (ev.target.closest?.('input, textarea, select')) return;
    game.setRun(ev.shiftKey);
    if (KEYMAP[ev.code]) {
      ev.preventDefault();
      if (ev.repeat) return;
      down.add(ev.code);
      game.input(KEYMAP[ev.code]);
      setTimeout(() => { if (down.has(ev.code)) holdNow(); }, 180);
    } else if (ev.code === 'KeyM') act.map();
    else if (ev.code === 'KeyR') act.restart();
  });
  window.addEventListener('keyup', (ev) => { game.setRun(ev.shiftKey); if (down.delete(ev.code)) holdNow(); });
  window.addEventListener('blur', () => { down.clear(); game.hold(null); });

  // On-screen pad: tap for one step, keep pressing to keep going.
  for (const btn of document.querySelectorAll('[data-key]')) {
    let timer;
    btn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); btn.setPointerCapture(ev.pointerId); game.input(btn.dataset.key); timer = setTimeout(() => game.hold(btn.dataset.key), 220); });
    const stop = () => { clearTimeout(timer); game.hold(null); };
    btn.addEventListener('pointerup', stop); btn.addEventListener('pointercancel', stop); btn.addEventListener('lostpointercapture', stop);
  }

  // Mouse: drag to look around (springs back to the grid). Touch: swipe up/down to walk, left/right to turn, tap to step.
  let touch = null;
  canvas.addEventListener('pointerdown', (ev) => {
    touch = { x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, type: ev.pointerType };
    canvas.focus({ preventScroll: true });
    if (ev.pointerType === 'mouse') { canvas.setPointerCapture(ev.pointerId); game.setDragging(true); }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!touch || touch.type !== 'mouse') return;
    game.lookBy(ev.clientX - touch.lx, ev.clientY - touch.ly);
    touch.lx = ev.clientX; touch.ly = ev.clientY;
  });
  canvas.addEventListener('pointerup', (ev) => {
    if (!touch) return;
    const dx = ev.clientX - touch.x, dy = ev.clientY - touch.y, type = touch.type;
    touch = null;
    if (type === 'mouse') { game.setDragging(false); return; }
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return game.input('up');
    game.input(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  });
  update();
  canvas.focus({ preventScroll: true });
  window.__maze = game; // read by the browser test
}

if (document.getElementById('game')) playPage();
