// Who comes in from the city takes the mall's light: the player and what is in their hands. Their own materials know the sky's light only, which hardly
// reaches in, so on High they stood nearly black in a bright room. Each of their materials has a second one here: its own shader untouched, with what
// `inCity` puts round every material of the mall's (the sun only where it comes in, the baked light for the rest). Outside, by the doors, the two look the
// same, and that is where they are changed over.
//
// Cost: a program for each kind of material (four), made one a frame once the mall is in; then nothing but the baked light's reads on the player's own
// pixels while inside. Outside: nothing.
import * as THREE from 'three';
import { inCity, type CityLight } from './place';

const NAMES = ['game_hero', 'held'];

export class Guests {
  private readonly twins = new Map<THREE.Material, THREE.Material>();
  private readonly own = new Map<THREE.Mesh, THREE.Material>();
  private todo: THREE.Mesh[] | null = null;
  private on = false;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly light: CityLight) {}

  /** once a frame while the mall is drawn; `near`: the player is in it or by its doors */
  frame(near: boolean, camera: THREE.Camera): void {
    if (!this.todo) {
      this.todo = [];
      for (const n of NAMES) this.scene.getObjectByName(n)?.traverse((o) => { const m = o as THREE.Mesh; if ((m.material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) this.todo!.push(m); });
    }
    const m = this.todo.pop();
    if (m) {
      const was = m.material as THREE.Material; this.own.set(m, was); let t = this.twins.get(was);
      if (!t) {
        t = was.clone(); t.onBeforeCompile = was.onBeforeCompile; t.customProgramCacheKey = was.customProgramCacheKey; inCity(t, this.light, false); this.twins.set(was, t);
        const seen = m.visible; m.visible = true; m.material = t; this.renderer.compile(m, camera, this.scene); m.material = was; m.visible = seen;
      }
      return;
    }
    if (near !== this.on) { this.on = near; for (const [o, was] of this.own) o.material = near ? this.twins.get(was)! : was; }
  }
  /** back to their own, and the second ones let go */
  dispose(): void { for (const [o, was] of this.own) o.material = was; for (const t of this.twins.values()) t.dispose(); this.own.clear(); this.twins.clear(); this.todo = null; this.on = false; }
}
