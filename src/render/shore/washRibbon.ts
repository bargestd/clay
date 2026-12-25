// The wash drawn into the sand's window (Quality.shoreSand; docs/research/sea-shore/03-interaction.md 4.3): a ribbon along the shore from
// the shallows to the wash's edge as it is now, by the sea block (docs/research/sea-shore/CONTRACT.md), so the sand is wiped
// and wetted exactly where the sea is drawn. Where water runs, prints and rims wear down by its speed, and the time of
// wetting is now; as the edge falls back it leaves its foam lying, the photograph of foam the sea itself wears, strongest
// along the line where it turned (Kobina's sea report: the foam left on the sand is the shore's to draw).
//
// The block goes to the GPU as it lies (its columns one texture, its nodes another): nothing is worked out here.
// Cost: thirty times a second at most, only with the wash in reach of a square: two draws of 2,560 triangles a square, and
// 87 kB sent. With no wash near, or no sea: nothing.
// (TypeScript: GPU calls alone.)
import * as THREE from 'three';
import { built, loadShore, memoryOf, shoreLoaded } from '../../shore/kernel';
import { REACH } from '../../gen/terrainMaps';
import { memory } from '../../stream/memory';
import { winU } from './sandGlsl';

/** the block's header (wasm/accra-sea/src/read.rs) */
export const SEA = { version: 0, time: 1, columns: 2, stride: 3, nodes: 4, atColumns: 5, atNodes: 6, tide: 7, runUp: 8 } as const;
/** how far past the wash's edge the sand drinks (m) */
const SOAK = 1.15;
const ROWS = 9, FOOT = -0.25 / 0.06;
const VS = (foam: boolean) => /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
  in vec2 aC;             // column, row
  uniform sampler2D uCols, uNodes;
  uniform vec4 uN;        // columns, nodes a column, the longest run-up (m), how long since the last time (s)
  uniform vec4 uAt;       // the square's corner (world x, z), 1 / its side
  uniform vec2 uFrac;     // where the corner lies in the texture
  out vec2 vIn; out vec2 vW; out vec4 vK;      // (in the square; world place; speed, depth, how strong the foam or how far past the edge (0 to 1), 1 where no water stands)
  void main() {
    int c = int(aC.x);
    vec4 a = texelFetch(uCols, ivec2(0, c), 0), b = texelFetch(uCols, ivec2(1, c), 0);      // x, z, way up; tip, speed, high, foam
    float s, r = aC.y / ${(ROWS - 1).toFixed(1)};
    ${foam ? `
    // (from just inside the edge to as far as it was the last time, and a hand more)
    // (after a hitch, a quarter of a second or more, up to the wave's own high mark: nobody saw it turn)
    float w = 0.2 + max(max(-b.y, 0.0) * uN.w * 1.3, step(0.2, uN.w) * clamp(b.z - b.x, 0.0, 3.0));
    s = b.x - 0.03 + w * r;
    // (thickest where it turned, lace behind; none laid while the edge still runs up. w: how far from the edge, m)
    vK = vec4(0.0, w * r, min(b.w * 1.1, 1.0) * (0.6 + 0.45 * exp(-max(b.z - b.x, 0.0) / 0.3)) * (1.0 - smoothstep(0.05, 0.35, b.y)), w * r - (w - 0.2));` : `
    // the shallows in two rows, the film in five to its edge, then as far as the sand drinks past it: a hand while the edge runs up, all of it once it has
    // stopped (wasm/accra-shore runs.rs Along keeps the same for the sand past the squares, and for what comes into them)
    // (and as far as it was the last time; after a hitch up to its high mark: where a turn went by unseen, wet sand met dry in a ruled line)
    float top = max(b.x, min(b.z, b.x + max(max(-b.y, 0.0) * uN.w * 1.3, step(0.2, uN.w) * 3.0))), past = ${SOAK.toFixed(2)} * max(0.2, 1.0 - smoothstep(0.05, 0.4, b.y));
    s = aC.y < 1.5 ? mix(-14.0, ${FOOT.toFixed(4)}, aC.y) : aC.y < 6.5 ? mix(${FOOT.toFixed(4)}, b.x, pow((aC.y - 1.0) / 5.0, 0.6)) : aC.y < 7.5 ? top : top + past;
    float f = clamp((s - (${FOOT.toFixed(4)})) / (uN.z - (${FOOT.toFixed(4)})), 0.0, 1.0) * (uN.y - 1.0), i = min(floor(f), uN.y - 2.0);
    vec2 q = mix(texelFetch(uNodes, ivec2(int(i), c), 0).rg, texelFetch(uNodes, ivec2(int(i) + 1, c), 0).rg, f - i);
    vK = aC.y < 1.0 ? vec4(0.35, 0.8, 0.0, 0.0) : vec4(q.y, aC.y < 6.5 ? q.x : 0.0, aC.y > 7.5 ? 1.0 : 0.0, aC.y > 6.5 ? 1.0 : 0.0);`}
    vec2 w2 = a.xy + a.zw * s;
    vW = w2;
    vIn = (w2 - uAt.xy) * uAt.z;
    vec2 t = uFrac + vIn - vec2(gl_InstanceID & 1, gl_InstanceID >> 1);
    gl_Position = vec4(t * 2.0 - 1.0, 0.0, 1.0);
  }`;
export const NOISE = /* glsl */ `
  float hsh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float nse(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + 1.0), f.x), f.y); }`;
const WIPE_FS = /* glsl */ `
  precision highp float;${NOISE}
  uniform vec4 uN, uAt; uniform float uNow;
  in vec2 vIn; in vec2 vW; in vec4 vK;
  out vec4 o;
  void main() {
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0) discard;
    if (vK.w > 0.001) {
      // past the edge the sand drinks the last of it: less and less wet over most of a metre, further in some places than in
      // others. (A time is all a texel keeps: half as wet is wet a minute ago. Without it the wash ended in a cut line of texels)
      vec2 p = mod(vW, 512.0);
      float w = 1.0 - smoothstep(0.24, 1.0, vK.z * (0.75 + 1.3 * (nse(p * 1.9 + 7.1) * 0.6 + nse(p * 7.3) * 0.4)));
      if (w < 0.004) discard;
      o = vec4(1.0, 1.0, 1.0, uNow + 90.0 * log(w));
      return;
    }
    // (wasm/accra-shore wash.rs taken: rims go before pits, turned sand and old foam at once)
    // (by its depth, less in some places than in others: old lace is eaten into, not cut off along the wave's edge)
    vec2 p = mod(vW, 512.0);
    float k = exp(-uN.w * max(abs(vK.x), 0.2) / 2.5 * smoothstep(0.0, 0.03, vK.y - 0.035 * (nse(p * 2.3 + 3.7) * 0.6 + nse(p * 8.9) * 0.4)));
    o = vec4(k, k * k * k, k * k * k * k, uNow);
  }`;
const FOAM_FS = /* glsl */ `
  precision highp float;${NOISE}
  uniform sampler2D uFoam; uniform float uNow;
  in vec2 vIn; in vec2 vW; in vec4 vK;
  out vec4 o;
  void main() {
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0 || vK.z < 0.02) discard;
    // the photograph of old foam, broken into heaps and gaps by noises fixed to the ground: its bright strands last the
    // longest (sandGlsl.ts swFoam), and its edge is as ragged as the heaps
    vec2 p = mod(vW, 512.0);
    float n = nse(p * 1.3) * 0.6 + nse(p * 4.7 + 19.3) * 0.4;
    float f = clamp((texture(uFoam, vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 1.37).r - 0.28) / 0.6, 0.0, 1.0);
    float much = f * vK.z * (0.45 + 1.1 * n) * (1.0 - smoothstep(0.0, 0.05, vK.w - 0.02 - 0.16 * nse(p * 9.0 + 3.1) * n * 2.0));
    // (ragged on the side of the water too: where the next wave comes before the edge has gone on, that side stays)
    much *= smoothstep(0.0, 0.05, vK.y - 0.13 * nse(p * 7.7 + 11.9));
    o = vec4(1e3, 1e3, -much, uNow);
  }`;

/** how far the wash comes near the eye, of the sea's block (wasm/accra-shore runs.rs): on Low, which has no window, all there is of it. In a few numbers for the whole
 *  beach, and place by place for some eighty metres along the shore either way (sandGlsl.ts sandReach), sent as 42 kB into the coast field's first rows each time the
 *  block has moved on, 32 times a second at most */
export class WashReach {
  protected was = NaN;
  /** `coast`: the coast field's texture (terrain.ts), which has the rows for it */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly coast: { value: THREE.Texture | null }) {}
  /** the places' map and its line, as they lie in the kernel's memory; whether they have changed since they were sent */
  private map = new Uint16Array(0);
  private line = new Float64Array(0);
  private news = false;
  /** a place on the line (world x, z), which the shader's places are told from */
  get from(): readonly [number, number] { return this.line.length ? [this.line[0], this.line[1]] : [0, 0]; }
  /** how far up the beach the edge is and lately was near the camera, on the ground's own measure (m from the mean waterline) */
  tip = -100; high = -100;
  /** how far up the waves have planed the sand (m, as `tip`): up with a wave, back slowly as the tide falls and feet tread it */
  planed = -100;
  /** the last waves' furthest places (m, as `tip`), each farther up than the one after it, and how wet the sand is there yet:
   *  what the window holds where it knows, for the sand past it (sandGlsl.ts). -100: none */
  readonly came = new THREE.Vector3(-100, -100, -100);
  readonly wet = new THREE.Vector3();
  /** wasm/accra-shore runs.rs, its room for the block and its answer (null: the kernel is still loading, and no water runs up) */
  private runs: built.Runs | null = null;
  private room = new Float32Array(0);
  private out = new Float64Array(0);
  /** the block's header and columns, where the sea keeps them */
  private head: Float32Array = new Float32Array(0);
  /** no water in reach when last asked */
  far = true;
  /** whether the block has moved on far enough, and its water comes within `reach` m of (x, z) */
  due(b: Float32Array, x: number, z: number, reach: number): boolean {
    const t = b[SEA.time];
    if (!(b[SEA.version] >= 1) || (t >= this.was && t - this.was < 1 / 32)) return false;
    const n = b[SEA.atColumns] + b[SEA.columns] * b[SEA.stride], k = this.runs ??= shoreLoaded() ? new built.Runs(n) : null;
    if (!k) return false;
    if (this.room.buffer !== memoryOf().buffer) { this.room = new Float32Array(memoryOf().buffer, k.room(), n); this.out = new Float64Array(memoryOf().buffer, k.out(), 9); this.map = new Uint16Array(memoryOf().buffer, k.map(), REACH.rows * REACH.wide * 4); this.line = new Float64Array(memoryOf().buffer, k.line(), 6); }
    if (this.head.buffer !== b.buffer || this.head.byteOffset !== b.byteOffset) this.head = b.subarray(0, n);
    this.room.set(this.head);
    this.far = !k.step(x, z, reach);
    this.news = true;
    if (this.far) this.was = t;
    const o = this.out;
    this.tip = o[0]; this.high = o[1]; this.came.set(o[2], o[3], o[4]); this.wet.set(o[5], o[6], o[7]); this.planed = o[8];
    return !this.far;
  }
  /** a block taken in for its numbers alone (Low) */
  read(b: Float32Array, x: number, z: number, reach: number): void { if (this.due(b, x, z, reach)) this.was = b[SEA.time]; }
  /** those numbers to the sand's shader; `on`: there is a sea; `origin`: what the ground's own places are about */
  tell(on: boolean, origin: THREE.Vector3): void {
    const l = this.line;
    if (on && l.length) {
      if (this.news) this.send();
      winU.uSwR.value.set(l[0] - origin.x, l[1] - origin.z, l[2], l[3]); winU.uSwQ.value.set(l[4], l[5]);
    } else winU.uSwQ.value.set(1e5, 1e5);
    winU.uSwH.value.copy(this.came); winU.uSwV.value.copy(this.wet);
    winU.uSwC.value.z = on ? this.high : -100; winU.uSwC.value.w = on ? this.tip : -100;
    winU.uSwP.value = on ? this.planed : -100;
  }
  private send(): void {
    this.news = false;
    const r = this.renderer, t = this.coast.value, of = (x: THREE.Texture) => (r.properties.get(x) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!t) return;
    if (!of(t)) r.initTexture(t);
    const gl = r.getContext() as WebGL2RenderingContext, s = r.state as typeof r.state & { pixelStorei(name: number, v: number | boolean): void };
    s.bindTexture(gl.TEXTURE_2D, of(t)!);
    s.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); s.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); s.pixelStorei(gl.UNPACK_ALIGNMENT, 8);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, REACH.wide, REACH.rows, gl.RGBA, gl.HALF_FLOAT, this.map);
  }
}

export class WashRibbon extends WashReach {
  private readonly cols: THREE.DataTexture;
  private readonly nodes: THREE.DataTexture;
  private readonly wipe: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly foam: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly u = { uCols: { value: null as THREE.Texture | null }, uNodes: { value: null as THREE.Texture | null }, uN: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector4() },
    uFrac: { value: new THREE.Vector2() }, uNow: { value: 0 }, uFoam: { value: null as THREE.Texture | null } };
  /** the block has jumped along the beach (the sea lays its columns round the eye, some moments after the eye): there is wet sand it knows of now and did not when the
   *  squares were filled. (Not as one walks: its columns reach 40 m and more past the widest square) */
  moved = false;
  private fx = NaN;
  private fz = NaN;

  constructor(columns: number, nodes: number, foam: THREE.Texture, renderer: THREE.WebGLRenderer, coast: { value: THREE.Texture | null }) {
    super(renderer, coast);
    void loadShore();
    const tex = (w: number, h: number, f: THREE.PixelFormat, n: number) => { const t = new THREE.DataTexture(new Float32Array(w * h * n), w, h, f, THREE.FloatType); t.needsUpdate = true; return t; };
    this.cols = tex(2, columns, THREE.RGBAFormat, 4);
    this.nodes = tex(nodes, columns, THREE.RGFormat, 2);
    memory.add('shore', columns * (32 + nodes * 8));
    this.u.uCols.value = this.cols; this.u.uNodes.value = this.nodes; this.u.uFoam.value = foam;
    const g = new THREE.InstancedBufferGeometry(), c: number[] = [], ix: number[] = [];
    for (let i = 0; i < columns; i++) for (let r = 0; r < ROWS; r++) { c.push(i, r); if (i && r) { const k = i * ROWS + r; ix.push(k, k - 1, k - ROWS, k - 1, k - ROWS - 1, k - ROWS); } }
    g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 2));
    g.setIndex(ix);
    g.instanceCount = 4;
    const raw = (o: THREE.ShaderMaterialParameters) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, side: THREE.DoubleSide,
      forceSinglePass: true, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u, ...o });
    // (what is pressed in, scaled down; the time of wetting, the later of the two)
    this.wipe = new THREE.Mesh(g, raw({ vertexShader: VS(false), fragmentShader: WIPE_FS, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }));
    // (foam is turned sand under nought: the least of the two)
    this.foam = new THREE.Mesh(g, raw({ vertexShader: VS(true), fragmentShader: FOAM_FS, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    for (const m of [this.wipe, this.foam]) m.frustumCulled = false;
  }

  /** the block as it is now, for every square drawn after */
  take(b: Float32Array): void {
    const t = b[SEA.time], n = b[SEA.columns], m = b[SEA.nodes], c = this.cols, d = this.nodes;
    // (as they lie in the sea's memory: read at once, by the draws that follow. The two windows on it are kept while it lies where it lay)
    const at = b[SEA.atColumns], on = b[SEA.atNodes], i = c.image.data as Float32Array, j = d.image.data as Float32Array;
    if (i.buffer !== b.buffer || i.byteOffset !== b.byteOffset + at * 4 || i.length !== n * 8) c.image.data = b.subarray(at, at + n * 8) as Float32Array<ArrayBuffer>;
    if (j.buffer !== b.buffer || j.byteOffset !== b.byteOffset + on * 4 || j.length !== n * m * 2) d.image.data = b.subarray(on, on + n * m * 2) as Float32Array<ArrayBuffer>;
    c.needsUpdate = d.needsUpdate = true;
    if (!(Math.abs(b[at] - this.fx) + Math.abs(b[at + 1] - this.fz) < 30)) { this.moved = true; this.fx = b[at]; this.fz = b[at + 1]; }
    this.u.uN.value.set(n, m, b[SEA.runUp], this.was === this.was ? Math.min(0.25, Math.max(0, t - this.was)) : 0);
    this.was = t;
  }
  /** the wash as it runs, into the square bound now: its corner (world x, z), its side, where the corner lies in the texture */
  draw(r: THREE.WebGLRenderer, x: number, z: number, side: number, fx: number, fz: number, now: number): void {
    this.u.uAt.value.set(x, z, 1 / side, 0); this.u.uFrac.value.set(fx, fz); this.u.uNow.value = now;
    r.render(this.wipe, this.cam);
    r.render(this.foam, this.cam);
  }
}
/** the photograph of foam (public/water, gpuocean's) */
let foam: Promise<THREE.Texture> | null = null;
export const foamPicture = (): Promise<THREE.Texture> => (foam ??= new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}water/foam_sparse.jpg`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }));
