// The city's own dumpsters, home bins, oil-drum bins and refuse heaps, one at a time (Kobina, 18 Dec 2026: "i want to be
// able to edit ones not placed by me. i also want to be able delete anyone"). They are laid by seed in the generation
// worker (wasm/accra-gen bins.rs), a few thousand about at once, so as with the street furniture
// (src/editor/modules/furniture.tsx) one becomes an entity only when it is clicked, or when its block's "Bins and
// dumpsters" row is opened (the ones taken out are listed there too). What is changed is kept in world.json `bins` by what
// the thing is and where the city stands it (src/render/gameProps.ts binKey), only what differs, and laid over the chunk's
// records in wasm/accra-bins: nothing is generated again.
// Move (M) moves it on the ground and the ring turns it, Stretch (S) sizes it, Delete or the eye takes it out (undo, or the
// eye on its row, brings it back); Properties (src/editor/panels/cityBin.tsx) has the paint, the size and lift, and the
// trash and pests a placed one has.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { addBlockGroup, blockGroupList } from '../extensions';
import { binAsset, binBox, binKey, wasteOf } from '../../render/gameProps';
import type { CityBin } from '../../render/wasteBins';
import type { BinEdit, WasteSet } from '../../data/worldEdits';
import { keepShown } from '../shown';

const isBin = (e: EntityBase) => e.kind === 'citybin';
const NAMES: Record<string, string> = { 'accra/waste/skip': 'Dumpster', 'accra/waste/wheelie': 'Home bin', 'accra/waste/drum': 'Oil-drum bin', 'accra/waste/heap': 'Refuse heap' };
const turn = (deg: number) => ((deg % 360) + 360) % 360;
const hdOf = (rotationY: number) => turn((-rotationY * 180) / Math.PI);
const apart = (a: number, b: number) => Math.abs(turn(a - b + 180) - 180);
const bins = () => host().streetBits.bins;
const edits = () => host().worldEdits.data.bins;
const ground = (x: number, y: number) => host().terrain.drawnAt(x, y);

/** what it is in the library, and its variant as the city has it */
export const assetOf = (e: EntityBase): string => binAsset(Number(e.data.type), Number(e.data.variant));

const blockAt = (x: number, y: number): string => {
  const f = host().frame;
  return `${Math.floor((x - f.detail[0]) / f.chunk)},${Math.floor((y - f.detail[1]) / f.chunk)}`;
};

function binEntity(b: CityBin): EntityBase {
  // (an edit made when it stood a little to one side of where the city has it now: the same key still)
  const key = b.edit ?? binKey(b.type, b.x, b.y), e = edits()?.[key] ?? {}, moved = e.x !== undefined && e.y !== undefined;
  const x = e.x ?? b.x, y = e.y ?? b.y, hd = e.hd ?? hdOf(-b.head), k = e.size ?? 1, row = `block:${blockAt(b.x, b.y)}:bins`;
  return entity({
    id: `bin:${key}`, name: NAMES[binAsset(b.type, b.variant)], kind: 'citybin', parentId: useEditor.getState().entities[row] ? row : null,
    position: [x, (moved ? ground(x, y) : b.z) + (e.lift ?? 0), -y], rotation: [0, (-hd * Math.PI) / 180, 0], scale: [k, k, k], visible: !e.hidden,
    data: { key, type: b.type, variant: b.variant, bx: b.x, by: b.y, bz: b.z, baseHd: hdOf(-b.head), lift: e.lift ?? 0, colour: e.colour ?? '', ...(e.waste ? { waste: e.waste } : {}) },
  });
}

/** what differs from the city's, of one as its entity has it (at `at`, while the gizmo drags) */
function editOf(e: EntityBase, at?: THREE.Object3D): BinEdit {
  const d = e.data, w = worldOf(e), out: BinEdit = {};
  const x = at ? at.position.x : w.x, y = -(at ? at.position.z : w.z), hd = hdOf(at ? at.rotation.y : w.rotationY), k = at ? at.scale.x : e.scale[0];
  if (!shown(e)) out.hidden = true;
  if (Math.abs(x - Number(d.bx)) > 0.02 || Math.abs(y - Number(d.by)) > 0.02) { out.x = +x.toFixed(2); out.y = +y.toFixed(2); }
  if (apart(hd, Number(d.baseHd)) > 0.5) out.hd = +hd.toFixed(1);
  if (Math.abs(Number(d.lift ?? 0)) > 0.005) out.lift = +Number(d.lift).toFixed(2);
  if (Math.abs(k - 1) > 0.005) out.size = +k.toFixed(3);
  if (d.colour) out.colour = String(d.colour);
  if (d.waste) out.waste = d.waste as WasteSet;
  return out;
}

