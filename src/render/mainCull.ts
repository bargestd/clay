// Objects left out of one part of the frame: the main view (Quality.occlusion, src/render/occlusion.ts) or the sun's
// shadow pass (Quality.shadowCull, src/render/lighting: casters whose shadow cannot fall in the view).
//
// three builds the main pass's list before it draws the shadow maps (WebGLRenderer.render: the scene is projected into
// the lists, then shadowMap.render, then the lists are drawn). So:
// - before the frame's render, the main view's hidden objects are made invisible;
// - as the shadow pass starts (the lighting's cascade hook calls `shadows(true)` as each cascade starts), they are
//   visible again, so they still cast, and the casters the pass can skip are made invisible;
// - when it ends (`shadows(false)`), those casters are visible again and the main view's hidden ones invisible;
// - after the frame everything is as it was, for the reflection probe, the picker and the rest.
// An object something else had hidden is left as it was. Cost: a few hundred flag writes a frame, nothing allocated.
import type * as THREE from 'three';

export class MainCull {
  /** what the main view leaves out at the next frame (the occlusion's answer) */
  readonly hidden = new Set<THREE.Object3D>();
  /** what stands in the scene for its shadow alone: never in the main view (src/render/grid) */
  readonly castOnly = new Set<THREE.Object3D>();
  /** what the shadow pass leaves out (casters whose shadow cannot reach the view) */
  readonly shadowSkip = new Set<THREE.Object3D>();
  /** the objects made invisible for the main view this frame, and for the shadow pass, to give back */
  private readonly applied: THREE.Object3D[] = [];
  private n = 0;
  private readonly skipped: THREE.Object3D[] = [];
  private s = 0;
  private inShadow = false;

  /** before the frame's render */
  begin(): void {
    this.n = 0;
    this.s = 0;
    this.inShadow = false;
    for (const o of this.hidden) {
      if (!o.visible) continue;
      o.visible = false;
      this.applied[this.n++] = o;
    }
    for (const o of this.castOnly) {
      if (!o.visible) continue;
      o.visible = false;
      this.applied[this.n++] = o;
    }
  }

  /** the shadow pass starts (true; called again for each cascade) or has ended (false) */
  shadows(on: boolean): void {
    if (on === this.inShadow) return;
    this.inShadow = on;
    if (on) {
      for (let i = 0; i < this.n; i++) this.applied[i].visible = true;
      for (const o of this.shadowSkip) {
        if (!o.visible) continue;
        o.visible = false;
        this.skipped[this.s++] = o;
      }
    } else {
      for (let i = 0; i < this.s; i++) this.skipped[i].visible = true;
      this.s = 0;
      for (let i = 0; i < this.n; i++) this.applied[i].visible = false;
    }
  }

  /** after the frame's render: everything as it was */
  end(): void {
    for (let i = 0; i < this.s; i++) this.skipped[i].visible = true;
    for (let i = 0; i < this.n; i++) this.applied[i].visible = true;
    this.n = 0;
    this.s = 0;
    this.inShadow = false;
  }

  /** objects left out of the main view at the last frame */
  get count(): number { return this.hidden.size; }
}

/** the one the frame uses: the occlusion fills `hidden`, the lighting `shadowSkip`; main.ts and the lighting call the rest */
export const mainCull = new MainCull();
