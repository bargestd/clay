// The placed shoes in the Adam window (Kobina, 28 Nov 2026: "let's work on fitting them on the age stops we have
// on the age slider, starting with adults and teens. don't do anything to the shoe models, just import them and fit
// them. add tooling and gizmos for manually editing the fitting (position, rotation, sizing) and saving").
//
// A placed shoe (library.ts `placed`: tools/human/wardrobe/shoes/import.mjs packs the drive's models as made) is not the
// wardrobe worker's: it is drawn here as its model, rigid, and placed on each foot by its fit at the body's age
// (shoes/shoe.ts fitAt: the stops' fits, read between them). Its stance (the foot's pitch, the hips' lift) is the
// editor's heel (pose.ts poses it, at rest too: HeelStance placed); each foot's shoe is carried by the foot bone from
// the stance, so a pose or a clip takes it along; a boot's shaft is carried by the shin, bent at the ankle (shoe.ts
// SHAFT: the model itself is not changed). Each pose drawn (the stage's onDrawPosed), the toes are squeezed
// together, the skin within 8 mm outside the shoe pressed into it, and the skin inside it hidden (shoe.ts footHide).
//
// The Shoe fit section (ShoeFitPanel.tsx) edits the fit at the stop the body is at: its fields, and the picture's
// gizmo (ShoeGizmo: Clay's own, Move, Turn and Stretch); Auto fits it again (shoe.ts autoFit), Save writes the shoe's fits
// (tools/sandbox-server.mjs /__shoefit: tools/human/wardrobe/shoes/fits/<model>.json and the pack's fits.json).
//
// The shoes themselves (wearing, placing, the stance) are the library's (src/human/wardrobe/shoes/placed.ts); the
// window's PlacedShoes is that one with its store (the panel's) and the fit editing on top.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { create } from 'zustand';
import { gizmoMode, makeGizmo, toolCursor } from '../../gizmo';
import { expect } from '../../../human/client';
import * as S from '../../../human/wardrobe/shoes/shoe';
import { PlacedShoes as ShoesWorn, toM, type ShoeState } from '../../../human/wardrobe/shoes/placed';
import { useHuman, type HumanEditor } from '../model';
import type { HumanStage, StageTool } from '../stage';

/** the gizmo's tools: Clay's transform tools' (@clay/editor/gizmo TRANSFORM_TOOLS) */
export type ShoeTool = 'move' | 'rotate' | 'scale';

export interface ShoeFitUi extends ShoeState {
  /** the picture's handles in hand */
  tool: ShoeTool | null;
}
export const useShoeFit = create<ShoeFitUi>(() => ({ id: null, model: null, name: '', fits: null, saved: '', fit: null, stop: null, age: 0, tool: null, busy: false, error: '' }));
const set = useShoeFit.setState, get = useShoeFit.getState;

/** the window's placed shoes: the library's, the panel's store kept with them, the fit edited and saved */
export class PlacedShoes extends ShoesWorn {
  constructor(editor: HumanEditor) {
    super({
      baked: () => useHuman.getState().baked,
      rig: async (dna) => expect(await editor.client.ask({ type: 'rig', dna: JSON.stringify(dna) }), 'rig').rig,
      get heel() { return editor.heel; },
      set heel(h) { editor.heel = h; },
      onHeel: () => editor.onHeel?.(),
    });
  }

  protected override set(patch: Partial<ShoeState>): void {
    super.set(patch);
    set(patch);
  }

  override off(): void {
    const had = this.state.id;
    super.off();
    if (had) set({ tool: null });
  }

  /** the fit at the stop the body is at set (the panel's fields, the gizmo's drags): by hand from now (auto false) */
  setFit(patch: Partial<S.ShoeFit>, live = false): void {
    const { fits, stop } = this.state;
    if (!fits || stop === null) return;
    // (an edit starts from what is shown: an auto fit's, eased to this body's foot)
    const saved = fits.stops[String(stop)] ?? S.fitAt(fits, stop), was = saved.auto && this.stood ? this.stood.fit : saved;
    // (a field let go at the value it had, or a click on a handle with no drag: nothing set)
    if (JSON.stringify({ ...was, ...patch, auto: was.auto }) === JSON.stringify(was) && fits.stops[String(stop)]) { if (!live) this.redo(); return; }
    const fit: S.ShoeFit = { ...was, ...patch, auto: false };
    this.set({ fits: { ...fits, stops: { ...fits.stops, [String(stop)]: fit } } });
    this.stand();
    if (!live) this.hideStale = true;
  }

