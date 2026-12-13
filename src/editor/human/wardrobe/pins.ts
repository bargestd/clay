// Pins by hand on the live cloth (Kobina, 26 Nov: "I see that you placed pins for the draping. I should be able to do
// same. add tools and settings for that to the new tab"). The live cloth carries its cloth by rule (runtime/live.ts:
// the support opening's band where it sits on the body, and cloth resting on skin that faces up); the Garment tab's
// Physics shows those pins on the garments, turns either rule off for a garment, and pins or frees the cloth where the
// picture is clicked.
//
// A pin is a spot on the garment's pattern: its UVs where it was clicked (a made garment's are metres on the cloth; an
// artist's are measured, uvMetres) and a radius in metres. So it stays where it was put through a refit, another body
// or a top made again: the render vertices within it are found again each time (pinVertices). A pin carries the cloth
// there with the body, as the rules' pins are carried; a freeing pin (`off`) takes the rules' pins there away. In order:
// a later one wins.
import * as THREE from 'three';
import type { GarmentPin } from '../../../human/contract';
import type { FittedGarment } from '../../../human/wardrobe/runtime/fitter';
import type { HumanStage, StageTool } from '../stage';
import { pinVertices, spotGap, spotOf, uvMetres } from '../../../human/wardrobe/runtime/pins';
export { pinVertices, spotGap, spotOf, uvMetres };

/** a garment's pins after a click at `uv` of radius `r` (m): a pin added; freeing, the pins by hand it touches taken
 *  away, else a freeing pin added */
export function pinsAfter(g: FittedGarment, pins: readonly GarmentPin[], uv: [number, number], r: number, mode: 'pin' | 'unpin'): GarmentPin[] {
  const at = { u: Math.round(uv[0] * 1e5) / 1e5, v: Math.round(uv[1] * 1e5) / 1e5, r: Math.round(r * 1000) / 1000 };
  if (mode === 'pin') return [...pins, at];
  const kept = pins.filter((p) => p.off || spotGap(g, p, at) > r + p.r * 0.5);
  return kept.length < pins.length ? kept : [...pins, { ...at, off: true }];
}

/** a pin's size a step up or down (m: its radius), as Clay's brushes' [ and ]: a quarter larger or a fifth smaller, on
 *  the half centimetre, from 1 to 15 cm */
export function pinSizeStep(size: number, dir: 1 | -1): number {
  const cm = Math.round(size * 200) / 2, to = Math.round(cm * (dir > 0 ? 1.25 : 0.8) * 2) / 2;
  return Math.min(15, Math.max(1, to === cm ? cm + dir * 0.5 : to)) / 100;
}

import type { GarmentHit } from '../../../human/wardrobe/look/view';
export type { GarmentHit };

/** the picture's pin tool: a ring the pin's size where the pointer is over a garment, a click pins (or frees) there */
export class PinTool implements StageTool {
  private readonly ring: THREE.Mesh;
  constructor(private readonly stage: HumanStage, private readonly hit: (ray: THREE.Ray) => GarmentHit | null,
    private readonly now: () => { mode: 'pin' | 'unpin'; size: number }, private readonly onPick: (h: GarmentHit) => void) {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0xf07b2a, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 41;
    this.ring.visible = false;
    this.ring.name = 'wardrobe pin ring';
    stage.overlay.add(this.ring);
  }

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    if (e.altKey || e.metaKey || e.ctrlKey) return false;
    const h = this.hit(ray);
    if (!h) return false;
    this.onPick(h);
    this.place(h);
    return true;
  }
  move(): void { /* (a click: nothing dragged) */ }
  up(): void { /* (nothing held) */ }
  hover(ray: THREE.Ray | null): void {
    const h = ray ? this.hit(ray) : null;
    this.ring.visible = !!h;
    if (h) this.place(h);
    this.stage.redraw();
  }

  /** the ring again where it is, at the pin's size now (the size changed by its keys or its field) */
  refresh(): void {
    if (!this.last || !this.ring.visible) return;
    this.place(this.last);
    this.stage.redraw();
  }

  private last: GarmentHit | null = null;
  private place(h: GarmentHit): void {
    this.last = h;
    const { mode, size } = this.now();
    (this.ring.material as THREE.MeshBasicMaterial).color.set(mode === 'pin' ? 0xf07b2a : 0x9aa4b2);
    this.ring.position.copy(h.point).addScaledVector(h.normal, 0.002);
    this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), h.normal);
    this.ring.scale.setScalar(size);
    this.ring.visible = true;
  }

  dispose(): void {
    this.stage.overlay.remove(this.ring);
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.stage.redraw();
  }
}
