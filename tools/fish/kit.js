// The page tools/fish/kit.mjs opens: the kit's own fish-kit.js, as it came, with what it keeps to itself handed out (one line put
// after it as it is served; the file is not changed). It gives the prepared meshes, pictures and swimming values, and draws the
// kit's own fish for ours to be laid beside.
import * as THREE from 'three';
import * as kit from '/kit/fish-kit.js';

const { KIT } = kit;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(renderer.domElement);
const loaded = new Set();
async function load(ids) {
  const want = ids.filter((id) => !loaded.has(id));
  if (want.length) await kit.loadFish('/kit/fish/', want);
  for (const id of want) { if (!KIT.assets.get(id)) throw new Error(`${id} did not load`); loaded.add(id); }
}

/** numbers as text the tool can take (base 64) */
const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** a texture's pixels as they are (rgba, row 0 first), at its own size */
function pixels(t) {
  const im = t.image, c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  return { w: c.width, h: c.height, data: b64(g.getImageData(0, 0, c.width, c.height).data) };
}
const plain = (u) => Object.fromEntries(Object.entries(u).filter(([, v]) => v && v.value != null && !v.value.isTexture).map(([k, v]) => {
  const x = v.value, f = (y) => (typeof y === 'number' ? y : y.isColor ? [y.r, y.g, y.b] : y.toArray ? y.toArray() : null);
  return [k, Array.isArray(x) ? x.map(f) : f(x)];
}));

/** a kind's prepared mesh with every number a vertex has, its picture, and what the kit knows of it */
async function prep(id) {
  await load([id]);
  const a = KIT.assets.get(id), g = a.hi, attrs = {};
  for (const [k, v] of Object.entries(g.attributes)) {
    const n = v.count * v.itemSize, d = new Float32Array(n);
    for (let i = 0; i < v.count; i++) for (let j = 0; j < v.itemSize; j++) d[i * v.itemSize + j] = v.getComponent(i, j);
    attrs[k] = { size: v.itemSize, data: b64(d) };
  }
  const f = kit.createFish(id), info = f.info;
  return { id, attrs, index: b64(Uint32Array.from(g.index.array)), map: pixels(a.map), swim: a.swim, foldMax: a.foldMax, still: a.still, mouth: a.mouth, gill: a.gill, eye: a.eye, headMap: a.headMap,
    params: f.p, typicalCm: info.typicalCm, en: info.en, breath: KIT.MOUTH_BREATH[id] ?? null, gillOpen: KIT.GILL_OPEN[id] ?? 1, uniforms: plain(f.mesh.uniforms) };
}
/** the head's two pictures (the gills under the cover, and the cover) */
async function head(id) { await load([id]); const p = KIT.assets.get(id).photos; return p ? { head: pixels(p.head), cover: pixels(p.cover) } : null; }

/** what the kit's own actor sets its shader to, swimming steadily: `length` (m), at `speed` (m/s) turning `turn` (rad/s), in `motion` */
async function steady(id, length, speed, turn = 0, motion = 'swim', seconds = 12) {
  await load([id]);
  const f = kit.createFish(id, length * 100);
  f.setMotion(motion);
  if (motion === 'swim' || motion === 'power' || motion === 'turn') f.drive = { speed, turnRate: turn };
  for (let t = 0; t < seconds; t += 1 / 60) { f.bursting = true; f.gaitT = 1; f.update(1 / 60); }
  return plain(f.mesh.uniforms);
}

/** the kit's fish from the side (or `yaw`, `pitch` degrees round), `t` seconds in, in the kit's own light */
async function shot(items, W, H, o = {}) {
  await load(items.map((i) => i.id));
  const cols = o.cols ?? 1, rows = Math.ceil(items.length / cols), cw = W / cols, ch = H / rows;
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.autoClear = false; renderer.setScissorTest(true);
  renderer.setClearColor(o.back ?? 0x3f7488, 1);
  for (const [k, it] of items.entries()) {
    const scene = new THREE.Scene(), f = kit.createFish(it.id, (it.length ?? 0) * 100 || undefined), L = f.length;
    scene.add(f.object, new THREE.HemisphereLight(0xdff2ff, 0x50707a, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(0.4, 1, 0.5); scene.add(sun);
    f.setMotion(it.motion ?? 'swim');
    for (let t = 0; t < (it.t ?? 3); t += 1 / 60) f.update(1 / 60);
    const cam = new THREE.PerspectiveCamera(20, cw / ch, 0.01, 100), yaw = ((it.yaw ?? 0) * Math.PI) / 180, pitch = ((it.pitch ?? 6) * Math.PI) / 180;
    const d = (L * (it.fit ?? 1.12)) / (2 * Math.tan((10 * Math.PI) / 180) * (cw / ch));
    cam.position.set(Math.cos(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.sin(yaw) * Math.cos(pitch) * d);
    cam.lookAt(0, 0, 0);
    const x = (k % cols) * cw, y = H - (Math.floor(k / cols) + 1) * ch;
    renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch);
    renderer.clear(); renderer.render(scene, cam); renderer.render(scene, cam);
    f.dispose();
  }
  return renderer.domElement.toDataURL('image/png').split(',')[1];
}
Object.assign(window, { prep, head, steady, shot, shader: () => ({ head: KIT.SWIM_HEAD, body: KIT.SWIM_BODY, style: KIT.GAME_STYLE }), ready: true });
