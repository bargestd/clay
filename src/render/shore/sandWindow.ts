// The sand's window (Quality.shoreSand; docs/research/sea-shore/03-interaction.md 4.2, 4.3): squares of sand round the camera,
// a texel half a centimetre (round the feet) to a few, into which feet, hooves, paws and tyres are pressed (Kobina, 22 Dec 2026: "walking in it
// does nothing"). The ground's shader (sandGlsl.ts SAND_WIN) marches the eye's line down into them as it does into the
// scans, so a print has walls, a rim, its own shade.
//
// Each square is a layer of one half-float texture: how deep it is pressed (m), how high it is thrown up (m), how freshly
// turned it is, and WHEN it was last wetted (s), so sand dries with no pass over it. A square wraps round: moving on, it
// clears the strip it comes onto, asks the shore's worker for the prints that lie there (wasm/accra-shore prints.rs), and
// presses them in again. Prints wear away by themselves: every half second an eighth of each square is scaled down a little.
//
// Where the sea runs up, the wash is drawn in (washRibbon.ts): it wipes what is pressed in, wets the sand and leaves its foam, kept as
// turned sand under nought.
//
// How deep a print goes is the sand's to say where it lies: the patch there and its own "how deep a foot sinks", or the
// beach's kind by how far from the water, read in the stamp's vertex shader from what the ground itself reads.
//
// Cost: nothing at all with no sand near or nothing pressed in it (one compare a frame; the ground keeps its plain
// program). A print: a quad a square. The wearing: an eighth of each square twice a second.
//
// (TypeScript: GPU calls and the hand-over from the worker; the prints are Rust's.)
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { onSheets, printsIn, printsKeep, sheetBack, type PrintSheet } from '../../shore/client';
import { PRINT_LIFE, PRINT_PICS, printsKept, shapeTable, type PrintShapeRec } from '../../shore/prints';
import { SAND_KIND_MOST } from '../../shore/settings';
import { SAND_MAP_GLSL, sandU, winU } from './sandGlsl';
import { SEA, WashRibbon } from './washRibbon';

const N = 1024, BLOCKS = 8, INST = 12, CAP = 2048;
/** the time a texel no water has touched carries */
const DRY = -1e4, EPOCH = 512;
/** how long the wash's wetting shows (s): e^-5 of it */
const WET_FOR = 450;
/** the squares' sides (m) by how many there are */
const SIDES = [[], [15.36], [7.68, 30.72], [5.12, 15.36, 51.2], [4.096, 10.24, 25.6, 81.92]];

