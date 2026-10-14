// White box: while editing, the city's models are drawn plain, without their materials' painting (facades, roofs,
// textures, road wear): buildings, hand-built models, walls, road structures and street furniture in one light
// flat-shaded material, the roads in a grey one, glass in a pale one; the decals, the plants and the grass are not
// drawn. The shapes read at once and every model costs the cheapest shader there is. Switched off (or on leaving the
// editor) every model gets its own material back. Chunks that stream in meanwhile are whitened as they arrive: a frame
// compares a few numbers (the scene's child count, and the drawn roads' and the structures', which are rebuilt in
// place) and looks only at what changed.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { onFrame } from './frame';
import { useTools } from './tools';

const WHITE = new THREE.MeshLambertMaterial({ color: 0xe6e4df, flatShading: true });
const GREY = new THREE.MeshLambertMaterial({ color: 0x8e9095, flatShading: true });
const GLASS = new THREE.MeshLambertMaterial({ color: 0xb9cad6, flatShading: true });
/** what is not drawn at all in white box */
const NONE = new THREE.MeshBasicMaterial({ visible: false });
for (const m of [WHITE, GREY, GLASS, NONE]) m.name = 'whitebox';

/** the plain material for a mesh of a scene object named `name` (the streamed layers are `<layer>_<ci>_<cj>`) */
function plainFor(name: string, mesh: THREE.Mesh, first: boolean): THREE.Material | null {
  if (/^(heroglass|landmarkglass)/.test(name)) return GLASS;
  // a drawn road's surface goes grey, its street furniture white, its markings away
  if (name === 'drawn_roads') return mesh.name === 'bridges' || (mesh as THREE.InstancedMesh).isInstancedMesh ? WHITE : first ? GREY : NONE;
  if (/^(roads|detail)_/.test(name)) return GREY;
  if (/^(decals|drainmask)_|^surfpatch/.test(name)) return NONE;
  if (/^(chunk|hero|herodetail|bdetail|walls)_|^(landmark|structures|props|signals|placed_assets)/.test(name)) return WHITE;
  return null;
}

/** the scene objects whitened, with the meshes in them and their own materials */
const done = new Map<THREE.Object3D, { mesh: THREE.Mesh; own: THREE.Material | THREE.Material[] }[]>();
const CONTAINERS = ['drawn_roads', 'structures', 'placed_assets'];
let on = false;

function whiten(o: THREE.Object3D): void {
  let list = done.get(o);
  let first = true;
  o.traverse((x) => {
    const mesh = x as THREE.Mesh;
    if (!mesh.isMesh) return;
    const isFirst = first;
    first = false;
    if (mesh.material === WHITE || mesh.material === GREY || mesh.material === GLASS || mesh.material === NONE) return;
    const m = plainFor(o.name, mesh, isFirst);
    if (!m) return;
    if (!list) done.set(o, (list = []));
    list.push({ mesh, own: mesh.material });
    mesh.material = m;
  });
}

function restore(): void {
  for (const list of done.values()) for (const { mesh, own } of list) mesh.material = own;
  done.clear();
}

/** the plants and the grass blades (systems of their own, reached through the game's `__accra`) */
function setPlants(visible: boolean): void {
  const a = (globalThis as { __accra?: { veg?: { setEnabled?(on: boolean): void }; grass?: { root?: THREE.Object3D } } }).__accra;
  a?.veg?.setEnabled?.(visible);
  if (a?.grass?.root) a.grass.root.visible = visible;
}

let nScene = 0;
let containers: { o: THREE.Object3D; n: number }[] = [];

/** everything in the scene now (and what left it is forgotten: its meshes are the streamer's to dispose) */
function scan(): void {
  const s = host().scene;
  for (const o of done.keys()) if (!o.parent) done.delete(o);
  for (const o of s.children) whiten(o);
  nScene = s.children.length;
  containers = CONTAINERS.map((n) => s.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o).map((o) => ({ o, n: o.children.length }));
}

/** per frame while on: a few numbers compared; only what changed is looked at */
function tick(): void {
  const ch = host().scene.children;
  if (ch.length < nScene) scan();
  else if (ch.length > nScene) { for (let i = nScene; i < ch.length; i++) whiten(ch[i]); nScene = ch.length; if (containers.length < CONTAINERS.length) scan(); }
  for (const c of containers) if (c.o.children.length !== c.n) { c.n = c.o.children.length; whiten(c.o); }
}

function set(next: boolean): void {
  if (next === on) return;
  on = next;
  if (on) scan(); else restore();
  setPlants(!on);
}

export function installWhiteBox(): void {
  // on while the editor is open and the switch is on
  const follow = () => set(useEditor.getState().editing && useTools.getState().whiteBox);
  useEditor.subscribe(follow);
  useTools.subscribe(follow);
  try { if (localStorage.getItem('accra.whiteBox') === '1') useTools.getState().set({ whiteBox: true }); } catch { /* private mode */ }
  useTools.subscribe((s) => { try { localStorage.setItem('accra.whiteBox', s.whiteBox ? '1' : '0'); } catch { /* private mode */ } });
  onFrame(() => { if (on) tick(); });
  follow();
}
