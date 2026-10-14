// Night lights as screen-space light volumes (PLAN §4 later task 1: "night lighting of lobbies, signs and car parks";
// ARCHITECTURE §8.6 "projected light pools instead of hundreds of real lights"). Each light is a sphere drawn into the
// HDR scene buffer with additive blending: the fragment rebuilds the surface position from the depth buffer, its normal
// from the position's screen derivatives, and adds a windowed inverse-square pool (no forward light in any material,
// so hundreds cost only the pixels they cover). Lobbies and shopfronts come from the authored glass: panes whose rooms
// are always lit, on the ground floor, give a warm spill through the glass onto the pavement and the soffits.
// Car-park floodlights (later task 3) and streetlights can add their own sources.
import * as THREE from 'three';
import { Pass } from 'postprocessing';

/** per light, 12 floats: position (3), range, direction it shines towards (3, zero = all round), cone cosine (0 =
 *  hemisphere), colour times intensity (3), spare */
export const LIGHT_STRIDE = 12;

const VERT = /* glsl */ `
  attribute vec4 aPosR;
  attribute vec4 aDir;
  attribute vec4 aCol;
  varying vec4 vPosR;
  varying vec4 vDir;
  varying vec3 vCol;
  void main() {
    vPosR = aPosR; vDir = aDir; vCol = aCol.rgb;
    vec3 wp = aPosR.xyz + position * aPosR.w * 1.08;      // the icosphere's faces sit inside the unit sphere
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 uProjInv;
  uniform mat4 uViewInv;
  uniform vec2 uRes;
  uniform float uAlbedo;
  varying vec4 vPosR;
  varying vec4 vDir;
  varying vec3 vCol;
  void main() {
    vec2 uv = gl_FragCoord.xy / uRes;
    float z = texture2D(tDepth, uv).r;
    if (z >= 1.0) discard;
    vec4 vp = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vp /= vp.w;
    vec3 wp = (uViewInv * vp).xyz;
    vec3 Lv = vPosR.xyz - wp;
    float d = length(Lv);
    float R = vPosR.w;
    if (d > R) discard;
    vec3 N = normalize(cross(dFdx(wp), dFdy(wp)));
    if (dot(N, cameraPosition - wp) < 0.0) N = -N;
    vec3 L = Lv / max(d, 1e-3);
    // windowed inverse square (smooth to zero at the range)
    float w = clamp(1.0 - pow(d / R, 4.0), 0.0, 1.0);
    float fall = w * w / (d * d + 1.0);
    float ndl = max(dot(N, L), 0.0);
    float cone = 1.0;
    if (dot(vDir.xyz, vDir.xyz) > 0.0) cone = smoothstep(vDir.w - 0.15, vDir.w + 0.15, dot(-L, vDir.xyz));
    vec3 e = vCol * fall * ndl * cone * uAlbedo * 0.3183;
    gl_FragColor = vec4(e, 1.0);
  }`;

export class NightLightsPass extends Pass {
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly sources = new Map<object, Float32Array>();
  private dirty = false;
  private capacity = 0;
  /** lights drawn (updated when the pass runs, i.e. at night) */
  count = 0;
  /** lights known, day or night */
  get sourceCount(): number { let n = 0; for (const a of this.sources.values()) n += a.length / LIGHT_STRIDE; return n; }

  constructor(private readonly viewCamera: THREE.PerspectiveCamera) {
    super('NightLightsPass');
    this.needsSwap = false;
    this.needsDepthTexture = true;
    const ico = new THREE.IcosahedronGeometry(1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute('position', ico.getAttribute('position'));
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2(1, 1) }, uAlbedo: { value: 0.35 },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      // additive colour, alpha left as it is (the glass marks itself there for the reflections)
      side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.grow(256);
  }

  private grow(n: number): void {
    this.capacity = n;
    const mk = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aPosR', mk(0));
    this.geometry.setAttribute('aDir', mk(1));
    this.geometry.setAttribute('aCol', mk(2));
  }

  /** the lights of one owner (a streamed mesh), or null to drop them */
  set(owner: object, lights: Float32Array | null): void {
    if (lights && lights.length) this.sources.set(owner, lights);
    else if (!this.sources.delete(owner)) return;
    this.dirty = true;
  }

