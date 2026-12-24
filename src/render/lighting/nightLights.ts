// Night lights as screen-space light volumes (PLAN §4 later task 1: "night lighting of lobbies, signs and car parks";
// ARCHITECTURE §8.6 "projected light pools instead of hundreds of real lights"). Each light is a sphere drawn into the
// HDR scene buffer with additive blending: the fragment rebuilds the surface position from the depth buffer, its normal
// from the position's screen derivatives, and adds a windowed inverse-square pool (no forward light in any material,
// so hundreds cost only the pixels they cover). Lobbies and shopfronts come from the authored glass: panes whose rooms
// are always lit, on the ground floor, give a warm spill through the glass onto the pavement and the soffits.
// Car-park floodlights (later task 3) and streetlights can add their own sources. Lights that move every frame (the
// nearest vehicles' head lamps, src/npc/headlights.ts) go in the dynamic block: a fixed number of entries written in
// place and drawn by their own program, which also draws the beams in the air.
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { memory } from '../../stream/memory';
import { viewCull } from '../viewCull';

/** per light, 12 floats: position (3), range, direction it shines towards (3, zero = all round), cone cosine (0 =
 *  hemisphere), colour times intensity (3), spare */
export const LIGHT_STRIDE = 12;

/** The dynamic block: lights that move (a vehicle's pair of head lamps, src/npc/headlights.ts), written in place every
 *  frame. Per entry, 16 floats: the lamps' midpoint (3) and their reach (m); the way they shine (3, unit) and half the
 *  distance between them (0: one lamp); colour times intensity (3) and how strongly the haze shows the beam (0: no
 *  beam); the tangents of the cone's half width, its half height and how far below level it aims, and the lens's
 *  radius (m). */
export const LAMP_STRIDE = 16;

/** The stencil bit of what lights itself by these lights (the main character: src/npc/hero.ts HERO_STENCIL, keep in
 *  step). The static lights leave such pixels alone: they know no surface's colour and take its direction from the
 *  depth, flat across each triangle, so they made a body beside a shop a grey, faceted figure; its own material
 *  does the same sum with its colours and its smooth surface (`strongest` gives it the lights). The bits in use in
 *  the scene buffer's stencil: 1 the open drains' masks (they write the whole byte), 0x80 the flattened shadows, 0x40
 *  this, 0x20 the plain sheet of the sea, for the boats' wakes (src/render/water/plainSea.ts). */
const SELF_LIT = 0x40;

// The head lamps' program. One instance a vehicle, both its lamps as one: the volume is the wedge their cones fill (a
// box whose far end is as wide and high as the spread), and the pair is lit as one cone with a mouth as wide as the
// lamps are apart (twice as bright), which is what two cones a metre apart are a few metres out; so each pixel the
// wedge covers rebuilds the surface once and evaluates one light. All of it in view space: the surface from the depth
// along the corner's view ray (no matrix a pixel), the lamps' frame turned into view space once a corner. The beam:
// the view ray's piece inside the wedge's first `BEAM` metres, up to the surface (a wall or the road ends it, and the
// in-scatter it gathers shrinks smoothly to nothing there, so no line where it meets them), integrated in five pieces.
// The inverse square along each piece is integrated exactly (an arctangent); the cone, the fade along the beam and the
// scattering's direction (strong when looking along it) are taken at the piece's middle: smooth with five pieces,
// where a plain march needs dozens of steps or noise.
const LAMP_VERT = /* glsl */ `
  attribute vec4 aP;
  attribute vec4 aF;
  attribute vec4 aC;
  attribute vec4 aS;
  flat varying vec4 vP;          // the lamps' midpoint (view space), reach
  flat varying vec4 vF;          // ahead (view space), half the lamps' separation
  flat varying vec3 vU;          // up
  flat varying vec3 vR;          // right
  flat varying vec4 vC;
  flat varying vec4 vS;
  varying vec3 vV;               // this corner in view space: the view ray
  void main() {
    vec3 F = aF.xyz, Lt = normalize(vec3(-F.z, 0.0, F.x)), U = cross(Lt, F);
    // the unit box's corners onto the wedge: from just behind the lenses to past the reach, and as wide and high as the
    // cones (with a margin) there, up to where the cut-off has left nothing above the aim and down to the floor's end
    // below it; its faces stay planar, so the volume is convex and a pixel is drawn once
    float x = position.x > 0.0 ? aP.w * 1.02 : -0.6;
    float xs = max(x, 0.0), m = 0.35 + aS.w;
    float hw = aF.w + m + xs * aS.x * 1.05;
    float y = position.y > 0.0 ? m + xs * (aS.y * 0.45 - aS.z) : -(m + xs * (aS.y * 1.05 + aS.z));
    vec4 v = viewMatrix * vec4(aP.xyz + F * x + U * y + Lt * (position.z > 0.0 ? hw : -hw), 1.0);
    vV = v.xyz;
    mat3 rot = mat3(viewMatrix);
    vP = vec4((viewMatrix * vec4(aP.xyz, 1.0)).xyz, aP.w);
    vF = vec4(rot * F, aF.w); vU = rot * U; vR = rot * Lt;
    vC = aC; vS = aS;
    gl_Position = projectionMatrix * v;
  }`;

