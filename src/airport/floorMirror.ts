// The hall's polished floor, a true mirror (the real one's slabs show the lamps and the lit walls: docs/research/airport): the hall drawn once more from under the floor, smaller, with its levels, so that
// the floor's own roughness picks how soft it is. Rests while neither the eye nor the hall moves. Quality.airportMirror: the share of the picture's height, 0 none (the kept pictures of hallShader.ts then).
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { plan } from '../core/frame/plan';

export const MIRROR = { uFloorTex: { value: null as THREE.Texture | null }, uFloorMat: { value: new THREE.Matrix4() }, uFloorOn: { value: 0 }, /** how high the floor it shows lies (m) */ uFloorAt: { value: 0 } };
export class FloorMirror {
  private readonly to: THREE.WebGLRenderTarget; private readonly cam = new THREE.PerspectiveCamera(); private readonly part = plan.part('the hall floor\'s mirror', { gone: 0.001, turned: 0.00004 });
  private w = 0; private h = 0; private readonly look = new THREE.Vector3(); private readonly up = new THREE.Vector3(); private readonly at = new THREE.Vector3();
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly share: number) {
    this.to = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
  }
  /** before the picture: `floor` how high it is (m), `moved` another number whenever something in the hall has moved, `draw` the hall from a camera */
  frame(eye: THREE.PerspectiveCamera, floor: number, moved: number, draw: (c: THREE.PerspectiveCamera, w: number, h: number) => void): void {
    const s = this.renderer.getDrawingBufferSize(size), w = Math.max(4, Math.round(s.x * this.share)), h = Math.max(4, Math.round(s.y * this.share));
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.to.setSize(w, h); this.part.forget(); memory.add('airport mirror', w * h * 14.7); }
    if (eye.matrixWorld.elements[13] <= floor) { MIRROR.uFloorOn.value = 0; return; }
    if (!this.part.due(moved + Math.round(floor * 1e4))) { MIRROR.uFloorOn.value = 1; return; }
    // (the eye as far under the floor as it is over it, looking up as much as it looks down: the picture comes out turned about, and the floor reads it by where it lies)
    const c = this.cam, e = eye.matrixWorld.elements; this.at.set(e[12], 2 * floor - e[13], e[14]); this.look.set(-e[8], e[9], -e[10]).add(this.at); this.up.set(-e[4], e[5], -e[6]).negate(); c.position.copy(this.at); c.up.copy(this.up).negate(); c.lookAt(this.look); c.fov = eye.fov; c.aspect = eye.aspect; c.near = eye.near; c.far = eye.far; c.updateProjectionMatrix(); c.updateMatrixWorld();
    MIRROR.uFloorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    MIRROR.uFloorAt.value = floor; MIRROR.uFloorOn.value = 0; MIRROR.uFloorTex.value = null; const was = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.to); this.renderer.clear(); draw(c, w, h); this.renderer.setRenderTarget(was); // core: asked for by the plan's part above, and only when it is due
    MIRROR.uFloorTex.value = this.to.texture; MIRROR.uFloorOn.value = 1;
  }
  dispose(): void { this.to.dispose(); MIRROR.uFloorOn.value = 0; }
}
const size = new THREE.Vector2();
