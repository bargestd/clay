// Reference images (Head mode): photos to sculpt the face against, as Blender's reference images or ZBrush's SpotLight.
// The three.js layer, its store, the pointer on the view and the storage; the panel is RefImagesPanel.tsx.
//
// - Each picture is one plane in the stage's scene, placed Front (facing +z, the body's front), Left side (facing +x,
//   the body's left hand), Right side (facing -x) or Screen (fixed to the view: drawn in clip space, a tracing sheet).
//   A plane's origin (`at`) is set at the head from the face's landmarks when it is placed or aligned, then kept: the
//   picture does not follow the face while it is sculpted toward it.
// - Behind the head: drawn first, in the opaque pass, with no depth test, so the body and everything else covers it
//   (a backdrop at the face's depth: its perspective is the face's, so marks put on landmarks stay on them as the camera
//   moves). Over the head: drawn last of the scene (before the tools' handles), no depth test, for tracing.
// - Auto-fade: a plane's opacity falls as the camera turns away from its side (full within 30°, gone by 60°).
// - Align to the face: two marks clicked on the picture (the eyes' centres or corners, the nasion and the chin) and the
//   picture scaled, turned and moved in its plane so they land on the matching landmarks (a similarity in the plane;
//   the plane put through the landmarks' midpoint, so they land in 3D, not only from the front). The pairing of marks
//   to landmarks is the one that turns the picture least, so the marks can be clicked in either order and a flipped
//   picture aligns as well.
// - On the view, the picked picture while unlocked: a drag moves it, Shift+drag scales it, Alt+drag turns it; a locked
//   picture (or one not picked) never takes the pointer, so the Head tools keep working through it. Behind the head, a
//   press on the body goes to the body.
// - Kept per character in IndexedDB (the pictures' bytes and their settings); not the character's DNA, no undo steps.
//   Every storage call is guarded: without storage the pictures last the session.
// Performance: nothing runs per frame but a few uniforms in each plane's onBeforeRender; the pointer's move does no
// allocation (scratch vectors, the press's rectangle); textures, materials and meshes are disposed with their picture.
import * as THREE from 'three';
import { create } from 'zustand';
import type { HumanEditor } from './model';
import { useHuman } from './model';
import type { HumanStage } from './stage';

export type RefPlace = 'front' | 'left' | 'right' | 'screen';
export type RefDepth = 'behind' | 'over';
export const REF_PLACES: readonly RefPlace[] = ['front', 'left', 'right', 'screen'];
export const PLACE_TITLES: Record<RefPlace, string> = { front: 'Front', left: 'Left side', right: 'Right side', screen: 'Screen' };
/** a picture's place: in its plane (m from `at`, the height in m) or on the screen (fractions of the view's height) */
export interface RefXform { size: number; x: number; y: number; rot: number }

export interface RefImage {
  id: string;
  name: string;
  /** its pixels (after the import's downscale) */
  w: number;
  h: number;
  place: RefPlace;
  depth: RefDepth;
  visible: boolean;
  locked: boolean;
  opacity: number;
  flip: boolean;
  autoFade: boolean;
  grey: boolean;
  /** -1…1, added */
  brightness: number;
  /** -1…1: the contrast's factor is 1 + this */
  contrast: number;
  /** the plane's origin (world, m): set at the head when placed or aligned, then kept */
  at: [number, number, number];
  plane: RefXform;
  screen: RefXform;
  /** the last align's marks on the picture (its uv: 0…1 from the left and from the bottom) and their pair */
  marks?: [[number, number], [number, number]];
  pair?: AlignPair;
}

// ---- the align pairs: the landmarks (averaged) each mark goes to
export type AlignPair = 'eyes' | 'inner' | 'outer' | 'nasion-chin' | 'nasion-menton';
export const ALIGN_PAIRS: Record<AlignPair, { title: string; a: string[]; b: string[]; ask: [string, string]; views: RefPlace[] }> = {
  eyes: { title: 'Eye centres', a: ['eye-inner-r', 'eye-outer-r'], b: ['eye-inner-l', 'eye-outer-l'], ask: ['the centre of one eye', 'the centre of the other eye'], views: ['front', 'screen'] },
  inner: { title: 'Inner eye corners', a: ['eye-inner-r'], b: ['eye-inner-l'], ask: ['one eye\'s inner corner', 'the other eye\'s inner corner'], views: ['front', 'screen'] },
  outer: { title: 'Outer eye corners', a: ['eye-outer-r'], b: ['eye-outer-l'], ask: ['one eye\'s outer corner', 'the other eye\'s outer corner'], views: ['front', 'screen'] },
  'nasion-chin': { title: 'Nasion and chin', a: ['nasion'], b: ['chin'], ask: ['the nasion (the dip between the eyes, at the top of the nose)', 'the chin\'s front'], views: ['front', 'left', 'right', 'screen'] },
  'nasion-menton': { title: 'Nasion and menton', a: ['nasion'], b: ['menton'], ask: ['the nasion (the dip between the eyes, at the top of the nose)', 'the menton (the chin\'s lowest point)'], views: ['front', 'left', 'right', 'screen'] },
};
export const pairsFor = (p: RefPlace): AlignPair[] => (Object.keys(ALIGN_PAIRS) as AlignPair[]).filter((k) => ALIGN_PAIRS[k].views.includes(p));
export const defaultPair = (p: RefPlace): AlignPair => (p === 'left' || p === 'right' ? 'nasion-chin' : 'eyes');

/** the largest side an import keeps (px) and a thumbnail's */
const MAX_PX = 2048, THUMB_PX = 112;

