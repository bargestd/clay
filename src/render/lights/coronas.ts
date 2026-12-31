// The glow round a light seen from in front of it (the light system, 10 Dec 2026: Kobina, "traffic lights also seem
// like a color change not real lights"): a halo the size of a few degrees of view round every local light the frame
// kept (src/render/lights: street lamps, lit signal lenses, vehicles' head and tail lamps), as the eye and a camera
// lens see a bright small source at night: a hot core and a soft spread, brighter the more of the light comes towards
// the camera (a head lamp seen from in front, a street lamp from below), and never smaller than a few pixels, so a lamp
// down the road still reads as a light. A vehicle's tail lamps are one light (src/npc/headlights.ts) with the half
// spacing of its two lamps in the block's last word, as are its two head lamps where they are sent as one light
// (Quality.lightsMergeAt): its glow is drawn at each lamp, half the light each (one in the middle of the vehicle's back
// read as a third lamp, 10 Dec 2026). So two quads an instance slot, the second drawn only for those.
//
// Cost: one instanced draw of quads, twice the lights kept (at most Quality.lights), reading the lights' block in
// its vertex shader (no CPU work: the wasm's output is the input); additive, depth tested against the scene (pulled a
// little towards the camera so the lamp's own housing does not cut it), no depth written. By day none are drawn.
import * as THREE from 'three';
import { LL_BLOCK, LL_PARS_SHAPES } from './glsl';

