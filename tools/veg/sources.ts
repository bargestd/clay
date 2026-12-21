// The palm models looked at in the plant playground (Kobina, 12 Dec 2026: "i want to be able to view all the palm models
// models you got"): every downloaded palm the palms were studied in or dressed from, and the others found on his drive
// (tools/veg/palmserve.ts SOURCES), drawn as they come: a GLB with its own materials; a zip of OBJs (their material
// files left out of the zip) with each part's pictures as the source's table pairs them (tools/veg/palmserve.ts maps), or
// by a guess (the cut-out whose opaque part its uv fall on; else a bark or trunk picture), said so in the panel. A
// picture's _Normal, _Roughness and _alpha beside it go with it. Dev only, nothing written.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export interface Source {
  id: string; label: string; used: string; kind: 'glb' | 'zip'; bytes: number; maps?: Record<string, string>; paired?: string; up?: 'z';
  credit: { author?: string; license?: string; source?: string; title?: string } | null;
}
export const isSource = (subject: string) => subject.startsWith('source:');

export const srcSt = {
  list: [] as Source[],
  /** the one shown: its parts, triangles, size, and how its pictures were laid on */
  tris: 0, meshes: 0, height: 0, reach: 0, loadMs: 0, guessed: false, turned: false, error: '',
};

let listing: Promise<Source[]> | null = null;
/** the models the server has (GET /palm-sources), once */
export function listSources(): Promise<Source[]> {
  return listing ??= fetch('/palm-sources').then((r) => r.json() as Promise<Source[]>).then((l) => (srcSt.list = l)).catch(() => (srcSt.list = []));
}

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** each model as loaded, kept for the page's life (a few, and looked at again and again) */
const cache = new Map<string, Promise<THREE.Object3D>>();

/** a picture of the zip, as a texture (a colour one in sRGB) */
async function picture(bytes: Uint8Array, colour: boolean): Promise<{ tex: THREE.Texture; bmp: ImageBitmap }> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart]), { imageOrientation: 'flipY' });
  const tex = new THREE.Texture(bmp);
  tex.flipY = false; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; tex.needsUpdate = true;
  if (colour) tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, bmp };
}
/** where a picture is opaque, at 128 px: its own alpha, or (a separate cut-out picture) its red; null if it has none */
function maskOf(bmp: ImageBitmap, own: boolean): { a: Uint8ClampedArray; w: number; h: number } | null {
  const w = 128, h = 128, cx = new OffscreenCanvas(w, h).getContext('2d')!;
  cx.drawImage(bmp, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data, a = new Uint8ClampedArray(w * h);
  let cut = false;
  for (let i = 0; i < w * h; i++) { a[i] = d[i * 4 + (own ? 3 : 0)]; if (a[i] < 128) cut = true; }
  return cut ? { a, w, h } : null;
}
/** a set of pictures: the colour one and those named after it (_Normal, _Roughness, _alpha) */
interface PicSet { name: string; map: THREE.Texture | null; normal?: THREE.Texture; rough?: THREE.Texture; alpha?: THREE.Texture; mask: { a: Uint8ClampedArray; w: number; h: number } | null }
const ROLE = /[_ -]?(normal|nrm|_n_|roughness|rough|alpha|opacity|mask|transmission|translucency)(?=[_ .-]|$)/i;
async function pictureSets(files: Record<string, Uint8Array>): Promise<PicSet[]> {
  const pngs = Object.entries(files).filter(([n]) => /\.(png|jpe?g)$/i.test(n) && !/(^|\/)(\._|__MACOSX)/.test(n));
  const sets = new Map<string, PicSet>();
  const stem = (n: string) => n.replace(/\.[a-z]+$/i, '').replace(ROLE, '');
  // (the colour pictures first: those with no role in their name)
  for (const [n, b] of pngs.filter(([n]) => !ROLE.test(n.replace(/\.[a-z]+$/i, '')))) {
    const p = await picture(b, true);
    sets.set(stem(n), { name: n, map: p.tex, mask: maskOf(p.bmp, true) });
  }
  for (const [n, b] of pngs.filter(([n]) => ROLE.test(n.replace(/\.[a-z]+$/i, '')))) {
    const role = ROLE.exec(n.replace(/\.[a-z]+$/i, ''))![1].toLowerCase(), s = sets.get(stem(n));
    if (!s || /transmission|translucency/.test(role)) continue;
    const p = await picture(b, false);
    if (/normal|nrm|_n_/.test(role)) s.normal = p.tex;
    else if (/rough/.test(role)) s.rough = p.tex;
    else { s.alpha = p.tex; s.mask = maskOf(p.bmp, false); }
  }
  return [...sets.values()];
}
/** the share of a part's triangles whose middle falls on the picture's opaque part (its uv as the OBJ gives them) */
function cover(geo: THREE.BufferGeometry, m: NonNullable<PicSet['mask']>): number {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return 0;
  const n = uv.count / 3, step = Math.max(1, Math.floor(n / 600));
  let on = 0, all = 0;
  for (let t = 0; t < n; t += step) {
    let u = 0, v = 0;
    for (let k = 0; k < 3; k++) { u += uv.getX(t * 3 + k); v += uv.getY(t * 3 + k); }
    u = ((u / 3) % 1 + 1) % 1; v = ((v / 3) % 1 + 1) % 1;
    const x = Math.min(m.w - 1, Math.floor(u * m.w)), y = Math.min(m.h - 1, Math.floor(v * m.h));
    if (m.a[y * m.w + x] >= 128) on++;
    all++;
  }
  return all ? on / all : 0;
}

async function loadZip(buf: ArrayBuffer, maps: Record<string, string> = {}): Promise<THREE.Object3D> {
  const files = unzipSync(new Uint8Array(buf));
  const sets = await pictureSets(files);
  let guessed = false;
  // (a picture by its name, without its extension, as the source's table names it: a colour one in sRGB; a cut-out read
  // as a mask from its red as well, for alphaMap, which reads green)
  const byName = new Map<string, Uint8Array>();
  for (const [n, b] of Object.entries(files)) if (/\.(png|jpe?g)$/i.test(n) && !/(^|\/)(\._|__MACOSX)/.test(n)) byName.set(n.split('/').pop()!.replace(/\.[a-z]+$/i, ''), b);
  const made = new Map<string, Promise<THREE.Texture | null>>();
  const tex = (n: string | undefined, colour: boolean) => {
    if (!n) return Promise.resolve(null);
    const k = `${n}|${colour}`;
    if (!made.has(k)) made.set(k, byName.has(n) ? picture(byName.get(n)!, colour).then((p) => p.tex) : Promise.resolve(null));
    return made.get(k)!;
  };
  const named = async (m: string): Promise<PicSet | null> => {
    const [c, nrm, al] = m.split('|');
    // (a colour picture alone: its own set, the _Normal, _Roughness and _alpha named after it)
    if (!nrm && !al) { const s = sets.find((x) => x.name.replace(/\.[a-z]+$/i, '').split('/').pop() === c); if (s) return s; }
    const [map, normal, alpha] = await Promise.all([tex(c, true), tex(nrm, false), tex(al, false)]);
    return map ? { name: c, map, normal: normal ?? undefined, alpha: alpha ?? undefined, mask: alpha ? { a: new Uint8ClampedArray(1), w: 1, h: 1 } : null } : null;
  };
  const g = new THREE.Group();
  const objLoader = new OBJLoader();
  for (const [name, bytes] of Object.entries(files).filter(([n]) => /\.obj$/i.test(n) && !/(^|\/)(\._|__MACOSX)/.test(n)).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))) {
    const o = objLoader.parse(new TextDecoder().decode(bytes));
    o.name = name;
    // (its pictures: as the source's own table names them; else the cut-out it covers best, if it lies on one; else a
    // bark or trunk picture; else the first)
    const m0 = maps[name.split('/').pop()!], pair = m0 ? await named(m0) : null;
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      let best: PicSet | null = pair;
      if (!best) {
        guessed = true;
        let score = 0;
        for (const s of sets) { if (!s.mask) continue; const c = cover(mesh.geometry, s.mask); if (c > score) { score = c; best = s; } }
        if (score < 0.6) best = sets.find((s) => !s.mask && /bark|trunk|stem|stalk/i.test(s.name)) ?? sets.find((s) => !s.mask) ?? sets[0] ?? null;
      }
      const cut = !!best?.mask;
      mesh.material = new THREE.MeshStandardMaterial({ map: best?.map ?? null, normalMap: best?.normal ?? null, roughnessMap: best?.rough ?? null,
        alphaMap: best?.alpha ?? null, alphaTest: cut ? 0.5 : 0, side: THREE.DoubleSide, roughness: best?.rough ? 1 : 0.85 });
      mesh.userData.picture = best?.name ?? 'none';
    });
    g.add(o);
  }
  g.userData.guessed = guessed;
  return g;
}

