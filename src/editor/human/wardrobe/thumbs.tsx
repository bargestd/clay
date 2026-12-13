// Garments' pictures for the pickers (Kobina, 27 Nov: the Outfit's and Make's comboboxes "list view as exists but now
// with thumbnails and grid view"). None is packed with a garment, so each is drawn here once: the garment as packed
// (its close level, on the body it was made on, in its own colours and maps, the body left out), from the front, or
// from three-quarters above for shoes, hats and glasses, into a small offscreen canvas. Kept in the viewer's IndexedDB
// under its garment.json's stamp, so it is drawn again only when the garment is packed again; checked against it once
// a session. One WebGL context, made when first wanted, one garment drawn at a time; a picture is asked for when its
// row or tile is shown, so a list's are drawn as it is first opened, not every time.
import { useEffect, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { Icon } from '@sculptor/ui/icons';
import { readLod } from '../../../human/wardrobe/format/lod';
import type { GarmentManifest } from '../../../human/wardrobe/format/types';
import { readShoeMesh, type ShoeManifest } from '../../../human/wardrobe/shoes/shoe';
import { GARMENTS_URL, SHOES_URL } from '../../../human/wardrobe/look/library';

/** the picture's side (px): a grid tile's at twice the screen's */
const SIZE = 192;
/** the drawing's version: a picture of another one is drawn again */
const DRAWING = 1;
const DB = 'chm-garment-thumbs', STORE = 'thumbs';

/** each garment's picture as a data URL; null when none can be drawn (not packed, or no WebGL) */
const pictures = new Map<string, string | null>();
/** the garments asked for this session (checked against their garment.json once) */
const asked = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const emit = () => { for (const f of listeners) f(); };

// ---- the viewer's store
let db: Promise<IDBDatabase | null> | null = null;
function openDb(): Promise<IDBDatabase | null> {
  db ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
      r.onblocked = () => ok(null);
    } catch { ok(null); }
  });
  return db;
}
interface Kept { stamp: string; url: string }
async function kept(id: string): Promise<Kept | undefined> {
  const d = await openDb();
  if (!d) return undefined;
  return new Promise((ok) => {
    try {
      const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(id);
      r.onsuccess = () => ok(r.result as Kept | undefined);
      r.onerror = () => ok(undefined);
    } catch { ok(undefined); }
  });
}
async function keepIt(id: string, k: Kept): Promise<void> {
  const d = await openDb();
  try { d?.transaction(STORE, 'readwrite').objectStore(STORE).put(k, id); } catch { /* this session's alone */ }
}

