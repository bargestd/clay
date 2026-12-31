// The lamps alone on a page with a renderer of its own that lights nothing by them (the model editor's studio, src/editor/model/lights.tsx): the same
// shapes and glass as in the game (fittings.ts), from a set of lights of its own in the same wasm module. They are drawn with whatever else is in
// the scene, as the page draws it: nothing runs between its pictures. `size`: the picture's units in one of the game's metres, `up` the height of
// the model's foot in the picture's units (a model's file may be in any unit; a lamp is as big as it is).
import * as THREE from 'three';
import * as wasm from '../../wasm/lights/accra_lights';
import { Fittings } from './fittings';

const eye = new THREE.Vector3(), inv = new THREE.Matrix4(), world = new THREE.Matrix4();

export class LampView {
  private readonly root = new THREE.Group();
  private lamps: Fittings | null = null;
  private core: wasm.Lights | null = null;
  private mem: WebAssembly.Memory | null = null;
  private next: Float32Array | null = null;
  private gone = false;

  constructor(renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, size: number, up: number, private readonly redraw: () => void) {
    this.root.name = 'lamps';
    this.root.scale.setScalar(size);
    this.root.position.y = up;
    scene.add(this.root);
    void wasm.default().then((m) => {
      if (this.gone) return;
      this.mem = m.memory;
      this.core = new wasm.Lights();
      this.core.set_shapes(true, 0, 0, 0);
      this.core.set_lamps(true);
      this.lamps = new Fittings(renderer, wasm, this.core, m.memory, 96, 400);
      this.lamps.onCame = redraw;
      this.root.add(this.lamps.group);
      if (this.next) this.set(this.next);
    });
    scene.onBeforeRender = (_r, _s, camera) => this.frame(camera as THREE.PerspectiveCamera);
  }

  /** the lights (doc.ts `defs`), in the game's metres from the model's foot */
  set(defs: Float32Array): void {
    this.next = defs;
    if (!this.core) return;
    if (defs.length) this.core.set_placed(1, defs); else this.core.remove_owner(1);
    this.redraw();
  }

  private frame(camera: THREE.PerspectiveCamera): void {
    if (!this.core || !camera.isPerspectiveCamera) return;
    const c = new Float32Array(this.mem!.buffer, this.core.cam_ptr(), 27);
    // (the camera among the lamps, in their metres)
    this.root.updateMatrixWorld(true);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(this.root.matrixWorld).invert());
    world.extractRotation(camera.matrixWorld).setPosition(eye);
    inv.copy(world).invert().toArray(c);
    c[16] = eye.x; c[17] = eye.y; c[18] = eye.z;
    // (wide: the studio slides its picture to one side under its panels)
    c[19] = Math.tan((camera.fov * Math.PI) / 360) * 2; c[20] = camera.aspect; c[21] = camera.near; c[22] = camera.far;
    c[25] = 1; c[26] = 0.1;
    // (as they burn in the evening, when all but those with other hours are lit)
    this.core.clock(0, 20.5);
    this.lamps!.frame(true);
    this.root.updateMatrixWorld(true);
  }

  dispose(): void {
    this.gone = true;
    this.scene.onBeforeRender = () => {};
    this.root.removeFromParent();
    this.lamps?.dispose();
    this.core?.free();
    this.core = null;
  }
}
