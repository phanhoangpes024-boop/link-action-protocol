// Mê Lộ: first-person 3D maze. The level comes from the page (#level-data), built by the server from the link.
import * as THREE from '/vendor/three.js';
import { KEYS, THEMES, compactMoves, solve } from '/js/core.js';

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
function makeSound() {
  let ctx = null, on = false;
  const tone = (freq, dur, type = 'sine', gain = 0.06, at = 0) => {
    if (!on) return;
    ctx ??= new AudioContext();
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type; o.frequency.value = freq;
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
    door: () => tone(220, 0.4, 'square', 0.03),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.11)),
  };
}

/** Mount a maze on a canvas. opts.demo: no input, the camera walks the shortest path in a loop. */
export function mountGame(canvas, level, opts = {}) {
  const theme = THEMES[level.theme] ?? THEMES.castle;
  const paint = PAINT[level.theme] ?? PAINT.castle;
  const base = level.map.map((row) => [...row]);
  const H = base.length, W = base[0].length;
  const cellAt = (r, c) => (r < 0 || c < 0 || r >= H || c >= W ? 'x' : base[r][c]);
  const startCell = (() => { for (let r = 0; r < H; r++) { const c = base[r].indexOf('s'); if (c >= 0) return [r, c]; } return [1, 1]; })();
  const exitCell = (() => { for (let r = 0; r < H; r++) { const c = base[r].indexOf('e'); if (c >= 0) return [r, c]; } return null; })();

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
  const torch = new THREE.PointLight(theme.light, theme.ceiling ? 6 : 2.5, 7.5, 1.4);
  torch.position.set(0.15, 0.05, 0.1);
  camera.add(torch);

  // Themes with glow maps get emissive lines (neon).
  const glow = (name, repeat) => {
    if (!paint[name + 'Glow']) return {};
    const tex = canvasTexture(paint[name + 'Glow'](theme));
    if (repeat) tex.repeat.set(...repeat);
    return { emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 1.4 };
  };

  // Walls: one instanced mesh; solid blocks with no open side are skipped. A ring outside the grid closes hand-drawn maps.
  const wallTex = canvasTexture(paint.wall(theme));
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: level.theme === 'ice' ? 0.55 : 0.9, metalness: level.theme === 'ice' ? 0.05 : 0, ...glow('wall') });
  const walls = [];
  for (let r = -1; r <= H; r++) for (let c = -1; c <= W; c++) {
    if (cellAt(r, c) !== 'x') continue;
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => { const ch = cellAt(r + dr, c + dc); return ch !== 'x' && r + dr >= 0 && c + dc >= 0 && r + dr < H && c + dc < W; });
    if (open) walls.push([r, c]);
  }
  const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, WALL_H, 1), wallMat, walls.length);
  const tmp = new THREE.Object3D();
  walls.forEach(([r, c], i) => { tmp.position.set(c, WALL_H / 2, r); tmp.updateMatrix(); wallMesh.setMatrixAt(i, tmp.matrix); });
  scene.add(wallMesh);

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

  // Exit portal: a spinning ring, a soft disc and a beam of light you can spot down a corridor.
  const exitGroup = new THREE.Group();
  if (exitCell) {
    const glow = new THREE.Color(theme.exit);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 12, 48), new THREE.MeshBasicMaterial({ color: glow }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 40), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, WALL_H, 24, 1, true), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.y = disc.position.y = 0.55;
    beam.position.y = WALL_H / 2;
    const light = new THREE.PointLight(glow, 3, 4.5, 1.2);
    light.position.y = 0.6;
    exitGroup.add(ring, disc, beam, light);
    exitGroup.userData.spin = [ring, disc];
    exitGroup.position.set(exitCell[1], 0, exitCell[0]);
    scene.add(exitGroup);
  }

  // Keys float and spin; doors are coloured glass panes across the corridor.
  const keyItems = [], doorItems = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = base[r][c];
    const k = KEYS.findIndex((x) => x.key === ch), d = KEYS.findIndex((x) => x.door === ch);
    if (k >= 0) {
      const color = new THREE.Color(KEYS[k].color);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.3 }));
      const light = new THREE.PointLight(color, 1.2, 2.2, 1.5);
      const item = new THREE.Group(); item.add(gem, light);
      item.position.set(c, 0.5, r);
      scene.add(item);
      keyItems.push({ index: k, r, c, item, gem });
    }
    if (d >= 0) {
      const color = new THREE.Color(KEYS[d].color);
      const across = cellAt(r, c - 1) !== 'x' && cellAt(r, c + 1) !== 'x';
      const pane = new THREE.Mesh(new THREE.BoxGeometry(across ? 0.1 : 1, WALL_H, across ? 1 : 0.1), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, transparent: true, opacity: 0.7, roughness: 0.2 }));
      pane.position.set(c, WALL_H / 2, r);
      scene.add(pane);
      doorItems.push({ index: d, r, c, pane });
    }
  }

  // Breadcrumbs for "give up": small glowing dots along the shortest path.
  let crumbs = null;
  const showPath = (cells) => {
    if (crumbs) scene.remove(crumbs);
    crumbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: theme.exit }), cells.length);
    cells.forEach(([r, c], i) => { tmp.position.set(c, 0.08, r); tmp.updateMatrix(); crumbs.setMatrixAt(i, tmp.matrix); });
    scene.add(crumbs);
  };

  // ---------- state ----------
  const firstFacing = () => {
    for (const f of [1, 2, 3, 0]) { const [dr, dc] = STEP[FACING[f]]; if (cellAt(startCell[0] + dr, startCell[1] + dc) !== 'x') return f; }
    return 0;
  };
  const state = { r: 0, c: 0, facing: 0, held: 0, steps: 0, log: [], seen: new Set(), started: 0, finished: false, gaveUp: false, path: null };
  const pose = { x: 0, z: 0, yaw: 0 };
  let tween = null;
  const queue = [];
  const listeners = {};
  const emit = (name, data) => listeners[name]?.forEach((fn) => fn(data));

  const yawOf = (f) => -f * (Math.PI / 2);
  function look() {
    // Mark what the player can see: straight down each corridor until a wall.
    const mark = (r, c) => state.seen.add(r * W + c);
    mark(state.r, state.c);
    for (const [dr, dc] of Object.values(STEP)) {
      for (let r = state.r, c = state.c, i = 0; i < 40; i++) {
        r += dr; c += dc;
        mark(r, c);
        if (cellAt(r, c) === 'x' || (KEYS.some((k) => k.door === cellAt(r, c)) && !doorOpen(cellAt(r, c)))) break;
      }
    }
  }
  const doorOpen = (ch) => { const d = KEYS.findIndex((k) => k.door === ch); return d >= 0 && (state.held & (1 << d)) !== 0; };

  function reset() {
    Object.assign(state, { r: startCell[0], c: startCell[1], facing: firstFacing(), held: 0, steps: 0, log: [], seen: new Set(), started: 0, finished: false });
    for (const k of keyItems) k.item.visible = true;
    for (const d of doorItems) { d.pane.visible = true; d.pane.position.y = WALL_H / 2; }
    Object.assign(pose, { x: state.c, z: state.r, yaw: yawOf(state.facing) });
    tween = null; queue.length = 0;
    look();
    emit('change', state);
  }

  function animate(to, ms, done) {
    const from = { ...pose };
    const dur = reduceMotion ? 1 : ms;
    // Turn the short way round.
    let dy = to.yaw - from.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    tween = { from, to: { ...to, yaw: from.yaw + dy }, t0: performance.now(), dur, done };
  }

  function bump(message) {
    const [dr, dc] = STEP[FACING[state.facing]];
    const back = { ...pose };
    animate({ x: pose.x + dc * 0.12, z: pose.z + dr * 0.12, yaw: pose.yaw }, 90, () => animate(back, 120, () => { tween = null; }));
    sound.bump();
    if (message) emit('toast', message);
  }

  function go(letter, speed) {
    const [dr, dc] = STEP[letter];
    const r = state.r + dr, c = state.c + dc;
    const ch = cellAt(r, c);
    if (ch === 'x') return bump();
    const door = KEYS.findIndex((k) => k.door === ch);
    if (door >= 0 && !(state.held & (1 << door))) return bump(`Cửa khóa ${KEYS[door].name}: cần chìa khóa ${KEYS[door].name}.`);
    if (!state.started && !opts.demo) state.started = performance.now();
    animate({ x: c, z: r, yaw: pose.yaw }, speed, () => {
      tween = null;
      state.r = r; state.c = c; state.steps++; state.log.push(letter);
      sound.step();
      const key = keyItems.find((k) => k.r === r && k.c === c && k.item.visible);
      if (key) {
        key.item.visible = false;
        state.held |= 1 << key.index;
        sound.key();
        emit('toast', `Đã nhặt chìa khóa ${KEYS[key.index].name}.`);
        for (const d of doorItems) if (d.index === key.index) { d.opening = performance.now(); sound.door(); }
      }
      look();
      if (ch === 'e' && !state.finished) {
        state.finished = true;
        sound.win();
        emit('win', { steps: state.steps, ms: state.started ? performance.now() - state.started : 0, moves: compactMoves(state.log.join('')), gaveUp: state.gaveUp });
      }
      emit('change', state);
      next();
    });
  }

  function turn(delta, speed) {
    state.facing = (state.facing + delta + 4) % 4;
    animate({ x: pose.x, z: pose.z, yaw: yawOf(state.facing) }, speed, () => { tween = null; emit('change', state); next(); });
  }

  function run(action) {
    const speed = action.speed ?? 170;
    if (action.type === 'left') return turn(-1, speed);
    if (action.type === 'right') return turn(1, speed);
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
  function next() { if (!tween && queue.length && !state.finishedStop) run(queue.shift()); }
  function push(action) {
    if (state.finished && !action.replay) return;
    if (queue.length < 3) queue.push(action);
    next();
  }

  const sound = opts.demo ? { step() {}, bump() {}, key() {}, door() {}, win() {} } : makeSound();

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
      if (k >= 1) { const done = tween.done; pose.yaw = tween.to.yaw; done?.(); }
    }
    const bob = reduceMotion || !tween ? 0 : Math.sin(now / 70) * 0.012;
    camera.position.set(pose.x, EYE + bob, pose.z);
    camera.rotation.y = pose.yaw;
    const t = now / 1000;
    if (!reduceMotion) {
      torch.intensity = (theme.ceiling ? 6 : 2.5) * (level.theme === 'castle' ? 0.92 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03 : 1);
      exitGroup.userData.spin?.forEach((m) => (m.rotation.y = t * 1.4));
      for (const k of keyItems) { k.gem.rotation.y = t * 2; k.item.position.y = 0.5 + Math.sin(t * 2.4 + k.c) * 0.06; }
    }
    for (const d of doorItems) {
      if (!d.opening) continue;
      const k = Math.min(1, (now - d.opening) / 700);
      d.pane.position.y = WALL_H / 2 + k * WALL_H;
      if (k >= 1) { d.pane.visible = false; d.opening = 0; }
    }
    renderer.render(scene, camera);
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
    state, base, W, H, startCell, exitCell, keyItems, doorItems, cellAt,
    on(name, fn) { (listeners[name] ??= []).push(fn); },
    input(type) { push({ type }); },
    replay(moves) { reset(); for (const m of moves) queue.push({ type: 'abs', move: m, speed: 150, replay: true }); next(); },
    reset,
    giveUp() { state.gaveUp = true; state.path = solve(level.map)?.cells ?? []; showPath(state.path); emit('change', state); },
    toggleSound: () => sound.toggle(),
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
  for (let r = 0; r < game.H; r++) for (let c = 0; c < game.W; c++) {
    if (!full && !game.state.seen.has(r * game.W + c)) continue;
    const ch = game.cellAt(r, c);
    const door = KEYS.findIndex((k) => k.door === ch);
    g.fillStyle = ch === 'x' ? theme.wall : door >= 0 && !(game.state.held & (1 << door)) ? KEYS[door].color : 'rgba(255,255,255,0.85)';
    g.fillRect(ox + c * cell, oy + r * cell, cell, cell);
  }
  for (const k of game.keyItems) if (k.item.visible && (full || game.state.seen.has(k.r * game.W + k.c))) {
    g.fillStyle = KEYS[k.index].color;
    g.beginPath(); g.arc(ox + (k.c + 0.5) * cell, oy + (k.r + 0.5) * cell, Math.max(2, cell * 0.38), 0, 7); g.fill();
  }
  if (game.exitCell && (full || game.state.seen.has(game.exitCell[0] * game.W + game.exitCell[1]))) {
    g.fillStyle = theme.exit;
    g.fillRect(ox + game.exitCell[1] * cell, oy + game.exitCell[0] * cell, cell, cell);
  }
  if (game.state.path?.length) {
    g.strokeStyle = theme.exit; g.lineWidth = Math.max(1, cell * 0.3); g.beginPath();
    game.state.path.forEach(([r, c], i) => g[i ? 'lineTo' : 'moveTo'](ox + (c + 0.5) * cell, oy + (r + 0.5) * cell));
    g.stroke();
  }
  // The player: an arrow pointing where they face.
  const cx = ox + (game.state.c + 0.5) * cell, cy = oy + (game.state.r + 0.5) * cell, a = game.state.facing * (Math.PI / 2);
  const s = Math.max(3, cell * 0.7);
  g.fillStyle = '#ffcf3a';
  g.beginPath();
  g.moveTo(cx + Math.sin(a) * s, cy - Math.cos(a) * s);
  g.lineTo(cx + Math.sin(a + 2.5) * s * 0.7, cy - Math.cos(a + 2.5) * s * 0.7);
  g.lineTo(cx + Math.sin(a - 2.5) * s * 0.7, cy - Math.cos(a - 2.5) * s * 0.7);
  g.fill();
}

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

  const update = () => {
    $('steps').textContent = `${game.state.steps} bước`;
    $('held').innerHTML = '';
    KEYS.forEach((k, i) => { if (game.state.held & (1 << i)) { const pill = document.createElement('i'); pill.className = 'pill k' + i; pill.title = 'Chìa ' + k.name; $('held').append(pill); } });
    if (showMini) drawMinimap(mini, game, theme, full || game.state.gaveUp);
  };
  game.on('change', update);
  game.on('toast', (text) => { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); });
  setInterval(() => { if (game.state.started && !game.state.finished) $('clock').textContent = fmt(performance.now() - game.state.started); }, 250);

  const shareText = (extra = '') => `Thử mê cung "${level.title}" trên ${level.brand}${extra}`;
  async function share(text, url) {
    try {
      if (navigator.share) { await navigator.share({ title: level.title, text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      game.state && $('toast') && (($('toast').textContent = 'Đã chép link, dán gửi bạn bè nhé.'), $('toast').classList.add('show'));
    } catch { /* the user closed the share sheet */ }
  }
  let lastWin = null;
  game.on('win', (w) => {
    lastWin = w;
    $('win-title').textContent = level.title;
    $('win-stats').textContent = `${w.steps} bước · ${fmt(w.ms)} · đường ngắn nhất ${level.shortest} bước${w.gaveUp ? ' · đã xem đường' : ''}`;
    const solution = new URL(level.link); solution.searchParams.set('moves', w.moves);
    $('win-moves').innerHTML = '';
    const a = document.createElement('a'); a.href = solution.pathname + solution.search; a.textContent = 'Link lời giải của bạn (người khác xem chạy lại được)';
    $('win-moves').append(a);
    const nextUrl = new URL(level.link);
    if (nextUrl.searchParams.has('seed')) { nextUrl.searchParams.set('seed', nextUrl.searchParams.get('seed') + '-' + Math.floor(Math.random() * 900 + 100)); $('next-level').href = nextUrl.pathname + nextUrl.search; }
    setTimeout(() => { $('win').hidden = false; }, reduceMotion ? 0 : 500);
  });

  const act = {
    map: () => { if (!showMini) { showMini = true; mini.hidden = false; } else if (!full) full = true; else { full = false; showMini = false; mini.hidden = true; } update(); },
    sound: (btn) => btn.setAttribute('aria-pressed', String(game.toggleSound())),
    giveup: () => { game.giveUp(); showMini = true; mini.hidden = false; update(); },
    share: () => share(lastWin ? shareText(`: mình thoát sau ${lastWin.steps} bước, bạn thử không?`) : shareText(', ai thoát nhanh hơn?'), level.link),
    restart: () => { $('win').hidden = true; game.reset(); },
    replay: () => { $('win').hidden = true; if (level.moves) game.replay([...level.moves]); canvas.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); },
  };
  document.addEventListener('click', (ev) => { const btn = ev.target.closest('[data-act]'); if (btn) act[btn.dataset.act]?.(btn); });

  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', (ev) => {
    if (ev.target.closest?.('input, textarea, select')) return;
    if (KEYMAP[ev.code]) { ev.preventDefault(); game.input(KEYMAP[ev.code]); }
    else if (ev.code === 'KeyM') act.map();
    else if (ev.code === 'KeyR') act.restart();
  });
  for (const btn of document.querySelectorAll('[data-key]')) btn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); game.input(btn.dataset.key); });
  // Swipe: up forward, down back, left and right turn; a tap steps forward.
  let touch = null;
  canvas.addEventListener('pointerdown', (ev) => { touch = { x: ev.clientX, y: ev.clientY }; canvas.focus(); });
  canvas.addEventListener('pointerup', (ev) => {
    if (!touch) return;
    const dx = ev.clientX - touch.x, dy = ev.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return ev.pointerType === 'touch' && game.input('up');
    game.input(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  });
  update();
  canvas.focus({ preventScroll: true });
  window.__maze = game; // read by the browser test
}

if (document.getElementById('game')) playPage();
