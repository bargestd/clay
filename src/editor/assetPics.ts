// The Assets window's pictures (Kobina, 26 Dec 2026: "with images for the ones that have"): a library model photographed
// from the game's own geometry and materials (src/render/placedAssets.ts `template`), in a studio of its own so that the
// city's hour and weather do not show in it, cut out on nothing. Taken when its card is first seen, one a frame, and
// kept until the page goes: about 25 ms each. What the city's builders make (buildings, plants, footbridges) is taken
// once by tools/editor/assetpics.mjs and comes with the editor (frame/pics). Editor only: the game never loads it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { groupById, resolveGroup } from '@sculptor/modules/assets/assetGroups';
import { hashString } from '@sculptor/math/prng';
import { gamePropBox, isGameProp } from '../render/gameProps';
import { host } from './host';

/** a picture's size (px): 4 : 3, as the cards and the large one are */
export const PIC = { w: 480, h: 360 };
/** the preview's, which is shown up to that large (Kobina, 27 Dec 2026: "make the asset preview pictures sharper") */
export const BIG = { w: 1280, h: 960 };
const FOV = 24;

/** linear light to the screen's, with a soft shoulder so that white paint keeps its shape */
const tone = (v: number): number => { const x = Math.max(0, v), y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return y <= 0.0031308 ? 12.92 * y : 1.055 * Math.min(1, y) ** (1 / 2.4) - 0.055; };

interface Studio { scene: THREE.Scene; lamps: THREE.Group; target: THREE.WebGLRenderTarget }
let studio: Studio | null = null;
function room(): Studio {
  if (studio) return studio;
  const r = host().renderer, scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xfff4e4, 3.1), rim = new THREE.DirectionalLight(0xcfe0ff, 0.9);
  key.position.set(-3, 5, 4); rim.position.set(4, 2.5, -4);
  // (the lamps turn with the camera: its left shoulder, whichever side it stands)
  const lamps = new THREE.Group();
  lamps.add(key, key.target, rim, rim.target);
  scene.add(lamps, new THREE.HemisphereLight(0xe8f0ff, 0x8a7a68, 0.9));
  const was = r.getRenderTarget(), gen = new THREE.PMREMGenerator(r), box = new RoomEnvironment();
  scene.environment = gen.fromScene(box, 0.04).texture; scene.environmentIntensity = 0.45;
  gen.dispose(); r.setRenderTarget(was);
  return (studio = { scene, lamps, target: new THREE.WebGLRenderTarget(PIC.w * SS, PIC.h * SS, { type: THREE.HalfFloatType }) });
}
const SS = 2;

export interface Pose { /** degrees round it from its front, and over its middle */ turn: number; up: number }
const POSE: Pose = { turn: -35, up: 16 };

/** `what` alone, all of `box` in the frame; `what` a scene: as it is, what lies nearer and farther than the box cut away
 *  (tools/editor/assetpics.mjs, of the city's own) */
export function photograph(what: THREE.Object3D, box: THREE.Box3, pose: Pose = POSE, size = PIC): HTMLCanvasElement {
  // (the large one: its edges smoothed by the GPU, not by a picture four times its size read back)
  const large = size !== PIC, ss = large ? 1 : SS, w = size.w * ss, h = size.h * ss;
  const { renderer } = host(), { scene: own, lamps, target: small } = room(), scene = (what as THREE.Scene).isScene ? what as THREE.Scene : own;
  const target = large ? new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }) : small;
  const mid = box.getCenter(new THREE.Vector3()), r = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
  const cam = new THREE.PerspectiveCamera(FOV, w / h, 1, 10), az = THREE.MathUtils.degToRad(pose.turn), up = THREE.MathUtils.degToRad(pose.up);
  const far = (r / Math.sin(THREE.MathUtils.degToRad(FOV / 2))) * 1.05;
  cam.position.set(Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)).multiplyScalar(far).add(mid);
  lamps.rotation.y = az - THREE.MathUtils.degToRad(-35);
  cam.near = Math.max(0.02, far - r * 1.1); cam.far = far + r * 1.1; cam.layers.enableAll();
  cam.lookAt(mid); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  // its corners' own middle in the middle, and as large as they allow
  const c = new THREE.Vector3(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < 8; i++) {
    c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
    x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y);
  }
  const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const px = new Uint16Array(w * h * 4), parent = what.parent, half = THREE.DataUtils.fromHalfFloat;
  if (what !== scene) scene.add(what);
  try {
    renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
    // twice: its box in the frame, then what is really seen of it (a mast is thinner than its box)
    for (let turn = 0; turn < 2; turn++) {
      const k = (Math.max(x1 - x0, y1 - y0) / 2) * (turn ? 1.12 : 1.02), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      cam.setViewOffset(w, h, (w * (1 + mx - k)) / 2, (h * (1 - my - k)) / 2, w * k, h * k);
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
      if (turn) break;
      let l = w, r2 = -1, b = h, t = -1;
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (px[(y * w + x) * 4 + 3]) { l = Math.min(l, x); r2 = Math.max(r2, x); b = Math.min(b, y); t = Math.max(t, y); }
      if (r2 < 0) break;
      const at = (v: number, n: number, m: number) => m + ((v / n) * 2 - 1) * k;
      x0 = at(l, w, mx); x1 = at(r2 + 2, w, mx); y0 = at(b, h, my); y1 = at(t + 2, h, my);
    }
  } finally {
    if (what !== scene) { if (parent) parent.add(what); else what.removeFromParent(); }
    renderer.shadowMap.autoUpdate = auto; renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha);
    if (large) target.dispose();
  }
  const big = document.createElement('canvas'), g = big.getContext('2d')!;
  big.width = w; big.height = h;
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4;
    if (!px[s + 3]) continue;
    for (let i = 0; i < 3; i++) im.data[d + i] = 255 * tone(half(px[s + i]));
    im.data[d + 3] = 255 * Math.min(1, half(px[s + 3]));
  }
  g.putImageData(im, 0, 0);
  if (large) return big;
  const out = document.createElement('canvas'), q = out.getContext('2d')!;
  out.width = PIC.w; out.height = PIC.h;
  q.imageSmoothingQuality = 'high'; q.drawImage(big, 0, 0, PIC.w, PIC.h);
  return out;
}

