// Where a river meets the sea (Kobina, 12 Nov 2026: "joining the sea and a way to merge them like we do for dirty and
// clean water in the river"): its water runs on out over the sea as a plume, fanning out from its mouth and thinning
// as it is mixed in, in drifting patches, the way a muddy river's water spreads into the sea off Accra's lagoons. Its
// settings are the river's (src/data/rivers.ts: seaReach, seaSpread, seaMix, seaTint).
//
// Drawn after the sea's own pass (gpuocean's composite lays the sea over the frame, so anything drawn before it under
// the sea's surface is painted over): one pass of its own just before the grade, drawing the plumes into the frame
// with the scene's depth read in the shader (the buffer it draws into after the sea's pass holds no depth), so land,
// boats and piers in front of a plume still hide it. A plume is a strip of a few hundred vertices; its pixels the
// cost. Nothing runs with no plume in view.
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { TINTS, type RiverSettings } from './vendor/river/model';

/** a plume: its mouth (world x, z), the way it runs out (unit x, z), its mouth's width (m), its reach (m), how much it
 *  widens (x), how soon it mixes in (0..1), how much of its colour it keeps (0..1), its water's tint */
export interface PlumeSpec { x: number; z: number; dx: number; dz: number; width: number; reach: number; spread: number; mix: number; amount: number; tint: RiverSettings['tint'] }

const VERT = /* glsl */ `
  attribute vec2 aSt;
  varying vec2 vSt;
  varying vec3 vWorld;
  varying float vViewZ;
  void main() {
    vSt = aSt;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    vViewZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D uDepth;
  uniform vec2 uRes;
  uniform float uNear;
  uniform float uFar;
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform vec3 uColour;
  uniform vec3 uFlow;     // the way it runs out (x, z) and how fast its patches drift (m/s)
  uniform vec2 uMixAmt;   // how soon it mixes in, how much colour it keeps
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uSkyCol;
  varying vec2 vSt;
  varying vec3 vWorld;
  varying float vViewZ;
  void main() {
    // (hidden by what stands in front of it: the scene's depth, read here as the buffer holds none after the sea's pass)
    float z = texture2D(uDepth, gl_FragCoord.xy / uRes).r;
    float sceneZ = -perspectiveDepthToViewZ(z, uNear, uFar);
    if (sceneZ < vViewZ - 0.5) discard;
    float s = vSt.x, across = abs(vSt.y);
    // patches drifting out with it: two octaves of the noise, carried along the flow
    vec2 p = vWorld.xz - uFlow.xy * uTime * uFlow.z;
    float n = texture2D(uNoise, p * 0.004).r * 0.65 + texture2D(uNoise, p * 0.013 + 0.37).r * 0.35;
    // thinning as it goes (sooner the more it mixes), ragged at its edges and its far end
    float along = exp(-s * (0.6 + 6.0 * uMixAmt.x));
    float edge = 1.0 - smoothstep(0.45 + 0.3 * n, 1.0, across);
    float end = 1.0 - smoothstep(0.55 + 0.35 * n, 1.0, s);
    float a = uMixAmt.y * along * edge * end * smoothstep(0.2, 0.75, n + 0.35 * (1.0 - s));
    if (a < 0.003) discard;
    // its water's colour, lit by the sun and the sky (what the silt in it sends back)
    vec3 light = uSunCol * max(uSunDir.y, 0.0) * 0.55 + uSkyCol * 1.6;
    gl_FragColor = vec4(uColour * light, a);
  }
`;

/** the plumes, drawn after the sea */
export class Plumes {
  readonly scene = new THREE.Scene();
  private readonly u: Record<string, THREE.IUniform>;
  private readonly meshes: THREE.Mesh[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly pv = new THREE.Matrix4();
  /** some plume in view this frame (update) */
  seen = false;

  constructor(shared: { uNoise: THREE.IUniform; uTime: THREE.IUniform; uSunDir: THREE.IUniform; uSunCol: THREE.IUniform; uSkyCol: THREE.IUniform; uRes: THREE.IUniform }) {
    this.u = { ...shared, uDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
  }

  setDepth(t: THREE.Texture): void { this.u.uDepth.value = t; }

  set(specs: PlumeSpec[]): void {
    for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.meshes.length = 0;
    for (const p of specs) {
      if (p.reach < 1 || p.amount <= 0) continue;
      const g = fan(p), t = TINTS[p.tint] ?? TINTS.murky;
      const m = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false,
        uniforms: {
          ...this.u, uColour: { value: new THREE.Vector3(...t.scatter).multiplyScalar(1.8) },
          uFlow: { value: new THREE.Vector3(p.dx, p.dz, 0.08) }, uMixAmt: { value: new THREE.Vector2(p.mix, p.amount) },
        },
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  update(camera: THREE.PerspectiveCamera): boolean {
    this.u.uNear.value = camera.near;
    this.u.uFar.value = camera.far;
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.seen = this.meshes.some((m) => this.frustum.intersectsSphere(m.geometry.boundingSphere!));
    return this.seen;
  }

  dispose(): void { this.set([]); }
}

/** a plume's strip: from its mouth out along its way, widening (24 rows along, 9 across), a little over the sea */
function fan(p: PlumeSpec): THREE.BufferGeometry {
  const ROWS = 32, COLS = 9, pos: number[] = [], st: number[] = [], idx: number[] = [];
  const lx = -p.dz, lz = p.dx;
  for (let i = 0; i <= ROWS; i++) {
    const s = i / ROWS, d = s * p.reach, w = (p.width / 2) * (1 + (p.spread - 1) * Math.sqrt(s));
    for (let j = 0; j < COLS; j++) {
      const t = (j / (COLS - 1)) * 2 - 1;
      pos.push(p.x + p.dx * d + lx * w * t, 0.06, p.z + p.dz * d + lz * w * t);
      st.push(s, t);
    }
  }
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS - 1; j++) {
    const a = i * COLS + j, b = a + 1, c = a + COLS, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSt', new THREE.Float32BufferAttribute(st, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** the pass that draws the plumes into the frame, after the sea's */
export class PlumePass extends Pass {
  constructor(private readonly plumes: Plumes, private readonly view: THREE.PerspectiveCamera) {
    super('RiverPlumePass');
    this.needsDepthTexture = true;
    this.needsSwap = false;
  }
  override setDepthTexture(t: THREE.Texture): void { this.plumes.setDepth(t); }
  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void {
    if (!this.plumes.seen) return;
    renderer.setRenderTarget(inputBuffer);
    renderer.render(this.plumes.scene, this.view);
  }
}
