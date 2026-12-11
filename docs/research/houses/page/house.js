// The proposed house options, live: a rectangular house built from the settings the editor's Properties would carry
// (roof form and material, pitch, overhang, parapet, secret roof, rain goods, tank, solar, porch, balcony, door).
// A diagram of the parts and where they sit, not the game's renderer: colours are flat, the roof's surface is drawn
// by roofs.js. three.js from jsdelivr through the page's import map.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const ROOF_COL = { zinc: 0xa9adb0, rust: 0x8a5a3a, longspan: 0x9a3428, step: 0x701e26, seam: 0x2c2c32, stone: 0x3a3634, clay: 0xb05434, shingle: 0x4e443c, concrete: 0xb8b2a8 };

export function mountHouse(el, onInfo) {
  const W = () => el.clientWidth, H = () => el.clientHeight;
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(W(), H()); r.shadowMap.enabled = true;
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  el.appendChild(r.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfdbe4);
  const cam = new THREE.PerspectiveCamera(38, W() / H(), 0.1, 400); cam.position.set(19, 11, 21);
  const ctl = new OrbitControls(cam, r.domElement); ctl.target.set(0, 3, 0); ctl.enableDamping = true; ctl.maxPolarAngle = 1.52;
  scene.add(new THREE.HemisphereLight(0xdde8f2, 0x8a6a4a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(14, 22, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 }); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0xa8764e, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  let house = new THREE.Group(); scene.add(house);
  const mats = new Map();
  const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o })); return mats.get(k); };
  const box = (g, w, h, d, x, y, z, m, ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  const cyl = (g, rt, rb, h, x, y, z, m, seg = 20) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); c.castShadow = c.receiveShadow = true; g.add(c); return c; };
  // a mesh from triangles given as flat arrays of points
  const tris = (g, pts, m) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); geo.computeVertexNormals(); const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  const tube = (g, pts, rad, m) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0); const o = new THREE.Mesh(new THREE.TubeGeometry(c, pts.length * 8, rad, 10, false), m); o.castShadow = true; g.add(o); return o; };

  // the door's face, drawn on a canvas: the door shader's three families as a picture
  const doorTex = new Map();
  function doorCanvas(kind) {
    if (doorTex.has(kind)) return doorTex.get(kind);
    const c = document.createElement('canvas'); c.width = 256; c.height = 448; const x = c.getContext('2d');
    const bevel = (l, t, w, h, base, d) => { x.fillStyle = base; x.fillRect(l, t, w, h); x.strokeStyle = `rgba(255,255,255,${0.35 * d})`; x.lineWidth = 4; x.beginPath(); x.moveTo(l, t + h); x.lineTo(l, t); x.lineTo(l + w, t); x.stroke(); x.strokeStyle = `rgba(0,0,0,${0.45 * d})`; x.beginPath(); x.moveTo(l + w, t); x.lineTo(l + w, t + h); x.lineTo(l, t + h); x.stroke(); };
    if (kind === 'wood') {
      x.fillStyle = '#5a2e18'; x.fillRect(0, 0, 256, 448);
      for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(30,12,4,${0.08 + 0.1 * Math.random()})`; x.beginPath(); const xx = Math.random() * 256; x.moveTo(xx, 0); x.bezierCurveTo(xx + 8, 150, xx - 8, 300, xx + 4, 448); x.stroke(); }
      for (const [l, t, w, h] of [[28, 26, 88, 120], [140, 26, 88, 120], [28, 170, 88, 120], [140, 170, 88, 120], [28, 314, 88, 108], [140, 314, 88, 108]]) bevel(l, t, w, h, '#62341c', 1);
      x.fillStyle = '#c9a548'; x.fillRect(220, 230, 18, 6);
    } else if (kind === 'steel') {
      const g = x.createLinearGradient(0, 0, 256, 448); g.addColorStop(0, '#4a2a1c'); g.addColorStop(0.5, '#6e4128'); g.addColorStop(1, '#3a2016'); x.fillStyle = g; x.fillRect(0, 0, 256, 448);
      x.fillStyle = '#20120c'; x.fillRect(126, 0, 4, 448);
      for (const l of [14, 142]) { bevel(l, 18, 100, 150, '#7a4a2c', 1.2); bevel(l, 190, 100, 70, '#7a4a2c', 1.2); bevel(l, 280, 100, 150, '#7a4a2c', 1.2);
        x.strokeStyle = '#c69a5a'; x.lineWidth = 3; x.beginPath(); x.ellipse(l + 50, 93, 30, 52, 0, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.ellipse(l + 50, 355, 30, 52, 0, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = '#d8b060'; x.fillRect(104, 220, 18, 30); x.fillRect(134, 220, 18, 30);
    } else {
      x.fillStyle = '#2c3438'; x.fillRect(0, 0, 256, 448); x.fillStyle = '#4a6670'; x.fillRect(16, 16, 224, 416);
      x.strokeStyle = '#1a1a1a'; x.lineWidth = 6; for (let i = 1; i < 7; i++) { x.beginPath(); x.moveTo(16 + i * 32, 16); x.lineTo(16 + i * 32, 432); x.stroke(); }
      for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(16, 16 + i * 84); x.lineTo(240, 16 + i * 84); x.stroke(); }
      x.lineWidth = 3; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(128, 16 + 84 * i + 42, 30, 0, Math.PI * 2); x.stroke(); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; doorTex.set(kind, t); return t;
  }

  function build(s) {
    scene.remove(house); house.traverse((o) => o.geometry?.dispose()); house = new THREE.Group(); scene.add(house);
    const L = 13, D = 9.5, fh = 3.1, floors = s.floors, eave = fh * floors + 0.25;
    const wallM = M(s.wall), trim = M(0xf2efe8), roofM = M(ROOF_COL[s.roofMat] ?? 0x999999, { roughness: s.roofMat === 'zinc' ? 0.35 : 0.75, metalness: s.roofMat === 'zinc' ? 0.7 : 0.1, side: THREE.DoubleSide });
    // walls, a plinth, a band at each floor
    box(house, L, eave, D, 0, eave / 2, 0, wallM);
    box(house, L + 0.06, 0.45, D + 0.06, 0, 0.22, 0, M(0x8a8278));
    for (let f = 1; f < floors; f++) box(house, L + 0.1, 0.22, D + 0.1, 0, f * fh + 0.1, 0, trim);
    // windows: aluminium sliding, tinted, a burglar-proof grille
    for (let f = 0; f < floors; f++) for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
      if (f === 0 && side === 1 && i === 0) continue;
      const g = box(house, 1.5, 1.35, 0.06, i * 2.5, f * fh + 1.75, side * (D / 2 + 0.01), M(0x2e3f46, { roughness: 0.15, metalness: 0.5 }));
      box(house, 1.7, 0.1, 0.18, i * 2.5, f * fh + 1.03, side * (D / 2 + 0.06), trim);
      if (s.grilles) for (let k = -2; k <= 2; k++) box(house, 0.025, 1.35, 0.03, i * 2.5 + k * 0.3, f * fh + 1.75, side * (D / 2 + 0.06), M(0x1c1c1c));
    }
    // the front door
    const dw = s.door === 'steel' ? 1.6 : 1.0;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(dw, 2.25), new THREE.MeshStandardMaterial({ map: doorCanvas(s.door), roughness: s.door === 'steel' ? 0.35 : 0.7, metalness: s.door === 'steel' ? 0.6 : 0 }));
    door.position.set(0, 1.12 + 0.45, D / 2 + 0.02); house.add(door);
    box(house, dw + 0.2, 0.12, 0.14, 0, 2.27 + 0.45 + 0.06, D / 2 + 0.06, trim);
    // the roof
    const ov = s.overhang, info = [];
    const flatTop = s.form === 'flat' || s.form === 'secret';
    if (flatTop) {
      box(house, L, 0.2, D, 0, eave + 0.1, 0, M(0xb8b2a8));
      const ph = s.parapet; if (ph > 0) {
        for (const [w, d, x, z] of [[L + 0.1, 0.2, 0, D / 2 - 0.05], [L + 0.1, 0.2, 0, -D / 2 + 0.05], [0.2, D, L / 2 - 0.05, 0], [0.2, D, -L / 2 + 0.05, 0]]) box(house, w, ph, d, x, eave + 0.2 + ph / 2, z, wallM);
        // coping overhanging both faces
        for (const [w, d, x, z] of [[L + 0.3, 0.34, 0, D / 2 - 0.05], [L + 0.3, 0.34, 0, -D / 2 + 0.05], [0.34, D + 0.3, L / 2 - 0.05, 0], [0.34, D + 0.3, -L / 2 + 0.05, 0]]) box(house, w, 0.06, d, x, eave + 0.2 + ph + 0.03, z, trim);
        // scuppers through the parapet's foot
        for (const x of [-L / 4, L / 4]) box(house, 0.18, 0.12, 0.5, x, eave + 0.32, -D / 2 - 0.1, M(0x9aa0a4));
      }
      if (s.form === 'secret') {
        // a low hip inside the parapet: its ridge just under the coping, a box gutter all round behind the parapet
        const rise = Math.min(Math.tan(s.pitch * Math.PI / 180) * (D / 2 - 0.5), Math.max(0.3, ph - 0.05));
        hip(L - 1.0, D - 1.0, eave + 0.2, rise, 0, roofM);
        info.push(`hidden roof rises ${rise.toFixed(2)} m inside a ${ph.toFixed(2)} m parapet: ${rise < ph ? 'out of sight from the street' : 'ridge shows over the parapet'}`);
      }
    } else {
      const rise = Math.tan(s.pitch * Math.PI / 180) * (D / 2 + ov);
      if (s.form === 'hip') hip(L + 2 * ov, D + 2 * ov, eave, rise, ov, roofM, s);
      else gable(L + 2 * ov, D + 2 * ov, eave, rise, roofM, s);
      info.push(`ridge ${(eave + rise).toFixed(1)} m above the ground, eaves ${eave.toFixed(1)} m`);
      // fascia board all round
      if (s.fascia) for (const [w, d, x, z] of [[L + 2 * ov, 0.03, 0, D / 2 + ov], [L + 2 * ov, 0.03, 0, -D / 2 - ov], [0.03, D + 2 * ov, L / 2 + ov, 0], [0.03, D + 2 * ov, -L / 2 - ov, 0]]) box(house, w + (d > 0.1 ? 0 : 0.03), 0.22, d + (d > 0.1 ? 0.03 : 0), x, eave - 0.11 - ov * Math.tan(s.pitch * Math.PI / 180) * 0, z, M(0xf4f1ea));
      // gutters (a half-round or box section on brackets) and downpipes at the corners
      if (s.gutters) {
        const gm = M(s.gutterCol, { roughness: 0.5 });
        for (const z of [D / 2 + ov + 0.09, -D / 2 - ov - 0.09]) { const g = cyl(house, 0.075, 0.075, L + 2 * ov + 0.15, 0, eave - 0.18, z, gm, 16); g.rotation.z = Math.PI / 2; }
        if (s.form === 'hip') for (const x of [L / 2 + ov + 0.09, -L / 2 - ov - 0.09]) { const g = cyl(house, 0.075, 0.075, D + 2 * ov + 0.15, x, eave - 0.18, 0, gm, 16); g.rotation.x = Math.PI / 2; }
        for (const [x, z] of [[L / 2 + ov - 0.1, D / 2 + ov + 0.09], [-L / 2 - ov + 0.1, -D / 2 - ov - 0.09]]) {
          const zw = Math.sign(z) * (D / 2 + 0.07), xw = Math.sign(x) * (L / 2 - 0.15);
          tube(house, [[x, eave - 0.2, z], [x, eave - 0.45, z], [xw, eave - 0.75, zw], [xw, eave - 1.0, zw], [xw, 0.35, zw], [xw + Math.sign(x) * 0.25, 0.08, zw]], 0.05, gm);
        }
        info.push('gutters 150 mm on two or four eaves, two downpipes of 100 mm, onto the ground');
      }
    }
    // the water tank
    const tankM = M(s.tankNew ? 0x26282a : 0x3a3a36, { roughness: s.tankNew ? 0.35 : 0.85 });
    const tank = (x, y, z) => { cyl(house, 0.62, 0.62, 1.35, x, y + 0.68, z, tankM, 28); cyl(house, 0.3, 0.45, 0.14, x, y + 1.42, z, tankM, 28); };
    if (s.tank === 'roof' && flatTop) { const y = eave + 0.2; stand(1.4, 1.0, -L / 2 + 2.2, y, -D / 2 + 2); tank(-L / 2 + 2.2, y + 1.0, -D / 2 + 2); }
    if (s.tank === 'roof' && !flatTop) {
      // a tank house in the hip: a block box rising through the roof near the ridge, its own little hip on top
      const rise = Math.tan(s.pitch * Math.PI / 180) * (D / 2 + ov), top = eave + rise - 0.2;
      const tb = top + 1.0;
      box(house, 2.6, tb - eave, 2.6, -L / 4, eave + (tb - eave) / 2, -0.5, wallM);
      hip(3.1, 3.1, tb, 0.75, 0.25, roofM, s, [-L / 4, -0.5]);
      box(house, 1.2, 0.5, 0.04, -L / 4, tb - 0.45, -0.5 + 1.31, M(0x1c1c1c));
      info.push('tank house in the hip: a block box through the roof near the ridge, the tank inside on the slab, a louvred opening');
    }
    if (s.tank === 'tower') { stand(1.5, 4.2, L / 2 + 2.2, 0, -D / 2 + 1.0, true); tank(L / 2 + 2.2, 4.2, -D / 2 + 1.0); tank(L / 2 + 2.2 + 0.0, 4.2 + 1.5, -D / 2 + 1.0); }
    // solar panels: rails along the pitch on a sloped roof, tilted 10 degrees to the south on a flat one
    const n = s.solar;
    if (n > 0) {
      const pm = new THREE.MeshStandardMaterial({ color: 0x14182a, roughness: 0.2, metalness: 0.4 }), fm = M(0xc0c4c8, { metalness: 0.8, roughness: 0.3 });
      const cols = Math.min(n, 4), rows = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) {
        const cx = (i % cols - (cols - 1) / 2) * 1.1 + L / 6, ry = Math.floor(i / cols);
        const p = new THREE.Group(); box(p, 1.05, 0.035, 2.1, 0, 0, 0, fm); box(p, 0.99, 0.04, 2.04, 0, 0.004, 0, pm);
        if (flatTop) { p.rotation.x = -10 * Math.PI / 180; p.position.set(cx, eave + 0.2 + 0.45, 1.2 + ry * 2.4); }
        else { const a = s.pitch * Math.PI / 180, d0 = 1.2 + ry * 2.2; p.rotation.x = a; p.position.set(cx, eave + Math.tan(a) * (d0 + 1.05) + 0.12 - Math.tan(a) * 0.0, D / 2 + ov - d0 - 1.05 * Math.cos(a)); if (s.form === 'hip' && Math.abs(cx) > L / 2 - 2) continue; }
        house.add(p);
      }
      info.push(`${n} panels of 2.1 x 1.05 m (${(n * 0.45).toFixed(1)} kWp at 450 W)`);
    }
    // the porch
    const pz = D / 2;
    if (s.porch !== 'none') {
      const pw = s.porch === 'veranda' ? L : 4.2, pd = s.porch === 'car' ? 6 : 2.6, ph = fh;
      const px0 = s.porch === 'car' ? L / 2 - 3.2 : 0;
      box(house, pw, 0.35, pd, px0, 0.17, pz + pd / 2, M(0xd6d0c4));
      const ncol = s.porch === 'veranda' ? 6 : 2, cm = M(0xf2efe8);
      for (let i = 0; i < ncol; i++) {
        const x = px0 + (ncol === 1 ? 0 : (i / (ncol - 1) - 0.5) * (pw - 0.5));
        cyl(house, 0.17, 0.2, ph - 0.35, x, 0.35 + (ph - 0.35) / 2, pz + pd - 0.3, cm, 24);
        box(house, 0.5, 0.12, 0.5, x, ph - 0.06, pz + pd - 0.3, cm); box(house, 0.5, 0.2, 0.5, x, 0.45, pz + pd - 0.3, cm);
      }
      if (s.porch === 'portico') { box(house, pw + 0.4, 0.25, pd + 0.2, 0, ph + 0.12, pz + pd / 2, trim); gable(pw + 0.6, pd + 0.6, ph + 0.25, 1.2, roofM, s, [0, pz + pd / 2]); }
      else box(house, pw + 0.3, 0.22, pd + 0.2, px0, ph + 0.11, pz + pd / 2, trim);
      for (let k = 1; k <= 2; k++) box(house, Math.min(pw, 2.4), 0.17, 0.3, px0, 0.35 - k * 0.17 + 0.085, pz + pd + 0.15 * k * 2 - 0.15, M(0xd6d0c4));
      info.push({ portico: 'columned portico with its own gable', veranda: 'veranda the length of the front on six columns', car: 'car porch on two columns, a flat slab' }[s.porch]);
    }
    // the balcony (upper floor front)
    if (s.balcony !== 'none' && floors > 1) {
      const bw = 4.5, bd = 1.5, by = fh + 0.25, bx = -L / 2 + 3;
      box(house, bw, 0.2, bd, bx, by, pz + bd / 2, M(0xd6d0c4));
      box(house, bw, 0.1, 0.14, bx, by + 1.0, pz + bd - 0.07, trim);
      if (s.balcony === 'balusters') for (let i = 0; i < 22; i++) {
        const x = bx - bw / 2 + 0.12 + i * (bw - 0.24) / 21; const b = new THREE.Mesh(new THREE.LatheGeometry([[0.05, 0], [0.07, 0.1], [0.045, 0.3], [0.085, 0.55], [0.045, 0.75], [0.06, 0.85]].map(([a, b]) => new THREE.Vector2(a, b)), 12), trim);
        b.position.set(x, by + 0.1, pz + bd - 0.07); b.castShadow = true; house.add(b);
      }
      else if (s.balcony === 'steel') for (let i = 0; i < 30; i++) box(house, 0.02, 0.9, 0.02, bx - bw / 2 + 0.1 + i * (bw - 0.2) / 29, by + 0.55, pz + bd - 0.07, M(0x1a1a1a));
      else box(house, bw, 0.9, 0.06, bx, by + 0.55, pz + bd - 0.05, M(0x7e9aa6, { transparent: true, opacity: 0.45, roughness: 0.05 }));
      info.push(`balcony ${bw} x ${bd} m with ${s.balcony === 'balusters' ? 'precast vase balusters' : s.balcony === 'steel' ? 'a steel rail' : 'glass'}, rail at 1.0 m`);
    }
    onInfo?.(info);

    function stand(w, h, x, y, z, braced) {
      const sm = M(0x5c5c58, { metalness: 0.6, roughness: 0.6 });
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(house, 0.06, h, 0.06, x + dx * w / 2, y + h / 2, z + dz * w / 2, sm);
      box(house, w + 0.1, 0.06, w + 0.1, x, y + h, z, sm);
      if (braced) for (let k = 1; k < 3; k++) for (const ry of [0, Math.PI / 2]) { box(house, w, 0.05, 0.05, x, y + h * k / 3, z + w / 2, sm, ry); box(house, w, 0.05, 0.05, x, y + h * k / 3, z - w / 2, sm, ry); }
    }
    // a hipped roof over a rectangle (w along x, d along z), eaves at y, rise to the ridge; ridge and hip caps
    function hip(w, d, y, rise, _ov, m, opt = {}, at = [0, 0]) {
      const [ox, oz] = at, hx = w / 2, hz = d / 2, rr = Math.max(0, hx - hz);
      const A = [ox - hx, y, oz + hz], B = [ox + hx, y, oz + hz], C = [ox + hx, y, oz - hz], Dd = [ox - hx, y, oz - hz];
      const R1 = [ox - rr, y + rise, oz], R2 = [ox + rr, y + rise, oz];
      tris(house, [...quad(A, B, R2, R1), ...quad(C, Dd, R1, R2), B, C, R2, Dd, A, R1].flat ? [[...A], [...B], [...R2], [...A], [...R2], [...R1], [...C], [...Dd], [...R1], [...C], [...R1], [...R2], [...B], [...C], [...R2], [...Dd], [...A], [...R1]] : [], m);
      if (opt.caps !== false) {
        const cm = M(opt.roofMat === 'clay' ? 0xa04a2c : new THREE.Color(ROOF_COL[opt.roofMat] ?? 0x999999).multiplyScalar(0.85).getHex(), { roughness: 0.6 });
        const capLine = (p, q) => { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), len = a.distanceTo(b); const c = cyl(house, 0.11, 0.11, len, 0, 0, 0, cm, 10); c.position.copy(a.clone().add(b).multiplyScalar(0.5)); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); c.scale.set(1, 1, 0.6); };
        if (rr > 0.01) capLine(R1, R2);
        capLine(A, R1); capLine(Dd, R1); capLine(B, R2); capLine(C, R2);
      }
    }
    function gable(w, d, y, rise, m, opt = {}, at = [0, 0]) {
      const [ox, oz] = at, hx = w / 2, hz = d / 2;
      const A = [ox - hx, y, oz + hz], B = [ox + hx, y, oz + hz], C = [ox + hx, y, oz - hz], Dd = [ox - hx, y, oz - hz], R1 = [ox - hx, y + rise, oz], R2 = [ox + hx, y + rise, oz];
      tris(house, [A, B, R2, A, R2, R1, C, Dd, R1, C, R1, R2], m);
      tris(house, [Dd, A, R1, B, C, R2].map((p) => [p[0] * 0.985 + ox * 0.015, p[1], p[2]]), M(0xece6dc, { side: THREE.DoubleSide }));
    }
  }
  const ro = new ResizeObserver(() => { r.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); }); ro.observe(el);
  r.setAnimationLoop(() => { ctl.update(); r.render(scene, cam); });
  return { build };
}