// ---- the store (the panel's; the layer follows it)
export interface RefsUi {
  /** the character the list is of (useHuman's `current`) */
  owner: string | null;
  images: RefImage[];
  selected: string | null;
  hideAll: boolean;
  thumbs: Record<string, string>;
  /** Align under way: the picture, its pair, the marks clicked so far */
  align: { id: string; pair: AlignPair; marks: [number, number][] } | null;
  /** the browser's storage failed: the pictures last this session */
  storageOff: boolean;
  /** a drag of files over the view */
  dropping: boolean;
  /** the last picture deleted, to restore */
  trash: { image: RefImage; index: number } | null;
  status: string;
  /** RefImagesPanel mounted (the pointer and paste are the pictures' while it shows or Head mode is on) */
  panels: number;
}
export const useRefs = create<RefsUi>(() => ({
  owner: null, images: [], selected: null, hideAll: false, thumbs: {}, align: null, storageOff: false, dropping: false, trash: null, status: '', panels: 0,
}));
const setR = useRefs.setState;
const getR = useRefs.getState;

// ---- storage (IndexedDB): `sets` by character id ({ images, selected, hideAll }), `blobs` by picture id
const DB_NAME = 'adam-ref-images';
/** the store's name before Adam was Adam (13 Dec 2026): its pictures moved into DB_NAME the first time it opens */
const OLD_DB_NAME = 'digiman-ref-images';
let dbOpen: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  dbOpen ??= new Promise<{ d: IDBDatabase | null; fresh: boolean }>((done) => {
    try {
      let fresh = false;
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = (e) => {
        const d = r.result;
        fresh = e.oldVersion === 0;
        if (!d.objectStoreNames.contains('sets')) d.createObjectStore('sets');
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => done({ d: r.result, fresh });
      r.onerror = () => done({ d: null, fresh: false });
      r.onblocked = () => done({ d: null, fresh: false });
    } catch { done({ d: null, fresh: false }); }
  }).then(async ({ d, fresh }) => {
    if (!d) { storageFailed(); return d; }
    if (fresh) await moveOldStore(d).catch((e: unknown) => console.warn('reference images: moving the old store', e));
    return d;
  });
  return dbOpen;
}

/** the pictures kept under the old name copied into `d` (made just now), checked, and the old store deleted once every
 *  record is in; left as it was if anything fails, to be moved at the next try */
async function moveOldStore(d: IDBDatabase): Promise<void> {
  const list = await indexedDB.databases?.();
  if (!list?.some((x) => x.name === OLD_DB_NAME)) return;
  const old = await new Promise<IDBDatabase | null>((done) => {
    const r = indexedDB.open(OLD_DB_NAME);
    r.onupgradeneeded = () => r.transaction?.abort();
    r.onsuccess = () => done(r.result);
    r.onerror = () => done(null);
  });
  if (!old) return;
  const ask = <T,>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
  let moved = 0, had = 0;
  for (const name of ['sets', 'blobs'] as const) {
    if (!old.objectStoreNames.contains(name)) continue;
    const t = old.transaction(name, 'readonly'), s = t.objectStore(name);
    const [keys, values] = await Promise.all([ask(s.getAllKeys()), ask(s.getAll())]);
    had += keys.length;
    const w = d.transaction(name, 'readwrite'), ws = w.objectStore(name);
    keys.forEach((k, i) => ws.put(values[i], k));
    await done(w);
    moved += await ask(d.transaction(name, 'readonly').objectStore(name).count());
  }
  old.close();
  if (moved >= had) indexedDB.deleteDatabase(OLD_DB_NAME);
}
function storageFailed(e?: unknown): void {
  if (e) console.warn('reference images: storage', e);
  if (!getR().storageOff) setR({ storageOff: true });
}
/** one request in its own transaction: its result, or undefined if storage failed */
async function idb<T>(store: 'sets' | 'blobs', mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  try {
    const d = await db();
    if (!d) return undefined;
    return await new Promise<T | undefined>((done, fail) => {
      const tx = d.transaction(store, mode);
      const r = f(tx.objectStore(store));
      tx.oncomplete = () => done(r ? r.result : undefined);
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error);
    });
  } catch (e) { storageFailed(e); return undefined; }
}
interface StoredSet { v: 1; images: RefImage[]; selected: string | null; hideAll: boolean }
interface StoredBlob { type: string; data: ArrayBuffer; thumbType: string; thumb: ArrayBuffer }
/** a picture's bytes are kept under its character: `<character>/<picture>` (a load clears the character's strays) */
const blobKey = (owner: string, id: string) => `${owner}/${id}`;