const HEAD = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp sampler2DArray;
  uniform usampler2D uCls;
  ${SAND_MAP_GLSL}`;
/** the print laid in the square: four copies of its quad, for the seams it may lie over */
const STAMP_VS = (coast: string) => /* glsl */ `
  ${HEAD}
  ${coast}
  in vec3 aC;
  in vec4 iA; in vec4 iB; in vec4 iC;
  uniform vec4 uAt;       // the prints' origin from the square's corner (m, x and z), 1 / its side, where the corner lies in it (x)
  uniform float uAtZ;
  uniform vec2 uAbs;      // the prints' origin in the world (x, z)
  uniform float uSoft[${SAND_KIND_MOST}];
  uniform float uWet, uSwP;      // (how wet the rain has it; how far up the waves have planed it)
  out vec2 vIn; out vec2 vUv; out vec3 vW; flat out vec4 vK; flat out vec3 vSz; flat out vec2 vPic;      // (the picture, how dry the sand is)
  void main() {
    // (256: a track's laid by hand, which lasts)
    float code = floor(iB.z), left = fract(iB.z) / 0.99, laid = step(255.5, code); code -= 256.0 * laid;
    float tyre = step(127.5, code), mir = step(63.5, code - 128.0 * tyre), s = sin(iA.z), c = cos(iA.z);
    vPic.x = code - 128.0 * tyre - 64.0 * mir;
    vUv = vec2(0.5 - 0.5 * aC.x * (1.0 - 2.0 * mir), mix(iC.x, iC.y, 0.5 + 0.5 * aC.y));
    // how soft the sand is there (cm a person's weight goes in): the beach's own by how near the water, or the patch's
    vec2 w = uAbs + iA.xy, g = coastAtlas(vec2(w.x - uCoastR.x, uCoastR.y + w.y) * uCoastR.z);
    float dw = g.x < 0.0 ? 100.0 : textureLod(uCoast, g / vec2(textureSize(uCoast, 0)), 0.0).x;
    float damp = (1.0 - smoothstep(3.0, 18.0, dw)) * (1.0 - smoothstep(0.9, 1.9, iC.w)), wash = (1.0 - smoothstep(1.5, 7.0, dw)) * (1.0 - smoothstep(0.55, 1.1, iC.w));
    // (and by how far the waves come: at high water that is under the tables)
    if (uSwP > -50.0) {
      float low = 1.0 - smoothstep(uSwP * 0.06 + 0.4, uSwP * 0.06 + 1.0, iC.w);
      damp = max(damp, low * (1.0 - smoothstep(uSwP - 2.0, uSwP + 6.0, dw))); wash = max(wash, low * (1.0 - smoothstep(uSwP - 9.0, uSwP - 3.0, dw)));
    }
    float soft = mix(mix(uSoft[0], uSoft[4], damp), uSoft[5], wash), wet = max(max(damp, wash), uWet);
    if (sandAt(w)) {
      int sl = sandTop();
      if (sl > 0) {
        ivec2 t = ivec2(uSmOT) + ivec2(0, sl);
        uvec2 a = texelFetch(uCls, t, 0).rg, b = texelFetch(uCls, t + ivec2(3, 0), 0).rg;
        float own = b.x > 200u ? uSoft[int(a.x)] * mix(1.0, 0.65, max(damp, wash)) : float(b.x) * 0.06;
        soft = mix(soft, own, float(a.y) / 200.0);
        // (a patch whose prints last as long as it says)
        if (b.y <= 200u && laid < 0.5) left = pow(left, ${PRINT_LIFE.toFixed(1)} / max(float(b.y) * 36.0, 2.0));
        uint d = texelFetch(uCls, t + ivec2(1, 0), 0).r;
        if (d <= 200u) wet = max(uWet, mix(wet, float(d) / 200.0, float(a.y) / 200.0));
      }
    }
    vPic.y = 1.0 - smoothstep(0.1, 0.6, wet);
    // (a foot in dry sand leaves a print a fifth bigger than itself: the walls have run in from round it)
    vec2 at = iA.xy + (vec2(s, c) * (aC.y * iB.x) + vec2(-c, s) * (aC.x * iB.y)) * (tyre > 0.5 ? 1.0 : 1.0 + 0.2 * vPic.y);
    vIn = (at + uAt.xy) * uAt.z;
    vW = vec3(mod(uAbs, 256.0) + at, (aC.y + 1.0) * iB.x); vSz = vec3(iB.x, iB.y, tyre);
    vK = vec4(min(soft * 0.01 * iA.w * mix(1.0, 0.65, uWet), 0.09), iC.z, iB.w, left);
    vec2 t = vec2(uAt.w, uAtZ) + vIn - vec2(mod(aC.z, 2.0), floor(aC.z * 0.5));
    gl_Position = vec4(t * 2.0 - 1.0, 0.0, 1.0);
  }`;
const STAMP_FS = /* glsl */ `
  ${HEAD}
  uniform sampler2DArray uPics;
  in vec2 vIn; in vec2 vUv; in vec3 vW; flat in vec4 vK; flat in vec3 vSz; flat in vec2 vPic;
  out vec4 o;
  float hsh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float nse(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + 1.0), f.x), f.y); }
  void main() {
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0) discard;
    // (dry sand holds no edge: its walls run in and the print is a soft bowl; damp sand keeps every ridge of the tread)
    // (and no edge is as clean as the sole's: it crumbles by a few millimetres, dry sand by a centimetre, by a noise
    // fixed to the ground, so a rut's stretches run on)
    float n1 = nse(vW.xy * 31.0) - 0.5, n2 = nse(vW.xy * 31.0 + 71.7) - 0.5, n3 = nse(vW.xy * 83.0);
    vec2 cr = vec2(n1, n2) * mix(0.004, 0.012, vPic.y) * min(min(vSz.x, vSz.y) * 9.0, 1.0);
    vec2 uv = vUv + vec2(cr.x / (2.0 * vSz.y), vSz.z > 0.5 ? 0.0 : cr.y / (2.0 * vSz.x));
    // (the walls run in by a coarser picture, but never one so small that it is its square: where the window's own texels are
    // coarse they blur it enough; and nothing of it reaches the square's edge)
    vec2 dx = dFdx(vUv) * vec2(64.0, 128.0), dy = dFdy(vUv) * vec2(64.0, 128.0);
    float l0 = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0);
    vec2 t = textureLod(uPics, vec3(uv, vPic.x), min(l0 + vPic.y * 3.0 * (1.0 - smoothstep(2.0, 3.4, l0)), 4.2)).rg;
    vec2 in2 = smoothstep(vec2(0.0), vec2(0.1, 0.07), 0.5 - abs(vUv - 0.5));
    t *= in2.x * (vSz.z > 0.5 ? 1.0 : in2.y);
    t.g *= mix(1.0, 0.35 + 1.3 * n3, 0.75) * (1.0 + 1.2 * n1);
    // the sole pressed down until its lowest point is as deep as the sand lets it: what is higher on it goes in less
    float in_ = smoothstep(0.02, mix(0.14, 0.95, vPic.y), t.r), pit = vK.y > 0.0 ? in_ * max(vK.x - (1.0 - t.r) * vK.y, 0.0) : t.r * vK.x;
    // (what is thrown up stands no higher than sand can: 14 mm, dry sand 20)
    float most = mix(0.014, 0.02, vPic.y), rim = most * (1.0 - exp(-t.g * vK.z * vK.x * (1.0 + 1.6 * vPic.y) / most)), 
      // (it takes the place of what lay there wherever it is more than a trace: laid half over itself, stretch after stretch and
      // the hind wheels on the fore ones' track, its walls went deeper at every lap and its edge was scalloped)
      a = max(smoothstep(0.02, 0.3, in_), smoothstep(0.02, 0.3, t.g));
    if (a < 0.004) discard;
    // (a stretch of tyre comes in over the end of the last: prints.rs RUN_IN)
    float on = vSz.z > 0.5 ? smoothstep(0.0, 0.1, vW.z) : 1.0;
    if (vSz.z > 0.5 && vW.z < 0.125) a = 1.0;
    o = vec4(vec2(pit, rim) * vK.w, max(in_ * 0.5, t.g * 0.9) * vK.w, a) * on;
  }`;
/** a drop's dark spot: the sand there as wet as if the wash had left it a quarter of a minute ago */
const SPOT_VS = /* glsl */ `
  precision highp float;
  in vec3 aC; in vec4 iA;      // its place (x, z), how wide it is (m), when it fell
  uniform vec4 uAt; uniform float uAtZ;
  out vec2 vIn; out vec2 vC; flat out float vT;
  void main() {
    vC = aC.xy; vT = iA.w;
    vIn = (iA.xy + aC.xy * iA.z * 1.3 + uAt.xy) * uAt.z;
    gl_Position = vec4((vec2(uAt.w, uAtZ) + vIn - vec2(mod(aC.z, 2.0), floor(aC.z * 0.5))) * 2.0 - 1.0, 0.0, 1.0);
  }`;
const SPOT_FS = /* glsl */ `
  precision highp float;
  in vec2 vIn; in vec2 vC; flat in float vT;
  out vec4 o;
  void main() {
    float a = atan(vC.y, vC.x), r = length(vC) * 1.3;
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0 || r > 0.92 + 0.08 * sin(a * 3.0 + vT * 17.0)) discard;
    o = vec4(0.0, 0.0, 0.0, vT - 16.0 - 34.0 * r * r * r * r);
  }`;
const FULL_VS = /* glsl */ `
  precision highp float;
  in vec3 position;
  out vec2 vT;
  void main() { vT = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** the wearing down: what is left of each after the time since that slice's last turn */
const WEAR_FS = /* glsl */ `
  ${HEAD}
  uniform vec4 uWin;      // the square's corner (world x, z), its side, how long since (s)
  uniform vec2 uAt;       // where the corner lies in it
  uniform float uLife;
  in vec2 vT;
  out vec4 o;
  void main() {
    float life = uLife;
    vec2 w = uWin.xy + fract(vT - uAt) * uWin.z;
    if (sandAt(w)) {
      int sl = sandTop();
      if (sl > 0) { uint b = texelFetch(uCls, ivec2(uSmOT) + ivec2(3, sl), 0).g; if (b <= 200u) life = max(float(b) * 36.0, 2.0); }
    }
    // (the rims go sooner than the pits: the wind takes what stands up)
    o = vec4(exp(-2.5 * uWin.w / life), exp(-3.3 * uWin.w / life), exp(-uWin.w / 60.0), 1.0);
  }`;
const PLAIN_FS = /* glsl */ `
  precision highp float;
  uniform vec4 uV;
  out vec4 o;
  void main() { o = uV; }`;

/** the pictures (tools/shore/printbake.py): the texture, and each one's square over its mark's length, along and across */
export async function printPics(url: string): Promise<{ tex: THREE.DataArrayTexture; squares: Float32Array }> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = await r.arrayBuffer(), { n, w, h } = PRINT_PICS, tex = new THREE.DataArrayTexture(new Uint8Array(b, n * 8, n * w * h * 2), w, h, n);
  tex.format = THREE.RGFormat; tex.type = THREE.UnsignedByteType; tex.internalFormat = 'RG8';
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  memory.add('shore', Math.round((n * w * h * 2 * 4) / 3));
  return { tex, squares: new Float32Array(b.slice(0, n * 8)) };
}