const VERT = (pars: string) => /* glsl */ `
${pars}
attribute float aI;
uniform vec2 uRes;
uniform vec3 uLook;           // angular radius (rad), the least radius (px), gain
varying vec3 vCol;
varying vec2 vUv;
varying float vLen;           // half a tube's length, in the glow's radii
varying float vCore;          // its hot middle: a lit face or a globe has none, it is as bright all over
void main() {
  vUv = position.xy;
  vLen = 0.0;
  vCore = 1.0;
  int k = int(aI), i = k >> 1, side = k & 1;
  if (float(i) + 0.5 > llHead[1].w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 A = llL[i * 4], B = llL[i * 4 + 1], C = llL[i * 4 + 2], D = llL[i * 4 + 3];
  if ((int(D.z) & 16) != 0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // (a pair of tail lamps, or of head lamps sent as one light: each where it is, across the way they shine; else the
  // second quad is not drawn. A merged pair's one glow mid-bumper read as a third lamp)
  float sep = (int(D.z) & 34) != 0 ? D.w : 0.0;
  if (side == 1 && sep < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 P = A.xyz;
  if (sep >= 0.05) P += normalize(cross(B.xyz, llHead[1].xyz)) * (side == 0 ? -sep : sep);
  float d2 = dot(P, P), d = sqrt(d2);
  vec3 toCam = -P / max(d, 1e-3);
  // how much of the light comes this way: a head lamp by its beam's shape, a spot by its cone (with a floor: a street
  // lamp's lens still glows seen from the side), a point light all round. The floors only while the camera is not
  // behind the lens: from behind a car its head lamps' glow showed round the front corners, and from above a street
  // lamp its glow showed over the top of its head (10 Dec 2026)
  float dirf = 1.0;
  if (D.y > 0.0) {
    float al = dot(toCam, B.xyz);
    if (al > 0.02) {
      float u = dot(toCam, llHead[1].xyz) / al;
      float s = sqrt(max(1.0 / (al * al) - 1.0 - u * u, 0.0)) * B.w;
      float e = (u + C.w) * D.y;
      dirf = (1.0 - smoothstep(0.55, 1.6, s)) * (e > 0.0 ? exp(-6.0 * e * e) : exp(-2.0 * e * e));
    } else dirf = 0.0;
    dirf = max(dirf, 0.02 * smoothstep(-0.25, 0.1, al));
  } else if (B.w != 0.0) {
    float cb = dot(toCam, B.xyz), c = clamp(cb * B.w + C.w, 0.0, 1.0);
    dirf = (int(D.z) & 8) != 0 ? max(c * c, 0.15 * smoothstep(-0.15, 0.1, cb)) : c * c;
  }
  #ifdef LL_SHAPES
  int ll = int(D.z), sh = (ll & 64) != 0 ? (ll >> 7) & 3 : 0;
  // (the eye past its stop plane: the wall it is on hides it)
  if ((ll & 64) != 0 && llE[i * 2 + 1].w > 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (sh > 1) dirf = max(dot(toCam, B.xyz), 0.0);
  if (sh > 1 || ((ll & 64) != 0 && sh == 0 && B.w == 0.0 && D.x > 0.008)) vCore = 0.0;
  // (a chandelier's light is in the middle of its body, where nothing is lit: no glow there close by)
  // (nor in the middle of a lit face, by its size: between the four heads of a mast it hung in the air)
  if (sh > 1) dirf *= smoothstep(6.0, 20.0, d / max(llE[i * 2].w, 0.02));
  if ((ll & 64) != 0 && sh == 0 && B.w == 0.0 && D.x > 0.02) dirf *= smoothstep(4.0, 14.0, d);
  #endif
  vec3 I = C.rgb * (sep >= 0.05 ? 0.5 : 1.0);
  float lum = max(dot(I, vec3(0.2126, 0.7152, 0.0722)), 1e-6);
  // the light reaching the camera, as a glare's brightness (compressed: the brightest do not burn the frame)
  float E = lum * dirf / (d2 + 1.0) * uLook.z;
  vCol = I / lum * (E / (1.0 + E * 0.04));
  // a little towards the camera, so the housing the lens sits in does not cut the halo
  vec3 Pc = P + toCam * min(0.6, d * 0.5);
  float z = max(-Pc.z, 0.05);
  float r = max(uLook.x * d, uLook.y * 2.0 * z / (uRes.y * projectionMatrix[1][1]));
  vec2 off = position.xy * r;
  #ifdef LL_SHAPES
  if (sh == 1) {
    // a tube's glow lies along it
    // (its two ends as the eye sees them, brought to the glow's own distance: laid at its full length nearer the eye, it ran past the tube)
    vec4 ax = llE[i * 2];
    vec3 e0 = P - ax.xyz * ax.w, e1 = P + ax.xyz * ax.w;
    vec2 q0 = e0.xy * (z / max(-e0.z, 0.05)), q1 = e1.xy * (z / max(-e1.z, 0.05)), w = 0.5 * (q1 - q0);
    Pc.xy = 0.5 * (q0 + q1);
    float len = length(w);
    vec2 al = len > 1e-4 ? w / len : vec2(1.0, 0.0);
    vLen = len / r;
    vUv.x *= 1.0 + vLen;
    off = al * position.x * (r + len) + vec2(-al.y, al.x) * position.y * r;
    vCol /= 1.0 + vLen;
  }
  #endif
  gl_Position = projectionMatrix * vec4(Pc + vec3(off, 0.0), 1.0);
  if (vCol.r + vCol.g + vCol.b < 1e-3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec3 vCol;
varying vec2 vUv;
varying float vLen;
varying float vCore;
void main() {
  vec2 p = vec2(max(abs(vUv.x) - vLen, 0.0), vUv.y);
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  // a hot core and a soft spread, gone at the quad's edge
  float k = vCore * exp(-r2 * 28.0) + 0.08 / (1.0 + r2 * 30.0) * (1.0 - r2);
  gl_FragColor = vec4(vCol * k, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Coronas {
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly res = new THREE.Vector2(1, 1);
  /** angular radius (rad), least radius (px), gain: the look, for look-dev (`__accra.lightsDebug`) */
  readonly look = new THREE.Vector3(0.012, 2.5, 60);

  constructor(scene: THREE.Scene, cap: number, shapes = false) {
    const g = (this.geometry = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const ids = new Float32Array(cap * 2);           // (light i: 2i, and 2i + 1 for a pair of tail lamps' second)
    for (let i = 0; i < cap * 2; i++) ids[i] = i;
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(ids, 1));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT(shapes ? LL_PARS_SHAPES : LL_BLOCK), fragmentShader: FRAG, uniforms: { uRes: { value: this.res }, uLook: { value: this.look } },
      // (added as it is, the frame's alpha left alone: three's additive blending weighs by the source's alpha)
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 10;
    this.mesh.name = 'coronas';
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** once a frame after the lights were chosen: how many, and the drawing buffer's size */
  frame(kept: number, night: boolean, w: number, h: number): void {
    const n = night ? kept : 0;
    this.geometry.instanceCount = n * 2;
    this.mesh.visible = n > 0;
    this.res.set(w, h);
  }
}