// ---- the planes' shader: the picture with its look, the picked one's frame, the align marks
const VERT = `uniform float uScreen;
uniform vec4 uScrA;
uniform vec2 uScrT;
varying vec2 vUv;
void main() {
\tvUv = uv;
\tif (uScreen > 0.5) gl_Position = vec4(mat2(uScrA.xy, uScrA.zw) * position.xy + uScrT, 0.0, 1.0);
\telse gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = `uniform sampler2D uMap;
uniform float uAlpha;
uniform float uFade;
uniform float uGrey;
uniform float uBright;
uniform float uContrast;
uniform float uSel;
uniform vec3 uMarkA;
uniform vec3 uMarkB;
varying vec2 vUv;
float chmMark(vec3 m, vec2 fw) {
\tif (m.z < 0.5) return 0.0;
\tfloat r = length((vUv - m.xy) / fw);
\treturn max(1.0 - smoothstep(0.0, 1.2, abs(r - 6.0)), 1.0 - smoothstep(1.0, 2.2, r));
}
void main() {
\tvec4 c = texture2D(uMap, vec2(vUv.x, 1.0 - vUv.y));
\tvec3 rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), uGrey);
\trgb = (rgb - 0.5) * uContrast + 0.5 + uBright;
\tfloat a = c.a * uAlpha;
\tvec2 fw = max(fwidth(vUv), vec2(1e-7));
\tif (uSel > 0.5) {
\t\tvec2 e = min(vUv, 1.0 - vUv) / fw;
\t\tif (min(e.x, e.y) < 1.6) { rgb = vec3(1.0, 0.48, 0.18); a = max(a, 0.9 * uFade); }
\t}
\tfloat ma = chmMark(uMarkA, fw), mb = chmMark(uMarkB, fw);
\tif (ma > 0.0) { rgb = mix(rgb, vec3(1.0, 0.55, 0.2), ma); a = max(a, ma * max(uFade, 0.35)); }
\tif (mb > 0.0) { rgb = mix(rgb, vec3(0.35, 0.82, 1.0), mb); a = max(a, mb * max(uFade, 0.35)); }
\tif (a < 0.003) discard;
\tgl_FragColor = vec4(clamp(rgb, 0.0, 1.0), a);
}`;

// ---- scratch (the frame's and the pointer's: no allocation there)
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _ndc = new THREE.Vector2(), _size = new THREE.Vector2();
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane();
const _st: [number, number] = [0, 0];
const _p2: [number, number] = [0, 0];

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** a plane's frame: right, up and normal (the picture's right is the camera's right as seen from its side) */
function frameOf(p: RefPlace, R: THREE.Vector3, U: THREE.Vector3, N: THREE.Vector3): void {
  U.set(0, 1, 0);
  if (p === 'left') { R.set(0, 0, -1); N.set(1, 0, 0); } else if (p === 'right') { R.set(0, 0, 1); N.set(-1, 0, 0); } else { R.set(1, 0, 0); N.set(0, 0, 1); }
}

interface Entry {
  rec: RefImage;
  bitmap: ImageBitmap;
  tex: THREE.Texture;
  mat: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  /** the plane's origin and frame (world) */
  O: THREE.Vector3;
  R: THREE.Vector3;
  U: THREE.Vector3;
  N: THREE.Vector3;
  /** a drag on the view: its place, ahead of the store's (kept on release) */
  drag: RefXform | null;
  /** the auto-fade at the last frame drawn */
  fade: number;
  /** Align's picture: over the head and at least 75% opaque meanwhile */
  alignBoost: boolean;
}

interface Grab {
  e: Entry;
  kind: 'move' | 'scale' | 'turn';
  pid: number;
  x0: number;
  y0: number;
  from: RefXform;
  /** the press on the plane (m in its frame) or on the screen (view heights) */
  h0: [number, number];
}

/** the uniforms a plane's material has */
function uniforms(tex: THREE.Texture) {
  return {
    uMap: { value: tex }, uAlpha: { value: 1 }, uFade: { value: 1 }, uGrey: { value: 0 }, uBright: { value: 0 }, uContrast: { value: 1 }, uSel: { value: 0 },
    uMarkA: { value: new THREE.Vector3() }, uMarkB: { value: new THREE.Vector3() },
    uScreen: { value: 0 }, uScrA: { value: new THREE.Vector4(1, 0, 0, 1) }, uScrT: { value: new THREE.Vector2() },
  };
}
type Uniforms = ReturnType<typeof uniforms>;

/** a new id */
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

/** the pictures: their planes on the stage, the pointer on the view, their storage */
export class RefLayer {
  readonly group = new THREE.Group();
  private readonly geo = new THREE.PlaneGeometry(1, 1);
  private readonly entries = new Map<string, Entry>();
  private editor: HumanEditor | null = null;
  private stage: HumanStage | null = null;
  private grab: Grab | null = null;
  /** the press's canvas rectangle (the drag reads the pointer against it: no layout per move) */
  private rect = { l: 0, t: 0, w: 1, h: 1 };
  private gen = 0;
  private saveT = 0;
  /** a character's set coming in: nothing is written meanwhile (its empty list would replace the stored one) */
  private loading = false;
  private started = false;
  /** the last picture deleted: its pixels and thumbnail, for Restore (its bytes stay stored until the next load) */
  private trashBitmap: ImageBitmap | null = null;
  private trashThumb = '';

  constructor() {
    this.group.name = 'ref-images';
  }

  // ---- the editor and its stage
  /** the window's view is up: follow the stage, the character and the store */
  start(editor: HumanEditor): void {
    this.editor = editor;
    this.sync();
    this.applyAll();
    if (this.started) return;
    this.started = true;
    useRefs.subscribe((s, was) => {
      if (s.images !== was.images || s.selected !== was.selected || s.hideAll !== was.hideAll || s.align !== was.align || s.panels !== was.panels) this.applyAll();
      if (s.images !== was.images || s.selected !== was.selected || s.hideAll !== was.hideAll) this.queueSave();
    });
    useHuman.subscribe((s, was) => {
      if (s.current !== was.current) void this.load(s.current);
      else if (s.mode !== was.mode) { this.cancelAlign(); this.applyAll(); }
    });
    addEventListener('pagehide', () => { clearTimeout(this.saveT); this.flushSave(); });
    void this.load(useHuman.getState().current);
  }

  /** the stage the editor has now (the window makes a new one when it mounts): the planes on it */
  sync(): HumanStage | null {
    const s = this.editor?.stage ?? null;
    if (s === this.stage) return s;
    this.group.removeFromParent();
    this.stage = s;
    if (s) { s.scene.add(this.group); s.invalidate(); }
    return s;
  }

  /** the pictures take the pointer and paste while their panel shows or Head mode is on */
  get active(): boolean { return getR().panels > 0 || useHuman.getState().mode === 'head'; }

  // ---- the character's set
  private async load(owner: string | null): Promise<void> {
    const gen = ++this.gen;
    this.cancelGrab();
    clearTimeout(this.saveT);
    if (!this.loading) this.flushSave();
    this.loading = true;
    this.purgeTrash();
    for (const id of [...this.entries.keys()]) this.drop(id);
    for (const u of Object.values(getR().thumbs)) URL.revokeObjectURL(u);
    setR({ owner, images: [], selected: null, thumbs: {}, align: null, trash: null, status: '' });
    const images: RefImage[] = [], thumbs: Record<string, string> = {};
    let set: StoredSet | undefined;
    try {
      if (!owner) return;
      set = await idb<StoredSet>('sets', 'readonly', (s) => s.get(owner) as IDBRequest<StoredSet>);
      if (gen !== this.gen) return;
      const ids = new Set((set?.images ?? []).map((x) => blobKey(owner, x.id)));
      // (the character's strays: pictures deleted, or kept and never listed)
      const keys = await idb<IDBValidKey[]>('blobs', 'readonly', (s) => s.getAllKeys(IDBKeyRange.bound(`${owner}/`, `${owner}/￿`)));
      const strays = (keys ?? []).filter((k) => !ids.has(String(k)));
      if (strays.length) void idb('blobs', 'readwrite', (s) => { for (const k of strays) s.delete(k); });
      for (const rec of set?.images ?? []) {
        const b = await idb<StoredBlob>('blobs', 'readonly', (s) => s.get(blobKey(owner, rec.id)) as IDBRequest<StoredBlob>);
        if (gen !== this.gen) return;
        if (!b) continue;
        try {
          const bitmap = await createImageBitmap(new Blob([b.data], { type: b.type }), { premultiplyAlpha: 'none' });
          if (gen !== this.gen) { bitmap.close(); return; }
          const r = { ...fresh(rec), w: bitmap.width, h: bitmap.height };
          this.make(r, bitmap);
          images.push(r);
          thumbs[r.id] = URL.createObjectURL(new Blob([b.thumb], { type: b.thumbType }));
        } catch (e) { console.warn('reference images: a stored picture did not decode', e); }
      }
    } finally {
      if (gen === this.gen) {
        this.loading = false;
        if (images.length) setR({ images, thumbs, selected: set?.selected && images.some((x) => x.id === set!.selected) ? set.selected : null, hideAll: !!set?.hideAll });
      }
    }
  }

  private queueSave(): void {
    if (this.loading) return;
    clearTimeout(this.saveT);
    this.saveT = window.setTimeout(() => this.flushSave(), 300);
  }
  private flushSave(): void {
    const { owner, images, selected, hideAll } = getR();
    if (!owner || this.loading) return;
    const set: StoredSet = { v: 1, images, selected, hideAll };
    void idb('sets', 'readwrite', (s) => { if (images.length) s.put(set, owner); else s.delete(owner); });
  }

  // ---- import
  /** files (picked, dropped or pasted) as pictures: each decoded, downscaled past 2048 px, placed at the head */
  async importFiles(files: File[], named = 'Picture'): Promise<void> {
    const list = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name));
    if (!list.length) { setR({ status: 'No pictures there: PNG, JPEG, WebP, GIF or AVIF.' }); return; }
    const owner = getR().owner, gen = this.gen, made: RefImage[] = [], thumbs: Record<string, string> = {}, failed: string[] = [];
    for (const f of list) {
      try {
        const { blob, bitmap } = await fitted(f);
        const thumb = await thumbOf(bitmap, f.type === 'image/png');
        if (gen !== this.gen) { bitmap.close(); return; }
        const used = new Set([...getR().images, ...made].map((x) => x.place));
        const place = (['front', 'left', 'right'] as const).find((p) => !used.has(p)) ?? 'front';
        const base = f.name && f.name !== 'image.png' ? f.name.replace(/\.[a-z0-9]+$/i, '') : `${named} ${getR().images.length + made.length + 1}`;
        const rec = this.placed({
          id: newId(), name: base.slice(0, 60), w: bitmap.width, h: bitmap.height, place, depth: 'behind', visible: true, locked: false, opacity: 0.85,
          flip: false, autoFade: true, grey: false, brightness: 0, contrast: 0, at: [0, 1.6, 0.08], plane: { size: 0.34, x: 0, y: 0, rot: 0 }, screen: { size: 0.8, x: 0, y: 0, rot: 0 },
        });
        this.make(rec, bitmap);
        made.push(rec);
        thumbs[rec.id] = URL.createObjectURL(thumb);
        const data = await blob.arrayBuffer(), td = await thumb.arrayBuffer();
        if (owner) await idb('blobs', 'readwrite', (s) => { s.put({ type: blob.type || 'image/png', data, thumbType: thumb.type, thumb: td } satisfies StoredBlob, blobKey(owner, rec.id)); });
      } catch (e) {
        console.warn('reference images: import', e);
        failed.push(f.name || 'a picture');
      }
    }
    if (gen !== this.gen) { for (const r of made) this.drop(r.id); for (const u of Object.values(thumbs)) URL.revokeObjectURL(u); return; }
    const s = getR();
    setR({
      images: [...made, ...s.images], thumbs: { ...s.thumbs, ...thumbs }, selected: made[0]?.id ?? s.selected, hideAll: made.length ? false : s.hideAll,
      status: failed.length ? `The browser could not read ${failed.join(', ')}.`
        : made.length > 1 ? `${made.length} pictures in, each at a place not yet taken (${made.map((x) => `${x.name}: ${PLACE_TITLES[x.place]}`).join(', ')}): change any below.` : '',
    });
    // (the list kept at once: a load clears bytes no list names)
    clearTimeout(this.saveT);
    this.flushSave();
  }

  // ---- the records
  update(id: string, patch: Partial<RefImage>): void {
    setR((s) => ({ images: s.images.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  }
  get(id: string | null): RefImage | null { return getR().images.find((x) => x.id === id) ?? null; }

  /** a place: its origin at the head, from the landmarks (kept after: sculpting does not move it) */
  placed(rec: RefImage, place = rec.place, reset = true): RefImage {
    const r: RefImage = { ...rec, place };
    const L = (id: string) => this.landmark(id);
    const fh = L('forehead'), mn = L('menton'), na = L('nasion'), ei = this.mean(['eye-inner-l', 'eye-inner-r']), et = this.mean(['ear-top-l', 'ear-top-r']);
    const midY = fh && mn ? (fh.y + mn.y) / 2 : 1.6;
    if (place === 'front') r.at = [0, midY, ei ? ei.z : 0.08];
    else if (place !== 'screen') r.at = [0, midY, na && et ? (na.z + et.z) / 2 : 0.0];
    if (reset) {
      const faceH = fh && mn ? fh.y - mn.y : 0.17;
      if (place === 'screen') r.screen = { size: 0.8, x: 0, y: 0, rot: 0 };
      else r.plane = { size: Math.max(0.05, faceH * 2), x: 0, y: 0, rot: 0 };
      r.marks = undefined;
      r.pair = undefined;
    }
    return r;
  }
  /** a landmark as baked now (null before the first bake) */
  landmark(id: string): THREE.Vector3 | null {
    const e = this.editor, L = e?.landmarks, i = e?.face?.landmarks.findIndex((x) => x.id === id) ?? -1;
    return L && i >= 0 && L.length >= 3 * i + 3 ? new THREE.Vector3(L[3 * i], L[3 * i + 1], L[3 * i + 2]) : null;
  }
  private mean(ids: string[]): THREE.Vector3 | null {
    const out = new THREE.Vector3();
    for (const id of ids) { const p = this.landmark(id); if (!p) return null; out.add(p); }
    return out.multiplyScalar(1 / ids.length);
  }

  /** a picture out of the list (its plane gone; its pixels kept for Restore until the next delete) */
  remove(id: string): void {
    const s = getR(), i = s.images.findIndex((x) => x.id === id);
    if (i < 0) return;
    const image = s.images[i], e = this.entries.get(id);
    this.purgeTrash();
    if (e) {
      if (this.grab?.e === e) this.cancelGrab();
      this.entries.delete(id);
      this.disposeEntry(e, false);
      this.trashBitmap = e.bitmap;
    }
    const thumbs = { ...s.thumbs };
    this.trashThumb = thumbs[id] ?? '';
    delete thumbs[id];
    setR({ images: s.images.filter((x) => x.id !== id), thumbs, selected: s.selected === id ? null : s.selected, trash: e ? { image, index: i } : null, align: s.align?.id === id ? null : s.align, status: '' });
  }
  /** the last deleted picture back where it was */
  restore(): void {
    const s = getR(), t = s.trash;
    if (!t || !this.trashBitmap) return;
    this.make(t.image, this.trashBitmap);
    this.trashBitmap = null;
    const images = [...s.images];
    images.splice(Math.min(t.index, images.length), 0, t.image);
    setR({ images, trash: null, selected: t.image.id, thumbs: this.trashThumb ? { ...s.thumbs, [t.image.id]: this.trashThumb } : s.thumbs });
    this.trashThumb = '';
  }
  /** the deleted picture's pixels let go (its bytes go at the character's next load: they are no longer listed) */
  private purgeTrash(): void {
    this.trashBitmap?.close();
    this.trashBitmap = null;
    if (this.trashThumb) URL.revokeObjectURL(this.trashThumb);
    this.trashThumb = '';
    if (getR().trash) setR({ trash: null });
  }

  move(id: string, to: number): void {
    const s = getR(), i = s.images.findIndex((x) => x.id === id);
    if (i < 0) return;
    const j = Math.max(0, Math.min(s.images.length - 1, to));
    if (i === j) return;
    const images = [...s.images];
    const [x] = images.splice(i, 1);
    images.splice(j, 0, x);
    setR({ images });
  }

  // ---- the planes
  private make(rec: RefImage, bitmap: ImageBitmap): void {
    const tex = new THREE.Texture(bitmap);
    tex.flipY = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    const u = uniforms(tex);
    const mat = new THREE.ShaderMaterial({
      uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.name = `ref-image ${rec.id}`;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    // (shown once the store has it: apply)
    mesh.visible = false;
    const e: Entry = { rec, bitmap, tex, mat, mesh, O: new THREE.Vector3(), R: new THREE.Vector3(), U: new THREE.Vector3(), N: new THREE.Vector3(), drag: null, fade: 1, alignBoost: false };
    mesh.onBeforeRender = (renderer, _scene, camera) => this.beforeRender(e, renderer, camera);
    this.entries.set(rec.id, e);
    this.group.add(mesh);
  }

  private disposeEntry(e: Entry, bitmap = true): void {
    e.mesh.removeFromParent();
    e.mat.dispose();
    e.tex.dispose();
    if (bitmap) e.bitmap.close();
  }
  private drop(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.entries.delete(id);
    this.disposeEntry(e);
  }

  /** every plane as the store has it */
  private applyAll(): void {
    const s = getR(), n = s.images.length;
    this.group.visible = !s.hideAll;
    s.images.forEach((rec, i) => {
      const e = this.entries.get(rec.id);
      if (!e) return;
      e.rec = rec;
      this.apply(e, n - i, s);
    });
    this.stage?.invalidate();
  }

  /** a plane's look, place and draw order (`rank`: higher draws later, over the lower) */
  private apply(e: Entry, rank: number, s: RefsUi = getR()): void {
    const r = e.rec, u = e.mat.uniforms as Uniforms;
    e.mesh.visible = r.visible;
    u.uGrey.value = r.grey ? 1 : 0;
    u.uBright.value = r.brightness;
    u.uContrast.value = Math.max(0, 1 + r.contrast);
    const sel = s.selected === r.id && this.active;
    u.uSel.value = sel && !r.locked ? 1 : 0;
    const marks = s.align?.id === r.id ? s.align.marks : sel && r.marks ? r.marks : [];
    u.uMarkA.value.set(marks[0]?.[0] ?? 0, marks[0]?.[1] ?? 0, marks[0] ? 1 : 0);
    u.uMarkB.value.set(marks[1]?.[0] ?? 0, marks[1]?.[1] ?? 0, marks[1] ? 1 : 0);
    // (Align draws its picture over the head, so the marks can be clicked where the head would cover them)
    const aligning = s.align?.id === r.id;
    const over = r.depth === 'over' || aligning;
    e.alignBoost = aligning;
    if (e.mat.transparent !== over) { e.mat.transparent = over; e.mat.needsUpdate = true; }
    // (behind: first of the opaque pass, so everything covers it; over: last of the scene's, before the tools' handles)
    e.mesh.renderOrder = over ? 1000 + rank : -1000 + rank;
    u.uScreen.value = r.place === 'screen' ? 1 : 0;
    this.place(e);
  }

  /** a plane's matrix from its place (the screen's is made each frame, beforeRender) */
  private place(e: Entry): void {
    const r = e.rec;
    frameOf(r.place, e.R, e.U, e.N);
    e.O.set(r.at[0], r.at[1], r.at[2]);
    if (r.place === 'screen') return;
    const t = e.drag ?? r.plane, aspect = r.w / Math.max(1, r.h);
    _m.makeBasis(e.R, e.U, e.N);
    _m.multiply(_m2.makeRotationZ(t.rot));
    _m.multiply(_m2.makeScale(t.size * aspect * (r.flip ? -1 : 1), t.size, 1));
    _c.copy(e.O).addScaledVector(e.R, t.x).addScaledVector(e.U, t.y);
    _m.setPosition(_c);
    e.mesh.matrix.copy(_m);
    e.mesh.matrixWorldNeedsUpdate = true;
  }

  /** each frame a plane draws: its fade (the camera's side), the screen's place in clip space */
  private beforeRender(e: Entry, renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const r = e.rec, u = e.mat.uniforms as Uniforms;
    let fade = 1;
    if (r.place === 'screen') {
      renderer.getSize(_size);
      const W = Math.max(1, _size.x), H = Math.max(1, _size.y), t = e.drag ?? r.screen, aspect = r.w / Math.max(1, r.h);
      const k = t.size * H, c = Math.cos(t.rot), s = Math.sin(t.rot), fx = aspect * (r.flip ? -1 : 1);
      // ndc = A·position.xy + T: the picture's height t.size view heights, at (x, y) view heights from the centre
      u.uScrA.value.set((2 / W) * k * c * fx, (2 / H) * k * s * fx, (2 / W) * -k * s, (2 / H) * k * c);
      u.uScrT.value.set((2 * t.x * H) / W, 2 * t.y);
    } else if (r.autoFade) {
      const t = e.drag ?? r.plane;
      _c.copy(e.O).addScaledVector(e.R, t.x).addScaledVector(e.U, t.y);
      fade = smooth(0.5, 0.866, _v.copy(camera.position).sub(_c).normalize().dot(e.N));
    }
    e.fade = fade;
    u.uFade.value = fade;
    u.uAlpha.value = (e.alignBoost ? Math.max(0.75, r.opacity) : r.opacity) * fade;
  }

  // ---- the pointer on the view
  /** where on the picture a canvas point (css px from its top left) falls: its uv into `out`, or false off it */
  private hit(e: Entry, px: number, py: number, out: [number, number]): boolean {
    const r = e.rec, s = this.stage;
    if (!s) return false;
    const aspect = r.w / Math.max(1, r.h);
    const t = e.drag ?? (r.place === 'screen' ? r.screen : r.plane);
    if (!this.onPlane(e, px, py, _p2)) return false;
    const dx = _p2[0] - t.x, dy = _p2[1] - t.y, c = Math.cos(-t.rot), sn = Math.sin(-t.rot);
    let lu = (c * dx - sn * dy) / t.size;
    const lv = (sn * dx + c * dy) / t.size;
    if (r.flip) lu = -lu;
    out[0] = lu / aspect + 0.5;
    out[1] = lv + 0.5;
    return out[0] >= 0 && out[0] <= 1 && out[1] >= 0 && out[1] <= 1;
  }

  /** a canvas point on a picture's plane (m in its frame from `at`) or on the screen (view heights from the centre) */
  private onPlane(e: Entry, px: number, py: number, out: [number, number]): boolean {
    const s = this.stage!, W = Math.max(1, this.rect.w), H = Math.max(1, this.rect.h);
    if (e.rec.place === 'screen') { out[0] = (px - W / 2) / H; out[1] = (H / 2 - py) / H; return true; }
    _ndc.set((px / W) * 2 - 1, -(py / H) * 2 + 1);
    _ray.setFromCamera(_ndc, s.camera);
    _plane.setFromNormalAndCoplanarPoint(e.N, e.O);
    if (!_ray.ray.intersectPlane(_plane, _v)) return false;
    _w.copy(_v).sub(e.O);
    out[0] = _w.dot(e.R);
    out[1] = _w.dot(e.U);
    return true;
  }

  private readRect(): void {
    const c = this.stage?.canvas;
    if (!c) return;
    const b = c.getBoundingClientRect();
    this.rect.l = b.left; this.rect.t = b.top; this.rect.w = b.width; this.rect.h = b.height;
  }

  /** a press on the canvas: Align's mark, or the picked picture's drag. True: it is the pictures' */
  pointerDown(ev: PointerEvent): boolean {
    const s = this.sync(), st = getR();
    if (!s || ev.button !== 0 || ev.target !== s.canvas || s.lightKey || s.leftPans || st.hideAll || !this.active) return false;
    this.readRect();
    const px = ev.clientX - this.rect.l, py = ev.clientY - this.rect.t;
    if (st.align) {
      const e = this.entries.get(st.align.id);
      if (!e || !this.hit(e, px, py, _st)) return false;
      const marks = [...st.align.marks, [_st[0], _st[1]] as [number, number]];
      if (marks.length < 2) setR({ align: { ...st.align, marks } });
      else this.finishAlign(st.align.id, st.align.pair, [marks[0], marks[1]]);
      return true;
    }
    const e = st.selected ? this.entries.get(st.selected) : undefined;
    if (!e || !e.rec.visible || e.rec.locked || e.fade < 0.15 || !this.hit(e, px, py, _st)) return false;
    // (behind the head, the body covers the picture: a press on it is the body's)
    if (e.rec.depth === 'behind' && s.pickBody(s.rayAt(ev))) return false;
    const from = { ...(e.rec.place === 'screen' ? e.rec.screen : e.rec.plane) };
    if (!this.onPlane(e, px, py, _p2)) return false;
    this.grab = { e, kind: ev.shiftKey ? 'scale' : ev.altKey ? 'turn' : 'move', pid: ev.pointerId, x0: px, y0: py, from, h0: [_p2[0], _p2[1]] };
    e.drag = { ...from };
    try { s.canvas.setPointerCapture(ev.pointerId); } catch { /* a synthetic pointer */ }
    return true;
  }

  /** the pointer moving: the drag's picture (Head mode's cursor stays the plain arrow). True: it is the pictures' */
  pointerMove(ev: PointerEvent): boolean {
    const g = this.grab, s = this.stage;
    if (!s || !g) return false;
    if (ev.pointerId !== g.pid) return true;
    const px = ev.clientX - this.rect.l, py = ev.clientY - this.rect.t, d = g.e.drag!;
    if (g.kind === 'move') {
      if (this.onPlane(g.e, px, py, _p2)) { d.x = g.from.x + _p2[0] - g.h0[0]; d.y = g.from.y + _p2[1] - g.h0[1]; }
    } else if (g.kind === 'scale') d.size = Math.max(0.005, g.from.size * Math.exp(-(py - g.y0) / 160));
    else d.rot = wrapAngle(g.from.rot - (px - g.x0) / 140);
    if (g.e.rec.place !== 'screen') this.place(g.e);
    s.invalidate();
    return true;
  }

  /** the press let go: the drag kept (the store, then storage) */
  pointerUp(ev?: PointerEvent): boolean {
    const g = this.grab;
    if (!g || (ev && ev.pointerId !== g.pid)) return false;
    this.grab = null;
    const d = g.e.drag!;
    g.e.drag = null;
    this.update(g.e.rec.id, g.e.rec.place === 'screen' ? { screen: { ...d } } : { plane: { ...d } });
    return true;
  }

  private cancelGrab(): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    g.e.drag = null;
    this.place(g.e);
    this.stage?.invalidate();
  }

  // ---- Align
  startAlign(id: string, pair: AlignPair): void {
    const r = this.get(id);
    if (!r) return;
    if (!r.visible) this.update(id, { visible: true });
    setR({ align: { id, pair, marks: [] }, selected: id, hideAll: false, status: '' });
    // (a plane's marks are clicked looking straight at it: no fade, no slant)
    this.lookAt(id);
  }
  cancelAlign(): void { if (getR().align) setR({ align: null }); }

  /** the marks clicked: the picture moved so they land on the pair's landmarks */
  private finishAlign(id: string, pair: AlignPair, marks: [[number, number], [number, number]]): void {
    const msg = this.alignTo(id, pair, marks);
    setR({ align: null, status: msg });
  }

  /** the picture scaled, turned and moved in its plane so `marks` land on the pair's landmarks: the message to show */
  alignTo(id: string, pair: AlignPair, marks: [[number, number], [number, number]]): string {
    const r = this.get(id), p = ALIGN_PAIRS[pair], s = this.stage;
    const A = this.mean(p.a), B = this.mean(p.b);
    if (!r || !A || !B || !s) return 'The face has not baked yet: try again in a moment.';
    const aspect = r.w / Math.max(1, r.h);
    const local = (m: [number, number]): [number, number] => [(r.flip ? -1 : 1) * (m[0] - 0.5) * aspect, m[1] - 0.5];
    let targets: [[number, number], [number, number]], at = r.at;
    if (r.place === 'screen') {
      const W = Math.max(1, s.canvas.clientWidth), H = Math.max(1, s.canvas.clientHeight);
      const sc = (v: THREE.Vector3): [number, number] => { const q = s.toScreen(v); return [(q.x - W / 2) / H, (H / 2 - q.y) / H]; };
      targets = [sc(A), sc(B)];
    } else {
      // (the plane through the landmarks' midpoint: they land in 3D, so they stay on them as the camera moves)
      const mid = A.clone().add(B).multiplyScalar(0.5);
      at = [mid.x, mid.y, mid.z];
      const R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3();
      frameOf(r.place, R, U, N);
      const pl = (v: THREE.Vector3): [number, number] => { const d = v.clone().sub(mid); return [d.dot(R), d.dot(U)]; };
      targets = [pl(A), pl(B)];
    }
    const m1 = local(marks[0]), m2 = local(marks[1]);
    const one = similarity(m1, m2, targets[0], targets[1]), two = similarity(m1, m2, targets[1], targets[0]);
    const best = one && two ? (Math.abs(one.rot) <= Math.abs(two.rot) ? one : two) : one ?? two;
    if (!best) return 'The two marks are on the same spot: click two points apart.';
    if (r.place === 'screen') this.update(id, { screen: best, marks, pair });
    else this.update(id, { plane: best, at, marks, pair });
    return r.place === 'screen'
      ? `Aligned on the ${p.title.toLowerCase()} as the view shows them now: a screen picture stays put while the camera moves.`
      : `Aligned on the ${p.title.toLowerCase()}: the marks are on the landmarks.`;
  }

  /** Align again with the last marks (after the head moved: an age, a height) */
  realign(id: string): string {
    const r = this.get(id);
    if (!r?.marks || !r.pair) return '';
    const msg = this.alignTo(id, r.pair, r.marks);
    setR({ status: msg });
    return msg;
  }

  /** flipped: an aligned picture mirrored about its marks (they stay on the landmarks, not turned over), else about
   *  its centre */
  flip(id: string): void {
    const r = this.get(id);
    if (!r) return;
    const t = r.place === 'screen' ? r.screen : r.plane, m = r.marks;
    if (!m) { this.update(id, { flip: !r.flip }); return; }
    const aspect = r.w / Math.max(1, r.h);
    const local = (mk: [number, number], f: boolean): [number, number] => [(f ? -1 : 1) * (mk[0] - 0.5) * aspect, mk[1] - 0.5];
    const to = (q: [number, number]): [number, number] => {
      const c = Math.cos(t.rot), s = Math.sin(t.rot);
      return [t.x + t.size * (c * q[0] - s * q[1]), t.y + t.size * (s * q[0] + c * q[1])];
    };
    // (the marks onto the places they have now, the way that keeps its turn: a pair across the face swaps sides, a pair
    // down it keeps them)
    const T1 = to(local(m[0], r.flip)), T2 = to(local(m[1], r.flip)), a = local(m[0], !r.flip), b = local(m[1], !r.flip);
    const one = similarity(a, b, T1, T2), two = similarity(a, b, T2, T1);
    const off = (q: RefXform | null) => (q ? Math.abs(wrapAngle(q.rot - t.rot)) : Infinity);
    const x = off(one) <= off(two) ? one : two;
    if (!x) { this.update(id, { flip: !r.flip }); return; }
    this.update(id, r.place === 'screen' ? { flip: !r.flip, screen: x } : { flip: !r.flip, plane: x });
  }

  /** the camera straight at a plane picture (the stage's view gizmo keys) */
  lookAt(id: string): void {
    const r = this.get(id), s = this.sync();
    if (!r || !s || r.place === 'screen') return;
    s.lookFrom(r.place === 'front' ? 'z+' : r.place === 'left' ? 'x+' : 'x-');
  }
}

/** the similarity (scale, turn, move) taking a1 to b1 and a2 to b2 */
function similarity(a1: [number, number], a2: [number, number], b1: [number, number], b2: [number, number]): RefXform | null {
  const dax = a2[0] - a1[0], day = a2[1] - a1[1], dbx = b2[0] - b1[0], dby = b2[1] - b1[1];
  const la = Math.hypot(dax, day), lb = Math.hypot(dbx, dby);
  if (la < 1e-6 || lb < 1e-9) return null;
  const size = lb / la, rot = wrapAngle(Math.atan2(dby, dbx) - Math.atan2(day, dax));
  const c = Math.cos(rot), s = Math.sin(rot);
  return { size, rot, x: b1[0] - size * (c * a1[0] - s * a1[1]), y: b1[1] - size * (s * a1[0] + c * a1[1]) };
}

/** a stored record with any field a newer version added */
function fresh(r: RefImage): RefImage {
  return {
    ...r, opacity: r.opacity ?? 0.85, depth: r.depth ?? 'behind', autoFade: r.autoFade ?? true, grey: !!r.grey, brightness: r.brightness ?? 0, contrast: r.contrast ?? 0,
    plane: r.plane ?? { size: 0.34, x: 0, y: 0, rot: 0 }, screen: r.screen ?? { size: 0.8, x: 0, y: 0, rot: 0 }, at: r.at ?? [0, 1.6, 0.08],
  };
}

/** a file decoded, and downscaled when its larger side is over 2048 px (the blob kept is then the smaller one) */
async function fitted(f: Blob): Promise<{ blob: Blob; bitmap: ImageBitmap }> {
  const src = await createImageBitmap(f, { premultiplyAlpha: 'none' });
  const k = MAX_PX / Math.max(src.width, src.height);
  if (k >= 1) return { blob: f, bitmap: src };
  const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  src.close();
  const png = f.type === 'image/png' || f.type === 'image/gif' || f.type === 'image/webp';
  const blob = await new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('the downscale did not encode'))), png ? 'image/png' : 'image/jpeg', 0.92));
  const bitmap = await createImageBitmap(c, { premultiplyAlpha: 'none' });
  c.width = c.height = 0;
  return { blob, bitmap };
}

/** a picture's thumbnail (112 px on its larger side) */
async function thumbOf(b: ImageBitmap, png: boolean): Promise<Blob> {
  const k = Math.min(1, THUMB_PX / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(b, 0, 0, c.width, c.height);
  const out = await new Promise<Blob>((done, fail) => c.toBlob((x) => (x ? done(x) : fail(new Error('the thumbnail did not encode'))), png ? 'image/png' : 'image/jpeg', 0.85));
  c.width = c.height = 0;
  return out;
}

/** the one layer (the window's stage changes; the pictures stay) */
export const refs = new RefLayer();
