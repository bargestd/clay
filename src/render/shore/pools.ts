// The water that moves round a thing dropped into it or lifted out: the hollow, its collar, the dome that comes back, the cone drawn
// up under what is lifted, and the rings that run out of them (wasm/accra-shore pool.rs works them out). Drawn over the sea in plunge.ts's
// pass: the sea's own picture stretched over the new shape, bent by its slopes, with what it mirrors put right for them, so that at
// its edge, where nothing moves, it is the sea as it was. (TypeScript: GPU calls and the hand-over from the kernel.)
//
// Cost: nothing while no water moves; else, for each of at most three, a texture of side x side half floats sent (160: 205 KB) and a
// grid of 20,000 triangles, two reads of the frame's copy a pixel of it.
import * as THREE from 'three';
import type { built } from '../../shore/kernel';
import { memoryOf } from '../../shore/kernel';
import { memory } from '../../stream/memory';

const N = 100;
const VS = (head: string): string => /* glsl */ `${head}
  uniform sampler2D uPool; uniform vec4 uAt; uniform vec2 uLean; uniform float uL; uniform mat2 uTurn;
  in vec2 aC;
  out vec2 vU; out vec3 vW, vP; out float vZ;
  void main() {
    // (finer in the middle, where it moves most)
    vec2 q = uTurn * (aC * (0.55 + 0.45 * abs(aC)));
    vU = q * 0.5 + 0.5;
    vec2 d = q * uAt.w;
    vP = (modelMatrix * vec4(uAt.x + d.x, uAt.z + dot(d, uLean), uAt.y + d.y, 1.0)).xyz;
    vW = vP + vec3(0.0, texture(uPool, vU).r * uL, 0.0);
    vec4 c = viewMatrix * vec4(vW, 1.0); vZ = -c.z;
    gl_Position = projectionMatrix * c;
  }`;
const FS = (head: string): string => /* glsl */ `${head}
  uniform sampler2D uPool, uFoam; uniform vec4 uAt; uniform float uL;
  in vec2 vU; in vec3 vW, vP; in float vZ;
  out vec4 o;
  float far(vec2 u) { float d = texture(uDepth, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
  // the sea's picture where the water at p stood before it moved; from further out where a thing stands before it
  vec3 sea(vec3 p, vec2 from) {
    vec4 q = uVP * vec4(p, 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5;
    if (far(clamp(u, 0.002, 0.998)) < q.w - 0.02) { q = uVP * vec4(p.x + from.x, p.y, p.z + from.y, 1.0); u = q.xy / q.w * 0.5 + 0.5; }
    return min(textureLod(uSeen, inside(u), 0.0).rgb, vec3(4.0));
  }
  void main() {
    if (behind(vZ, 0.0)) discard;
    vec4 t = texture(uPool, vU);
    vec2 s = t.yz, out_ = (vU - 0.5) * 2.0 * uAt.w; float d = length(out_), steep = length(s);
    float edge = 1.0 - smoothstep(0.86, 0.99, max(abs(vU.x - 0.5), abs(vU.y - 0.5)) * 2.0);
    float a = clamp(max(smoothstep(0.0006, 0.004, abs(t.x)), smoothstep(0.012, 0.06, steep)), 0.0, 1.0) * edge;
    if (a < 0.004) discard;
    // (small ripples of its own where it is steep, as the sea's are drawn out there)
    vec2 k = vW.xz / (0.42 * uL); vec4 f = (texture(uWave, k) - 0.5) * 6.0;
    vec4 f2 = (texture(uWave, k.yx * 2.7 + 0.4) - 0.5) * 6.0;
    s += (f.xy + f2.yx * 0.7) * (0.025 + 0.06 * min(steep, 1.0));
    vec3 v = normalize(uEye - vW), n = normalize(vec3(-s.x, 1.0, -s.y));
    n = normalize(n + v * max(0.0, 0.03 - dot(n, v)));
    vec3 r = reflect(-v, n), r0 = vec3(-v.x, v.y, -v.z);
    float F = fres(max(dot(n, v), 0.02)), F0 = fres(max(v.y, 0.02));
    vec2 dir = d > 1e-3 ? out_ / d : vec2(1.0, 0.0), clear_ = dir * max(0.0, 0.24 * uL - d);
    vec3 base = sea(vP - vec3(s.x, 0.0, s.y) * 0.09 * uL, clear_), was = sky(r0) * F0;
    // what is seen in it, less what the flat sea mirrored there; a wall that stands up lets the light through it
    vec3 deep = max(base - was, base * 0.35), c = deep * (1.0 + 1.1 * clamp(t.x * 9.0, 0.0, 0.5) + 0.35 * min(steep, 1.0) * max(dot(normalize(vec3(s.x, 0.4, s.y)), uSunDir), 0.0));
    c += sky(vec3(r.x, abs(r.y), r.z)) * F * (r.y < 0.0 ? 0.45 : 1.0);
    c += uSunCol * 2.8 * pow(max(dot(r, uSunDir), 0.0), 520.0) * 7.0 * smoothstep(0.02, 0.2, steep);
    float lace = texture(uFoam, vW.xz / (0.9 * sqrt(uL))).r, big = texture(uFoam, vW.zx / (2.9 * sqrt(uL))).r;
    float fo = smoothstep(0.05, 0.6, t.w * 0.95 + lace * 0.9 + big * 0.35 - 0.95) * smoothstep(0.02, 0.12, t.w) * 0.9;
    c = mix(c, uWhite * (0.7 + 0.4 * lace), fo);
    o = done(vec4(c, 1.0) * a);
  }`;

