// The sand that feet, hooves and wheels stir up from under the water (Quality.shoreCloud; Kobina, 24 Dec 2026: "sand and
// water work together"): it hangs in the water a hand off the bed, spreads, goes along with the wash and settles in some
// ten seconds. What is stirred, how much and which way it goes is worked out in the shore's worker (wasm/accra-shore
// splash.rs stir); here is the ring of the last ones and what the GPU makes of each from the clock alone.
//
// With a sand window (Medium and up) they are drawn into it (sandWindow.ts), in the channel that keeps when the sand was
// last wetted: a time CLOUD_FOR seconds ahead of now is a full cloud, and thins out by itself as the time comes. No texture
// more, no pass over what is there, nothing in the ground's shader but one subtraction. Low draws each as one quad over the
// bed that makes it paler.
//
// (TypeScript: a buffer the GPU reads.)
import * as THREE from 'three';

/** floats a cloud: x, z, how wide, when, how much, how fast it goes (x, z), a die */
const F = 8;
/** a full cloud's time ahead of now (s), and how long one goes on spreading */
export const CLOUD_FOR = 10;
export const SPREAD_FOR = 6;

/** in a vertex shader: a cloud `age` s old: how far it has gone (m), its radius (m), how thick it is (0 to 1) */
export const CLOUD_GLSL = /* glsl */ `
  void cloudAt(vec4 iA, vec4 iB, float age, out vec2 off, out float r, out float c) {
    off = iB.yz * 1.6 * (1.0 - exp(-age / 1.6));
    r = iA.z + 0.2 * sqrt(age) + 0.05 * age;
    c = iB.x * smoothstep(-0.05, 0.3, age) * exp(-age / 4.5);
    if (age < 0.0 || age > ${SPREAD_FOR.toFixed(1)}) c = 0.0;
  }`;
/** in a fragment shader: how much of a cloud is at v (-1 to 1 across it), at the place p of the ground (m): billows, thin at the edge */
export const CLOUD_LOOK_GLSL = /* glsl */ `
  float clH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float clN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(clH(i), clH(i + vec2(1.0, 0.0)), f.x), mix(clH(i + vec2(0.0, 1.0)), clH(i + 1.0), f.x), f.y); }
  float cloudLook(vec2 v, vec2 p, float die) {
    // (torn by the water's own turning: the middle pushed about by a noise as wide as the cloud, its rim by a finer one)
    vec2 w = vec2(clN(p * 2.7 + die * 37.0), clN(p * 2.7 + die * 91.0 + 17.0)) - 0.5, u = v + w * 1.3 + (vec2(clN(p * 9.0 + 5.0), clN(p * 9.0 + 29.0)) - 0.5) * 0.7;
    float n = clN(p * 6.3 + w * 3.0) * 0.6 + clN(p * 17.0 + die * 71.0) * 0.4;
    float k = max(1.0 - dot(u, u) * (0.75 + 0.9 * n), 0.0);
    return k * (0.25 + 1.1 * n) * clamp((1.28 - length(v)) * 3.0, 0.0, 1.0);
  }`;

/** the last `most` clouds, about a place near the first of them */
export class Clouds {
  readonly buf: THREE.InstancedInterleavedBuffer;
  readonly at = new THREE.Vector3(NaN, 0, 0);
  private n = 0;
  private until = -1;
  constructor(readonly most: number) { this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(most * F), F); this.buf.setUsage(THREE.DynamicDrawUsage); }
  get count(): number { return Math.min(this.n, this.most); }
  /** whether any still spreads */
  on(now: number): boolean { return now < this.until; }
  /** the kernel's rows (12 floats each), about (ox, oz); times from `t0` */
  put(a: Float32Array, ox: number, oz: number, t0: number, height?: (x: number, z: number) => number): void {
    if (this.at.x !== this.at.x || (ox - this.at.x) ** 2 + (oz - this.at.z) ** 2 > 4e6) { this.at.set(ox, 0, oz); this.n = 0; }
    const d = this.buf.array as Float32Array, dx = ox - this.at.x, dz = oz - this.at.z;
    for (let k = 0; k + 8 <= a.length; k += 12) {
      const o = (this.n++ % this.most) * F;
      d[o] = a[k] + dx; d[o + 1] = a[k + 1] + dz; d[o + 2] = a[k + 2]; d[o + 3] = a[k + 3] - t0; d[o + 4] = a[k + 4]; d[o + 5] = a[k + 5]; d[o + 6] = a[k + 6];
      d[o + 7] = height ? height(this.at.x + d[o], this.at.z + d[o + 1]) : a[k + 7];
      this.until = Math.max(this.until, a[k + 3] + SPREAD_FOR);
    }
    this.buf.needsUpdate = true;
  }
  wipe(): void { this.n = 0; this.until = -1; }
}

/** Low's: a quad each on the bed, which it makes paler */
export class CloudMarks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly ring: Clouds;
  constructor(most: number, private readonly t0: number, private readonly height: (x: number, z: number) => number) {
    this.ring = new Clouds(most);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('aC', new THREE.Float32BufferAttribute([-1, -1, 1, -1, -1, 1, 1, 1], 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    ['iA', 'iB'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ring.buf, 4, k * 4)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uNow: { value: 0 } },
      vertexShader: /* glsl */ `
        precision highp float;
        uniform mat4 projectionMatrix, modelViewMatrix; uniform float uNow;
        in vec2 aC; in vec4 iA; in vec4 iB;
        out vec2 vC; out vec2 vP; flat out vec2 vK;
        ${CLOUD_GLSL}
        void main() {
          vec2 off; float r, c; cloudAt(iA, iB, uNow - iA.w, off, r, c);
          vC = aC * 1.3; vP = iA.xy + aC * 1.3 * r; vK = vec2(c, fract(iA.w * 7.31));
          vec2 p = iA.xy + off + aC * 1.3 * r;
          gl_Position = c > 0.01 ? projectionMatrix * modelViewMatrix * vec4(p.x, iB.w + 0.01, p.y, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        in vec2 vC; in vec2 vP; flat in vec2 vK;
        out vec4 o;
        ${CLOUD_LOOK_GLSL}
        void main() { float c = min(cloudLook(vC, vP, vK.y) * vK.x, 1.0); o = vec4(1.0 + c * vec3(0.55, 0.44, 0.27), 1.0); }` }));
    this.mesh.name = 'shore-clouds'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  put(a: Float32Array, ox: number, oz: number): void {
    this.ring.put(a, ox, oz, this.t0, this.height);
    this.mesh.geometry.instanceCount = this.ring.count;
    this.mesh.matrix.setPosition(this.ring.at); this.mesh.matrixWorldNeedsUpdate = true;
  }
  update(now: number, sand: boolean): void { if ((this.mesh.visible = sand && this.ring.on(now))) this.mesh.material.uniforms.uNow.value = now - this.t0; }
  wipe(): void { this.ring.wipe(); this.mesh.geometry.instanceCount = 0; }
}
