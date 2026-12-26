// Models of the asset library in the model editor (Kobina, 15 Dec 2026: "use it to create a new model in studio mode or
// in game mode (with the game in the background, like we're able to do for editing) ... use it to open a model and add
// to our assets ... use it to add a model to our assets store"). Three ways in, one way out:
//   - a new model: an empty document, alone in the studio or in the game at the ground in the middle of the view;
//   - a model file (.glb) from disk: its objects read as a landmark's are, its materials named as the editor's looks
//     (colour, roughness, metalness from the file; its textures are not carried);
//   - a model of the library (one imported or added here, or one of Clay's model-assets): from its file, alone, or in
//     the game where a placement of it stands (that placement held out of the game's drawing while it is in hand: the
//     window does it, ModelEditor.tsx).
// Saved, the whole model is written as one GLB (glb.ts writeOverlay, every object) and goes into the library as an
// import does (src/editor/modules/placedAssets.tsx importModel: public/edits/assets through the dev server, listed in
// world.json `assetFiles` at the editor's next Save); a new model made in the game is placed where it was made, the
// first time it is saved. Any model in hand (a landmark, a host's document) can be added to the library as a copy.
// Nothing here runs in the game: the editor's only (the shipped build has none).
import { leaving } from './leave';
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { host } from '../host';
import { viewRect } from '../../ui/viewport';
import { assetBounds, importModel, placeAtOrigin, recOf } from '../modules/placedAssets';
import { bake, docOf, docTris, meshOf, useModel, type Doc, type ModelOpen, type ModelState } from './doc';
import { glbRsReady, readModel, writeOverlay, type OverlayObject } from './glb';
import { withThatch } from './placing';
import { nameOf, specOf } from './looks';

/** the store's state for a model just opened: no history, no selection, nothing faded */
const fresh = (): Partial<ModelState> => ({ past: [], future: [], active: null, sel: [], vsel: [], esel: [], osel: [], fade: {} });

/** a file's stem made a library name: words, not a file name */
const titleOf = (file: string): string => file.replace(/^.*[\\/]/, '').replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Model';

/** where a new model stands in the game: the ground (or what is built) in the middle of the view */
function spotHere(): NonNullable<ModelOpen['spot']> {
  const h = host(), p = h.pick(viewRect.x + viewRect.w / 2, viewRect.y + viewRect.h / 2);
  const c = h.camera, at = p ?? c.position.clone().addScaledVector(c.getWorldDirection(new THREE.Vector3()), 60);
  const z = p ? p.y : h.terrain.heightAt(at.x, -at.z);
  return { x: +at.x.toFixed(2), y: +(-at.z).toFixed(2), z: +z.toFixed(2), turn: 0, scale: [1, 1, 1], place: null, lift: 0 };
}

function opened(open: ModelOpen, doc: Doc, status: string): void {
  useModel.setState({ open, doc, saved: doc, loading: null, tris0: docTris(doc), ...fresh(), active: doc.order.find((k) => !doc.objs[k].inst) ?? null, status });
}

/** a new model, empty: alone in the studio, or in the game at the middle of the view */
export function newModel(where: ModelOpen['where'] = 'window'): void { leaving(() => makeNew(where)); }
function makeNew(where: ModelOpen['where']): void {
  const open: ModelOpen = { kind: 'asset', id: '', level: 'full', stem: 'new-model', title: 'New model', where, asset: '', ...(where === 'world' ? { spot: spotHere() } : {}) };
  const doc: Doc = { order: [], objs: {}, deleted: [] };
  // (made, not opened: a new model has nothing to save until something is drawn)
  useModel.setState({ open, doc, saved: doc, loading: null, tris0: 0, ...fresh(), status: 'A new model: draw a shape on the ground (Rectangle, Ellipse, Line) or add one (G), then Save adds it to the assets' });
}

// ---- reading a file

/** the materials of a GLB (its JSON chunk) by name: its base colour (sRGB bytes), roughness and metalness */
function materialsOf(buf: ArrayBuffer): Map<string, { rgb: [number, number, number]; rough: number; metal: number }> {
  const out = new Map<string, { rgb: [number, number, number]; rough: number; metal: number }>();
  try {
    const dv = new DataView(buf), n = dv.getUint32(12, true);
    const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))) as { materials?: { name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[]; roughnessFactor?: number; metallicFactor?: number } }[] };
    const srgb = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
    for (const m of j.materials ?? []) {
      const p = m.pbrMetallicRoughness ?? {}, c = p.baseColorFactor ?? [1, 1, 1, 1];
      out.set(m.name ?? '', { rgb: [srgb(c[0]), srgb(c[1]), srgb(c[2])], rough: p.roughnessFactor ?? 1, metal: p.metallicFactor ?? 1 });
    }
  } catch { /* not a GLB's JSON: readModel says why */ }
  return out;
}