/** one's edit kept (none: as the city has it) and the game's made the same */
function put(key: string, e: BinEdit | null): void {
  const data = host().worldEdits.data, was = data.bins?.[key], none = !e || !Object.keys(e).length;
  if (none ? !was : JSON.stringify(was) === JSON.stringify(e)) { bins()?.setEdits(data.bins); return; }
  const all = { ...data.bins };
  if (none) delete all[key]; else all[key] = e;
  host().worldEdits.set('bins', Object.keys(all).length ? all : undefined);
  bins()?.setEdits(host().worldEdits.data.bins);
}

/** as the city has it: its edit dropped and its row taken out (a click picks it afresh) */
export function binBack(e: EntityBase): void {
  useEditor.getState().pushHistory(`${e.name} as the city has it`);
  put(String(e.data.key), null);
  teardown.on = true;
  try { useEditor.setState((st) => { const { [e.id]: _, ...entities } = st.entities; return { entities, selectedIds: st.selectedIds.filter((i) => i !== e.id) }; }); }
  finally { teardown.on = false; }
}
/** whether it differs from the city's */
export const binEdited = (e: EntityBase): boolean => !!edits()?.[String(e.data.key)];

/** the ground changed (sculpting): the moved ones stand on it again */
export function binsGroundChanged(): void { if (edits()) bins()?.setEdits(edits()); }

/** rows for what the city has, outside any step (src/editor/shown.ts) */
function show(list: EntityBase[]): void {
  useEditor.setState((st) => ({ entities: { ...st.entities, ...Object.fromEntries(list.map((e) => [e.id, e])) } }));
  keepShown(list);
}

function expand(block: string): void {
  const s = useEditor.getState(), f = host().frame, b = bins();
  if (!b) { s.setStatus('Bins and dumpsters are drawn on High and Ultra'); return; }
  const [i, j] = block.split(',').map(Number), x = f.detail[0] + i * f.chunk, y = f.detail[1] + j * f.chunk;
  const add = b.within(x, y, x + f.chunk, y + f.chunk).map(binEntity).filter((e) => !s.entities[e.id]);
  if (!add.length) s.setStatus(`No bins or dumpsters in block ${block}`); else show(add);
}

function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const b = bins()?.pick(probe.ray);
  if (!b) return null;
  // (behind a wall or a building: the surface the pointer is on is nearer)
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < b.distance - 1) return null;
  return { entityId: `bin:${b.edit ?? binKey(b.type, b.x, b.y)}`, kind: 'citybin', subject: b, specificity: MENU_HIT.BODY + 2, distance: b.distance };
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export function cityBinsModule(): AccraModule {
  return {
    id: 'citybins',
    title: 'Bins and dumpsters',
    kind: 'citybin',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'bins')) addBlockGroup({ key: 'bins', title: 'Bins and dumpsters', expand });
      return [];
    },
    apply(e) {
      if (!isBin(e)) return;
      const r = editOf(e), d = e.data, w = worldOf(e);
      // (its height: the city's foot for it where the city stands it, the ground under it once moved; and its lift)
      const want = (r.x !== undefined ? ground(w.x, -w.z) : Number(d.bz)) + Number(d.lift ?? 0);
      if (Math.abs(w.y - want) > 0.01) queueMicrotask(() => {
        const cur = useEditor.getState().entities[e.id];
        if (cur) useEditor.getState().updateEntity(e.id, { position: [cur.position[0], cur.position[1] + want - w.y, cur.position[2]] });
      });
      put(String(d.key), r);
    },
    removed(e) {
      // (the city's: taken out, as a wall is)
      if (isBin(e) && !teardown.on) put(String(e.data.key), { ...editOf(e), hidden: true });
    },
    gizmo: (e) => (isBin(e) && !lockedNow(e) ? { translate: true, rotate: true, scale: true, planar: true, turn: true } : null),
    preview(e, o) {
      if (isBin(e)) bins()?.setEdits({ ...edits(), [String(e.data.key)]: editOf(e, o) });
    },
    bounds(e, out) {
      if (!isBin(e)) return false;
      const d = e.data, w = worldOf(e), v = Number(d.variant);
      binBox(Number(d.type), v, { ...wasteOf(v), ...(d.waste as WasteSet | undefined) }.trash, out);
      out.applyMatrix4(M.compose(new THREE.Vector3(w.x, w.y, w.z), Q.setFromAxisAngle(UP, w.rotationY), new THREE.Vector3().setScalar(e.scale[0])));
      return true;
    },
    materialise(hit) { if (hit.subject) show([binEntity(hit.subject as CityBin)]); },
    canReparent: (e, parent) => !!parent && parent.id === e.parentId,
    contextMenu: { hitTest, provider: () => null },
  };
}
