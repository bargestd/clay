// The shops' street pieces to look at (playground/shops.html?pieces=<name>,<name>; dev only): tools/trade/shops' TRP1 files
// as they were written, in a row, before the pack tool has seen them. &mid=1 the middle meshes; window.__pieces = { view(yaw,
// pitch, distance, name?), ready }.
import * as THREE from 'three';

const ROOT = '/pipeline/cache/trade/', DIR = `${ROOT}shops/`;
const FAMILIES = ['shops', 'umbrella', 'market', 'stands', 'booths', 'hawkers'];
const PAINT = [0xffffff, 0x2b57a0, 0xece6d6, 0xa8432f];

function read(b: ArrayBuffer, dir = DIR, paint: number[] = PAINT): THREE.Group {
  const dv = new DataView(b), nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
  const p = new Float32Array(b, 12, nv * 3), n = new Float32Array(b, 12 + nv * 12, nv * 3), t = new Float32Array(b, 12 + nv * 24, nv * 2);
  const a = new Uint8Array(b, 12 + nv * 32, nv * 8), idx = new Uint32Array(b.slice(12 + nv * 40, 12 + nv * 40 + ni * 4));
  const c = new Float32Array(nv * 3), col = new THREE.Color();
  for (let i = 0; i < nv; i++) {
    if (a[i * 8 + 7]) col.setHex(paint[a[i * 8 + 7]]); else col.setRGB(a[i * 8 + 4] / 255, a[i * 8 + 5] / 255, a[i * 8 + 6] / 255, THREE.SRGBColorSpace);
    const o = [0, 3, 4].includes(a[i * 8 + 1]) ? 1 : a[i * 8 + 2] / 255;
    c.set([col.r * o, col.g * o, col.b * o], i * 3);
  }
  const by = new Map<number, number[]>();
  for (let i = 0; i < ni; i += 3) {
    const v = idx[i] * 8, k = [0, 3, 4].includes(a[v + 1]) ? a[v] : -1;
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g = new THREE.Group();
  for (const [k, list] of by) {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    q.setAttribute('uv', new THREE.BufferAttribute(t, 2)); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.setIndex(list);
    const m = new THREE.Mesh(q, material(k, dir));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

const mats = new Map<string, THREE.MeshStandardMaterial>(), loads: Promise<unknown>[] = [];
function material(k: number, dir: string): THREE.MeshStandardMaterial {
  let m = mats.get(dir + k);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k < 0 ? 0.5 : 1 });
  if (k >= 0) {
    const tx = (f: string, srgb: boolean) => {
      const x = new THREE.Texture();
      loads.push(new THREE.ImageLoader().loadAsync(`${dir}layer${k}_${f}.png?${Date.now()}`).then((i) => { x.image = i; x.needsUpdate = true; }));
      x.flipY = false; x.anisotropy = 4; if (srgb) x.colorSpace = THREE.SRGBColorSpace;
      return x;
    };
    m.map = tx('albedo', true); m.normalMap = tx('normal', false); m.roughnessMap = tx('orm', false);
    // (blue is the height here: z from x and y, as src/render/trade.ts)
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));'));
    };
  }
  mats.set(dir + k, m);
  return m;
}

