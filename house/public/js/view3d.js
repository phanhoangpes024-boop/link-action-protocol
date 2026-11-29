// Nhà Mơ 3D: the house built from the same plan the drawings use (walls, openings, stairs, slabs, roof, furniture,
// fence, pool, lift), with materials, a sun that follows the hour, and a walk-through mode.
import * as THREE from '/vendor/three.js?v=2';
import { OPTIONS, ROOMS, WALLS, WALL_T, floorWalls, stairFlights } from '/js/core.js';
import { roofShape } from '/js/roof.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- procedural textures (one canvas each, repeated in world metres) ----------
function canvasTex(draw, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const jitter = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, (Math.random() - 0.5) * k); return '#' + c.getHexString(); };
const TEX = {
  // Facades cover 1 x 1 m per repeat.
  brick: () => canvasTex((g, s) => { g.fillStyle = '#cdbfae'; g.fillRect(0, 0, s, s); const rows = 16, h = s / rows; for (let r = 0; r < rows; r++) for (let x = (r % 2) * -32; x < s; x += 64) { g.fillStyle = jitter('#a5583b', 0.12); g.fillRect(x + 2, r * h + 2, 60, h - 3); } }),
  stone: () => canvasTex((g, s) => { g.fillStyle = '#8f8a82'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 40) for (let x = -(y % 80); x < s; x += 70 + Math.random() * 40) { g.fillStyle = jitter('#b9b2a5', 0.18); g.fillRect(x + 3, y + 3, 64 + Math.random() * 30, 34); } }),
  wood: () => canvasTex((g, s) => { for (let x = 0; x < s; x += 32) { g.fillStyle = jitter('#8b5e3c', 0.1); g.fillRect(x, 0, 31, s); g.fillStyle = '#00000022'; g.fillRect(x + 31, 0, 1, s); } }),
  // Floors cover 1.2 x 1.2 m per repeat.
  tile: () => canvasTex((g, s) => { g.fillStyle = '#cfc8bc'; g.fillRect(0, 0, s, s); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = jitter('#ece6dc', 0.04); g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124); } }),
  floorwood: () => canvasTex((g, s) => { for (let y = 0; y < s; y += 22) { const off = Math.random() * s; for (const x of [off - s, off]) { g.fillStyle = jitter('#b88a5a', 0.12); g.fillRect(x, y, s, 21); } g.fillStyle = '#0000001a'; g.fillRect(0, y + 21, s, 1); } }),
  marble: () => canvasTex((g, s) => { g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, s, s); g.strokeStyle = '#c9c4bd'; g.globalAlpha = 0.5; for (let i = 0; i < 9; i++) { g.lineWidth = Math.random() * 2; g.beginPath(); let x = Math.random() * s, y = 0; g.moveTo(x, y); while (y < s) { x += (Math.random() - 0.5) * 40; y += 20; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#d8d4cd'; g.fillRect(0, 127, s, 1); g.fillRect(127, 0, 1, s); }),
  // Roofs cover 1 x 1 m per repeat; the colour is applied by the material.
  rooftile: () => canvasTex((g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let x = (r % 2) * 16; x < s + 32; x += 32) { const y = r * 32; g.fillStyle = `rgb(${Math.round(200 + Math.random() * 40)},${Math.round(200 + Math.random() * 40)},${Math.round(200 + Math.random() * 40)})`; g.beginPath(); g.ellipse(x, y + 26, 16, 26, 0, 0, Math.PI); g.fill(); g.fillStyle = '#00000030'; g.fillRect(x - 16, y + 30, 32, 2); } }),
  metal: () => canvasTex((g, s) => { for (let x = 0; x < s; x += 16) { const grad = g.createLinearGradient(x, 0, x + 16, 0); grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, '#bdbdbd'); grad.addColorStop(1, '#ffffff'); g.fillStyle = grad; g.fillRect(x, 0, 16, s); } }),
  slate: () => canvasTex((g, s) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, s, s); for (let r = 0; r < 10; r++) for (let x = (r % 2) * -20; x < s; x += 40) { const v = Math.round(190 + Math.random() * 60); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, r * 26 + 1, 38, 24); } }),
};

