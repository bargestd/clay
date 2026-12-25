// Rain striking a thing near the eye and running off it (Quality.rainWet 2; Kobina, 24 Dec 2026: "no objects around collecting
// droplets"): a little crown of water where each drop strikes, thrown the way the surface there faces, and drops that gather on its lowest
// edges, hang, let go, fall and splash on what is under them; they go on, fewer and fewer, for a minute or two after the rain. The beads
// and the film on it are its material's (src/render/rainWet.ts).
//
// Where: places on the faces the sky sees and on its lowest edges, found once (wasm/accra-shore thing.rs strike_points, drip_points). When:
// the vertex shader's own dice by the clock. So nothing of it is worked out on the CPU in a frame but where the thing is.
// Cost: one instanced draw of STRIKES + DRIPS quads a thing, each a pixel or a few across; hidden once dry or past 25 m. It is drawn with the
// drops of plunge.ts, in their pass, which then runs without its copy of the frame.
import * as THREE from 'three';
import { built } from '../../shore/kernel';
import { rainFallen } from '../rainWet';
import { FHEAD, HEAD } from './plunge';

const STRIKES = 420, DRIPS = 46;

const VS = /* glsl */ `${HEAD}
  in vec2 aC; in vec4 iP; in vec4 iN; uniform vec4 uGo; uniform float uFloor;     // (uGo: the clock, how hard it rains, how much has fallen, how wet from the sea)
  out vec2 vQ; out vec3 vP, vX, vY; flat out vec4 vK; out float vZ;
  float h1(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
  void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vec3 at = (modelMatrix * vec4(iP.xyz, 1.0)).xyz, up = vec3(0.0, 1.0, 0.0), to = normalize(uEye - at), X = normalize(cross(up, to)); float far = length(uEye - at), size, px = far * uPx;
    vQ = aC; vK = vec4(0.0);
    if (iN.w < 0.5) {
      float T = 0.75 + 0.5 * iP.w, c = uGo.x / T + iP.w * 31.0, n = floor(c), t = (c - n) * T, h = h1(n + iP.w * 517.0), life = 0.24;
      if (t > life || h > uGo.y * 0.95) return;
      vec3 N = normalize(mat3(modelMatrix) * iN.xyz), S = normalize(cross(N, vec3(0.31, 0.2, 0.93)));
      // (never twice in one place)
      at += (S * (h1(n * 3.1 + iP.w * 91.0) - 0.5) + cross(N, S) * (h1(n * 7.7 + iP.w * 37.0) - 0.5)) * 0.05;
      size = (0.011 + 0.016 * h1(n * 1.7 + iP.w * 211.0)) * (0.55 + 0.45 * uGo.y);
      // (it stands on the surface, its foot in it, leaning the way the surface faces)
      vec3 Y = normalize(N + up * 0.35); X = normalize(cross(Y, to)); Y = normalize(cross(to, X) * 0.5 + Y);
      float R = max(size, px * 1.6);
      vP = at + (X * aC.x + Y * (aC.y * 0.6 + 0.52)) * R; vK = vec4(t / life, min(1.0, size / R), h, 1.0);
    } else {
      // (how often one falls goes with the water that runs down to it: quick in the rain, then a string of drips that slows)
      float feed = max(uGo.w, clamp(uGo.z / 90.0, 0.0, 1.0) * (0.35 + 0.65 * uGo.y)), T = 0.5 + 0.8 * iP.w, c = uGo.x / T + iP.w * 57.0, n = floor(c), t = (c - n) * T, h = h1(n + iP.w * 331.0), hang = 0.3 * T;
      if (h > feed * feed * 0.95 + 0.03 * step(0.02, feed)) return;
      size = 0.0021 + 0.0012 * h1(iP.w * 71.0 + n);
      float fall = max(t - hang, 0.0), down = 4.905 * fall * fall, high = at.y - uFloor;
      if (high < 0.02) return;
      if (down < high) {
        float len = 1.0 + 0.5 * smoothstep(0.0, 0.1, fall) + 0.35 * smoothstep(0.7 * hang, hang, t) * step(fall, 0.0), grow = fall > 0.0 ? 1.0 : 0.35 + 0.65 * t / hang;
        at.y -= down + size * 0.8; size *= grow;
        float R = sqrt(size * size + 0.3 * px * px);
        vP = at + (X * aC.x - normalize(cross(X, to)) * aC.y * len) * R; vK = vec4(-1.0, min(1.0, size * size / (R * R)), R / px, 0.0); vX = X; vY = cross(to, X);
      } else {
        float q = (fall - sqrt(high / 4.905)) / 0.22;
        if (q > 1.0) return;
        at.y = uFloor; size = 0.02; float R = max(size, px * 1.6);
        vP = at + (X * aC.x + up * (aC.y * 0.6 + 0.5)) * R; vK = vec4(q, min(1.0, size / R), h, 1.0);
      }
    }
    vec4 v = viewMatrix * vec4(vP, 1.0); vZ = -v.z;
    vK.y *= smoothstep(25.0, 15.0, far);
    gl_Position = projectionMatrix * v;
  }`;