/** a garment.json's stamp: its length and FNV-1a hash, and the drawing's version */
function stampOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${DRAWING}:${text.length}:${(h >>> 0).toString(36)}`;
}

// ---- the drawing
let renderer: THREE.WebGLRenderer | null = null;
function rendererOf(): THREE.WebGLRenderer {
  if (!renderer) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.setClearColor(0x000000, 0);
  }
  return renderer;
}
const loader = new THREE.TextureLoader();
/** shoes, hats and glasses seen from three-quarters above (their fronts alone say little) */
const SIDEWAYS = /^(footwear|headwear|eyewear)/;

async function draw(id: string, m: GarmentManifest): Promise<string | null> {
  const base = new URL(`${id}/`, new URL(GARMENTS_URL, location.href));
  const level = m.lods.find((l) => l.level === 'close') ?? m.lods[0];
  if (!level) return null;
  const r = await fetch(new URL(level.file, base));
  if (!r.ok) return null;
  const lod = readLod(await r.arrayBuffer());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(lod.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(lod.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(lod.uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(lod.indices, 1));
  for (const g of level.groups ?? [{ material: 0, first: 0, count: lod.triangles }]) geo.addGroup(3 * g.first, 3 * g.count, g.material);
  // (its colours as worn when nothing is tinted: a tint slot's default, else the material's own; view.ts restyle)
  const textures: THREE.Texture[] = [];
  const mats = await Promise.all((m.materials.length ? m.materials : [{ name: 'default', baseColor: [0.8, 0.8, 0.8] as [number, number, number] }]).map(async (x) => {
    const slot = x.tint ? m.tintSlots.find((s) => s.name === x.tint) : undefined, c = slot?.default ?? x.baseColor;
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: x.roughness ?? 0.85, metalness: 0 });
    mat.color.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    if (x.map) {
      try {
        const t = await loader.loadAsync(new URL(x.map, base).href);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        mat.map = t;
        textures.push(t);
      } catch { /* its colour alone */ }
    }
    return mat;
  }));
  return shoot(geo, mats, textures, lod.positions, SIDEWAYS.test(m.category));
}

/** a placed shoe's picture (shoes.ts: the drive's model as made, its left shoe in its colourway) */
async function drawShoe(model: string, look: string | null, m: ShoeManifest): Promise<string | null> {
  const base = new URL(`${model}/`, new URL(SHOES_URL, location.href));
  const r = await fetch(new URL('mesh.bin', base));
  if (!r.ok) return null;
  const sd = readShoeMesh(await r.arrayBuffer(), m)[0], lk = m.looks.find((l) => l.id === look) ?? m.looks[0];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(sd.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(sd.nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(sd.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(sd.index, 1));
  for (const g of sd.data.groups) geo.addGroup(3 * g.first, 3 * g.count, g.material);
  const textures: THREE.Texture[] = [];
  const mats = await Promise.all(m.materials.map(async (x, i) => {
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: x.roughness ?? 0.7, metalness: x.metalness ?? 0 });
    mat.color.setRGB(x.color[0], x.color[1], x.color[2]);
    const map = lk?.maps[String(i)] ?? x.map;
    if (map) {
      try {
        const t = await loader.loadAsync(new URL(map, base).href);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        mat.map = t;
        textures.push(t);
      } catch { /* its colour alone */ }
    }
    return mat;
  }));
  return shoot(geo, mats, textures, sd.pos, true);
}

/** a garment or a shoe drawn into the picture (front, or `side`: three-quarters from the left and above), the
 *  geometry and the materials let go after */
function shoot(geo: THREE.BufferGeometry, mats: THREE.Material[], textures: THREE.Texture[], p: Float32Array, side: boolean): string {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geo, mats));
  // (the camera's way: the front, or three-quarters from the left and above)
  const yaw = side ? -0.6 : 0, pitch = side ? 0.42 : 0.05;
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right).normalize();
  // (fitted to the garment across the camera's view, square, with a margin)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 3) {
    v.set(p[i], p[i + 1], p[i + 2]);
    const a = v.dot(right), b = v.dot(up), d = v.dot(dir);
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (d < z0) z0 = d; if (d > z1) z1 = d;
  }
  const half = 0.54 * Math.max(x1 - x0, y1 - y0, 1e-3), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const centre = right.clone().multiplyScalar(cx).addScaledVector(up, cy).addScaledVector(dir, (z0 + z1) / 2);
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 20);
  cam.position.copy(centre).addScaledVector(dir, 5);
  cam.up.copy(up);
  cam.lookAt(centre);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4a4a, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.copy(centre).addScaledVector(dir, 3).addScaledVector(up, 2.2).addScaledVector(right, -1.6);
  key.target.position.copy(centre);
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.copy(centre).addScaledVector(dir, 2).addScaledVector(right, 2.5);
  fill.target.position.copy(centre);
  scene.add(fill, fill.target);
  const gl = rendererOf();
  gl.render(scene, cam);
  const webp = gl.domElement.toDataURL('image/webp', 0.88);
  const url = webp.startsWith('data:image/webp') ? webp : gl.domElement.toDataURL('image/png');
  geo.dispose();
  for (const mat of mats) mat.dispose();
  for (const t of textures) t.dispose();
  return url;
}

/** the placed shoes' models and colourways by their library ids (once) */
let shoes: Promise<Map<string, { model: string; look: string | null }>> | null = null;
function shoeIndex(): Promise<Map<string, { model: string; look: string | null }>> {
  shoes ??= fetch(new URL('index.json', new URL(SHOES_URL, location.href)))
    .then((r) => (r.ok ? r.json() as Promise<{ shoes: { id: string; placed: { model: string; look: string | null } }[] }> : { shoes: [] }))
    .then((j) => new Map(j.shoes.map((x) => [x.id, x.placed] as const)))
    .catch(() => new Map());
  return shoes;
}

/** one garment drawn at a time */
let queue: Promise<unknown> = Promise.resolve();
function queued<T>(f: () => Promise<T>): Promise<T> {
  const next = queue.then(f, f);
  queue = next.catch(() => undefined);
  return next;
}

/** a garment's picture asked for: the kept one at once, drawn (again) when there is none or its garment changed */
export function wantPicture(id: string): void {
  if (asked.has(id)) return;
  asked.add(id);
  void (async () => {
    const had = await kept(id);
    if (had && !pictures.has(id)) { pictures.set(id, had.url); emit(); }
    // (a placed shoe's from its model's shoe.json and its colourway)
    const shoe = id.startsWith('shoes/') ? (await shoeIndex()).get(id) : undefined;
    let text: string;
    try {
      const r = await fetch(shoe ? new URL(`${shoe.model}/shoe.json`, new URL(SHOES_URL, location.href)) : new URL(`${id}/garment.json`, new URL(GARMENTS_URL, location.href)));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      text = await r.text();
    } catch {
      if (!had) { pictures.set(id, null); emit(); }
      return;
    }
    const stamp = stampOf(shoe ? `${text}|${shoe.look}` : text);
    if (had?.stamp === stamp) return;
    const url = await queued(() => (shoe ? drawShoe(shoe.model, shoe.look, JSON.parse(text) as ShoeManifest) : draw(id, JSON.parse(text) as GarmentManifest))).catch(() => null);
    pictures.set(id, url ?? had?.url ?? null);
    emit();
    if (url) void keepIt(id, { stamp, url });
  })();
}

/** a garment's picture as the pickers show it (`id` null: none, the "None" choice); asked for when it is drawn */
export function GarmentPicture({ id }: { id: string | null }) {
  const url = useSyncExternalStore(subscribe, () => (id ? pictures.get(id) : null));
  useEffect(() => { if (id) wantPicture(id); }, [id]);
  if (url) return <img className="chm-thumb" src={url} alt="" draggable={false} />;
  if (url === undefined && id) return <span className="chm-thumb wait" />;
  return <span className="chm-thumb none">{id && <Icon name="chm.wardrobe" size={14} />}</span>;
}
