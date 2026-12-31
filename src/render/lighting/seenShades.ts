// The sun's shadows only where one can be seen (docs/core/README.md part 3b; Quality.shadeSeen): the occlusion's worker follows every caster down the light and says in which cascades any of its
// shadow may show (wasm/accra-vis shade), the core's list keeps that by thing (src/core/scene shade), and each cascade is drawn without the rest (src/render/mainCull.ts). Nothing is asked of
// a caster by name: what is in the scene and casts is in it. An answer is some frames old, and a far cascade stands for some more: both are held to how far the eye has gone and turned since
// (`still`), and where that no longer holds everything is drawn, or drawn again.
import * as THREE from 'three';
import { drawn, type Shades } from '../../core/scene';
import { mainCull } from '../mainCull';
import { occlusion } from '../occlusion';
import type { CityShadow } from './sunShadow';

export class SeenShades {
  private readonly toSun = new THREE.Vector3();
  /** what this frame's cascades leave casters out by, and what each was last drawn by */
  private now: Shades | null = null;
  private readonly by: (Shades | null)[] = [];
  private readonly asks: { dir: THREE.Vector3; ends: Float32Array; steps: number };
  private camera: THREE.Camera | null = null;

  constructor(private readonly shadow: CityShadow) {
    this.asks = { dir: this.toSun, ends: shadow.ends, steps: 1 };
    shadow.stale = (i) => { const s = this.by[i]; return !!s && !drawn.still(s, this.camera!, this.toSun, shadow.ends); };
  }

  /** before the cascades are chosen for the frame (CityShadow.beginFrame): what the next asking is about. `lit`: the sun casts and its maps are drawn this frame */
  ask(camera: THREE.PerspectiveCamera, sun: THREE.Vector3, lit: boolean): void {
    if (!lit || !drawn.on) { occlusion.sun = null; return; }
    this.camera = camera; this.toSun.copy(sun).normalize(); this.shadow.slice(camera); this.asks.steps = this.shadow.turns; occlusion.sun = this.asks;
  }
  /** after everything's boxes are as they are drawn (mainCull.begin): whom to leave out of each cascade */
  choose(camera: THREE.Camera, lit: boolean): void {
    // (and will hold while a far one stands, at the pace it goes: else all are drawn, rather than all again in a frame or two)
    const n = this.asks.steps - 1;
    this.now = lit ? drawn.shade(camera, this.toSun, this.shadow.ends, occlusion.pace * n, occlusion.spin * n) : null; mainCull.unshaded = this.now ? drawn.unshaded : null;
  }
  /** a cascade is about to be drawn */
  drawing(cascade: number): void { this.by[cascade] = this.now; }
}