export interface Model { object: THREE.Group; box: THREE.Box3; tris: number }
const models = new Map<string, Promise<Model | null>>();
/** a library entry as it would be placed: a model at its size, or an arrangement's pieces where they stand (the last few are kept) */
function modelOf(id: string): Promise<Model | null> {
  let m = models.get(id);
  if (m) { models.delete(id); models.set(id, m); return m; }
  m = (async () => {
    const d = await host().placedAssets(), def = assetStore.get(id), arr = def?.group ? groupById(def.group) : undefined;
    const pieces = arr ? resolveGroup(arr, hashString(id)).map((p) => ({ id: p.assetId, at: p.position, turn: p.rotationY, scale: p.scale })) : [{ id, at: [0, 0, 0], turn: 0, scale: 1 }];
    const object = new THREE.Group(), box = new THREE.Box3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    let tris = 0;
    // (what the city draws itself has no model of its own to photograph: its picture is kept, frame/Pic.tsx)
    if (pieces.some((p) => isGameProp(p.id)) && !arr) return null;
    for (const p of pieces) {
      const t = await d.template(p.id), k = p.scale * (t?.fit ?? 1);
      if (!t?.parts.length) continue;
      M.compose(new THREE.Vector3(p.at[0], -t.box.min.y * k, p.at[2]), Q.setFromAxisAngle(Y, p.turn), new THREE.Vector3(k, k, k));
      box.union(t.box.clone().applyMatrix4(M));
      for (const q of t.parts) {
        const mesh = new THREE.InstancedMesh(q.geometry, q.material, 1);
        mesh.setMatrixAt(0, M); mesh.frustumCulled = false; mesh.name = 'props';
        if (q.slot === 'kit' || q.slot === 'kitD') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
        tris += (q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3;
        object.add(mesh);
      }
    }
    return tris ? { object, box, tris: Math.round(tris) } : null;
  })().catch((e: unknown) => { console.warn('no picture of', id, e); return null; });
  models.set(id, m);
  if (models.size > 12) models.delete(models.keys().next().value!);
  return m;
}

/** what is said of a model under its name: its size (m) and its triangles */
export async function factsOf(id: string): Promise<{ size: [number, number, number]; tris: number } | null> {
  // (what the city draws itself: its box alone, its triangles are the drawer's)
  if (isGameProp(id)) {
    const b = new THREE.Box3();
    gamePropBox({ id: 'facts', asset: id, x: 0, y: 0, dz: 0, abs: 0, turn: 0, scale: [1, 1, 1] }, host().terrain, b);
    const s = b.getSize(new THREE.Vector3());
    return { size: [s.x, s.z, s.y], tris: 0 };
  }
  const m = await modelOf(id);
  if (!m) return null;
  const s = m.box.getSize(new THREE.Vector3());
  return { size: [s.x, s.z, s.y], tris: m.tris };
}

// ---- the cards' pictures: a url each, null where nothing can be drawn
const urls = new Map<string, string | null>(), due = new Map<string, ((u: string | null) => void)[]>();
let going = false;
/** the picture of a library entry, taken in its turn. What it returns takes the wish back (its card went out of sight) */
export function wantPic(id: string, done: (u: string | null) => void): () => void {
  const l = due.get(id) ?? [];
  l.push(done); due.set(id, l);
  if (!going) { going = true; void run(); }
  return () => { const i = l.indexOf(done); if (i >= 0) l.splice(i, 1); if (!l.length && due.get(id) === l) due.delete(id); };
}
async function run(): Promise<void> {
  while (due.size) {
    const [id] = due.keys();
    let u = urls.get(id);
    if (u === undefined) {
      const m = await modelOf(id), c = m && photograph(m.object, m.box, { ...POSE, turn: POSE.turn + (id.startsWith('accra/') ? 180 : 0) });
      const b = c && await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.9));
      u = b ? URL.createObjectURL(b) : null;
      urls.set(id, u);
      await new Promise((r) => setTimeout(r, 0));
    }
    const l = due.get(id) ?? [];
    due.delete(id);
    for (const f of l) f(u);
  }
  going = false;
}

/** its file changed: photographed again when next wanted */
export function forgetPic(id: string): void {
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id); models.delete(id); bigs.delete(id);
}

// ---- the preview's large picture, one at a time and the last few kept: about 60 ms each
const bigs = new Map<string, Promise<string | null>>();
export function bigPic(id: string): Promise<string | null> {
  let p = bigs.get(id);
  if (p) { bigs.delete(id); bigs.set(id, p); return p; }
  p = (async () => {
    const m = await modelOf(id), c = m && photograph(m.object, m.box, { ...POSE, turn: POSE.turn + (id.startsWith('accra/') ? 180 : 0) }, BIG);
    const b = c && await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.92));
    return b ? URL.createObjectURL(b) : null;
  })().catch((e: unknown) => { console.warn('no large picture of', id, e); return null; });
  bigs.set(id, p);
  if (bigs.size > 16) { const [old, u] = bigs.entries().next().value!; bigs.delete(old); void u.then((x) => { if (x) URL.revokeObjectURL(x); }); }
  return p;
}