  override setDepthTexture(t: THREE.Texture): void { this.material.uniforms.tDepth.value = t; }

  override setSize(w: number, h: number): void { this.material.uniforms.uRes.value.set(w, h); }

  private rebuild(): void {
    let n = 0;
    for (const a of this.sources.values()) n += a.length / LIGHT_STRIDE;
    if (n > this.capacity) this.grow(Math.ceil(n * 1.5));
    const P = this.geometry.getAttribute('aPosR') as THREE.InstancedBufferAttribute;
    const D = this.geometry.getAttribute('aDir') as THREE.InstancedBufferAttribute;
    const C = this.geometry.getAttribute('aCol') as THREE.InstancedBufferAttribute;
    const p = P.array as Float32Array, d = D.array as Float32Array, c = C.array as Float32Array;
    let k = 0;
    for (const a of this.sources.values()) {
      for (let i = 0; i < a.length; i += LIGHT_STRIDE, k++) {
        p.set(a.subarray(i, i + 4), k * 4);
        d.set(a.subarray(i + 4, i + 8), k * 4);
        c.set(a.subarray(i + 8, i + 12), k * 4);
      }
    }
    P.needsUpdate = D.needsUpdate = C.needsUpdate = true;
    this.geometry.instanceCount = this.count = n;
    this.dirty = false;
  }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void {
    if (this.dirty) this.rebuild();
    if (!this.count) return;
    const u = this.material.uniforms, cam = this.viewCamera;
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uViewInv.value.copy(cam.matrixWorld);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(inputBuffer);
    renderer.render(this.scene, cam);
    renderer.autoClear = autoClear;
  }
}

/** Warm spill from lit lobbies and shopfronts: ground-floor panes of authored glass whose rooms are always lit
 *  (flags bits 6-7 = 2, src/gen/hero/out.ts), merged to one light every ~4 m along the facade. */
export function lobbyLights(g: THREE.BufferGeometry, groundAt: ((x: number, y: number) => number) | null): Float32Array {
  // packed faces (src/gen/hero/chunk.ts): the worker picked the places, [x, y, z, direction x, z] each
  const picked = g.userData.lobby as Float32Array | undefined;
  if (picked) {
    const lights = new Float32Array((picked.length / 5) * LIGHT_STRIDE);
    for (let i = 0, o = 0; i < picked.length; i += 5, o += LIGHT_STRIDE) {
      lights.set([picked[i], picked[i + 1], picked[i + 2], 14, picked[i + 3], 0, picked[i + 4], 0.05, 14.0, 11.5, 8.6, 0], o);
    }
    return lights;
  }
  if ((g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return new Float32Array(0);
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), room = g.getAttribute('aRoom'), idx = g.index;
  if (!pos || !nrm || !room || !idx) return new Float32Array(0);
  const picks: number[][] = [];
  const near = (x: number, y: number, z: number) => picks.some((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < 16);
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    if ((Math.round(room.getW(a) * 255) >> 6) !== 2) continue;
    const nx = nrm.getX(a), ny = nrm.getY(a), nz = nrm.getZ(a);
    if (Math.abs(ny) > 0.3) continue;
    const minY = Math.min(pos.getY(a), pos.getY(b), pos.getY(c));
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const ground = groundAt ? groundAt(cx, -cz) : minY;
    if (minY - ground > 3.5) continue;           // ground-floor glass only
    const hl = Math.hypot(nx, nz) || 1;
    const x = cx + (nx / hl) * 0.4, y = ground + 2.4, z = cz + (nz / hl) * 0.4;
    if (near(x, y, z)) continue;
    picks.push([x, y, z, nx / hl, nz / hl]);
  }
  const out = new Float32Array(picks.length * LIGHT_STRIDE);
  picks.forEach((q, i) => {
    // warm white (about 3200 K); a hemisphere towards the street (cone cosine 0.0 with a soft edge)
    out.set([q[0], q[1], q[2], 14, q[3], 0, q[4], 0.05, 14.0, 11.5, 8.6, 0], i * LIGHT_STRIDE);
  });
  return out;
}