/** a model file's document: every object the hand's (it is written whole), its materials named as looks */
function docOfFile(buf: ArrayBuffer): Doc {
  const file = readModel(buf), mats = materialsOf(buf), names = new Map<string, string>();
  const look = (name: string): string => {
    if (/^(op|gl|cg|mu)_/.test(name)) return name;
    let n = names.get(name);
    if (n === undefined) {
      const m = mats.get(name), hex = (m?.rgb ?? [204, 204, 204]).map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, '0')).join('');
      n = nameOf({ ...specOf(''), finish: (m?.metal ?? 0) > 0.5 ? 'metal' : 'render', colour: `#${hex}`, rough: m ? Math.min(1, m.rough) : null, metal: m ? Math.min(1, m.metal) : null, wear: 0 });
      names.set(name, n);
    }
    return n;
  };
  for (const o of file.objects) o.mats = o.mats.map(look);
  const doc = docOf(file, new Set(file.objects.map((o) => o.name)), []);
  return doc;
}

/** a .glb file from disk opened (none given: one is asked for) */
export function openModelFile(where: ModelOpen['where'] = 'window', f?: File): void {
  if (!f) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.glb,model/gltf-binary';
    input.onchange = () => { const g = input.files?.[0]; if (g) openModelFile(where, g); };
    input.click();
    return;
  }
  leaving(() => openRead(where, f));
}
function openRead(where: ModelOpen['where'], f: File): void {
  const title = titleOf(f.name);
  const open: ModelOpen = { kind: 'asset', id: '', level: 'full', stem: f.name.replace(/\.glb$/i, ''), title, where, asset: '', ...(where === 'world' ? { spot: spotHere() } : {}) };
  useModel.setState({ open, loading: `Opening ${f.name}…`, doc: null, saved: null, ...fresh(), status: '' });
  void Promise.all([f.arrayBuffer(), glbRsReady()]).then(([buf]) => {
    if (useModel.getState().open !== open) return;
    const doc = docOfFile(buf);
    // (read, not saved yet: Save adds it to the assets)
    opened(open, { ...doc }, `${f.name}: ${doc.order.length} object${doc.order.length === 1 ? '' : 's'}, ${docTris(doc).toLocaleString()} triangles · Save adds it to the assets`);
    useModel.setState({ saved: null });
  }).catch((e: Error) => { if (useModel.getState().open === open) useModel.setState({ loading: `${f.name} could not be opened: ${e.message}` }); });
}

/** whether a library model can be opened (a file of its own: not one made in code, not an arrangement) */
export function canOpenAsset(id: string): boolean {
  const d = assetStore.get(id);
  return !!d && d.kind === 'gltf' && !!d.url && /\.glb(\?|$)/i.test(d.url);
}

/** a model of the library opened: alone, or in the game where placement `place` (its row's id, `asset:...`) stands, or
 *  at the middle of the view */
