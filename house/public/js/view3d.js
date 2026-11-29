// Nhà Mơ 3D: the house built from the same plan the drawings use (walls, openings, stairs, slabs, roof, furniture).
import * as THREE from '/vendor/three.js?v=1';
import { ROOMS, WALLS, WALL_T, floorWalls } from '/js/core.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SKY = {
  day: { sky: '#bcd9ee', sun: '#fff4e0', sunI: 2.4, hemi: 1.1, ground: '#7d9a62', night: false },
  dusk: { sky: '#f0b98a', sun: '#ffb070', sunI: 1.6, hemi: 0.7, ground: '#6b7d55', night: false },
  night: { sky: '#121a2c', sun: '#8aa0d8', sunI: 0.25, hemi: 0.18, ground: '#2a3324', night: true },
};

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
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  const house = new THREE.Group(); // everything exported to .glb
  scene.add(house);

  // ---------- materials ----------
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const outerMat = mat(WALLS[plan.wall].color);
  const innerMat = mat('#f6f3ee');
  const slabMat = mat('#d9d4cb');
  const woodMat = mat('#9a6b43', { roughness: 0.7 });
  const darkWood = mat('#5b3b25', { roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#9cc6e6', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 0 });
  const metalMat = mat('#3a4048', { metalness: 0.6, roughness: 0.4 });
  const roofMat = mat('#b8573d', { roughness: 0.75 });
  const box = (w, h, d, material, x, y, z, parent) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(lotW + 60, lotD + 60), mat('#86a56a'));
  ground.rotation.x = -Math.PI / 2; ground.position.set(lotW / 2, -0.02, lotD / 2); ground.receiveShadow = true;
  scene.add(ground);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(lotW + 60, 7), mat('#4b4f55'));
  street.rotation.x = -Math.PI / 2; street.position.set(lotW / 2, -0.01, -5.5); street.receiveShadow = true;
  scene.add(street);
  box(lotW + 60, 0.12, 2, mat('#c9c3b6'), lotW / 2, 0.04, -1, scene); // sidewalk
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(lotW, lotD), mat('#a7b98f'));
  lot.rotation.x = -Math.PI / 2; lot.position.set(lotW / 2, 0, lotD / 2); lot.receiveShadow = true;
  scene.add(lot);

  // ---------- per floor ----------
  const levels = [];
  const labels = new THREE.Group();
  scene.add(labels);
  const nightLights = [];
  const stairsOf = (k) => plan.floors[k]?.find((r) => r.code === 'stairs');
  const flight = (r) => { const fw = Math.min(1.2, r.w); const n = Math.max(6, Math.round(H / 0.17)); const run = Math.min(r.d, n * 0.27); return { x0: r.x + r.w - fw, fw, n, run }; };
  const covered = (r, k) => {
    const above = plan.floors[k + 1] ?? [];
    let area = 0;
    for (const a of above) area += Math.max(0, Math.min(r.x + r.w, a.x + a.w) - Math.max(r.x, a.x)) * Math.max(0, Math.min(r.y + r.d, a.y + a.d) - Math.max(r.y, a.y));
    return area >= r.w * r.d * 0.95;
  };

  plan.floors.forEach((rooms, k) => {
    const level = new THREE.Group();
    const ceiling = new THREE.Group(); // hidden when this floor is shown cut open
    level.add(ceiling);
    house.add(level);
    levels.push({ level, ceiling });
    const e = k * H;

    // Floor plates; the opening above a flight is left out.
    const below = stairsOf(k - 1);
    for (const r of rooms) {
      const t = 0.12;
      const color = new THREE.Color(ROOMS[r.code].color).lerp(new THREE.Color('#ffffff'), 0.25);
      const m = mat(r.code === 'yard' ? '#8fb26f' : color);
      if (k > 0 && r.code === 'stairs' && below) {
        const f = flight(below);
        // Plate everywhere in the stair room except the opening above the flight from the floor below.
        const pieces = [[r.x, r.y, f.x0 - r.x, r.d], [f.x0, f.run + below.y, f.fw, r.y + r.d - (below.y + f.run)]];
        for (const [x, y, w, d] of pieces) if (w > 0.05 && d > 0.05) box(w, t, d, m, x + w / 2, e - t / 2 + 0.06, y + d / 2, level);
      } else {
        box(r.w, t, r.d, m, r.x + r.w / 2, e - t / 2 + 0.06, r.y + r.d / 2, level);
      }
      // Ceiling slab where nothing is built above (open rooms stay open to the sky).
      if (!ROOMS[r.code].open && !covered(r, k)) box(r.w + 0.2, 0.16, r.d + 0.2, slabMat, r.x + r.w / 2, e + H - 0.08, r.y + r.d / 2, ceiling);
    }

    // Walls with openings: solid pieces, lintels over doors, sills under windows, then the door or glass itself.
    for (const w of floorWalls(plan, k)) {
      const along = (u0, u1, y0, y1, material, thick) => {
        const len = u1 - u0, hgt = y1 - y0;
        if (len < 0.02 || hgt < 0.02) return null;
        const cx = w.horizontal ? w.x1 + (u0 + u1) / 2 : w.x1, cz = w.horizontal ? w.y1 : w.y1 + (u0 + u1) / 2;
        return box(w.horizontal ? len : thick, hgt, w.horizontal ? thick : len, material, cx, e + (y0 + y1) / 2, cz, level);
      };
      if (w.railing) {
        along(0, w.length, 0.95, 1.02, metalMat, 0.06);
        for (let u = 0; u <= w.length; u += 0.12) along(u, Math.min(u + 0.025, w.length), 0.06, 0.95, metalMat, 0.025);
        continue;
      }
      const thick = w.outer ? WALL_T.outer : WALL_T.inner;
      const material = w.outer ? outerMat : innerMat;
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
        from = u1;
      }
      along(from, w.length, 0, H, material, thick);
    }

    // Stairs: a straight flight up to the next floor along the right side of the stair room.
    const s = stairsOf(k);
    if (s && k < floors - 1) {
      const f = flight(s), rise = H / f.n, depth = f.run / f.n;
      for (let i = 0; i < f.n; i++) box(f.fw, rise * (i + 1), depth, mat('#cdbfa8'), f.x0 + f.fw / 2, e + (rise * (i + 1)) / 2, s.y + depth * (i + 0.5), level);
    }

    // Furniture: a few simple pieces so each room reads at a glance.
    for (const r of rooms) furnish(r, e, level);

    // Labels above the furniture.
    for (const r of rooms) {
      if (r.code === 'hall') continue;
      const l = textLabel(r.label);
      l.position.set(r.x + r.w / 2, e + 1.9, r.y + r.d / 2);
      l.userData.floor = k;
      labels.add(l);
      if (!ROOMS[r.code].open && nightLights.length < 14) {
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
        // Motorbikes, as most Vietnamese garages hold them; a car when the garage is big enough.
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
  const top = plan.floors[floors - 1] ?? [];
  const roof = new THREE.Group();
  house.add(roof);
  const enclosedTop = top.filter((r) => !ROOMS[r.code].open);
  if (enclosedTop.length) {
    const x0 = Math.min(...enclosedTop.map((r) => r.x)), x1 = Math.max(...enclosedTop.map((r) => r.x + r.w));
    const z0 = Math.min(...enclosedTop.map((r) => r.y)), z1 = Math.max(...enclosedTop.map((r) => r.y + r.d));
    const base = floors * H, w = x1 - x0, d = z1 - z0;
    if (plan.roof === 'flat') {
      for (const [bw, bd, bx, bz] of [[w, 0.15, x0 + w / 2, z0], [w, 0.15, x0 + w / 2, z1], [0.15, d, x0, z0 + d / 2], [0.15, d, x1, z0 + d / 2]]) box(bw, 0.9, bd, outerMat, bx, base + 0.45, bz, roof);
    } else if (plan.roof === 'gable') {
      const rise = Math.min(3, w * 0.35);
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 - 0.35, 0); shape.lineTo(0, rise); shape.lineTo(w / 2 + 0.35, 0); shape.lineTo(-w / 2 - 0.35, 0);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false }), roofMat);
      m.position.set(x0 + w / 2, base, z0 - 0.3);
      m.castShadow = true; roof.add(m);
    } else {
      const rise = Math.min(3, Math.min(w, d) * 0.4);
      const m = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4), roofMat);
      m.rotation.y = Math.PI / 4;
      m.scale.set(w + 0.7, rise, d + 0.7);
      m.position.set(x0 + w / 2, base + rise / 2, z0 + d / 2);
      m.castShadow = true; roof.add(m);
    }
  }

  // ---------- light, sky, camera ----------
  const hemi = new THREE.HemisphereLight('#ffffff', '#6b7d55', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(lotW / 2 - 18, 30, -14);
  sun.target.position.set(lotW / 2, 0, lotD / 2);
  sun.castShadow = true;
  const span = Math.max(lotW, lotD) * 0.8 + 6;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 120 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  function setTime(code) {
    const t = SKY[code] ?? SKY.day;
    scene.background = new THREE.Color(t.sky);
    scene.fog = new THREE.Fog(t.sky, 60, 220);
    sun.color.set(t.sun); sun.intensity = t.sunI;
    hemi.intensity = t.hemi; hemi.groundColor.set(t.ground);
    glassMat.emissiveIntensity = t.night ? 0.9 : 0;
    for (const p of nightLights) p.intensity = t.night ? 3.5 : 0;
  }
  setTime('day');

  const size = Math.max(lotW, lotD, floors * H);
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

  // Show the house cut open at one floor: hide what is above it and that floor's ceiling.
  function setFloor(which) {
    const n = which === 'all' ? floors : Number(which);
    levels.forEach(({ level, ceiling }, k) => { level.visible = k < n; ceiling.visible = which === 'all' || k < n - 1; });
    roof.visible = which === 'all';
    for (const l of labels.children) l.visible = labelsOn && (which === 'all' ? true : l.userData.floor === n - 1);
    if (which !== 'all') controls.target.set(lotW / 2, (n - 1) * H + 1, lotD / 2);
    else controls.target.copy(target);
  }
  let labelsOn = true;
  function setLabels(on) { labelsOn = on; for (const l of labels.children) l.visible = on; }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  let frames = 0;
  function frame() {
    controls.update();
    renderer.render(scene, camera);
    frames++;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setFloor, setTime, setLabels,
    stats: () => ({ frames, meshes: (() => { let n = 0; house.traverse((o) => { if (o.isMesh) n++; }); return n; })(), floors }),
    snapshot() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
    exportGlb() {
      return new Promise((resolve, reject) => new THREE.GLTFExporter().parse(house, (glb) => resolve(new Blob([glb], { type: 'model/gltf-binary' })), reject, { binary: true }));
    },
  };
}