interface Layer { side: number; x: number; z: number; gen: number; still: boolean }

export class SandWindow {
  readonly target: THREE.WebGLArrayRenderTarget;
  private readonly layers: Layer[];
  private readonly buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * INST), INST);
  private readonly stamp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly wear: THREE.RawShaderMaterial;
  private readonly spot: THREE.RawShaderMaterial;
  private readonly spots: { a: Float32Array; ox: number; oz: number }[] = [];
  private readonly plain: THREE.RawShaderMaterial;
  private readonly full: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly queue: PrintSheet[] = [];
  private readonly clear = new THREE.Color();
  private epoch = performance.now() / 1000;
  /** until when anything pressed in may still show (s): the prints made in play, and all of it while a track lies in a square */
  private live = 0;
  private get until(): number { return this.layers.some((l) => l.still) ? Infinity : this.live; }
  private asking = 0;
  private fresh = 0;
  private turn = 0;
  private turned = 0;
  private readonly last: Float64Array;
  private near = false;
  /** prints drawn so far, for the playground and the checks */
  drawn = 0;
  /** where the squares lie, for the ground (terrain.ts setSandWindow): told when it moves, or null with nothing to show */
  onBox: ((box: readonly [number, number, number, number] | null) => void) | null = null;
  private box: [number, number, number, number] | null = null;
  private ribbon: WashRibbon | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, ground: Record<string, { value: unknown }>, coast: string, pics: { tex: THREE.DataArrayTexture; squares: Float32Array },
    count: number, told: number, shapes: readonly PrintShapeRec[], soft: Float32Array, wet: { value: number }, private readonly foam: THREE.Texture | null) {
    const sides = SIDES[Math.max(1, Math.min(4, Math.round(count)))];
    this.layers = sides.map((side) => ({ side, x: NaN, z: NaN, gen: 0, still: false }));
    this.last = new Float64Array(BLOCKS);
    this.target = new THREE.WebGLArrayRenderTarget(N, N, sides.length, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
    this.target.scissorTest = true;
    memory.add('shore', N * N * 8 * sides.length);
    const map = { uCls: ground.uCls, uSmOn: sandU.uSmOn, uSmN: sandU.uSmN, uSmA: sandU.uSmA, uSmB: sandU.uSmB, uSmC: sandU.uSmC, uSmOA: sandU.uSmOA, uSmOB: sandU.uSmOB, uSmOC: sandU.uSmOC, uSmOT: sandU.uSmOT };
    const raw = (o: THREE.ShaderMaterialParameters) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, side: THREE.DoubleSide, forceSinglePass: true, ...o });
    const g = new THREE.InstancedBufferGeometry(), c: number[] = [], ix: number[] = [];
    for (let k = 0; k < 4; k++) { ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.push(x, y, k); }
    g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    g.instanceCount = 0;
    // (new sand over old inside the print, the time of wetting left as it is)
    this.stamp = new THREE.Mesh(g, raw({ vertexShader: STAMP_VS(coast), fragmentShader: STAMP_FS, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...map, uSwP: winU.uSwP, uCoast: ground.uCoast, uCoastR: ground.uCoastR, uCoastB: ground.uCoastB, uCoastBand: ground.uCoastBand, uCoastW: ground.uCoastW, uPics: { value: pics.tex }, uSoft: { value: soft }, uWet: wet,
        uAt: { value: new THREE.Vector4() }, uAtZ: { value: 0 }, uAbs: { value: new THREE.Vector2() } } }));
    this.wear = raw({ vertexShader: FULL_VS, fragmentShader: WEAR_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...map, uWin: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector2() }, uLife: { value: PRINT_LIFE } } });
    this.spot = raw({ vertexShader: SPOT_VS, fragmentShader: SPOT_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uAt: this.stamp.material.uniforms.uAt, uAtZ: this.stamp.material.uniforms.uAtZ } });
    this.plain = raw({ vertexShader: FULL_VS, fragmentShader: PLAIN_FS, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uV: { value: new THREE.Vector4() } } });
    const fg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.full = new THREE.Mesh(fg, this.plain);
    for (const m of [this.stamp, this.full]) m.frustumCulled = false;
    winU.uSwT.value = this.target.texture;
    onSheets((s) => { if (this.queue.length < 64) this.queue.push(s); else sheetBack(s.data); });
    printsKeep(printsKept(told), PRINT_LIFE, pics.squares, shapeTable(shapes));
    // (each program's first use here, not with the first step on the beach)
    this.within((r) => {
      this.target.scissor.set(0, 0, 1, 1);
      r.setRenderTarget(this.target, 0);
      this.stamp.geometry.instanceCount = 1; r.render(this.stamp, this.cam);
      const own = this.stamp.material; this.stamp.material = this.spot; r.render(this.stamp, this.cam); this.stamp.material = own; this.stamp.geometry.instanceCount = 0;
      for (const m of [this.wear, this.plain]) { this.full.material = m; r.render(this.full, this.cam); }
    });
  }

  /** the shapes, or a setting of one, changed */
  setShapes(told: number, squares: Float32Array, shapes: readonly PrintShapeRec[]): void { printsKeep(printsKept(told), PRINT_LIFE, squares, shapeTable(shapes)); }

  /** a frame: `camera` in three's world, `origin` what the ground's own places are about, `sand` whether any is near, `sea`
   *  the sea block (docs/research/sea-shore/CONTRACT.md) where a sea runs */
  update(camera: THREE.Vector3, origin: THREE.Vector3, sand: boolean, sea: Float32Array | null = null): void {
    const now = performance.now() / 1000;
    if (!sand && !this.near) { if (this.queue.length) this.drop(); return; }
    if (sand !== this.near) {
      this.near = sand;
      if (!sand) { for (const l of this.layers) { l.x = NaN; l.gen++; l.still = false; } this.live = 0; this.drop(); this.show(false); return; }
    }
    let work = this.queue.length > 0 || this.spots.length > 0 || (now < this.until && now - this.turned > 0.5) || now - this.epoch > EPOCH;
    for (const l of this.layers) { const b = l.side / BLOCKS; if (Math.round(camera.x / b) - BLOCKS / 2 !== l.x || Math.round(camera.z / b) - BLOCKS / 2 !== l.z) { work = true; break; } }
    const wash = !!sea && !!this.foam && sea[SEA.version] >= 1 && (this.ribbon ??= new WashRibbon(sea[SEA.columns], sea[SEA.nodes], this.foam)).due(sea, camera.x, camera.z, this.layers[this.layers.length - 1].side / 2);
    // (how far the waves come, for the whole beach in view: near the water or not, and left as it was when no sand is near)
    if (this.ribbon) { winU.uSwH.value.copy(this.ribbon.came); winU.uSwV.value.copy(this.ribbon.wet); }
    winU.uSwC.value.z = sea && this.ribbon ? this.ribbon.high : -100; winU.uSwC.value.w = sea && this.ribbon ? this.ribbon.tip : -100;
    winU.uSwP.value = sea && this.ribbon ? this.ribbon.planed : -100;
    if (wash) { work = true; this.live = Math.max(this.live, now + WET_FOR); }
    else if (!sea || (this.ribbon && this.ribbon.far)) this.bare = true;
    if (work) this.within((r) => {
      if (now - this.epoch > EPOCH) this.rebase(r);
      if (wash) this.ribbon!.take(sea!);
      // (the widest first: a finer square takes from it what the wash left on the ground it comes onto)
      for (let k = this.layers.length - 1; k >= 0; k--) this.move(r, this.layers[k], k, camera, now);
      for (const s of this.queue) this.press(r, s, now);
      this.queue.length = 0;
      for (const d of this.spots) this.drip(r, d.a, d.ox, d.oz);
      this.spots.length = 0;
      if (wash) {
        for (let k = 0; k < this.layers.length; k++) {
          this.into(r, k, 0, 0, N, N);
          this.wetted(r, this.layers[k], this.bare ? 2 : 0, now);
        }
        this.bare = false;
      }
      if (now < this.until && now - this.turned > 0.5) this.wearOne(r, now);
    });
    // (a track does not wear: a square of it asked again every few seconds, before what the wearing took of it shows)
    if (now < this.until && now - this.fresh > 5 && this.layers.some((l) => l.still)) { this.fresh = now; const k = this.asking++ % this.layers.length; if (this.layers[k].still) this.again(this.layers[k], k); }
    this.show(now < this.until);
    if (now >= this.until) return;
    this.layers.forEach((l, k) => {
      const a = winU.uSwA.value[k], fx = origin.x / l.side, fz = origin.z / l.side;
      a.set(fx - Math.floor(fx), fz - Math.floor(fz), 1 / l.side, l.side * (0.5 - 0.5 / BLOCKS) - 0.35);
    });
    winU.uSwC.value.x = now - this.epoch;
  }

  /** every print gone (the worker forgets its own: client.ts printsForget) */
  wipe(): void { for (const l of this.layers) { l.x = NaN; l.gen++; l.still = false; } this.drop(); this.live = 0; }
  /** every square asked for again as the worker has it now, each drawn anew when it comes (a track or a shape changed) */
  refresh(): void { this.layers.forEach((l, k) => { if (l.x === l.x) this.again(l, k); }); }
  private again(l: Layer, k: number): void {
    const b = l.side / BLOCKS, strips = [0, 0, l.side, l.side];
    l.gen++;
    printsIn(k, l.gen, l.x * b, l.z * b, new Float32Array(strips));
    (this.asked[k] ??= []).push({ gen: l.gen, ox: l.x * b, oz: l.z * b, strips, anew: true });
  }

  private show(on: boolean): void {
    winU.uSwC.value.y = on ? 1 : 0;
    const l = this.layers[this.layers.length - 1], b = l.side / BLOCKS;
    const box: [number, number, number, number] | null = on ? [l.x * b, -(l.z * b + l.side), l.x * b + l.side, -l.z * b] : null;
    if (!box === !this.box && (!box || box.every((v, i) => v === this.box![i]))) return;
    this.box = box;
    this.onBox?.(box);
  }
  private drop(): void { for (const s of this.queue) sheetBack(s.data); this.queue.length = 0; }

  /** drawing into the squares, the renderer left as it was found */
  private within(f: (r: THREE.WebGLRenderer) => void): void {
    const r = this.renderer, target = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate;
    r.getClearColor(this.clear);
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, DRY);
    f(r);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }
  private into(r: THREE.WebGLRenderer, k: number, x: number, y: number, w: number, h: number): void { this.target.scissor.set(x, y, w, h); r.setRenderTarget(this.target, k); }

  /** the square moved on in steps of an eighth: the strips it comes onto cleared, and their prints asked for */
  private move(r: THREE.WebGLRenderer, l: Layer, k: number, c: THREE.Vector3, now: number): void {
    const b = l.side / BLOCKS, x = Math.round(c.x / b) - BLOCKS / 2, z = Math.round(c.z / b) - BLOCKS / 2, T = N / BLOCKS;
    if (x === l.x && z === l.z) return;
    const strips: number[] = [], dx = x - l.x, dz = z - l.z, ox = x * b, oz = z * b, wrap = (i: number) => ((i % BLOCKS) + BLOCKS) % BLOCKS;
    if (!(Math.abs(dx) < BLOCKS && Math.abs(dz) < BLOCKS)) {
      this.into(r, k, 0, 0, N, N); r.clear(true, false, false);
      strips.push(0, 0, l.side, l.side);
    } else {
      for (let i = 0; i < Math.abs(dx); i++) {
        const col = dx > 0 ? x + BLOCKS - 1 - i : x + i;
        this.into(r, k, wrap(col) * T, 0, T, N); r.clear(true, false, false);
        strips.push((col - x) * b, 0, (col - x + 1) * b, l.side);
      }
      for (let i = 0; i < Math.abs(dz); i++) {
        const row = dz > 0 ? z + BLOCKS - 1 - i : z + i;
        this.into(r, k, 0, wrap(row) * T, N, T); r.clear(true, false, false);
        strips.push(0, (row - z) * b, l.side, (row - z + 1) * b);
      }
    }
    l.x = x; l.z = z; l.gen++;
    if (this.ribbon && !this.bare) {
      if (k + 1 < this.layers.length) this.handDown(r, l, k, strips);
      else for (let q = 0; q < strips.length; q += 4) {
        // (nothing knows what lies there: wet as far as the water lately reached. Only there: laid over the rest too, the
        // widest square was wetter than the finer ones in it, and they ended in a line)
        const wide = strips[q + 2] - strips[q] > b * 1.5, tall = strips[q + 3] - strips[q + 1] > b * 1.5;
        this.into(r, k, wide ? 0 : wrap(x + Math.round(strips[q] / b)) * T, tall ? 0 : wrap(z + Math.round(strips[q + 1] / b)) * T, wide ? N : T, tall ? N : T);
        this.wetted(r, l, 1, now);
      }
    }
    printsIn(k, l.gen, ox, oz, new Float32Array(strips));
    (this.asked[k] ??= []).push({ gen: l.gen, ox, oz, strips });
  }
  /** no square knows yet what the wash has wetted (none has been in reach): all of them guess at once, alike */
  private bare = true;
  /** the wash into the square bound now: as it runs (0), a guess at what it lately wetted (1), or both */
  private wetted(r: THREE.WebGLRenderer, l: Layer, how: number, now: number): void {
    const b = l.side / BLOCKS, fx = l.x / BLOCKS - Math.floor(l.x / BLOCKS), fz = l.z / BLOCKS - Math.floor(l.z / BLOCKS);
    if (how) this.ribbon!.draw(r, l.x * b, l.z * b, l.side, fx, fz, true, now - this.epoch);
    if (how !== 1) this.ribbon!.draw(r, l.x * b, l.z * b, l.side, fx, fz, false, now - this.epoch);
  }
  /** what the wash left (its time and its foam) on ground a square comes onto, from the next wider one: else the foam went
   *  out in a line as one walked up to it. Copied by the GPU, an eighth by an eighth, and only where the sea runs */
  private handDown(r: THREE.WebGLRenderer, l: Layer, k: number, strips: readonly number[]): void {
    const gl = r.getContext() as WebGL2RenderingContext, tex = (r.properties.get(this.target.texture) as { __webglTexture?: WebGLTexture }).__webglTexture, w = this.layers[k + 1];
    if (!tex) return;
    const b = l.side / BLOCKS, T = N / BLOCKS, src = (b * N) / w.side, p = this.parts;
    // (where an eighth lies in the wider one, from, to and into where in the eighth: in two when it goes over the edge the
    // texture wraps at)
    const lies = (v: number, o: number) => {
      const q = v / w.side, f = (q - Math.floor(q)) * N, e = f + src, c = e > N ? Math.round((T * (N - f)) / src) : T;
      p[o] = Math.round(f); p[o + 1] = Math.min(N, Math.round(e)); p[o + 2] = 0; p[o + 3] = c;
      p[o + 4] = 0; p[o + 5] = Math.max(0, Math.round(e) - N); p[o + 6] = c; p[o + 7] = T;
    };
    this.into(r, k, 0, 0, N, N);
    this.reader ??= gl.createFramebuffer();
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, this.reader);
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k + 1);
    for (let q = 0; q < strips.length; q += 4) for (let i = Math.round(strips[q] / b); i < Math.round(strips[q + 2] / b); i++) for (let j = Math.round(strips[q + 1] / b); j < Math.round(strips[q + 3] / b); j++) {
      const wrap = (v: number) => (((v % BLOCKS) + BLOCKS) % BLOCKS) * T, dx = wrap(l.x + i), dy = wrap(l.z + j);
      lies((l.x + i) * b, 0); lies((l.z + j) * b, 8);
      for (let u = 0; u < 8; u += 4) for (let v = 8; v < 16; v += 4) if (p[u + 1] > p[u] && p[u + 3] > p[u + 2] && p[v + 1] > p[v] && p[v + 3] > p[v + 2])
        gl.blitFramebuffer(p[u], p[v], p[u + 1], p[v + 1], dx + p[u + 2], dy + p[v + 2], dx + p[u + 3], dy + p[v + 3], gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    // (the prints come from the worker, sharp)
    for (let q = 0; q < strips.length; q += 4) {
      const x = ((l.x + Math.round(strips[q] / b)) % BLOCKS + BLOCKS) % BLOCKS, z = ((l.z + Math.round(strips[q + 1] / b)) % BLOCKS + BLOCKS) % BLOCKS, wide = strips[q + 2] - strips[q] > b * 1.5, tall = strips[q + 3] - strips[q + 1] > b * 1.5;
      this.unpress(r, k, wide ? 0 : x * T, tall ? 0 : z * T, wide ? N : T, tall ? N : T);
    }
  }
  private reader: WebGLFramebuffer | null = null;
  private readonly parts = new Int32Array(16);
  /** what is pressed in there taken out, the times of wetting left, and the foam: it is under nought */
  private unpress(r: THREE.WebGLRenderer, k: number, x: number, y: number, w: number, h: number): void {
    const m = this.plain;
    this.full.material = m; (m.uniforms.uV.value as THREE.Vector4).set(0, 0, 0, 0);
    m.blendEquation = THREE.MinEquation; m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    this.into(r, k, x, y, w, h); r.render(this.full, this.cam);
    m.blendEquation = THREE.AddEquation; m.blendEquationAlpha = null; m.blendSrcAlpha = null; m.blendDstAlpha = null;
  }
  /** what each square has asked for and not had yet */
  private readonly asked: { gen: number; ox: number; oz: number; strips: number[]; anew?: boolean }[][] = [];

  /** a sheet of prints pressed in: new ones into every square, asked-for ones into their strips alone */
  private press(r: THREE.WebGLRenderer, s: PrintSheet, now: number): void {
    const from = s.layer < 0 ? null : this.asked[s.layer]?.find((a) => a.gen === s.gen), src = new Float32Array(s.data, 0, s.n * INST);
    if (s.layer >= 0) this.asked[s.layer] = (this.asked[s.layer] ?? []).filter((a) => a.gen > s.gen);
    if (from) {
      const l = this.layers[s.layer];
      // (moved on since it was asked: again, where it is now; unless it has been asked again already, or two of them would
      // put each other off for ever)
      if (from.anew && l.gen !== from.gen) { sheetBack(s.data); if (l.x === l.x && !this.asked[s.layer].some((a) => a.anew)) this.again(l, s.layer); return; }
      if (from.anew) {
        this.unpress(r, s.layer, 0, 0, N, N);
        l.still = false;
      }
      if (s.still) l.still = true;
    }
    if (s.n && (s.layer < 0 || from)) {
      if (s.n > s.still) this.live = Math.max(this.live, now + PRINT_LIFE * 1.2);
      for (let at = 0; at < s.n; at += CAP) {
        const n = Math.min(CAP, s.n - at);
        (this.buf.array as Float32Array).set(src.subarray(at * INST, (at + n) * INST));
        this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * INST); this.buf.needsUpdate = true;
        this.stamp.geometry.instanceCount = n;
        this.layers.forEach((l, k) => {
          if (l.x !== l.x || (s.layer >= 0 && s.layer !== k)) return;
          this.place(l, s.ox, s.oz);
          (this.stamp.material.uniforms.uAbs.value as THREE.Vector2).set(s.ox, s.oz);
          if (!from) { this.into(r, k, 0, 0, N, N); r.render(this.stamp, this.cam); return; }
          // (into the strips alone, wherever they lie now: what was pressed in since over the rest stays on top)
          const T = N / l.side;
          for (let q = 0; q < from.strips.length; q += 4) {
            const x0 = from.ox + from.strips[q], z0 = from.oz + from.strips[q + 1], w = Math.round((from.strips[q + 2] - from.strips[q]) * T), h = Math.round((from.strips[q + 3] - from.strips[q + 1]) * T);
            // (a strip is as long as the square, which starts anywhere in the texture: that way it is all of it)
            const m = (v: number, len: number) => (len >= N ? 0 : ((Math.round(v * T) % N) + N) % N);
            this.into(r, k, m(x0, w), m(z0, h), w, h);
            r.render(this.stamp, this.cam);
          }
        });
        this.drawn += n;
      }
      this.stamp.geometry.instanceCount = 0;
    }
    sheetBack(s.data);
  }

  /** the dark spots drops leave (wasm/accra-shore splash.rs: x, z, how wide, when; INST floats each), about (ox, oz) */
  spotted(a: Float32Array, ox: number, oz: number): void {
    if (!this.near || this.spots.length > 15) return;
    this.spots.push({ a, ox, oz });
    this.live = Math.max(this.live, performance.now() / 1000 + WET_FOR);
  }
  private drip(r: THREE.WebGLRenderer, a: Float32Array, ox: number, oz: number): void {
    const n = Math.min(CAP, a.length / INST), b = this.buf.array as Float32Array, own = this.stamp.material;
    for (let k = 0; k < n; k++) { b.set(a.subarray(k * INST, k * INST + 4), k * INST); b[k * INST + 3] -= this.epoch; }
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * INST); this.buf.needsUpdate = true;
    this.stamp.geometry.instanceCount = n;
    this.stamp.material = this.spot;
    this.layers.forEach((l, k) => { if (l.x === l.x) { this.place(l, ox, oz); this.into(r, k, 0, 0, N, N); r.render(this.stamp, this.cam); } });
    this.stamp.material = own;
    this.stamp.geometry.instanceCount = 0;
  }
  private place(l: Layer, ox: number, oz: number): void {
    const b = l.side / BLOCKS, u = this.stamp.material.uniforms, frac = (v: number) => v / BLOCKS - Math.floor(v / BLOCKS);
    (u.uAt.value as THREE.Vector4).set(ox - l.x * b, oz - l.z * b, 1 / l.side, frac(l.x));
    u.uAtZ.value = frac(l.z);
  }

  private wearOne(r: THREE.WebGLRenderer, now: number): void {
    const s = this.turn++ % BLOCKS, since = Math.min(now - (this.last[s] || now - 0.5), 30), T = N / BLOCKS, u = this.wear.uniforms;
    this.turned = now;
    this.last[s] = now;
    this.full.material = this.wear;
    this.layers.forEach((l, k) => {
      if (l.x !== l.x) return;
      const b = l.side / BLOCKS, frac = (v: number) => v / BLOCKS - Math.floor(v / BLOCKS);
      (u.uWin.value as THREE.Vector4).set(l.x * b, l.z * b, l.side, since);
      (u.uAt.value as THREE.Vector2).set(frac(l.x), frac(l.z));
      this.into(r, k, s * T, 0, T, N);
      r.render(this.full, this.cam);
    });
  }

  /** the times of wetting told from a later beginning, before they grow too big for half floats; never further back than DRY */
  private rebase(r: THREE.WebGLRenderer): void {
    const m = this.plain, v = m.uniforms.uV.value as THREE.Vector4;
    this.epoch += EPOCH;
    this.full.material = m;
    for (let k = 0; k < this.layers.length; k++) {
      this.into(r, k, 0, 0, N, N);
      m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
      v.set(0, 0, 0, -EPOCH); r.render(this.full, this.cam);
      m.blendEquationAlpha = THREE.MaxEquation;
      v.set(0, 0, 0, DRY); r.render(this.full, this.cam);
    }
    m.blendEquationAlpha = THREE.AddEquation;
  }
}