/** the model `id`, stood on the ground at the origin (its foot's middle), in metres as it comes (a zip in centimetres,
 *  over 100 m tall, brought to metres) */
export async function loadSource(id: string): Promise<{ obj: THREE.Object3D; height: number; reach: number }> {
  const t0 = performance.now();
  const p = cache.get(id) ?? (async () => {
    const s = (await listSources()).find((x) => x.id === id);
    const buf = await (await fetch(`/palm-source/${id}`)).arrayBuffer();
    const obj = s?.kind === 'zip' ? await loadZip(buf, s.maps) : (await gltf.parseAsync(buf, '')).scene;
    // (stood up: a model made with z up, as the source's table says, or a zip's taller along z than y by half again)
    let box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3());
    if (s?.up === 'z' || (s?.kind === 'zip' && !s.up && sz.z > 1.5 * sz.y && box.min.z > -0.1 * sz.z)) {
      obj.rotation.x = -Math.PI / 2; obj.updateMatrixWorld(true); obj.userData.turned = true;
      box = new THREE.Box3().setFromObject(obj); sz = box.getSize(new THREE.Vector3());
    }
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 100) { obj.scale.setScalar(0.01); obj.updateMatrixWorld(true); box.setFromObject(obj); }
    const c = box.getCenter(new THREE.Vector3());
    const root = new THREE.Group();
    obj.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    root.add(obj);
    root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    root.userData.guessed = !!obj.userData.guessed; root.userData.turned = !!obj.userData.turned;
    return root;
  })();
  cache.set(id, p);
  const obj = await p;
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  let tris = 0, meshes = 0;
  obj.traverse((m) => { const g = (m as THREE.Mesh).isMesh ? (m as THREE.Mesh).geometry : null; if (g) { meshes++; tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3; } });
  Object.assign(srcSt, { tris, meshes, height: size.y, reach: Math.max(size.x, size.z) / 2, loadMs: performance.now() - t0, guessed: !!obj.userData.guessed, turned: !!obj.userData.turned, error: '' });
  return { obj, height: size.y, reach: Math.max(size.x, size.z) / 2 };
}