interface Put { piece?: string; any?: string[]; at: number[]; turn?: number; tilt?: number[]; scale?: number | number[]; paint?: Record<string, string>; stock?: number }
interface Recipe { id: string; pieces: Put[]; colours: Record<string, string[]> }
let known: Map<string, { dir: string; near: string; mid: string }> | null = null;
/** one of recipes.json's stands, put together roughly as the pack tool does (no jitter, no chance) */
export async function recipe(id: string, stock = 1, mid = false, seed = 0): Promise<THREE.Group> {
  if (!known) {
    known = new Map();
    for (const f of FAMILIES) for (const p of await fetch(`${ROOT}${f}/pieces.json`).then((r) => r.json()).catch(() => [])) known.set(p.name, { dir: `${ROOT}${f}/`, near: p.near, mid: p.mid });
  }
  const r = ((await (await fetch(`/tools/trade/shops/recipes.json?${Date.now()}`)).json()) as Recipe[]).find((q) => q.id === id)!;
  const pick = (k: string) => { const c = r.colours[k] ?? []; return c.length ? new THREE.Color(c[seed % c.length]).getHex() : 0xffffff; };
  const ABC: Record<string, number> = { A: pick('a'), B: pick('b'), C: pick('c') }, out = new THREE.Group();
  for (const p of r.pieces) {
    const name = p.piece ?? p.any![seed % p.any!.length], k = known.get(name);
    if (!k) { console.log('not made yet:', name); continue; }
    if ((p.stock ?? 0) > stock) continue;
    const own = (s: string) => { const v = p.paint?.[s]; return v === undefined ? ABC[s.toUpperCase()] : ABC[v] ?? new THREE.Color(v).getHex(); };
    const g = read(await (await fetch(k.dir + (mid ? k.mid ?? k.near : k.near))).arrayBuffer(), k.dir, [0xffffff, own('a'), own('b'), own('c')]);
    const [tx, tz] = p.tilt ?? [0, 0], d = Math.PI / 180;
    g.position.fromArray(p.at);
    g.rotation.set(tx * d, (p.turn ?? 0) * d, tz * d, 'YXZ');
    if (Array.isArray(p.scale)) g.scale.fromArray(p.scale); else g.scale.setScalar(p.scale ?? 1);
    out.add(g);
  }
  return out;
}
/** every picture asked for so far is in */
export const loaded = () => Promise.all(loads);

export async function showPieces(names: string[], mid: boolean, renderer: THREE.WebGLRenderer): Promise<void> {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
  scene.background = new THREE.Color(0x9fb2bf);
  renderer.shadowMap.enabled = true;
  const sun = new THREE.DirectionalLight(0xfff1dd, 4.2);
  sun.position.set(3, 6, -4.5); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 30 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d7a63, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(sun, new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, 1.7), ground);
  const all: { pieces: { name: string; near: string; mid: string; size: number[] }[] } = { pieces: await (await fetch(`${DIR}pieces.json?${Date.now()}`)).json() };
  const at = new Map<string, THREE.Box3>();
  let x = 0;
  for (const n of names[0] === 'all' ? all.pieces.map((p) => p.name) : names) {
    const p = all.pieces.find((q) => q.name === n);
    const g = p ? read(await (await fetch(`${DIR}${mid ? p.mid : p.near}?${Date.now()}`)).arrayBuffer()) : await recipe(n, 1, mid);
    if (p) g.position.x = -(x + p.size[0] / 2);
    x += (p?.size[0] ?? 4) + 0.35;
    if (/line|strip/.test(n)) g.position.y = 1.1;
    scene.add(g);
    g.updateMatrixWorld(true);
    at.set(n, new THREE.Box3().setFromObject(g));
  }
  const whole = new THREE.Box3();
  for (const b of at.values()) whole.union(b);
  await Promise.all(loads);
  Object.assign(window, { __pieces: { view(yaw: number, pitch: number, k = 1, name = '') {
    const b = at.get(name) ?? whole, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const y = (yaw * Math.PI) / 180, q = (pitch * Math.PI) / 180, t = Math.tan((cam.fov * Math.PI) / 360);
    const wide = Math.abs(s.x * Math.cos(y)) + Math.abs(s.z * Math.sin(y));
    const d = (Math.max(s.y * Math.cos(q) + s.z * Math.abs(Math.sin(q)), wide / cam.aspect) / 2 / t + s.z / 2) * 1.1 * k;
    cam.position.set(c.x + Math.sin(y) * Math.cos(q) * d, Math.max(c.y + Math.sin(q) * d, 0.05), c.z - Math.cos(y) * Math.cos(q) * d);
    cam.lookAt(c);
    sun.position.set(c.x + 3, 6, c.z - 4.5); sun.target.position.copy(c); sun.target.updateMatrixWorld();
    renderer.render(scene, cam);
  } } });
}