  /** the fit at this stop made again by the auto fit (the body's own feet: shoe.ts autoFit, as fit.mjs makes them) */
  autoAtStop(): void {
    const { fits, stop } = this.state, body = this.body, shoe = this.shoe;
    if (!fits || stop === null || !body || !shoe) return;
    const f = body.frames[0], K0 = body.K0[0];
    const foot = new Float32Array(3 * body.feet[0].length);
    body.feet[0].forEach((v, i) => foot.set(body.rest.subarray(3 * v, 3 * v + 3), 3 * i));
    const stance = (pitch: number) => S.stancer(f, false, K0, S.footMaps(S.stanceStreet(body.r48, body.fromRest, pitch, 0), body.fromRest)[0]);
    const fit = S.autoFit(shoe.manifest.measures, f, foot, stance, { hide: shoe.sides[0].hide, box: shoe.sides[0].data.hide });
    this.set({ fits: { ...fits, stops: { ...fits.stops, [String(stop)]: fit } } });
    this.stand();
  }

  /** the fits as saved (the edits dropped) */
  revert(): void {
    const s = this.state.saved;
    if (!s) return;
    this.set({ fits: JSON.parse(s) as S.ShoeFits });
    this.stand();
  }

  /** the fits written (the source's and the pack's: the sandbox server's /__shoefit) */
  async save(): Promise<void> {
    const fits = this.state.fits;
    if (!fits) return;
    this.set({ busy: true, error: '' });
    try {
      const r = await fetch('/__shoefit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fits }) });
      if (!r.ok) throw new Error(`the save: HTTP ${r.status} ${await r.text()}`);
      this.set({ saved: JSON.stringify(fits) });
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : String(e) });
    } finally { this.set({ busy: false }); }
  }

}

// ---- the picture's gizmo
/** a drag's fit a step at a time (four places: a tenth of a millimetre on a foot) */
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** a turn's degrees to a tenth */
const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * The left shoe's gizmo (the right wears its mirror): Clay's own (Kobina, 28 Nov 2026: "the editing gizmos aren't the
 * ones used in clay. pls reuse code. also to ensure UX consistency"; @clay/editor/gizmo makeGizmo: three's
 * TransformControls in the shoe's own axes, the editor's size, the Stretch gizmo's yellow cube for all three ways at
 * once). It stands on the shoe's back, where the fit's place is measured and its turn pivots:
 * - Move: the fit's place (a drag in any way, read back along the foot's across, up and along);
 * - Turn: its pitch (red ring), yaw (green) and roll (blue) about that point;
 * - Stretch: its width (red), height (green) or length (blue) alone; the yellow cube its size.
 * Three's gizmo takes its own presses on the canvas (before the window's): `down` tells the stage a press is the
 * gizmo's, so the camera doesn't orbit. A drag shows as it goes and is the stop's fit on release
 */
export class ShoeGizmo implements StageTool {
  private readonly tc: TransformControls;
  /** what the gizmo moves: where the left shoe stands, its scale apart */
  private readonly pivot = new THREE.Object3D();
  /** a drag's start: the fit, the pivot, the foot's map to the world, the shoe's turn-free frame there */
  private start: { fit: S.ShoeFit; p: THREE.Vector3; foot: S.M4; base: THREE.Quaternion; J: THREE.Matrix3 } | null = null;
  private axis: string | null = null;

  constructor(private readonly stage: HumanStage, private readonly shoes: PlacedShoes, private readonly tool: ShoeTool) {
    this.pivot.name = 'shoe gizmo';
    stage.overlay.add(this.pivot);
    const tc = (this.tc = makeGizmo(stage.camera, stage.canvas));
    tc.setMode(gizmoMode(tool) ?? 'translate');
    stage.overlay.add(tc.getHelper());
    tc.addEventListener('change', this.changed);
    tc.addEventListener('objectChange', this.moved);
    tc.addEventListener('dragging-changed', this.dragging);
    shoes.onPlaced = () => this.place();
    this.place();
  }

  private readonly changed = () => this.stage.redraw();

