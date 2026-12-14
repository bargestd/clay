// The worn jewellery in the Adam window (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there
// are some in '/Volumes/Arx 1T/clothing/Accesories'").
//
// The pieces are drawn on the window's stage by the library's PlacedJewellery (src/human/wardrobe/jewellery/placed.ts:
// loaded, placed, a chain's rest found off the main thread, carried by their bones), the same as on the library's
// people (spawn.ts). Here: the panel's store (the pieces offered, busy, the error) and the window's wearer (the DNA
// baked, the rig from its worker). What is worn is the DNA's (jewelleryOf: its wardrobe's JEWELLERY_ID entry); the
// Jewellery tab (JewelleryPanel.tsx) edits it.
//
// Kobina's fits (14 Dec 2026: "rings and jewelry will need a fitting by me maybe to place and size them well"): each
// piece's seat at a spot, for everyone who wears it (jewel.ts JewelManifest.fit, over its coded SEAT field by field),
// set in the Jewellery tab's Fit for everyone by its fields or the picture's gizmo (JewelGizmo: Clay's own, its Move,
// Turn and Scale), saved through the sandbox server's /__jewelfit (tools/human/wardrobe/jewellery/fits.json and the
// pack's fits.json), which the library reads as it loads a piece: read once a wear, nothing a frame.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { create } from 'zustand';
import { gizmoMode, makeGizmo, toolCursor } from '../../gizmo';
import { expect } from '../../../human/client';
import * as J from '../../../human/wardrobe/jewellery/jewel';
import { PlacedJewellery as JewelsWorn, inPack, jewelFits, msg, putFits, type JewelState } from '../../../human/wardrobe/jewellery/placed';
import { PACK_URL, useHuman, type HumanEditor } from '../model';
import type { HumanStage, StageTool } from '../stage';

export { JEWELLERY_URL } from '../../../human/wardrobe/jewellery/placed';

export interface JewelleryUi {
  /** the pieces (index.json; null until read) */
  index: J.JewelIndexEntry[] | null;
  /** the pieces being loaded and placed (a chain's rest being found) */
  busy: boolean;
  error: string;
}
export const useJewellery = create<JewelleryUi>(() => ({ index: null, busy: false, error: '' }));
const set = useJewellery.setState;

let indexLoad: Promise<J.JewelIndexEntry[]> | null = null;
/** the pieces offered (once) */
export function jewelIndex(): Promise<J.JewelIndexEntry[]> {
  indexLoad ??= (async () => {
    const r = await fetch(inPack('index.json'));
    if (!r.ok) throw new Error(`the jewellery's index: HTTP ${r.status}`);
    const pieces = ((await r.json()) as J.JewelIndex).pieces;
    set({ index: pieces });
    return pieces;
  })().catch((e: unknown) => { indexLoad = null; set({ error: msg(e) }); return []; });
  return indexLoad;
}
/** a piece's picture */
export const thumbOf = (e: J.JewelIndexEntry): string => inPack(e.thumb).href;

/** the window's: worn by the DNA baked last, its state in the panel's store */
export class PlacedJewellery extends JewelsWorn {
  constructor(editor: HumanEditor) {
    super({
      baked: () => useHuman.getState().baked,
      rig: async (dna) => expect(await editor.client.ask({ type: 'rig', dna: JSON.stringify(dna) }), 'rig').rig,
    }, PACK_URL);
  }

  protected override set(patch: Partial<JewelState>): void {
    super.set(patch);
    set(patch);
  }

  /** placed again by the fits as they are now (the DNA's jewellery; `live`: a drag's, a chain at its last rest) */
  refit(live: boolean): Promise<void> {
    return this.wear(J.jewelleryOf(useHuman.getState().dna?.wardrobe), live);
  }
}

// ---- Kobina's fits
/** the gizmo's tools: Clay's transform tools' (@clay/editor/gizmo TRANSFORM_TOOLS) */
export type JewelTool = 'move' | 'rotate' | 'scale';
export interface JewelFitUi {
  /** the fits as they are now (null until read), and as saved (JSON) */
  fits: J.JewelFits | null; saved: string;
  busy: boolean; error: string;
  /** the gizmo in hand, and the place it is on (the piece worn there) */
  tool: JewelTool | null; place: string | null;
}
export const useJewelFit = create<JewelFitUi>(() => ({ fits: null, saved: '', busy: false, error: '', tool: null, place: null }));
const setFit = useJewelFit.setState, getFit = useJewelFit.getState;