export function openAssetModel(id: string, where: ModelOpen['where'] = 'window', place?: string): void {
  const def = assetStore.get(id);
  if (!def || !canOpenAsset(id)) { useEditor.getState().setStatus(`${def?.name ?? id}: no model file to open (made in code, or an arrangement)`); return; }
  leaving(() => openDef(def, where, place));
}
function openDef(def: NonNullable<ReturnType<typeof assetStore.get>>, where: ModelOpen['where'], place?: string): void {
  const id = def.id;
  const stem = def.url!.replace(/\?.*$/, '').replace(/^.*\//, '').replace(/\.glb$/i, '');
  const open: ModelOpen = { kind: 'asset', id, level: 'full', stem, title: def.name, where, asset: def.category === 'Imported' ? id : '' };
  useModel.setState({ open, loading: `Opening ${def.name}…`, doc: null, saved: null, ...fresh(), status: '' });
  void (async () => {
    try {
      const res = await fetch(def.url!, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${res.status}`);
      const buf = await res.arrayBuffer();
      await glbRsReady();
      const doc = docOfFile(buf);
      if (useModel.getState().open !== open) return;
      let at = open;
      if (where === 'world') at = { ...open, spot: (place && spotOfPlacement(place, doc)) || spotHere() };
      opened(at, doc, `${def.name}: ${doc.order.length} object${doc.order.length === 1 ? '' : 's'}, ${docTris(doc).toLocaleString()} triangles${open.asset ? '' : ' · Save adds a copy to the assets (Clay\'s own file is not written)'}`);
    } catch (e) {
      if (useModel.getState().open === open) useModel.setState({ loading: `${def.name} could not be opened: ${(e as Error).message}` });
    }
  })();
}

/** where a placement draws its model (src/render/assetGeo.ts placementMatrix): its place, turn, stretch, the fit the
 *  game found for it (from the box it is drawn in), and the rise that stands it on its lowest point */
function spotOfPlacement(place: string, doc: Doc): NonNullable<ModelOpen['spot']> | null {
  const e = useEditor.getState().entities[place];
  if (!e) return null;
  const r = recOf(e), wb = new THREE.Box3();
  if (!assetBounds(e, wb) || wb.isEmpty()) return null;
  const mb = new THREE.Box3(), p = new THREE.Vector3();
  for (const k of doc.order) { const m = meshOf(doc.objs[k]); for (let v = 0; v < m.pos.length; v += 3) mb.expandByPoint(p.set(m.pos[v], m.pos[v + 1], m.pos[v + 2])); }
  if (mb.isEmpty()) return null;
  const my = mb.max.y - mb.min.y, f = my > 1e-4 && r.scale[1] ? (wb.max.y - wb.min.y) / (my * r.scale[1]) : 1;
  const abs = r.abs !== undefined;
  return { x: r.x, y: r.y, z: abs ? r.abs! + r.dz : wb.min.y, turn: r.turn, scale: [r.scale[0] * f, r.scale[1] * f, r.scale[2] * f], place, lift: abs ? 0 : -mb.min.y };
}

// ---- writing

/** every object of `doc` as the file's writer takes them (overlayOf's, for all of them, not only the hand's) */
function wholeOf(doc: Doc): OverlayObject[] {
  const out: OverlayObject[] = [];
  for (const k of doc.order) {
    const o = doc.objs[k], mesh = bake(o), used = new Map<number, number>(), mats: string[] = [];
    for (let i = 0; i < mesh.idx.length; i++) { const s = mesh.pm[mesh.idx[i] * 2]; if (!used.has(s)) { used.set(s, mats.length); mats.push(o.mats[s] ?? ''); } }
    for (let v = 0; v < mesh.pm.length / 2; v++) mesh.pm[v * 2] = used.get(mesh.pm[v * 2]) ?? 0;
    if (mesh.idx.length) out.push({ name: o.name, meshName: o.meshName, parent: null, mesh, mats, uvBox: o.uvBox, trs: o.trs, world: [...o.world], inst: o.inst });
  }
  return out;
}

const safe = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'model';

/** the model in hand written whole into the library under `name` (true: added). An asset model takes the library id
 *  it was given; a new one made in the game is placed where it was made */
export async function saveToAssets(name?: string): Promise<boolean> {
  const s = useModel.getState(), open = s.open, doc = s.doc;
  if (!open || !doc) return false;
  const objects = wholeOf(doc);
  if (!objects.length) { s.say('Nothing to add yet: draw or add a shape first'); return false; }
  if (!import.meta.env.DEV) { s.say('Adding to the assets needs the dev server (it writes the model\'s file)'); return false; }
  const title = (name ?? open.title).trim() || 'Model';
  s.say(`Adding ${title} to the assets…`);
  try {
    await glbRsReady();
    const file = new File([writeOverlay(withThatch(objects))], `${safe(title)}.glb`, { type: 'model/gltf-binary' });
    const id = await importModel(file);
    const def = assetStore.get(id);
    if (!def || def.ephemeral) throw new Error('the dev server did not keep the file');
    // (its picture new to the browser: the same name written again is a new file)
    if (def.url) assetStore.add({ ...def, url: `${def.url.replace(/\?.*$/, '')}?v=${Date.now().toString(36)}` });
    const now = useModel.getState();
    if (now.open === open && open.kind === 'asset') {
      let next: ModelOpen = { ...open, asset: id, id, title };
      // (a new model made in the game: placed where it was made, standing at its own origin)
      if (open.where === 'world' && open.spot && !open.spot.place) {
        placeAtOrigin(id, { x: open.spot.x, y: open.spot.y, z: open.spot.z });
        const placed = useEditor.getState().selectedIds.find((x) => x.startsWith('asset:'));
        if (placed) next = { ...next, spot: { ...open.spot, place: placed } };
      }
      useModel.setState({ open: next, saved: now.doc === doc ? doc : now.saved });
    }
    useModel.getState().say(`${title} is in the assets (Imported): ${objects.length} object${objects.length === 1 ? '' : 's'}, ${(file.size / 1e6).toFixed(2)} MB · the world's Save lists it in world.json${open.spot?.place ? '; a placement already in the game shows the change after a reload' : ''}`);
    return true;
  } catch (e) {
    useModel.getState().say(`Not added to the assets: ${(e as Error).message}`);
    return false;
  }
}
