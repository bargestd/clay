// Whether anything of the sea can be seen from here (Quality.seaHide; 24 Dec 2026). The sea is drawn on a device of its own, which knows nothing of the
// city, and laid behind it afterwards: behind the houses, walls and rising ground of a street near the coast all of it was worked out for nothing. So the
// card is asked: the boxes where the sea and its shore can show (wasm/accra-ground seen.rs sea_boxes: the ground they stand on, as high as the waves) go
// through the picture's own depth after everything that writes depth, drawing nothing, and an occlusion query says whether any of them is before it.
//
// The answer is a frame or two late and never waited for. It holds while the camera has hardly moved or turned since, the boxes stand higher and wider
// than the water, and the sea is only left out after some frames of it (host.ts `dry`), so in a turn it is always drawn. By the sea nothing is asked.
import * as THREE from 'three';

/** how far the camera may have gone (m) and turned (cosine of half the angle: 0.3 degrees) since the question */
const MOVED = 0.75, TURNED = Math.cos((0.15 * Math.PI) / 180);
/** while the sea is seen it is asked again only so often (frames) */
const EVERY = 6;
/** and with nothing of it seen by an eye that stands still */
const STILL = 30;

export class SeaSeen {
  /** in the scene, asking while visible; draws no colour and no depth */
  readonly mesh: THREE.Mesh;
  private query: WebGLQuery | null = null;
  private asked = false;
  private open = false;
  private gone = false;
  private wait = 0;
  private zoom = 0;
  private readonly at = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  /** for the tools: answers so far, and how many said that nothing is seen */
  readonly said = { answers: 0, hidden: 0 };

  constructor(private readonly gl: WebGL2RenderingContext, private readonly camera: THREE.PerspectiveCamera, boxes: Float32Array) {
    const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
    g.setAttribute('position', box.getAttribute('position'));
    g.setIndex(box.getIndex());
    const m = new THREE.ShaderMaterial({
      name: 'seaSeen', transparent: true, depthTest: true, depthWrite: false, colorWrite: false,
      vertexShader: 'attribute vec3 lo; attribute vec3 hi; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(mix(lo, hi, position), 1.0); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'seaSeen';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 1e6;
    this.mesh.visible = false;
    this.mesh.raycast = () => {};
    this.mesh.onBeforeRender = (_r, _s, cam) => {
      if (this.asked || cam !== this.camera) return;
      this.query ??= this.gl.createQuery();
      if (!this.query) return;
      this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, this.query);
      this.open = this.asked = true;
      this.at.copy(cam.position);
      this.turn.copy(cam.quaternion);
      this.zoom = cam.projectionMatrix.elements[5];
    };
    this.mesh.onAfterRender = () => {
      if (!this.open) return;
      this.open = false;
      this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
    };
    this.set(boxes);
  }

  /** other boxes: the sea's extent has changed */
  set(boxes: Float32Array): void {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry, b = new THREE.InstancedInterleavedBuffer(boxes, 6);
    g.setAttribute('lo', new THREE.InterleavedBufferAttribute(b, 3, 0));
    g.setAttribute('hi', new THREE.InterleavedBufferAttribute(b, 3, 3));
    g.instanceCount = boxes.length / 6;
    this.gone = false;
  }

  /** once a frame, before the picture is drawn: takes an answer that has come, and says whether to ask in this frame. `near`: the camera is by the sea */
  update(near: boolean): void {
    const gl = this.gl;
    if (this.asked && this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
      this.gone = !gl.getQueryParameter(this.query, gl.QUERY_RESULT);
      this.asked = false;
      this.said.answers++;
      if (this.gone) this.said.hidden++;
      this.wait = this.gone ? 0 : EVERY;
    }
    if (near) this.gone = false;
    // (nothing of it seen, and the eye where it was: asked again only now and then, for what may have been opened or driven off)
    const still = this.gone && this.camera.position.distanceToSquared(this.at) < 1e-6 && this.turn.equals(this.camera.quaternion);
    if (still && this.wait <= 0) this.wait = STILL; if (!still && this.gone) this.wait = 0;
    this.mesh.visible = !near && !this.asked && --this.wait <= 0;
  }

  /** whether nothing of the sea is seen from where the camera is now */
  hidden(): boolean {
    const c = this.camera;
    return this.gone && c.position.distanceToSquared(this.at) <= MOVED * MOVED && Math.abs(c.quaternion.dot(this.turn)) >= TURNED
      && Math.abs(c.projectionMatrix.elements[5] / this.zoom - 1) < 0.01;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
    this.gone = this.asked = false;
    this.mesh.visible = false;
  }
}