/** the fits read (once) */
export async function loadJewelFits(): Promise<void> {
  if (getFit().fits) return;
  const t = await jewelFits();
  setFit({ fits: structuredClone(t), saved: JSON.stringify(t) });
}
/** a piece's fit at a spot: Kobina's own (none: its seat as coded) */
export const ownFit = (id: string, spot: J.Spot): J.Seat | undefined => getFit().fits?.pieces[id]?.[spot];

/** a piece's fit at a spot set (null or empty: back to its seat as coded), the pieces placed by it at once (`live`: a
 *  field's or the gizmo's drag, a chain at its last rest; let go, its own found) */
export function setJewelFit(jewels: PlacedJewellery, id: string, spot: J.Spot, seat: J.Seat | null, live: boolean): void {
  const now = getFit().fits;
  if (!now) return;
  const t: J.JewelFits = { version: 1, pieces: structuredClone(now.pieces) };
  const own = (t.pieces[id] ??= {});
  if (seat && Object.keys(seat).length) own[spot] = seat;
  else delete own[spot];
  if (!Object.keys(own).length) delete t.pieces[id];
  setFit({ fits: t });
  void putFits(t).then(() => jewels.refit(live));
}
/** every fit back to as saved */
export function revertJewelFits(jewels: PlacedJewellery): void {
  const saved = getFit().saved;
  if (!saved) return;
  const t = JSON.parse(saved) as J.JewelFits;
  setFit({ fits: t });
  void putFits(t).then(() => jewels.refit(false));
}
/** the fits written (the source's and the pack's: the sandbox server's /__jewelfit) */
export async function saveJewelFits(): Promise<void> {
  const fits = getFit().fits;
  if (!fits) return;
  setFit({ busy: true, error: '' });
  try {
    const r = await fetch('/__jewelfit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fits }) });
    if (!r.ok) throw new Error(`the save: HTTP ${r.status} ${await r.text()}`);
    setFit({ saved: JSON.stringify(fits) });
  } catch (e) {
    setFit({ error: msg(e) });
  } finally { setFit({ busy: false }); }
}

const RAD = Math.PI / 180;
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
const r1 = (x: number) => Math.round(x * 10) / 10;
/** jewel.ts euler's turn (degrees: R = Rz · Ry · Rx) as a quaternion */
const turnQ = (t: J.V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0] * RAD, t[1] * RAD, t[2] * RAD, 'ZYX'));

/**
 * The picture's gizmo on the piece at the place being fitted (Clay's TransformControls, as the shoes' ShoeGizmo): Move
 * along the place's frame read back into the seat's move, Turn into its turn, Scale into its size. A pair's right side
 * is drawn through a mirrored frame: its fit is the left's, so the gizmo stands on the left one, and on none when only
 * the right is worn.
 */
export class JewelGizmo implements StageTool {
  private readonly tc: TransformControls;
  private readonly pivot = new THREE.Object3D();
  /** a drag's start: the seat, the piece's origin, the map from the world back to the seat's move, the turn's base */
  private start: { id: string; spot: J.Spot; seat: J.Seat; own: J.Seat; wTurn: J.V3; p: THREE.Vector3; back: THREE.Matrix3; base: THREE.Quaternion } | null = null;
  private axis: string | null = null;

  constructor(private readonly stage: HumanStage, private readonly jewels: PlacedJewellery, private readonly tool: JewelTool, private readonly place: string) {
    this.pivot.name = 'jewel gizmo';
    stage.overlay.add(this.pivot);
    const tc = (this.tc = makeGizmo(stage.camera, stage.canvas));
    tc.setMode(gizmoMode(tool) ?? 'translate');
    tc.setSpace('local');
    stage.overlay.add(tc.getHelper());
    tc.addEventListener('change', this.changed);
    tc.addEventListener('objectChange', this.moved);
    tc.addEventListener('dragging-changed', this.dragging);
    jewels.onPlaced = () => this.follow();
    this.follow();
  }

  private readonly changed = () => this.stage.redraw();

  /** the piece's world map, when it is drawn through a frame that is not mirrored */
  private drawn() {
    const d = this.jewels.drawnAt(this.place);
    if (!d) return null;
    d.mesh.updateWorldMatrix(true, false);
    return d.mesh.matrixWorld.determinant() > 0 ? d : null;
  }