const FS = /* glsl */ `${FHEAD}
  in vec2 vQ; in vec3 vP, vX, vY; flat in vec4 vK; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.004)) discard;
    vec3 V = normalize(uEye - vP), sun = uSunCol * 2.8;
    if (vK.w < 0.5) {
      float r2 = dot(vQ, vQ);
      if (r2 > 1.0) discard;
      vec3 N = normalize(vX * vQ.x + vY * vQ.y + V * sqrt(1.0 - r2)), r = reflect(-V, N), t = refract(-V, N, 0.62);
      vec3 c = mix(seen(vP, vec3(t.x, -t.y, t.z)), sky(vec3(r.x, abs(r.y), r.z)), clamp(fres(max(dot(N, V), 0.0)) * 1.25, 0.0, 1.0)) + sun * pow(max(dot(r, uSunDir), 0.0), 120.0) * 12.0;
      c *= 1.0 - 0.4 * smoothstep(0.6, 0.95, r2);
      o = done(vec4(c, 1.0) * vK.y * smoothstep(1.0, 0.8, r2));
      return;
    }
    // the crown: a low cup that opens, its rim gone to points, and the drops off them
    float q = vK.x, a = 0.0; vec2 p = vec2(vQ.x, (vQ.y + 0.87) * 0.6);
    float wide = 0.62 * pow(q, 0.45), tall = 0.62 * 4.0 * q * (1.0 - q) * 0.62;
    float lean = p.y / max(tall, 0.02), side = abs(abs(p.x) - wide * (0.55 + 0.45 * clamp(lean, 0.0, 1.0)));
    a += (1.0 - smoothstep(0.025, 0.075, side)) * step(p.y, tall) * step(0.0, p.y) * 0.8;
    a += (1.0 - smoothstep(0.0, 0.05, abs(length(vec2(p.x, p.y * 3.4)) - wide * 0.6))) * 0.6;
    for (int k = 0; k < 6; k++) {
      vec2 s = fract(sin(vec2(float(k) * 12.99 + vK.z * 78.2, float(k) * 39.35 + vK.z * 11.1)) * 437.5);
      vec2 b = vec2((s.x - 0.5) * 2.1 * q, (0.3 + 0.8 * s.y) * 3.6 * q * (1.0 - q) * 0.75);
      a += smoothstep(0.04 + 0.05 * s.y, 0.02, length(p - b));
    }
    a = min(a, 1.0) * (1.0 - q * q) * vK.y;
    if (a < 0.01) discard;
    float edge = smoothstep(0.2, 0.9, a);
    o = done(vec4(mix(sky(normalize(vec3(-V.x, 0.5, -V.z))), sky(vec3(0.0, 1.0, 0.0)) * 1.25 + uSunCol * 0.22, edge) * a, a) * 0.85);
  }`;

export class RainOn {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly go = { value: new THREE.Vector4() }; private readonly floor = { value: 0 };
  private readonly mid = new THREE.Vector3();
  /** `pos`, `idx`: the thing's triangles in its own frame; `u`: the light and the eye, plunge.ts's; `inScene`: Low, which has no passes */
  constructor(pos: Float32Array, idx: Uint32Array, u: Record<string, THREE.IUniform>, inScene: boolean, seed = 7) {
    const s = built.strike_points(pos, idx, STRIKES, seed), d = built.drip_points(pos, idx, DRIPS, seed), n = s.length / 6, m = d.length / 3, P = new Float32Array((n + m) * 4), N = new Float32Array((n + m) * 4);
    for (let i = 0; i < n; i++) { P.set(s.subarray(i * 6, i * 6 + 3), i * 4); P[i * 4 + 3] = (i * 0.61803) % 1; N.set(s.subarray(i * 6 + 3, i * 6 + 6), i * 4); }
    for (let i = 0; i < m; i++) { P.set(d.subarray(i * 3, i * 3 + 3), (n + i) * 4); P[(n + i) * 4 + 3] = (i * 0.61803 + 0.3) % 1; N[(n + i) * 4 + 3] = 1; }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('aC', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iN', new THREE.InstancedBufferAttribute(N, 4)); g.instanceCount = n + m;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: { ...u, uGo: this.go, uFloor: this.floor }, transparent: true, depthWrite: false, depthTest: inScene, toneMapped: inScene, side: THREE.DoubleSide, forceSinglePass: true,
      defines: inScene ? { IN_SCENE: '' } : {}, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 64; this.mesh.name = 'rain-on';
  }
  /** a frame: where the thing is, what is under it (m), the clock, how hard it rains, how wet it still is from the sea (0..1); whether there is anything to draw */
  update(m: THREE.Matrix4, floor: number, clock: number, hard: number, soak: number, eye: THREE.Vector3): boolean {
    const fell = rainFallen(), on = (hard > 0 || fell > 2 || soak > 0.02) && this.mid.setFromMatrixPosition(m).distanceTo(eye) < 28;
    this.mesh.visible = on;
    if (!on) return false;
    this.mesh.matrix.copy(m); this.mesh.matrixWorld.copy(m);
    this.go.value.set(clock % 4096, hard, hard > 0 ? fell : Math.min(fell, 120), soak); this.floor.value = floor;
    return true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