interface One { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; tex: THREE.DataTexture; u: { uAt: { value: THREE.Vector4 }; uLean: { value: THREE.Vector2 }; uL: { value: number }; uTurn: { value: THREE.Matrix2 } } }

export class Pools {
  private readonly all: One[] = [];
  /** `u`: the pass's own uniforms, shared; `head`, `fhead`: its shaders' common part; (`ox`, `oz`): the world place they are measured from */
  constructor(private readonly k: built.Plunge, private readonly side: number, u: Record<string, THREE.IUniform>, head: string, fhead: string, into: THREE.Scene, private readonly ox: number, private readonly oz: number) {
    const g = new THREE.BufferGeometry(), p = new Float32Array((N + 1) * (N + 1) * 2), ix = new Uint16Array(N * N * 6);
    let o = 0;
    // (row by row toward the eye, and in each row from its far end: what is nearer is drawn over what it hides)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { p[o++] = (i / N) * 2 - 1; p[o++] = (j / N) * 2 - 1; }
    o = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.set([a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2], o); o += 6; }
    g.setAttribute('aC', new THREE.BufferAttribute(p, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    for (let i = 0; i < k.pools(); i++) {
      const tex = new THREE.DataTexture(new Uint16Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.HalfFloatType);
      tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
      const own = { uAt: { value: new THREE.Vector4() }, uLean: { value: new THREE.Vector2() }, uL: { value: 1 }, uTurn: { value: new THREE.Matrix2() } };
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS(head), fragmentShader: FS(fhead), uniforms: { ...u, ...own, uPool: { value: tex } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.makeTranslation(ox, 0, oz); mesh.matrixWorldNeedsUpdate = true; mesh.visible = false; mesh.renderOrder = 60; mesh.name = 'pool';
      into.add(mesh);
      this.all.push({ mesh, tex, u: own });
      memory.add('shore', side * side * 16);
    }
  }
  show(on: boolean): void { for (const a of this.all) a.mesh.visible = on; }
  /** where the sea stands now round each that moves (its swell and lean), before the kernel's step */
  lay(level: (x: number, z: number) => number): void {
    const heap = new Float32Array(memoryOf().buffer), at = this.k.pools_ptr() >> 2;
    for (let i = 0; i < this.all.length; i++) {
      const o = at + i * 8;
      if (!heap[o]) continue;
      const x = heap[o + 1] + this.ox, z = heap[o + 2] + this.oz, e = heap[o + 6] * 0.4;
      this.k.pool_sea(i, level(x, z), (level(x + e, z) - level(x - e, z)) / (2 * e), (level(x, z + e) - level(x, z - e)) / (2 * e));
    }
  }
  /** each as it stands after the step; `eye`: the world place it is seen from */
  frame(eye: THREE.Vector3): void {
    const heap = new Float32Array(memoryOf().buffer), cells = new Uint16Array(memoryOf().buffer), at = this.k.pools_ptr() >> 2;
    for (let i = 0; i < this.all.length; i++) {
      const a = this.all[i], o = at + i * 8;
      a.mesh.visible = heap[o] > 0;
      if (!a.mesh.visible) continue;
      const from = this.k.pool_ptr(i) >> 1;
      (a.tex.image.data as Uint16Array).set(cells.subarray(from, from + this.side * this.side * 4)); a.tex.needsUpdate = true;
      a.u.uAt.value.set(heap[o + 1], heap[o + 2], heap[o + 3], heap[o + 6]); a.u.uLean.value.set(heap[o + 4], heap[o + 5]); a.u.uL.value = heap[o + 7];
      const dx = eye.x - heap[o + 1] - this.ox, dz = eye.z - heap[o + 2] - this.oz, sx = dx < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1;
      // (its rows lie across the way it is looked at)
      if (Math.abs(dz) > Math.abs(dx)) a.u.uTurn.value.set(sx, 0, 0, sz); else a.u.uTurn.value.set(0, sx, sz, 0);
    }
  }
}