  /** the pivot on the piece as it is drawn now */
  follow(): void {
    if (this.tc.dragging) return;
    const d = this.drawn();
    if (!d) {
      this.tc.detach();
      this.tc.enabled = false;
      this.stage.redraw();
      return;
    }
    d.mesh.matrixWorld.decompose(this.pivot.position, this.pivot.quaternion, new THREE.Vector3());
    this.pivot.scale.set(1, 1, 1);
    this.pivot.updateMatrixWorld();
    if (this.tc.object !== this.pivot) this.tc.attach(this.pivot);
    this.tc.enabled = true;
    this.tc.getHelper().visible = true;
    this.stage.redraw();
  }

  private readonly dragging = (e: { value: unknown }) => {
    if (e.value) {
      const d = this.drawn(), place = J.placeOf(this.place);
      if (!d || !place) { this.start = null; return; }
      const spot = place.spot, seat = J.seatOf(spot, d.m), wTurn = d.w.turn ?? [0, 0, 0];
      // (the place's frame in the world now: the piece's map after its placement undone, then the frame)
      const F = new THREE.Matrix4().set(d.f.x[0], d.f.y[0], d.f.z[0], d.f.o[0], d.f.x[1], d.f.y[1], d.f.z[1], d.f.o[1], d.f.x[2], d.f.y[2], d.f.z[2], d.f.o[2], 0, 0, 0, 1);
      const BF = d.mesh.matrixWorld.clone().multiply(new THREE.Matrix4().fromArray(Array.from(d.M)).invert()).multiply(F);
      const back = new THREE.Matrix3().setFromMatrix4(BF).invert();
      // (the turn's base: the piece's turn in the world without its own turn, seat's and wearer's)
      const q = new THREE.Quaternion();
      d.mesh.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3());
      const st0 = seat.turn ?? [0, 0, 0], turn: J.V3 = [st0[0] + wTurn[0], st0[1] + wTurn[1], st0[2] + wTurn[2]];
      const base = q.multiply(turnQ(turn).invert());
      this.start = { id: d.m.id, spot, seat, own: { ...ownFit(d.m.id, spot) }, wTurn, p: this.pivot.position.clone(), back, base };
      return;
    }
    const st = this.start;
    if (!st) return;
    this.start = null;
    // (let go: placed by it for good, a chain's own rest found)
    setJewelFit(this.jewels, st.id, st.spot, ownFit(st.id, st.spot) ?? null, false);
    this.follow();
  };

  /** the pivot moved by a drag: the fit as it goes */
  private readonly moved = () => {
    const st = this.start;
    if (!st) return;
    const mode = this.tc.mode, s = st.seat;
    let patch: J.Seat = {};
    if (mode === 'translate') {
      const d = this.pivot.position.clone().sub(st.p).applyMatrix3(st.back), a = s.at ?? [0, 0, 0];
      patch = { at: [r5(a[0] + d.x), r5(a[1] + d.y), r5(a[2] + d.z)] };
    } else if (mode === 'rotate') {
      const e = new THREE.Euler().setFromQuaternion(st.base.clone().invert().multiply(this.pivot.quaternion), 'ZYX');
      patch = { turn: [r1(e.x / RAD - st.wTurn[0]), r1(e.y / RAD - st.wTurn[1]), r1(e.z / RAD - st.wTurn[2])] };
    } else {
      const k = this.pivot.scale, axis = this.tc.axis ?? 'XYZ';
      const by = axis === 'XYZ' || axis.length > 1 ? Math.cbrt(Math.abs(k.x * k.y * k.z)) : Math.abs(axis === 'X' ? k.x : axis === 'Y' ? k.y : k.z);
      patch = { size: r5(Math.min(4, Math.max(0.2, (s.size ?? 1) * by))) };
    }
    setJewelFit(this.jewels, st.id, st.spot, { ...st.own, ...patch }, true);
  };

  down(): boolean { return this.tc.enabled && (this.tc.dragging || this.tc.axis !== null); }
  move(): void { /* (three's own drag) */ }
  up(): void { /* (three's own release: dragging-changed) */ }

  hover(): void {
    this.stage.canvas.style.cursor = toolCursor(this.tool);
    if (this.tc.axis !== this.axis) { this.axis = this.tc.axis; this.stage.redraw(); }
  }

  dispose(): void {
    if (this.jewels.onPlaced) this.jewels.onPlaced = null;
    this.tc.removeEventListener('change', this.changed);
    this.tc.removeEventListener('objectChange', this.moved);
    this.tc.removeEventListener('dragging-changed', this.dragging);
    this.tc.detach();
    this.stage.overlay.remove(this.tc.getHelper(), this.pivot);
    this.tc.dispose();
    this.stage.canvas.style.cursor = '';
    this.stage.redraw();
  }
}