  /** the pivot where the left shoe stands now: on its back, turned as it is (a drag's own pivot is three's) */
  place(): void {
    if (this.tc.dragging) return;
    const W = this.shoes.now?.[0], on = !!W && !!this.shoes.placing && get().stop !== null;
    if (!on) {
      this.tc.detach();
      this.tc.enabled = false;
      this.stage.redraw();
      return;
    }
    const s = new THREE.Vector3();
    toM(W).decompose(this.pivot.position, this.pivot.quaternion, s);
    this.pivot.scale.set(1, 1, 1);
    this.pivot.updateMatrixWorld();
    if (this.tc.object !== this.pivot) this.tc.attach(this.pivot);
    this.tc.enabled = true;
    this.tc.getHelper().visible = true;
    this.stage.redraw();
  }

  /** a drag begun (the fit and the frames it is read in) or let go (the stop's fit, the hide made again) */
  private readonly dragging = (e: { value: unknown }) => {
    if (e.value) {
      const fit = get().fit, pl = this.shoes.placing, W = this.shoes.now?.[0];
      if (!fit || !pl || !W) { this.start = null; return; }
      // (the foot's map to the world: the shoe's frame now after its placement in the stance)
      const Ls = pl.manifest.measures.size[2], foot = S.mul(W, S.invert(pl.M[0]));
      const at = (f: S.ShoeFit) => new THREE.Vector3(...S.apply(S.mul(foot, S.placement(pl.frames[0], f, Ls, false)), [0, 0, 0]));
      const p = at(fit);
      // (a foot length's move of the place along each of its ways, in the world: a drag's move read back through it)
      const cols = [0, 1, 2].map((i) => { const a = [...fit.at] as S.V3; a[i] += 1; return at({ ...fit, at: a }).sub(p); });
      const J = new THREE.Matrix3().set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z).invert();
      const base = new THREE.Quaternion();
      toM(S.mul(foot, S.placement(pl.frames[0], { ...fit, turn: [0, 0, 0] }, Ls, false))).decompose(new THREE.Vector3(), base, new THREE.Vector3());
      this.start = { fit: structuredClone(fit), p, foot, base, J };
      return;
    }
    if (!this.start) return;
    this.start = null;
    // (the hide made again for where it stands now)
    this.shoes.setFit({}, false);
    this.place();
  };

  /** the pivot moved by a drag: the fit as it goes */
  private readonly moved = () => {
    const st = this.start;
    if (!st) return;
    const f = st.fit, mode = this.tc.mode;
    let patch: Partial<S.ShoeFit> = {};
    if (mode === 'translate') {
      const d = this.pivot.position.clone().sub(st.p).applyMatrix3(st.J);
      patch = { at: [r4(f.at[0] + d.x), r4(f.at[1] + d.y), r4(f.at[2] + d.z)] };
    } else if (mode === 'rotate') {
      // (the turn under the shoe's frame without it: Ry(yaw)·Rx(−pitch)·Rz(roll), shoe.ts placement)
      const e = new THREE.Euler().setFromQuaternion(st.base.clone().invert().multiply(this.pivot.quaternion), 'YXZ');
      patch = { turn: [r1(-THREE.MathUtils.radToDeg(e.x)), r1(THREE.MathUtils.radToDeg(e.y)), r1(THREE.MathUtils.radToDeg(e.z))] };
    } else {
      const k = this.pivot.scale, clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
      if (this.tc.axis === 'XYZ') patch = { size: r4(clamp(f.size * k.x, 0.5, 2.5)) };
      else patch = { stretch: [r4(clamp(f.stretch[0] * k.x, 0.5, 2)), r4(clamp(f.stretch[1] * k.y, 0.5, 2)), r4(clamp(f.stretch[2] * k.z, 0.5, 2))] };
    }
    this.shoes.setFit(patch, true);
  };

  down(): boolean { return this.tc.enabled && (this.tc.dragging || this.tc.axis !== null); }
  move(): void { /* (three's own drag) */ }
  up(): void { /* (three's own release: dragging-changed) */ }

  hover(): void {
    // (the tool's own cursor, as Clay's views show it; a handle lit under the pointer drawn)
    this.stage.canvas.style.cursor = toolCursor(this.tool);
    if (this.tc.axis !== this.axis) { this.axis = this.tc.axis; this.stage.redraw(); }
  }

  dispose(): void {
    if (this.shoes.onPlaced) this.shoes.onPlaced = null;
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