const LAMP_FRAG = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 uRes;
  uniform vec2 uNF;              // the camera's near and far
  uniform float uAlbedo;
  flat varying vec4 vP;
  flat varying vec4 vF;
  flat varying vec3 vU;
  flat varying vec3 vR;
  flat varying vec4 vC;
  flat varying vec4 vS;
  varying vec3 vV;
  uniform float uSurf;
  const float BEAM = 20.0;       // how far along its length the beam is seen (m): the in-scatter beyond is faint
  // the pair's cone at v (from the nearer lamp, in the lamps' frame: ahead, up, out to the side), shaped as a low beam
  // is: across, a hot middle inside a soft edge; up and down, brightest along the aim with a sharp cut-off above it and
  // a dim floor below, so the road is lit about evenly from a few metres out to the far part of the pool, where the
  // inverse square alone would put all the light at the bumper
  float cone(vec3 v) {
    if (v.x < 0.02) return 0.0;
    float ix = 1.0 / v.x;
    float h = v.z * ix / vS.x, e = (v.y * ix + vS.z) / vS.y;
    float wh = (1.0 - smoothstep(0.55, 1.0, h)) * (0.45 + 0.55 * exp(-4.0 * h * h));
    float wv = e > 0.0 ? exp(-40.0 * e * e) : (0.05 + 0.95 * exp(-14.0 * e * e)) * (1.0 - smoothstep(0.75, 1.0, -e));
    return wh * wv;
  }
  // the part of the ray where c + t s <= 0
  void clip(inout float t0, inout float t1, float c, float s) {
    if (abs(s) < 1e-6) { if (c > 0.0) t1 = -1.0; return; }
    float t = -c / s;
    if (s > 0.0) t1 = min(t1, t); else t0 = max(t0, t);
  }
  void main() {
#ifdef FULL
    float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
#else
    // (drawn at half size: the depth of the full-size pixel this texel stands for, the one the composite reads too)
    float z = texelFetch(tDepth, min(ivec2(gl_FragCoord.xy) * 2, ivec2(uRes) - 1), 0).r;
#endif
    // the surface in view space: the corner's ray scaled to the depth's distance
    float vz = uNF.x * uNF.y / ((uNF.y - uNF.x) * min(z, 0.9999999) - uNF.y);
    vec3 pv = vV * (vz / vV.z);
    // (the derivatives outside any branch; a flat patch of depth gives no normal, and a NaN would be the whole frame's
    // once bloom spreads it)
    vec3 Nc = cross(dFdx(pv), dFdy(pv));
    float Nl2 = dot(Nc, Nc);
    vec3 N = Nl2 > 1e-24 ? Nc * inversesqrt(Nl2) : vec3(0.0, 0.0, 1.0);
    if (dot(N, pv) > 0.0) N = -N;
    vec3 F = vF.xyz;
    float R = vP.w, a = vF.w, pair = a > 0.0 ? 2.0 : 1.0;
    vec3 e = vec3(0.0);
    // ---- the light on the surface: a windowed inverse square from the nearer lamp
    vec3 q = pv - vP.xyz;
    float qx = dot(q, F), qz = dot(q, vR);
    // (not with the local lights, which light the surfaces by their own colour and normal: src/render/lights; the beam
    // in the air stays this pass's)
    if (uSurf > 0.5 && z < 1.0 && qx > 0.0 && qx < R) {
      float sz = qz < 0.0 ? -1.0 : 1.0;
      vec3 v = vec3(qx, dot(q, vU), max(qz * sz - a, 0.0));
      vec3 Nl = vec3(dot(N, F), dot(N, vU), dot(N, vR) * sz);
      float d2 = dot(v, v), r = d2 / (R * R);
      float w = clamp(1.0 - r * r, 0.0, 1.0);
      // (the cosine eased towards grazing, so the road, which a lamp at bumper height meets at a few degrees, shows its
      // pool beside the walls ahead, which meet it square on: the range a night exposure would also compress)
      float lit = pair * cone(v) * w * w / (d2 + 2.0) * pow(max(dot(Nl, -v * inversesqrt(max(d2, 1e-4))), 0.0), 0.85);
      e = vC.rgb * lit * uAlbedo * 0.3183;
      // a surface close in front of the lamps (the car ahead in a queue) brightened, not burnt white: this pass adds
      // light without knowing the surface's colour, so its brightest parts are eased down
      e /= 1.0 + 2.0 * dot(e, vec3(0.3, 0.59, 0.11));
    }
    // ---- the beam in the air
    if (vC.a > 0.0) {
      vec3 rd = normalize(vV);
      vec3 o = vec3(-dot(vP.xyz, F), -dot(vP.xyz, vU), -dot(vP.xyz, vR)), dl = vec3(dot(rd, F), dot(rd, vU), dot(rd, vR));
      float t0 = 0.0, t1 = z < 1.0 ? length(pv) : 1e5, L = min(R, BEAM);
      float sh = vS.x, su = vS.y * 0.4 - vS.z, sd = vS.y + vS.z, r0 = vS.w + 0.1;
      clip(t0, t1, -o.x, -dl.x);
      clip(t0, t1, o.x - L, dl.x);
      clip(t0, t1, o.z - a - r0 - o.x * sh, dl.z - dl.x * sh);
      clip(t0, t1, -o.z - a - r0 - o.x * sh, -dl.z - dl.x * sh);
      clip(t0, t1, o.y - r0 - o.x * su, dl.y - dl.x * su);
      clip(t0, t1, -o.y - r0 - o.x * sd, -dl.y - dl.x * sd);
      if (t1 > t0 + 0.01) {
        // the pieces cut where each holds the same share of the inverse square (equal steps of its arctangent), so they
        // crowd near the lamp, where the light is, and are long where it is faint; the rest taken at each one's middle
        const int SEG = 5;
        float tc = -dot(o, dl);
        float h = sqrt(max(dot(o, o) - tc * tc, 0.0) + r0 * r0);
        float A0 = atan((t0 - tc) / h), dA = (atan((t1 - tc) / h) - A0) / float(SEG);
        // (no jitter: at half size a grain is blocks of four pixels, and with the pieces cut this way there is no banding
        // to hide)
        float S = 0.0;
        for (int j = 0; j < SEG; j++) {
          vec3 v = o + dl * (tc + h * tan(A0 + dA * (float(j) + 0.5)));
          float d2 = dot(v, v), w = max(1.0 - d2 / (L * L), 0.0);
          // Henyey-Greenstein (g 0.6) with a quarter isotropic: the light scattered towards the eye along the ray.
          // Looking back into the lamp along its beam it fades out: seen from there the glare is round the lamp (the
          // local lights' coronas, src/render/lights/coronas.ts), and the cone's own square section drew a box of
          // haze over the vehicle's front (10 Dec 2026). From in front, the faded part reaches 70 degrees off the
          // beam: closer to it two fans of haze ran from the lamps down to the camera's feet, a white wedge over the
          // road the lamps now light themselves; from the side, where beams in the air are seen, it is whole
          float cs = dot(v, -dl) * inversesqrt(max(d2, 1e-4)), b = 1.36 - 1.2 * cs;
          float hg = 0.64 / (b * sqrt(b)), back = 1.0 - 0.97 * smoothstep(0.35, 0.9, cs);
          v.z = max(abs(v.z) - a, 0.0);
          S += cone(v) * w * w * (0.25 + 0.75 * hg) * back;
        }
        e += vC.rgb * (vC.a * pair * 0.0796 * dA / h) * max(S, 0.0);
      }
    }
    // (nothing to add, or not a number: no write. Alpha: the texel's distance, the same from every wedge that lights
    // it, for the composite to weigh it by)
    if (!(e.r + e.g + e.b > 0.0)) discard;
    gl_FragColor = vec4(e, -vz);
  }`;

// The head lamps' composite: each full-size pixel takes the four nearest half-size texels, weighted by where it falls
// between them and by how near each one's distance (their alpha; none where nothing lit it, whose light is none) is to
// its own (relative, so the far road and a near car stay apart). One depth read a pixel, and none where nothing round
// it is lit.
const COMP_VERT = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMP_FRAG = /* glsl */ `
  uniform sampler2D tHalf;
  uniform sampler2D tDepth;
  uniform vec2 uNF;
  float viewZ(float z) { return uNF.x * uNF.y / ((uNF.y - uNF.x) * min(z, 0.9999999) - uNF.y); }
  void main() {
    vec2 h = gl_FragCoord.xy * 0.5 - 0.5;
    ivec2 j = ivec2(floor(h)), hs = textureSize(tHalf, 0) - 1;
    vec2 f = h - vec2(j);
    ivec2 j0 = clamp(j, ivec2(0), hs), j1 = clamp(j + 1, ivec2(0), hs);
    vec4 c00 = texelFetch(tHalf, j0, 0), c10 = texelFetch(tHalf, ivec2(j1.x, j0.y), 0);
    vec4 c01 = texelFetch(tHalf, ivec2(j0.x, j1.y), 0), c11 = texelFetch(tHalf, j1, 0);
    vec4 zs = vec4(c00.a, c10.a, c01.a, c11.a);
    // (nothing lit round this pixel: no depth read, no write)
    if (!(dot(zs, vec4(1.0)) > 0.0)) discard;
    float z = -viewZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r);
    zs = mix(zs, vec4(z), step(zs, vec4(0.0)));
    vec4 dz = abs(zs - z) / max(z, 1.0);
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) / (1.0 + 400.0 * dz * dz) + 1e-5;
    gl_FragColor = vec4((c00.rgb * w.x + c10.rgb * w.y + c01.rgb * w.z + c11.rgb * w.w) / dot(w, vec4(1.0)), 1.0);
  }`;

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
    // The surface's direction from the change of its place across the pixel, taken in view space and then turned to
    // the world: there a metre from the eye is exact to under a micron. Taken from the world's place it was not: a
    // float holds a place kilometres from the origin to half a millimetre, which is a pixel's size on anything
    // within a few metres, so the direction flipped from pixel to pixel and a body near the camera drew stippled
    // (18 Nov 2026, the main character under a shop's light).
    // (a flat patch of depth gives no normal: a NaN here would be the whole frame's once bloom spreads it)
    vec3 Nc = cross(dFdx(vp.xyz), dFdy(vp.xyz));
    float Nl2 = dot(Nc, Nc);
    vec3 N = vec3(0.0, cameraPosition.y < wp.y ? -1.0 : 1.0, 0.0);
    if (Nl2 > 1e-24) {
      Nc *= inversesqrt(Nl2);
      // (towards the eye, which is view space's origin)
      if (dot(Nc, vp.xyz) > 0.0) Nc = -Nc;
      N = mat3(uViewInv) * Nc;
    }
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
  /** the view's version the lights were chosen for (Quality.viewCull) */
  private cullVersion = -1;
  private capacity = 0;
  /** the dynamic block (reserveDynamic): its own instanced draw over buffers of a fixed size, with its own program, so
   *  the static lights' instances are never rebuilt for it and their program carries none of its work. At full size it
   *  is drawn straight into the scene buffer after the static lights (`full`). At half size (`half`: a quarter of the
   *  pixels; the light and the beams are soft) it goes into a target of its own (`target`), which `comp` adds to the
   *  scene: a full-screen draw taking the four nearest half-size texels, weighted by how close their distance is to the
   *  pixel's, so edges stay sharp where a lit car meets the dark road behind it. Which is cheaper depends on the pixels
   *  the wedges cover against the target and composite's own cost (Quality.lifeHeadlightRes). */
  private dyn: { geometry: THREE.InstancedBufferGeometry; buffer: THREE.InstancedInterleavedBuffer; cap: number; full: THREE.Scene;
    half: { scene: THREE.Scene; comp: THREE.Scene; target: THREE.WebGLRenderTarget; bytes: number } | null } | null = null;
  /** measuring: the half-size block drawn at full size instead (where both were made) */
  dynamicFull = false;
  /** lights drawn (updated when the pass runs, i.e. at night): those known that the view keeps */
  count = 0;
  /** the dynamic block lights the surfaces (1) or draws only the beams in the air (0: the local lights light them,
   *  src/render/lights; src/npc/headlights.ts sets it) */
  readonly surf = { value: 1 };
  /** entries of the dynamic block drawn this frame */
  dynamicCount = 0;
  /** the camera's near and far, for the dynamic block's programs (they rebuild view space from the depth) */
  private readonly nearFar = { value: new THREE.Vector2(0.1, 1000) };
  private readonly size = new THREE.Vector2(1, 1);
  private readonly clearKeep = new THREE.Color();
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
      // (not where a thing lights itself: a test only, nothing written)
      stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: SELF_LIT, stencilFuncMask: SELF_LIT, stencilWriteMask: 0,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;                            // (until there are lights: rebuild)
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
    this.version++;
  }

  /** goes up whenever the lights known change (for who keeps a choice of them: `strongest`) */
  version = 0;
  private readonly score = new Float32Array(16);

  /** The `n` (at most 16) static lights that light the point (x, y, z) most, by what each sends there (its fall-off
   *  and cone as the pass draws them, times its brightness), strongest first: each one's place and range into `P`, the
   *  way it shines and its cone's cosine into `D`, its colour into `C` (four floats a light); the rest of `P` zeroed
   *  (range 0: none). Returns how many. For a thing that lights itself (SELF_LIT). It walks every light known (the
   *  streamed authored buildings' lobbies: hundreds), so it is for when the point has moved or `version` has changed,
   *  not for every frame; nothing is allocated. */
  strongest(x: number, y: number, z: number, n: number, P: Float32Array, D: Float32Array, C: Float32Array): number {
    const s = this.score;
    n = Math.min(n, s.length);
    let k = 0;
    for (const a of this.sources.values()) {
      for (let i = 0; i < a.length; i += LIGHT_STRIDE) {
        const dx = a[i] - x, dy = a[i + 1] - y, dz = a[i + 2] - z, R = a[i + 3], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R) continue;
        const q = d2 / (R * R), w = 1 - q * q;
        let e = (w * w) / (d2 + 1) * (a[i + 8] + a[i + 9] + a[i + 10]);
        const fx = a[i + 4], fy = a[i + 5], fz = a[i + 6];
        if (fx * fx + fy * fy + fz * fz > 0) {
          const c = -(dx * fx + dy * fy + dz * fz) / (Math.sqrt(d2) || 1e-3);
          e *= Math.min(1, Math.max(0, (c - a[i + 7] + 0.15) / 0.3));
        }
        if (!(e > 0) || (k === n && e <= s[n - 1])) continue;
        // (kept in order: the few below it move down one, the weakest falls off the end)
        let j = k < n ? k : n - 1;
        for (; j > 0 && s[j - 1] < e; j--) {
          s[j] = s[j - 1];
          P.copyWithin(j * 4, j * 4 - 4, j * 4); D.copyWithin(j * 4, j * 4 - 4, j * 4); C.copyWithin(j * 4, j * 4 - 4, j * 4);
        }
        s[j] = e;
        const o = j * 4;
        P[o] = a[i]; P[o + 1] = a[i + 1]; P[o + 2] = a[i + 2]; P[o + 3] = R;
        D[o] = fx; D[o + 1] = fy; D[o + 2] = fz; D[o + 3] = a[i + 7];
        C[o] = a[i + 8]; C[o + 1] = a[i + 9]; C[o + 2] = a[i + 10]; C[o + 3] = 0;
        if (k < n) k++;
      }
    }
    P.fill(0, k * 4, n * 4);
    return k;
  }

  /**
   * The dynamic block, made once with room for `cap` entries (LAMP_STRIDE floats each), drawn at full size or (`half`)
   * at half size; returns the array to write them into, in place, every frame, then commitDynamic(n). Its programs
   * share the static lights' uniforms (depth, size), so nothing more is set a frame. Memory: cap x 64 bytes, a box of
   * 8 corners, and at half size the target (8 bytes a texel: 4.1 MB at 1920 x 1080, 7.4 MB at 2560 x 1440), registered.
   */
  reserveDynamic(cap: number, half = false): Float32Array {
    if (this.dyn) return this.dyn.buffer.array as Float32Array;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', box.getAttribute('position'));
    geometry.setIndex(box.getIndex());
    const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * LAMP_STRIDE), LAMP_STRIDE, 1);
    buffer.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aP', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute('aF', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    geometry.setAttribute('aC', new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    geometry.setAttribute('aS', new THREE.InterleavedBufferAttribute(buffer, 4, 12));
    geometry.instanceCount = 0;
    const u = this.material.uniforms;
    const uniforms = { tDepth: u.tDepth, uRes: u.uRes, uAlbedo: u.uAlbedo, uNF: this.nearFar, uSurf: this.surf };
    const additive = {
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    } as const;
    const scene = (m: THREE.Material, g: THREE.BufferGeometry = geometry): THREE.Scene => {
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      return new THREE.Scene().add(mesh);
    };
    // full size: reading its own pixel's depth, alpha left as it is in the scene buffer
    const full = scene(new THREE.ShaderMaterial({ uniforms, defines: { FULL: 1 }, vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG,
      side: THREE.BackSide, ...additive }));
    this.dyn = { geometry, buffer, cap, full, half: null };
    if (half) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      // (into the half-size target: colour added, alpha the texel's distance, which every wedge writes alike)
      const lamps = scene(new THREE.ShaderMaterial({ uniforms, vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, side: THREE.BackSide,
        ...additive, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }));
      // the composite: one triangle over the whole screen
      const tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const comp = scene(new THREE.ShaderMaterial({ uniforms: { tHalf: { value: target.texture }, tDepth: u.tDepth, uNF: this.nearFar },
        vertexShader: COMP_VERT, fragmentShader: COMP_FRAG, ...additive }), tri);
      this.dyn.half = { scene: lamps, comp, target, bytes: 0 };
      this.sizeHalf();
    }
    return buffer.array as Float32Array;
  }

  /** the half-size target follows the scene buffer's size (and its memory with it) */
  private sizeHalf(): void {
    const h = this.dyn?.half;
    if (!h) return;
    const w = Math.max(1, Math.ceil(this.size.x / 2)), ht = Math.max(1, Math.ceil(this.size.y / 2));
    if (h.target.width === w && h.target.height === ht && h.bytes) return;
    h.target.setSize(w, ht);
    memory.remove('headlights', h.bytes);
    h.bytes = w * ht * 8;
    memory.add('headlights', h.bytes);
  }

  /** the first `n` entries of the dynamic block are this frame's: drawn, and the block uploaded whole (at most cap x 64
   *  bytes: a range would cost three an object and a sort a frame for no fewer bytes worth counting) */
  commitDynamic(n: number): void {
    const d = this.dyn;
    if (!d) return;
    n = Math.min(n, d.cap);
    d.geometry.instanceCount = n;
    if (n > 0) d.buffer.needsUpdate = true;
    this.dynamicCount = n;
  }

  /** The dynamic block's programs compiled and used once now (into `target`, with an entry far below the ground that
   *  covers no pixel), so their first use, which waits on the GPU process, is not on the first night frame with a
   *  vehicle in it. */
  async warmDynamic(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null): Promise<void> {
    const d = this.dyn;
    if (!d) return;
    const a = d.buffer.array as Float32Array;
    a.fill(0, 0, LAMP_STRIDE);
    a[1] = -1e4; a[3] = 1; a[4] = 1; a[12] = 0.5; a[13] = 0.2;
    const prevTarget = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    this.commitDynamic(1);
    if (d.half) {
      renderer.setRenderTarget(d.half.target);
      await renderer.compileAsync(d.half.scene, this.viewCamera).catch(() => {});
      this.drawHalf(renderer);
    }
    renderer.setRenderTarget(target);
    await renderer.compileAsync(d.full, this.viewCamera).catch(() => {});
    if (d.half) await renderer.compileAsync(d.half.comp, this.viewCamera).catch(() => {});
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(d.full, this.viewCamera);
    if (d.half) renderer.render(d.half.comp, this.viewCamera);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(prevTarget);
    this.commitDynamic(0);
  }

  /** the dynamic block into the half-size target (then added to the scene by its composite) */
  private drawHalf(renderer: THREE.WebGLRenderer): void {
    const h = this.dyn!.half!;
    const autoClear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearKeep);
    renderer.autoClear = false;
    renderer.setRenderTarget(h.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    for (let k = 0; k < this.dynamicRepeat; k++) renderer.render(h.scene, this.viewCamera);
    renderer.setClearColor(this.clearKeep, alpha);
    renderer.autoClear = autoClear;
  }

  override setDepthTexture(t: THREE.Texture): void { this.material.uniforms.tDepth.value = t; }

  override setSize(w: number, h: number): void {
    this.material.uniforms.uRes.value.set(w, h);
    this.size.set(w, h);
    this.sizeHalf();
  }

  private rebuild(): void {
    let n = 0;
    for (const a of this.sources.values()) n += a.length / LIGHT_STRIDE;
    if (n > this.capacity) this.grow(Math.ceil(n * 1.5));
    const P = this.geometry.getAttribute('aPosR') as THREE.InstancedBufferAttribute;
    const D = this.geometry.getAttribute('aDir') as THREE.InstancedBufferAttribute;
    const C = this.geometry.getAttribute('aCol') as THREE.InstancedBufferAttribute;
    const p = P.array as Float32Array, d = D.array as Float32Array, c = C.array as Float32Array;
    this.cullVersion = viewCull.version;
    let k = 0;
    for (const a of this.sources.values()) {
      for (let i = 0; i < a.length; i += LIGHT_STRIDE) {
        // (the view's choice, Quality.viewCull: the light's volume as drawn, its range and a little more; it casts nothing)
        if (!viewCull.keeps(a[i], a[i + 1], a[i + 2], a[i + 3] * 1.08)) continue;
        const o = k * 4;
        for (let e = 0; e < 4; e++) { p[o + e] = a[i + e]; d[o + e] = a[i + 4 + e]; c[o + e] = a[i + 8 + e]; }
        k++;
      }
    }
    P.needsUpdate = D.needsUpdate = C.needsUpdate = true;
    this.geometry.instanceCount = this.count = k;
    // (no draw at all with none: the dynamic block may still have some)
    this.mesh.visible = k > 0;
    this.dirty = false;
  }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void {
    if (this.dirty || this.cullVersion !== viewCull.version) this.rebuild();
    const d = this.dyn, dyn = this.dynamicCount > 0 && d !== null;
    if (!this.count && !dyn) return;
    const u = this.material.uniforms, cam = this.viewCamera;
    // (the head lamps' half-size draw first, so the static lights and the composite then go into the scene buffer
    // back to back: no more passes over that buffer than the static lights' own)
    const half = dyn && d.half !== null && !this.dynamicFull;
    if (dyn) this.nearFar.value.set(cam.near, cam.far);
    if (half) this.drawHalf(renderer);
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uViewInv.value.copy(cam.matrixWorld);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(inputBuffer);
    if (this.count) renderer.render(this.scene, cam);
    if (half) for (let k = 0; k < this.compositeRepeat; k++) renderer.render(d.half!.comp, cam);
    else if (dyn) for (let k = 0; k < this.dynamicRepeat; k++) renderer.render(d.full, cam);
    renderer.autoClear = autoClear;
  }

  /** measuring: the dynamic block drawn this many times a frame, so a cost under the noise of a shared machine is that
   *  many times larger (the profiler divides the difference) */
  dynamicRepeat = 1;
  /** measuring: the composite drawn this many times a frame (its additions repeated too: the picture is not the point) */
  compositeRepeat = 1;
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