/** Make a BoxGeometry's UVs follow world metres so textures keep their size on every piece. */
function worldUV(geo, w, h, d, size) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x, -x, +y, -y, +z, -z
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, (uv.getX(k) * dims[f][0]) / size, (uv.getY(k) * dims[f][1]) / size);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Polygons (world points) as one mesh with flat normals and UVs in metres along each face. */
function polygonsGeometry(polys, size = 1) {
  const pos = [], uvs = [];
  for (const pts of polys) {
    const P = pts.map((p) => new THREE.Vector3(...p));
    const u = P[1].clone().sub(P[0]).normalize();
    const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize();
    const v = n.clone().cross(u);
    const uvOf = (p) => { const q = p.clone().sub(P[0]); return [q.dot(u) / size, q.dot(v) / size]; };
    for (let i = 1; i + 1 < P.length; i++) for (const p of [P[0], P[i], P[i + 1]]) { pos.push(p.x, p.y, p.z); uvs.push(...uvOf(p)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

function textLabel(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = '600 44px Segoe UI, Arial, sans-serif';
  const w = Math.ceil(g.measureText(text).width) + 40;
  c.width = w; c.height = 72;
  g.font = '600 44px Segoe UI, Arial, sans-serif';
  g.fillStyle = 'rgba(20,28,25,0.78)';
  g.beginPath(); g.roundRect(0, 0, w, 72, 30); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 20, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set((w / 72) * 0.6, 0.6, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Mount the house on a canvas. opts.demo: slow turntable, no controls UI. */
export function mountHouse(canvas, plan, opts = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const [lotW, lotD] = plan.lot;
  const H = plan.height, floors = plan.floors.length;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  camera.rotation.order = 'YXZ';
  const house = new THREE.Group(); // everything exported to .glb
  scene.add(house);

  // ---------- materials ----------
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const facade = plan.facade ?? 'paint';
  const outerMat = facade === 'paint' ? mat(WALLS[plan.wall].color) : mat('#ffffff', { map: TEX[facade]() });
  outerMat.userData.texSize = 1;
  const innerMat = mat('#f6f3ee');
  const slabMat = mat('#d9d4cb');
  const floorTex = { tile: TEX.tile, wood: TEX.floorwood, marble: TEX.marble }[plan.flooring ?? 'tile']();
  const floorMat = mat('#ffffff', { map: floorTex, roughness: plan.flooring === 'marble' ? 0.25 : 0.7 });
  floorMat.userData.texSize = 1.2;
  const woodMat = mat('#9a6b43', { roughness: 0.7 });
  const darkWood = mat('#5b3b25', { roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#9cc6e6', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 0 });
  const metalMat = mat('#3a4048', { metalness: 0.6, roughness: 0.4 });
  const concrete = mat('#cfcac2');
  const roofColor = OPTIONS.roof_color.colors[plan.roof_color ?? 'red'];
  const roofTex = { tile: TEX.rooftile, metal: TEX.metal, slate: TEX.slate }[plan.roof_material ?? 'tile']();
  const roofMat = mat(roofColor, { map: roofTex, roughness: plan.roof_material === 'metal' ? 0.45 : 0.8, metalness: plan.roof_material === 'metal' ? 0.35 : 0, side: THREE.DoubleSide });

  const box = (w, h, d, material, x, y, z, parent) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (material.userData?.texSize) worldUV(geo, w, h, d, material.userData.texSize);
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cyl = (rt, rb, h, material, x, y, z, parent, seg = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // ---------- ground, street, lot ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(lotW + 80, lotD + 80), mat('#86a56a'));
  ground.rotation.x = -Math.PI / 2; ground.position.set(lotW / 2, -0.02, lotD / 2); ground.receiveShadow = true;
  scene.add(ground);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(lotW + 80, 7), mat('#4b4f55'));
  street.rotation.x = -Math.PI / 2; street.position.set(lotW / 2, -0.01, -5.5); street.receiveShadow = true;
  scene.add(street);
  box(lotW + 80, 0.12, 2, mat('#c9c3b6'), lotW / 2, 0.04, -1, scene); // sidewalk
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(lotW, lotD), mat('#a7b98f'));
  lot.rotation.x = -Math.PI / 2; lot.position.set(lotW / 2, 0, lotD / 2); lot.receiveShadow = true;
  scene.add(lot);

  // ---------- per floor ----------
  const levels = [];
  const labels = new THREE.Group();
  scene.add(labels);
  const nightLights = [];
  const roomOf = (k, code) => plan.floors[k]?.find((r) => r.code === code);
  const byId = new Map(plan.floors.flat().map((r) => [r.id, r]));
  const covered = (r, k) => {
    const above = plan.floors[k + 1] ?? [];
    let area = 0;
    for (const a of above) area += Math.max(0, Math.min(r.x + r.w, a.x + a.w) - Math.max(r.x, a.x)) * Math.max(0, Math.min(r.y + r.d, a.y + a.d) - Math.max(r.y, a.y));
    return area >= r.w * r.d * 0.95;
  };
  const rectMinus = (r, hole) => {
    // A rectangle without a hole inside it, as up to four rectangles (plan metres).
    const out = [];
    const hx0 = Math.max(r.x, hole.x), hx1 = Math.min(r.x + r.w, hole.x + hole.w), hy0 = Math.max(r.y, hole.y), hy1 = Math.min(r.y + r.d, hole.y + hole.d);
    if (hx0 >= hx1 || hy0 >= hy1) return [r];
    out.push({ x: r.x, y: r.y, w: r.w, d: hy0 - r.y }, { x: r.x, y: hy1, w: r.w, d: r.y + r.d - hy1 }, { x: r.x, y: hy0, w: hx0 - r.x, d: hy1 - hy0 }, { x: hx1, y: hy0, w: r.x + r.w - hx1, d: hy1 - hy0 });
    return out.filter((q) => q.w > 0.05 && q.d > 0.05);
  };

  plan.floors.forEach((rooms, k) => {
    const level = new THREE.Group();
    const ceiling = new THREE.Group(); // hidden when this floor is shown cut open
    level.add(ceiling);
    house.add(level);
    levels.push({ level, ceiling });
    const e = k * H;

    // Floor plates with the chosen flooring; the hole above the flights from the floor below is left out.
    const below = roomOf(k - 1, 'stairs');
    const hole = below ? stairFlights(below, H, plan.stair_type).opening : null;
    for (const r of rooms) {
      const t = 0.12;
      const plate = r.code === 'yard' ? mat('#8fb26f') : ROOMS[r.code].open || r.code === 'garage' ? concrete : floorMat;
      const parts = k > 0 && hole && r.code === 'stairs' ? rectMinus(r, hole) : [r];
      for (const q of parts) box(q.w, t, q.d, plate, q.x + q.w / 2, e - t / 2 + 0.06, q.y + q.d / 2, level);
      if (!ROOMS[r.code].open && !covered(r, k)) box(r.w + 0.2, 0.16, r.d + 0.2, slabMat, r.x + r.w / 2, e + H - 0.08, r.y + r.d / 2, ceiling);
    }

    // Walls with openings, glass, doors; canopies (ô văng) over outside openings when asked.
    for (const w of floorWalls(plan, k)) {
      const along = (u0, u1, y0, y1, material, thick, shift = 0) => {
        const len = u1 - u0, hgt = y1 - y0;
        if (len < 0.02 || hgt < 0.02) return null;
        const cx = w.horizontal ? w.x1 + (u0 + u1) / 2 : w.x1 + shift, cz = w.horizontal ? w.y1 + shift : w.y1 + (u0 + u1) / 2;
        return box(w.horizontal ? len : thick, hgt, w.horizontal ? thick : len, material, cx, e + (y0 + y1) / 2, cz, level);
      };
      if (w.railing) {
        along(0, w.length, 0.95, 1.02, metalMat, 0.06);
        for (let u = 0; u <= w.length; u += 0.12) along(u, Math.min(u + 0.025, w.length), 0.06, 0.95, metalMat, 0.025);
        continue;
      }
      const thick = w.outer ? (plan.wallT ?? WALL_T).outer : (plan.wallT ?? WALL_T).inner;
      const material = w.outer ? outerMat : innerMat;
      // Which side is outside: the low side when the room there is missing or open.
      const lowRoom = w.a ? byId.get(w.a) : null;
      const outSign = !lowRoom || ROOMS[lowRoom.code].open ? -1 : 1;
      let from = 0;
      for (const o of [...w.openings].sort((a, b) => a.at - b.at)) {
        const u0 = o.at - o.width / 2, u1 = o.at + o.width / 2;
        along(from, u0, 0, H, material, thick);
        along(u0, u1, o.top, H, material, thick);
        if (o.kind === 'window') {
          along(u0, u1, 0, o.sill, material, thick);
          along(u0, u1, o.sill, o.top, glassMat, 0.03);
          along(u0, u1, o.sill - 0.04, o.sill, darkWood, thick + 0.04);
        } else if (o.kind === 'glass') along(u0, u1, 0.06, o.top, glassMat, 0.03);
        else if (o.kind === 'garage') along(u0, u1, 0.06, o.top, mat('#9da3aa', { metalness: 0.4 }), 0.05);
        else along(u0 + (o.kind === 'front' ? 0 : 0.05), u1, 0.06, o.top, o.kind === 'front' ? darkWood : woodMat, 0.05);
        if (plan.canopy === 'yes' && w.outer && o.kind !== 'door') along(u0 - 0.2, u1 + 0.2, o.top + 0.12, o.top + 0.2, concrete, 0.6, outSign * 0.4);
        from = u1;
      }
      along(from, w.length, 0, H, material, thick);
    }

    // Stairs: straight or U with a half landing, from the shared layout the drawings use.
    const s = roomOf(k, 'stairs');
    if (s && k < floors - 1) {
      const st = stairFlights(s, H, plan.stair_type);
      const stepMat = mat('#cdbfa8');
      for (const f of st.flights) {
        const n = Math.round((st.steps * (f.to - f.from))), rise = (H * (f.to - f.from)) / n, depth = f.d / n;
        for (let i = 0; i < n; i++) {
          const z = f.up > 0 ? f.y + depth * (i + 0.5) : f.y + f.d - depth * (i + 0.5);
          const top = H * f.from + rise * (i + 1);
          box(f.w, top, depth, stepMat, f.x + f.w / 2, e + top / 2, z, level);
        }
      }
      if (st.landing) { const L = st.landing; box(L.w, 0.15, L.d, stepMat, L.x + L.w / 2, e + H * L.at - 0.075, L.y + L.d / 2, level); }
    }

    // Lift: a glass shaft on every floor, the cabin on the ground floor.
    const lift = roomOf(k, 'elevator');
    if (lift) {
      box(lift.w - 0.3, H - 0.1, lift.d - 0.3, mat('#a9c3d6', { transparent: true, opacity: 0.35, roughness: 0.1 }), lift.x + lift.w / 2, e + H / 2, lift.y + lift.d / 2, level);
      if (k === 0) box(lift.w - 0.5, 2.3, lift.d - 0.5, mat('#b8bcc2', { metalness: 0.6, roughness: 0.3 }), lift.x + lift.w / 2, e + 1.21, lift.y + lift.d / 2, level);
    }

    for (const r of rooms) furnish(r, e, level);

    for (const r of rooms) {
      if (r.code === 'hall' && !r.custom) continue; // plain halls stay unlabelled; a drawing's own name shows
      const l = textLabel(r.label);
      l.position.set(r.x + r.w / 2, e + 1.9, r.y + r.d / 2);
      l.userData.floor = k;
      labels.add(l);
      if (!ROOMS[r.code].open && nightLights.length < 16) {
        const p = new THREE.PointLight('#ffd59a', 0, Math.max(r.w, r.d) * 1.6, 1.6);
        p.position.set(r.x + r.w / 2, e + H - 0.5, r.y + r.d / 2);
        level.add(p);
        nightLights.push(p);
      }
    }
  });

  function furnish(r, e, parent) {
    const cx = r.x + r.w / 2, cz = r.y + r.d / 2, back = r.y + r.d - 0.2;
    const fits = (w, d) => r.w >= w + 0.4 && r.d >= d + 0.4;
    switch (r.code) {
      case 'bedroom':
        if (fits(1.6, 2)) {
          box(1.6, 0.42, 2, mat('#e9e4da'), cx, e + 0.27, back - 1.05, parent);
          box(1.6, 0.9, 0.08, darkWood, cx, e + 0.5, back - 0.02, parent);
          box(1.5, 0.12, 0.45, mat('#ffffff'), cx, e + 0.54, back - 0.32, parent);
          box(1.5, 0.08, 1.2, mat('#8fb3d9'), cx, e + 0.51, back - 1.35, parent);
        }
        if (r.w >= 3) box(0.6, 2, Math.min(1.8, r.d - 1), woodMat, r.x + 0.4, e + 1.06, cz, parent);
        break;
      case 'living':
        if (fits(2.2, 2)) {
          box(2.2, 0.45, 0.9, mat('#6f8f86'), cx, e + 0.28, back - 0.5, parent);
          box(2.2, 0.45, 0.2, mat('#5f7e75'), cx, e + 0.65, back - 0.12, parent);
          box(1.1, 0.4, 0.6, woodMat, cx, e + 0.26, back - 1.6, parent);
          box(1.6, 0.5, 0.4, darkWood, cx, e + 0.31, r.y + 0.35, parent);
          box(1.3, 0.75, 0.05, mat('#15181c'), cx, e + 1.0, r.y + 0.3, parent);
        }
        break;
      case 'kitchen':
        if (r.d > 1.6) {
          box(0.6, 0.9, r.d - 0.6, mat('#e8e2d8'), r.x + 0.4, e + 0.51, cz, parent);
          box(0.62, 0.04, r.d - 0.58, mat('#3c3f44'), r.x + 0.4, e + 0.98, cz, parent);
          box(0.7, 1.8, 0.7, mat('#d6d9dd', { metalness: 0.3 }), r.x + r.w - 0.5, e + 0.96, back - 0.35, parent);
        }
        break;
      case 'dining':
        if (fits(1.6, 1.6)) {
          box(1.6, 0.06, 0.9, woodMat, cx, e + 0.78, cz, parent);
          for (const [dx, dz] of [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0.6], [0.5, 0.6]]) box(0.42, 0.45, 0.42, darkWood, cx + dx, e + 0.29, cz + dz, parent);
        }
        break;
      case 'bath':
        box(0.4, 0.4, 0.6, mat('#ffffff'), r.x + 0.35, e + 0.26, back - 0.3, parent);
        if (r.w > 1.2) box(0.5, 0.85, 0.4, mat('#f2f2f2'), r.x + r.w - 0.4, e + 0.49, back - 0.25, parent);
        break;
      case 'garage': {
        if (r.w >= 3 && r.d >= 4.6) {
          const car = new THREE.Group();
          box(1.8, 0.7, 4.2, mat('#b33a3a', { metalness: 0.5, roughness: 0.4 }), 0, 0.55, 0, car);
          box(1.6, 0.55, 2.1, mat('#2f3640', { metalness: 0.3 }), 0, 1.15, 0.2, car);
          for (const [dx, dz] of [[-0.85, -1.3], [0.85, -1.3], [-0.85, 1.3], [0.85, 1.3]]) { const wh = cyl(0.32, 0.32, 0.22, mat('#1b1d20'), dx, 0.32, dz, car); wh.rotation.z = Math.PI / 2; }
          car.position.set(cx, e + 0.06, cz);
          parent.add(car);
        } else {
          for (let i = 0; i < Math.min(3, Math.floor(r.w / 0.9)); i++) {
            const bike = new THREE.Group();
            box(0.25, 0.45, 1.5, mat(['#c23b3b', '#2f6db3', '#2b2b2b'][i % 3], { metalness: 0.4 }), 0, 0.55, 0, bike);
            for (const dz of [-0.6, 0.6]) { const wh = cyl(0.27, 0.27, 0.1, mat('#1b1d20'), 0, 0.28, dz, bike); wh.rotation.z = Math.PI / 2; }
            bike.position.set(r.x + 0.6 + i * 0.9, e + 0.06, cz);
            parent.add(bike);
          }
        }
        break;
      }
      case 'worship':
        if (fits(1.6, 0.6)) {
          box(1.6, 0.95, 0.6, mat('#7a2e1f', { roughness: 0.5 }), cx, e + 0.53, back - 0.3, parent);
          box(1.2, 0.5, 0.35, mat('#a8452e'), cx, e + 1.25, back - 0.2, parent);
          box(0.3, 0.3, 0.3, mat('#d4a843', { metalness: 0.6 }), cx, e + 1.16, back - 0.5, parent);
        }
        break;
      case 'office':
        if (fits(1.4, 1.2)) { box(1.4, 0.05, 0.7, woodMat, cx, e + 0.76, back - 0.4, parent); box(0.5, 0.5, 0.5, metalMat, cx, e + 0.31, back - 1.05, parent); }
        break;
      case 'laundry':
        box(0.6, 0.85, 0.6, mat('#f4f4f4'), r.x + 0.45, e + 0.49, back - 0.35, parent);
        break;
      case 'storage':
        for (let i = 0; i < 3; i++) box(0.5, 0.4, 0.4, mat('#c9a77b'), r.x + 0.4, e + 0.26 + i * 0.41, back - 0.3, parent);
        break;
      case 'pool':
        // Water a little below the deck, with a coping all round.
        box(r.w, 0.1, r.d, mat('#e9e4da'), cx, e + 0.05, cz, parent);
        box(Math.max(0.5, r.w - 0.5), 0.06, Math.max(0.5, r.d - 0.5), new THREE.MeshStandardMaterial({ color: '#3aa0d8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85, emissive: new THREE.Color('#0b4f73'), emissiveIntensity: 0.3 }), cx, e + 0.09, cz, parent);
        break;
      case 'balcony':
      case 'terrace':
        for (let i = 0; i < Math.min(4, Math.floor(r.w / 1.2)); i++) {
          const x = r.x + 0.5 + i * 1.2;
          cyl(0.16, 0.12, 0.3, mat('#b7653f'), x, e + 0.21, r.y + 0.3, parent);
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mat('#4f8a3b'));
          leaf.position.set(x, e + 0.62, r.y + 0.3); leaf.castShadow = true; parent.add(leaf);
        }
        break;
      case 'yard':
        if (r.w >= 2 && r.d >= 1.6) {
          cyl(0.12, 0.16, 1.6, mat('#6b4a2f'), r.x + r.w - 1, e + 0.86, cz, parent);
          const crown = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), mat('#3f7d3a'));
          crown.position.set(r.x + r.w - 1, e + 2.1, cz); crown.castShadow = true; parent.add(crown);
        }
        break;
      default:
    }
  }

  // ---------- roof ----------
  const roof = new THREE.Group();
  house.add(roof);
  const shape = roofShape(plan);
  if (shape) {
    const fp = shape.footprint;
    if (plan.roof === 'flat' || !shape.faces.length) {
      for (const [bw, bd, bx, bz] of [[fp.w, 0.15, fp.x0 + fp.w / 2, fp.z0], [fp.w, 0.15, fp.x0 + fp.w / 2, fp.z1], [0.15, fp.d, fp.x0, fp.z0 + fp.d / 2], [0.15, fp.d, fp.x1, fp.z0 + fp.d / 2]]) box(bw, 0.9, bd, outerMat, bx, fp.base + 0.45, bz, roof);
    } else {
      const slopes = new THREE.Mesh(polygonsGeometry(shape.faces.filter((f) => f.kind === 'roof').map((f) => f.pts), 1), roofMat);
      slopes.castShadow = true; slopes.receiveShadow = true;
      roof.add(slopes);
      const ends = shape.faces.filter((f) => f.kind === 'wall').map((f) => f.pts);
      if (ends.length) {
        const endMat = outerMat.clone(); endMat.side = THREE.DoubleSide;
        const m = new THREE.Mesh(polygonsGeometry(ends, 1), endMat);
        m.castShadow = true; roof.add(m);
      }
      // Ridge and hip caps.
      for (const [p, q] of shape.lines) {
        const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), len = a.distanceTo(b);
        if (len < 0.05) continue;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), mat(roofColor, { roughness: 0.6 }));
        cap.position.copy(a.clone().add(b).multiplyScalar(0.5));
        cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        roof.add(cap);
      }
    }
  }

  // ---------- fence, gate and driveway ----------
  const ground1 = plan.floors[0] ?? [];
  const builtAt = (x, z) => ground1.some((r) => !ROOMS[r.code].open && x > r.x - 0.05 && x < r.x + r.w + 0.05 && z > r.y - 0.05 && z < r.y + r.d + 0.05);
  const garage = ground1.find((r) => r.code === 'garage');
  const entrance = garage ?? ground1.filter((r) => !ROOMS[r.code].open).sort((p, q) => p.y - q.y)[0];
  if (plan.fence && plan.fence !== 'none') {
    const tall = plan.fence === 'full' ? 1.8 : 1.0;
    const gateW = garage ? Math.min(3.2, garage.w - 0.4) : 1.6;
    const gateX = entrance ? entrance.x + entrance.w / 2 : lotW / 2;
    const fenceMat = plan.facade === 'paint' ? outerMat : mat(WALLS[plan.wall].color);
    const piece = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.2) return;
      const alongX = Math.abs(z1 - z0) < 0.01;
      const base = plan.fence === 'full' ? 0.5 : tall;
      box(alongX ? len : 0.15, base, alongX ? 0.15 : len, fenceMat, (x0 + x1) / 2, base / 2, (z0 + z1) / 2, scene);
      if (plan.fence === 'full') {
        for (let u = 0; u <= len; u += 0.14) box(0.03, tall - base, 0.03, metalMat, alongX ? x0 + u : x0, base + (tall - base) / 2, alongX ? z0 : z0 + u, scene);
        for (let u = 0; u <= len + 0.01; u += 2.5) box(0.3, tall + 0.1, 0.3, fenceMat, alongX ? x0 + Math.min(u, len) : x0, (tall + 0.1) / 2, alongX ? z0 : z0 + Math.min(u, len), scene);
      }
    };
    // Front line, with the gate opening in front of the entrance; side lines along the open yard.
    const gate0 = gateX - gateW / 2, gate1 = gateX + gateW / 2;
    const run = (from, to, at, horizontal) => {
      let start = null;
      for (let u = from; u <= to + 1e-6; u += 0.25) {
        const x = horizontal ? u : at, z = horizontal ? at : u;
        const open = !builtAt(x, horizontal ? 0.1 : z) && !(horizontal && u > gate0 && u < gate1);
        if (open && start === null) start = u;
        if ((!open || u + 0.25 > to + 1e-6) && start !== null) { const end = open ? to : u; horizontal ? piece(start, at, end, at) : piece(at, start, at, end); start = null; }
      }
    };
    run(0, lotW, 0, true);
    run(0, lotD, 0, false);
    run(0, lotD, lotW, false);
    if (plan.fence === 'full' && !builtAt(gateX, 0.1)) for (let u = gate0; u < gate1; u += 0.12) box(0.035, 1.6, 0.035, metalMat, u, 0.85, 0, scene);
  }
  if (garage && garage.y > 0.5) box(Math.min(3, garage.w - 0.4), 0.04, garage.y + 2, mat('#9b968d'), garage.x + garage.w / 2, 0.03, (garage.y - 2) / 2, scene);

  // ---------- light, sky, camera ----------
  const hemi = new THREE.HemisphereLight('#ffffff', '#6b7d55', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  const span = Math.max(lotW, lotD) * 0.8 + 8;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 160 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.target.position.set(lotW / 2, 0, lotD / 2);
  scene.add(sun, sun.target);
  const sky = new THREE.Color();
  // The sun moves east to west over the day (east is +x); before 6 and after 18 it is night and the rooms light up.
  function setHour(hour) {
    const h = Math.max(4, Math.min(21, Number(hour)));
    const k = (h - 6) / 12, angle = Math.PI * Math.min(1, Math.max(0, k));
    const elev = Math.sin(angle), day = h >= 6 && h <= 18;
    sun.position.set(lotW / 2 + Math.cos(angle) * 45, Math.max(2, elev * 40), lotD / 2 - 20);
    sun.intensity = day ? 0.4 + elev * 2.4 : 0.15;
    sun.color.set(elev < 0.35 && day ? '#ffb070' : day ? '#fff4e0' : '#8aa0d8');
    const noon = new THREE.Color('#bcd9ee'), dusk = new THREE.Color('#f0b98a'), night = new THREE.Color('#121a2c');
    if (!day) sky.copy(night); else sky.copy(dusk).lerp(noon, Math.min(1, elev / 0.6));
    scene.background = sky.clone();
    scene.fog = new THREE.Fog(sky.getHex(), 70, 260);
    hemi.intensity = day ? 0.35 + elev * 0.8 : 0.18;
    glassMat.emissiveIntensity = day ? 0 : 0.9;
    for (const p of nightLights) p.intensity = day ? 0 : 3.5;
  }
  const setTime = (code) => setHour({ day: 11, dusk: 17.5, night: 20 }[code] ?? 11);
  setHour(opts.hour ?? 10);

  const roofTop = shape ? shape.top : 0;
  const size = Math.max(lotW, lotD, floors * H + roofTop);
  const target = new THREE.Vector3(lotW / 2, Math.min(floors * H, 8) / 2, lotD / 2);
  camera.position.set(lotW / 2 + size * 0.62, floors * H + size * 0.42, -size * 0.55);
  camera.lookAt(target);
  const controls = new THREE.OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = !reduceMotion;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 3;
  controls.maxDistance = size * 4;
  controls.autoRotate = !!opts.demo && !reduceMotion;
  controls.autoRotateSpeed = 0.6;
  if (opts.demo) controls.enableZoom = false;
  controls.update();

  let labelsOn = true;
  function setFloor(which) {
    const n = which === 'all' ? floors : Number(which);
    levels.forEach(({ level, ceiling }, k) => { level.visible = k < n; ceiling.visible = which === 'all' || k < n - 1; });
    roof.visible = which === 'all';
    for (const l of labels.children) l.visible = labelsOn && (which === 'all' ? true : l.userData.floor === n - 1);
    if (which !== 'all') controls.target.set(lotW / 2, (n - 1) * H + 1, lotD / 2);
    else controls.target.copy(target);
  }
  function setLabels(on) { labelsOn = on; for (const l of labels.children) l.visible = on; }

  // ---------- walk-through: eye height 1.6 m, keys or buttons to move, drag to look ----------
  const walk = { on: false, yaw: 0, pitch: 0, keys: new Set(), push: 0, floor: 0 };
  let saved = null;
  function setWalk(on, floor = 1) {
    walk.on = on;
    controls.enabled = !on;
    if (on) {
      saved = { pos: camera.position.clone(), target: controls.target.clone() };
      walk.floor = Math.max(0, Math.min(floors - 1, floor - 1));
      const rooms = plan.floors[walk.floor];
      const start = rooms.find((r) => r.code === 'living') ?? rooms.find((r) => r.code === 'hall') ?? rooms.find((r) => !ROOMS[r.code].open) ?? rooms[0];
      camera.position.set(start.x + start.w / 2, walk.floor * H + 1.6, start.y + 0.6);
      walk.yaw = Math.PI; walk.pitch = 0; // facing away from the street, into the house
      levels.forEach(({ level, ceiling }) => { level.visible = true; ceiling.visible = true; });
      roof.visible = true;
      for (const l of labels.children) l.visible = labelsOn && l.userData.floor === walk.floor;
    } else if (saved) {
      camera.position.copy(saved.pos); controls.target.copy(saved.target);
      setFloor('all');
    }
  }
  canvas.addEventListener('pointerdown', (ev) => { if (!walk.on) return; walk.drag = { x: ev.clientX, y: ev.clientY }; canvas.setPointerCapture(ev.pointerId); });
  canvas.addEventListener('pointermove', (ev) => {
    if (!walk.on || !walk.drag) return;
    walk.yaw -= (ev.clientX - walk.drag.x) * 0.005; walk.pitch = Math.max(-0.9, Math.min(0.9, walk.pitch - (ev.clientY - walk.drag.y) * 0.004));
    walk.drag = { x: ev.clientX, y: ev.clientY };
  });
  canvas.addEventListener('pointerup', () => { walk.drag = null; });
  addEventListener('keydown', (ev) => { if (walk.on && /^(Arrow|Key[WASD])/.test(ev.code)) { walk.keys.add(ev.code); ev.preventDefault(); } });
  addEventListener('keyup', (ev) => walk.keys.delete(ev.code));

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  let frames = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (walk.on) {
      const k = walk.keys;
      const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + walk.push;
      const turn = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
      walk.yaw += turn * dt * 1.6;
      camera.position.x -= Math.sin(walk.yaw) * fwd * dt * 2.4;
      camera.position.z -= Math.cos(walk.yaw) * fwd * dt * 2.4;
      camera.position.x = Math.max(0.2, Math.min(lotW - 0.2, camera.position.x));
      camera.position.z = Math.max(-3, Math.min(lotD - 0.2, camera.position.z));
      camera.rotation.set(walk.pitch, walk.yaw, 0);
    } else controls.update();
    renderer.render(scene, camera);
    frames++;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setFloor, setTime, setHour, setLabels, setWalk,
    walkPush: (v) => { walk.push = v; },
    stats: () => ({ frames, meshes: (() => { let n = 0; house.traverse((o) => { if (o.isMesh) n++; }); return n; })(), floors, roof: plan.roof, walking: walk.on }),
    snapshot() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
    exportGlb() {
      return new Promise((resolve, reject) => new THREE.GLTFExporter().parse(house, (glb) => resolve(new Blob([glb], { type: 'model/gltf-binary' })), reject, { binary: true }));
    },
  };
}
