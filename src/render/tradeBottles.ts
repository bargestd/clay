// Every bottle, glass and cup of the bars, stalls and hawkers, close enough to read the label (Kobina, 22 Dec 2026: "no
// realistic looking plastic and glass bottles ... AAA. photorealitic platic and glass bottles up close").
//
// One shader and one short row of meshes draw them all (six grids, 2,744 triangles down to 48, each drawn once for every bottle
// that has it). A drink is a row of numbers (tools/trade/bottles/drinks.py, laid out by pack.py into
// public/textures/trade_bottles.bin): its outline, its glass, its hollow, what is in it, its labels, its cap. The vertices read
// the outline from that table, so another drink is another row and another label, not another mesh.
//
// A grid is laid only on the half of a bottle that faces the eye, as the trees' trunks are (tools/veg/plants.ts), its last columns
// just where the round turns away, so the outline seen is the true one; and its rings lie, for each drink and each grid, where they
// miss that drink's shape least (tools/trade/bottles/rings.py, Kobina 23 Dec 2026: "we need to remesh these meshes and reduce tri
// count by a lot ... half the mesh like we do for the trees"). The mesh is the shape alone: which way the skin looks is worked out
// from the drink's own lines at every pixel, so glass bends the same light on a few hundred triangles as on fourteen thousand.
//
// What makes glass read as glass is what is seen through it, so a pixel follows its ray: into the wall, into the hollow or
// past it round the rim, through the drink and its face, off the walls that turn it back, out of the far side or onto the back
// of a label, each time bent by the two materials it passes between. The glass and the drink take their colour from the light
// by how far it ran in them. Where the ray comes out it takes what the picture has behind the bottle (a copy of the scene
// before the bottles, made once a frame), and where the picture has nothing, the surroundings' map.
//
//   an instance: at (x, y, z of the middle of its foot, the drink's row; row -1: nothing) · turn (a quaternion) · how (how
//   full, 1 as it is sold; how cold 0..1; its own number 0..1; flags: 1 its cap is off, 2 it is under a roof, 4 it stands on
//   nothing that would take its shadow, 8 there is no wall behind it, as under an umbrella, 16 a pale wall close behind it, as
//   on a shop's shelf, 32 its place's own wall close behind it, as clean glasses on a bar's shelf have; under a roof their fraction is the way the stand looks out, of a whole turn).
//   wasm/accra-trade drinks.rs writes them.
//
// The mesh's vertices say which column and which ring they are (wasm/accra-trade bottles.rs); what a pixel is told is how far round
// it is, how far along the outline, and its part: 0 the wall, 1 the cap, 2 the inside of an open glass, 3 the drink's face in it,
// 4 a mug's handle. Its front (the middle of its label) looks along -z.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { bottle_faces, bottle_needs, bottle_points, bottle_table, handle_faces, handle_points } from '../wasm/trade/accra_trade.js';
import { BAR_LIGHT, BAR_LIT, CASE_LIGHT, CASE_ON } from './barLight';
import table from './tradeBottles.json';

export const DRINKS = table.drinks as { id: string; h: number; w: number; d: number; fill: number; open: boolean; pet: boolean; handle?: boolean; fizz: number; glass: number[]; drink: number[] }[];
export const drinkRow = (id: string): number => DRINKS.findIndex((d) => d.id === id);
/** floats an instance takes */
export const BOTTLE_REC = 16;
/** the meshes, finest first: columns round the wall's near half, rings along it, columns round its top, rings along that */
export const MESHES = table.meshes as [number, number, number, number][];
const SIZES = new Uint32Array(MESHES.flat());
/** how a drink's rings lie in the table (rings.py): a texel a mesh, four sets of the wall's rings, two of the top's */
const HEADS = MESHES.length, WALLS = MESHES.reduce((n, m) => n + m[1], 0), TOPS = MESHES.reduce((n, m) => n + m[3], 0), RING_ROWS = Math.ceil((HEADS + 4 * WALLS + 2 * TOPS) / 128);

export interface BottleMaps {
  tab: THREE.DataTexture; shape: THREE.DataTexture;
  /** the sun through a round one onto what it stands on */
  gather: THREE.DataTexture;
  /** the labels' ink (alpha: where there is label), and their relief x and y, foil, roughness */
  ink: THREE.Texture; print: THREE.Texture;
  /** water on a cold skin (tools/trade/bottles/wet.py): how its face leans, when each drop comes, the mist between them */
  wet: THREE.Texture;
  /** the city's lamps at night as painted on its ground (materials.ts streetLightUniforms, and uNight), where there is a city */
  night?: Record<string, THREE.IUniform>;
  /** on the shelves of a lit room whose light was baked (Chale City Mall): what stands round a bottle is that room, not a bar by the sea */
  room?: boolean;
}

/** trade_bottles.bin as the shader reads it, and from how far off each mesh is good enough for each drink (`needs`: wasm/accra-trade
 *  bottles.rs bottle_needs). Once wasm/accra-trade is in */
export function bottleTables(buf: ArrayBuffer): Pick<BottleMaps, 'tab' | 'shape' | 'gather'> & { needs: Float32Array } {
  const dv = new DataView(buf), file = new Uint8Array(buf);
  if (dv.getUint32(0, true) !== 0x324c5442 || dv.getUint32(4, true) !== DRINKS.length || dv.getUint32(20, true) !== HEADS) throw new Error('trade_bottles.bin: not the table tradeBottles.json is of');
  const rows = DRINKS.length, W = dv.getUint32(8, true), S = dv.getUint32(12, true), at = 24 + W * rows * 3 * 16, to = at + S * rows * 2 * 8;
  const tab = new THREE.DataTexture(bottle_table(file) as Float32Array<ArrayBuffer>, W, rows * (3 + RING_ROWS), THREE.RGBAFormat, THREE.FloatType);
  const shape = new THREE.DataTexture(new Uint16Array(buf.slice(at, to)), S, rows * 2, THREE.RGBAFormat, THREE.HalfFloatType);
  const gather = new THREE.DataTexture(new Uint16Array(buf.slice(to, to + 128 * 128 * 8)), 128, 128, THREE.RGBAFormat, THREE.HalfFloatType);
  shape.minFilter = shape.magFilter = gather.minFilter = gather.magFilter = THREE.LinearFilter;
  tab.needsUpdate = shape.needsUpdate = gather.needsUpdate = true;
  return { tab, shape, gather, needs: bottle_needs(file) };
}

/** the scene as it was before the bottles, at half its size with its smaller sizes: what is seen through them. In the game
 *  that is the scene's own buffer, in the scene's own light; a page that draws straight to its canvas has only the finished
 *  picture there, which the shader turns back (DISPLAY) */
export class Behind {
  readonly rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  /** 1 / the projection's part a place on the picture needs, and how many of its pixels a radian is */
  readonly eye = new THREE.Vector4();
  readonly px = { value: 0 };
  /** 1: there is a picture; 0: none could be taken, and the surroundings' map is all there is */
  readonly on = { value: 0 };
  readonly tex = { value: this.rt.texture as THREE.Texture };
  /** the canvas's exposure, where the picture is the canvas's */
  readonly exposure = { value: 1 };
  /** the materials that read it: made anew with DISPLAY if the picture turns out to be the canvas's own */
  readonly readers: THREE.Material[] = [];
  private canvas: THREE.FramebufferTexture | null = null;
  private frame = -1;
  private size = new THREE.Vector2();

  constructor(private share = 2) {}

  /** once a render, by whichever mesh that looks through it is drawn first (its onBeforeRender: whatever is being drawn into
   *  now) */
  once(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (this.frame === renderer.info.render.frame) return;
    this.frame = renderer.info.render.frame;
    const src = renderer.getRenderTarget() as THREE.WebGLRenderTarget | null;
    // (a face of a cube: some system's picture of its surroundings, where nobody looks through a bottle)
    if ((src as { isWebGLCubeRenderTarget?: boolean } | null)?.isWebGLCubeRenderTarget) { this.on.value = 0; return; }
    if (src ? src.samples > 0 : renderer.toneMapping !== THREE.NoToneMapping || (renderer.getContext().getContextAttributes()?.antialias ?? false)) {
      if (src) { this.on.value = 0; return; }
      // (a dev page: the canvas's own picture, whole)
      const d = renderer.getDrawingBufferSize(this.size);
      if (!this.canvas || this.canvas.image.width !== d.x || this.canvas.image.height !== d.y) {
        this.canvas?.dispose();
        this.canvas = new THREE.FramebufferTexture(d.x, d.y);
        this.canvas.generateMipmaps = true; this.canvas.minFilter = THREE.LinearMipmapLinearFilter; this.canvas.magFilter = THREE.LinearFilter;
        this.tex.value = this.canvas;
        for (const m of this.readers) if (!m.defines?.BEHIND_DISPLAY) { m.defines = { ...m.defines, BEHIND_DISPLAY: '1' }; m.needsUpdate = true; }
      }
      renderer.copyFramebufferToTexture(this.canvas);
      const gl = renderer.getContext();
      renderer.state.activeTexture(gl.TEXTURE0);
      renderer.state.bindTexture(gl.TEXTURE_2D, (renderer.properties.get(this.canvas) as { __webglTexture: WebGLTexture }).__webglTexture);
      gl.generateMipmap(gl.TEXTURE_2D);
      renderer.state.unbindTexture();
      const e = camera.projectionMatrix.elements;
      this.eye.set(e[0], e[5], e[8], e[9]); this.px.value = e[5] * 0.5 * d.y; this.exposure.value = renderer.toneMappingExposure; this.on.value = 1;
      return;
    }
    this.take(renderer, camera);
  }

  private take(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const src = renderer.getRenderTarget(), gl = renderer.getContext() as WebGL2RenderingContext;
    const w = src ? src.width : renderer.getDrawingBufferSize(this.size).x, h = src ? src.height : this.size.y;
    const w2 = Math.max(1, Math.round(w / this.share)), h2 = Math.max(1, Math.round(h / this.share));
    if (this.rt.width !== w2 || this.rt.height !== h2) {
      this.rt.setSize(w2, h2);
      memory.add('trade', w2 * h2 * 8 * 1.34);
    }
    renderer.initRenderTarget(this.rt);
    const fb = (t: THREE.WebGLRenderTarget | null) => t ? (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer : null;
    const st = renderer.state, from = fb(src as THREE.WebGLRenderTarget | null), cut = src ? src.scissorTest : renderer.getScissorTest();
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, from); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(this.rt));
    if (cut) st.setScissorTest(false);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w2, h2, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    if (cut) st.setScissorTest(true);
    st.bindFramebuffer(gl.FRAMEBUFFER, from);
    const tex = (renderer.properties.get(this.rt.texture) as { __webglTexture: WebGLTexture }).__webglTexture;
    st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    st.unbindTexture();
    const e = camera.projectionMatrix.elements;
    this.eye.set(e[0], e[5], e[8], e[9]);
    this.px.value = e[5] * 0.5 * h2;
    this.on.value = 1;
  }
}

const DISPLAY = /* glsl */ `
  #ifdef BEHIND_DISPLAY
    // the scene's light again from a finished picture: three's ACES backwards
    vec3 bScene(vec3 c) {
      vec3 y = min(inverse(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602)) * c, vec3(0.96));
      vec3 A = 1.0 - 0.983729 * y, B = 0.0245786 - 0.432951 * y, C = -(0.000090537 + 0.238081 * y);
      return max(inverse(mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777)) * ((-B + sqrt(B * B - 4.0 * A * C)) / (2.0 * A)), vec3(0.0)) * 0.6 / uBackLit.y;
    }
    #define BSCENE(c) bScene(pow((c), vec3(2.2)))
  #else
    #define BSCENE(c) (c)
  #endif`;

/** one of MESHES: a grid for the wall's near half, one for the top (wasm/accra-trade bottles.rs, which has to be in) */
export function bottleMesh(k: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(bottle_points(SIZES, k), 3));
  g.setIndex(new THREE.BufferAttribute(bottle_faces(SIZES, k), 1));
  return g;
}
/** the mesh that does for so many rings all the way round, for who still asks by them (src/render/heldDrinks.ts) */
export function bottleGeometry(rings: number, segs?: number, capSegs?: number): THREE.InstancedBufferGeometry;
export function bottleGeometry(rings: number): THREE.InstancedBufferGeometry {
  return bottleMesh(rings >= 60 ? 0 : rings >= 30 ? 1 : rings >= 18 ? 2 : rings >= 13 ? 3 : rings >= 10 ? 4 : 5);
}

/** half a mug's handle: how far round the half that faces the eye, how far up it, part 4 (the same program as the glass it is on, its
 *  own few instances) */
export function handleGeometry(along: number, round: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(handle_points(along, round), 3));
  g.setIndex(new THREE.BufferAttribute(handle_faces(along, round), 1));
  return g;
}

const ROUND = /* glsl */ `
  #define B_2PI 6.28318531
  int bR;
  vec4 bTab(int i, int k) { return texelFetch(uTab, ivec2(i, bR * 3 + k), 0); }
  vec4 bLine(int k, float s, float n) { float f = clamp(s, 0.0, 1.0) * (n - 1.0), i = min(floor(f), n - 2.0); return mix(bTab(int(i), k), bTab(int(i) + 1, k), f - i); }
  // half its width there: the outside's, the hollow's, their slopes; k 1: half its depth
  vec4 bHalf(float y, float H, float k) {
    return textureLod(uShape, vec2((clamp(y / H, 0.0, 1.0) * (uShapeK.x - 1.0) + 0.5) / uShapeK.x, (float(bR) * 2.0 + k + 0.5) * uShapeK.y), 0.0);
  }
  vec3 bTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  // a plastic one's five feet: the hollows between them run up the side (its outline there; how far round; how many)
  vec2 bToes(vec2 o, float a, float many) {
    float k = smoothstep(0.30, 0.98, 0.5 - 0.5 * cos(many * a)) * smoothstep(0.004, 0.017, o.x);
    return vec2(o.x - 0.0042 * k * smoothstep(0.0, 0.008, o.y) * smoothstep(0.032, 0.012, o.y), o.y + 0.0080 * k * smoothstep(0.022, 0.0, o.y));
  }
  // a mug's handle, a share s of the way up it: its middle (out, up), which way it runs, half as thick and half as wide there (more
  // where it grows out of the wall)
  vec2 bBow(float s, vec4 h, vec4 k) {
    s = clamp(s, 0.0, 1.0);
    float a = (mix(s, s * s * (3.0 - 2.0 * s), 0.55) - 0.5) * 3.14159265, n = sin(a);
    return vec2(k.z + h.z * pow(max(cos(a), 0.0), k.y), 0.5 * (h.x + h.y) + 0.5 * (h.y - h.x) * sign(n) * pow(abs(n), k.y));
  }
  void bGrip(float s, out vec2 C, out vec2 T, out vec2 wide) {
    vec4 h = bTab(22, 0), k = bTab(23, 0);
    C = bBow(s, h, k); T = normalize(bBow(s + 0.02, h, k) - bBow(s - 0.02, h, k));
    float foot = exp(-max(C.x - k.z - 0.002, 0.0) / 0.0065);
    wide = vec2(k.x * (1.0 + 0.60 * foot), h.w * (1.0 + 0.28 * foot));
  }`;

/** which way the skin looks at a pixel: out of the drink's own lines, not out of the rings and columns it is cut into */
const LOOKS = /* glsl */ `
  #define BY_HEIGHT 0.0011
  // the place on a part's line (row k) that lies over a share t of the way along the mesh's face, which runs straight between two of the
  // line's samples, A and B: halved down to two that are next to each other. at: which sample that is (a, toes: round a plastic one's
  // feet)
  vec4 bOver(int k, vec4 A, vec4 B, float t, float a, float toes, out float at) {
    int i = int(vGap.x + 0.5), j = int(vGap.y + 0.5);
    vec2 o = toes > 0.0 ? bToes(A.xy, a, toes) : A.xy, c = (toes > 0.0 ? bToes(B.xy, a, toes) : B.xy) - o;
    float to = dot(c, c), want = clamp(t, 0.0, 1.0) * to, from = 0.0;
    for (int n = 0; n < 7; n++) {
      if (j - i <= 1) break;
      int m = (i + j) >> 1;
      vec4 M = bTab(m, k);
      float d = dot((toes > 0.0 ? bToes(M.xy, a, toes) : M.xy) - o, c);
      if (d > want) { j = m; B = M; to = d; } else { i = m; A = M; from = d; }
    }
    float f = clamp((want - from) / max(to - from, 1e-12), 0.0, 1.0);
    at = float(i) + f;
    return mix(A, B, f);
  }
  // which way a line looks (out, up) where a pixel is on it, and how far out it is there: out of its own samples, not out of the rings
  // the mesh is cut into. (Between few of them the slope inside a can's seam took the lean of the bends at both its ends, and the bright
  // rim went out.) s: how far along it by the mesh, of n samples more than one, if no place on the line itself is known (at: out, up);
  // ds: how much of it half a pixel covers. Where that is more than its samples lie apart, of all it covers
  vec2 bLooks(int k, float n, float s, float ds, vec2 at, out float r) {
    vec4 A = bTab(int(vGap.x + 0.5), k), B = bTab(int(vGap.y + 0.5), k);
    vec2 c = B.xy - A.xy;
    float gap = max(vGap.y - vGap.x, 1.0), t = at.x > 0.0 ? dot(at - A.xy, c) / max(dot(c, c), 1e-12) : (s * n - vGap.x) / gap, d = ds * n / gap, i, j;
    vec4 p = bOver(k, A, B, t - d, 0.0, 0.0, i), q = bOver(k, A, B, t + d, 0.0, 0.0, j);
    vec2 e = q.xy - p.xy;
    r = 0.5 * (p.x + q.x);
    return normalize(mix(normalize(p.zw + q.zw + vec2(1e-6, 0.0)), vec2(e.y, -e.x) / max(length(e), 1e-7), smoothstep(1.0, 3.0, j - i)));
  }
  // a cap's skin
  vec3 bCapN(vec3 P, float s, float ds) {
    float r;
    vec2 n = bLooks(2, 31.0, s, ds, vec2(-1.0), r);
    return vec3(n.x * P.xz / max(length(P.xz), 1e-5), n.y).xzy;
  }
  // a wall's (a: how far round; px: metres a pixel). Where a pixel is coarser than BY_HEIGHT its height says it well enough, but for the
  // foot's underside
  vec3 bWallN(vec3 P, float a, float s, float ds, float px) {
    vec4 k1 = bTab(1, 0), g = bTab(16, 0);
    float toes = bTab(17, 0).x, H = bTab(0, 0).x, r;
    vec2 n, h;
    vec3 u = vec3(sin(a), 0.0, -cos(a)), t = vec3(-u.z, 0.0, u.x);
    if (toes > 0.0 && mod(vGap.z, 2.0) > 0.5 && P.y < 0.034) {
      float at;
      bOver(1, bTab(int(vGap.x + 0.5), 1), bTab(int(vGap.y + 0.5), 1), (s * 127.0 - vGap.x) / max(vGap.y - vGap.x, 1.0), a, toes, at);
      s = at / 127.0; ds = max(ds, 0.0025);
      vec2 p0 = bLine(1, s - ds, 128.0).xy, p1 = bLine(1, s + ds, 128.0).xy, p = 0.5 * (p0 + p1);
      vec2 x = bToes(p, a + 0.012, toes) - bToes(p, a - 0.012, toes), y = bToes(p1, a, toes) - bToes(p0, a, toes);
      float w = 0.024 * bToes(p, a, toes).x;
      return normalize(u * w * y.y + t * (x.y * y.x - x.x * y.y) - vec3(0.0, w * y.x, 0.0) + vec3(0.0, 1e-12, 0.0));
    }
    if (px > BY_HEIGHT && vGap.z < 1.5 && s > bTab(97, 0).y) {
      // (by how much wider it gets over the pixel; that is known no better than its widths are, and within it its own slopes say it)
      float e = max(0.5 * px, 0.0006), y0 = max(P.y - e, 0.0), y1 = min(P.y + e, H), up = max(y1 - y0, 1e-5);
      vec4 h0 = bHalf(y0, H, 0.0), h1 = bHalf(y1, H, 0.0);
      r = 0.5 * (h0.x + h1.x);
      float lean = (h1.x - h0.x) / up, q = 0.0011 * r / up;
      n = normalize(vec2(1.0, -clamp(0.5 * (h0.z + h1.z), lean - q, lean + q)));
    } else {
      bool round_ = k1.y < 2.01 && k1.x > 0.999 && k1.x < 1.001;
      // (a square bottle's neck is round. How wide it is by its height says nothing of where on the flat of its lip this is)
      r = bHalf(P.y, H, 0.0).x;
      n = bLooks(1, 127.0, s, ds, round_ || r < k1.z ? vec2(length(P.xz), P.y) : s > bTab(97, 0).y ? vec2(r, P.y) : vec2(-1.0), r);
    }
    float k = smoothstep(k1.z, k1.w, r), m = 2.0 + (k1.y - 2.0) * k, b = 1.0 + (k1.x - 1.0) * k;
    if (m < 2.01) h = P.xz / max(length(P.xz), 1e-5);
    else {
      vec2 q = vec2(P.x, P.z / b), w = max(abs(q) / max(max(abs(q.x), abs(q.y)), 1e-6), 1e-4);
      h = sign(q) * pow(w * pow(pow(w.x, m) + pow(w.y, m), -1.0 / m), vec2(m - 1.0)) / vec2(1.0, b);
    }
    vec3 N = vec3(h.x * n.x, n.y, h.y * n.x);
    // flutes pressed into it: they lean the way their depth runs, round it and up it, till they are finer than a pixel
    if (g.z > 0.0 && P.y < g.y + 0.002) {
      vec2 on = clamp(vec2(P.y - g.x, g.y - P.y) / 0.014, 0.0, 1.0), up = on * on * (3.0 - 2.0 * on), go = 6.0 * on * (1.0 - on) / 0.014;
      r = max(r, 0.004);
      N += n.x * g.w * (1.0 - smoothstep(0.7, 2.2, g.z * px / r)) * (t * (0.5 * g.z * sin(g.z * a) * up.x * up.y / r) + vec3(0.0, (0.5 - 0.5 * cos(g.z * a)) * (go.x * up.y - go.y * up.x), 0.0));
    }
    return normalize(N + vec3(0.0, 1e-7, 0.0));
  }
  // any part's (up: the world's, as it stands)
  vec3 bSkinN(vec3 P, int part, float a, float s, float ds, float px, vec3 up) {
    if (part == 0) return bWallN(P, a, s, ds, px);
    if (part == 1) return bCapN(P, s, ds);
    if (part == 4) return normalize(vNl);
    if (part == 3) return up;
    vec2 u = P.xz / max(length(P.xz), 1e-5);
    // (a bottle's lip, its cap off; an open glass's rim; its inside)
    if (bTab(17, 0).y < 0.5) return normalize(vec3(-u.x * s, 1.001 - s, -u.y * s));
    if (s < 0.15) { float f = s / 0.15 * 3.14159265; return normalize(vec3(u.x * cos(f), sin(f) + 1e-4, u.y * cos(f))); }
    return normalize(vec3(-u.x, bHalf(P.y, bTab(0, 0).x, 0.0).w, -u.y));
  }
  // where the look through a place on the mesh meets the true round wall: between its corners the mesh lies a little inside it.
  // h: half its width at that height, its hollow's, their slopes; at the place found when it is done
  vec3 bOnto(vec3 P, vec3 v, inout vec4 h) {
    // (the picture by height is good to a 2,000th of a width, a hundredth of a millimetre or three: on a straight wall that is grain.
    // Within it the mesh's own line, corner to corner, says how wide it is)
    float o = h.x - vTSP.w, q = 0.0006 * h.x;
    h.x -= clamp(o, -q, q);
    float A = dot(v.xz, v.xz) - h.z * h.z * v.y * v.y, B = dot(P.xz, v.xz) - h.x * h.z * v.y, D = B * B - A * (dot(P.xz, P.xz) - h.x * h.x);
    if (A < 0.02 || D < 0.0) return P;
    // (never further than it lies inside, along the look: where four faces go round what is seen, a sixth of its width near its edge)
    float most = 0.004 + sqrt(max(h.x * h.x - dot(P.xz, P.xz), 0.0)), t = clamp((-B - sqrt(D)) / A, -most, most);
    h.xy += h.zw * (v.y * t);
    return P + v * t;
  }`;

const PLACE = /* glsl */ `
  attribute vec4 aAt, aTurn, aHow; attribute float aLit;
  uniform highp sampler2D uTab, uShape;
  uniform vec2 uShapeK;
  ${ROUND}
  vec4 bv0, bv1, bv17;
  // how the columns of a mesh stand on this drink and where its rings lie (tools/trade/bottles/rings.py; wasm/accra-trade bottles.rs)
  vec4 bRing(int i) { return texelFetch(uTab, ivec2(i & 127, ${3 * DRINKS.length} + bR * ${RING_ROWS} + (i >> 7)), 0); }
  // a cross-section's place, so far round by its own turn
  vec3 bAcross(float r, float a) {
    float k = smoothstep(bv1.z, bv1.w, r), n = 2.0 + (bv1.y - 2.0) * k;
    vec2 q = vec2(sin(a), -cos(a));
    if (n > 2.01) q = sign(q) * pow(abs(q), vec2(2.0 / n));
    return vec3(r * q.x, 0.0, r * (1.0 + (bv1.x - 1.0) * k) * q.y);
  }
  // columns all the way round a top, r wide, the eye d from its middle and so far over it: h of them from the middle to where it turns
  // away from the eye, as many on round the far side; closest where it turns, the more so the flatter it is looked at (from right over
  // it they stand alike all the way round)
  float bAll(float c, float h, float r, float d, float over) {
    float q = d * d + over * over, s = sqrt(abs(over) / sqrt(q)), k = min(0.1114, 0.3183 * (1.0 - s) / (1.0 + s)), w = acos(clamp(r * d / q, 0.0, 1.0));
    float u = min(abs(c), h) / h, v = max(abs(c) - h, 0.0) / h;
    return sign(c) * (w * (u + k * sin(3.14159265 * u)) + (3.14159265 - w) * (v - k * sin(3.14159265 * v)));
  }
  // at: which column, which ring, the rest (bottles.rs bottle_points) · E: the eye, as the bottle stands · T: how far round it is,
  // how far along its line, its part
  void bPlace(vec3 at, vec3 E, out vec3 P, out vec3 N, out vec4 T) {
    P = vec3(0.0); N = vec3(0.0, 1.0, 0.0); T = vec4(0.0); vGap = vec3(0.0);
    if (aAt.w < -0.5) return;
    bR = int(aAt.w + 0.5);
    if (at.z < 63.5) {
      if (bTab(22, 0).w <= 0.0) return;
      vec2 C, L, w;
      bGrip(at.y, C, L, w);
      // (the half of the rod that faces the eye)
      vec2 M = vec2(L.y, -L.x), e = vec2(dot(E.xy - C, M) / w.x, E.z / w.y);
      float a = atan(e.y, e.x) + acos(clamp(1.0 / max(length(e), 1e-4), 0.0, 1.0)) * (2.0 * at.x - 1.0);
      vec2 o = vec2(cos(a), sin(a));
      P = vec3(C + M * o.x * w.x, o.y * w.y); N = normalize(vec3(M * o.x / w.x, o.y / w.y));
      // (one piece with the mug: where it grows out of the wall it turns into it)
      N = normalize(mix(N, normalize(vec3(P.x, 0.0, P.z)), 0.85 * smoothstep(0.0062, 0.0012, C.x - bTab(23, 0).z)));
      T = vec4(a, at.y, 4.0, 0.0);
      return;
    }
    int what = int(at.z + 0.5), slot = int(at.y + 0.5);
    bool opened = mod(floor(aHow.w), 2.0) > 0.5;
    bv0 = bTab(0, 0); bv1 = bTab(1, 0); bv17 = bTab(17, 0);
    vec4 c5 = bTab(5, 0), hd = bRing(what >> 2 & 15);
    float c = at.x, m = float(what >> 6), H = bv0.x, d = max(length(E.xz), 1e-4), mid = atan(E.x, -E.z), from = mid, turn = 0.0;
    // (how steeply it is looked down on, by the sine: from well over it its far side is seen too, and its columns stand alike all round)
    float over = E.y - H, down = over / sqrt(over * over + d * d);
    vGap.z = step(0.5, hd.x);
    // (the two ends of a grid that goes all the way round meet in the same place, to the bit)
    #define B_AT (turn < -3.14159 ? from - turn : from + turn)
    if ((what & 1) == 0) {
      // ---- the wall
      int at_ = ${HEADS} + ((opened ? 2 : 0) + (E.y < 0.0 ? 1 : 0)) * ${WALLS} + slot;
      vec4 g = bRing(at_), o = bTab(int(g.w + 0.5), 1);
      vGap.xy = vec2(g.w, bRing(at_ + 1).w);
      vec2 l = o.xy, far_ = abs(bTab(int(vGap.y + 0.5), 1).xy - l);
      if (far_.x > 1.5 * far_.y) vGap.z += 2.0;
      // how far round it faces the eye at this ring, by how the faces over and under it lean: past that a column waits there
      float w = acos(clamp(min(l.x + g.y * (l.y - E.y), l.x + g.z * (l.y - E.y)) / d, -1.0, 1.0));
      if (hd.x < 0.5) {
        // a round one: they slide with the eye, spread as far as any of it is seen
        float W = 3.14159265;
        if (E.y >= 0.0) {
          int j = opened ? 2 : 1;
          float f = E.y / (H * 2.5) * 31.0, i = min(floor(f), 30.0), F = f < 31.0 ? mix(bTab(64 + int(i), 0)[j], bTab(65 + int(i), 0)[j], f - i) : bTab(95, 0)[j] - bTab(96, 0)[j] * (E.y - H * 2.5);
          W = acos(clamp(F / d, -1.0, 1.0));
        }
        float x = c / m, u = max(0.0, 1.0 - 1.5707963 / max(W, 1e-3)) * (1.0 - smoothstep(0.45, 0.9, down));
        // (from well under it the far edge of its foot is an outline too)
        turn = clamp(W * x * (E.y < -0.15 * d ? 1.35 - 0.35 * abs(x) : 1.0 - u + u * x * x), -w, w);
        // (flutes are left to the pixels, but for the outline: there it is as far out as the nearest ridge or the hollow itself)
        vec4 f = bTab(16, 0);
        if (f.z > 0.0 && abs(turn) > w - 1e-4) {
          float a = from + turn, by = a - B_2PI / f.z * floor(a * f.z / B_2PI + 0.5);
          l.x = max(l.x * cos(by), l.x - f.w * (0.5 - 0.5 * cos(f.z * a)) * smoothstep(f.x, f.x + 0.014, l.y) * (1.0 - smoothstep(f.y - 0.014, f.y, l.y)));
        }
      } else {
        // one with corners or feet: on steps of its own turn (seen from just over it, the far side of its open lip shows)
        vec3 on = down > 0.45 || (bv17.x <= 0.0 && (E.y < -0.15 * d || (opened && over > 0.0))) ? vec3(2.0 * m, m, 0.5 * floor(0.5 * hd.w)) : vec3(hd.xy, 0.5 * mod(hd.w, 2.0));
        float st = B_2PI / on.x, h = on.z, far = on.y * st;
        if (bv1.y > 2.01) {
          // (as far round by its own turn as the place that faces the eye)
          vec2 e = vec2(E.x, E.z / bv1.x);
          e = sign(e) * pow(abs(e) / max(max(abs(e.x), abs(e.y)), 1e-6), vec2(0.5 * bv1.y / (bv1.y - 1.0)));
          from = atan(e.x, -e.y);
        }
        from = (floor(from / st - h + 0.5) + h) * st;
        turn = sign(c) * (min(abs(c), on.y) * st + (3.14159265 - far) * max(abs(c) - on.y, 0.0) / max(m - on.y, 1.0));
        if (bv17.x > 0.0) {
          if (l.y < 0.032) l = bToes(l, B_AT, bv17.x);
          else if (w < 3.14159265 - 0.5 * st) { turn = clamp(from + turn - mid, -w, w); from = mid; }
        }
      }
      P = bAcross(l.x, B_AT);
      P.y = l.y;
      T = vec4(from + turn, g.x, 0.0, l.x);
      return;
    }
    // ---- its top: a cap; an open glass's rim, inside and drink; a bottle's lip and hole. (A machine's tank has none, nor a loose cork)
    bool open_ = bv17.y > 0.5, cap = !open_ && (!opened || abs(c5.x - 5.0) < 0.5);
    if (cap ? c5.x < 0.5 : !open_ && H < 0.01) return;
    vec4 g = bRing(${HEADS + 4 * WALLS} + (opened ? ${TOPS} : 0) + slot);
    if (cap) {
      vec4 o = bTab(int(g.x * 31.0 + 0.5), 2);
      vGap.xy = 31.0 * vec2(g.x, bRing(${HEADS + 4 * WALLS} + (opened ? ${TOPS} : 0) + slot + 1).x);
      float r = o.x, low = min(c5.z, c5.w), high = max(c5.z, c5.w);
      if (hd.z > 0.5 && (m > 20.5 || E.y < high)) {
        // (a crown cork's teeth, two columns each)
        float st = B_2PI / hd.z, n = 0.5 * hd.z;
        from = floor(mid / st + 0.5) * st; turn = clamp(c, -n, n) * st;
        r += 0.00050 * cos(n * (from + turn)) * (1.0 - smoothstep(c5.z, mix(c5.z, c5.w, 0.62), o.y));
      } else if (E.y > high || E.y < low - 0.25 * d) turn = bAll(c, 0.5 * m, c5.y, d, E.y > high ? E.y - high : low - E.y);
      else turn = 1.62 * c / m;
      P = vec3(sin(B_AT) * r, o.y, -cos(B_AT) * r);
      T = vec4(from + turn, g.x, 1.0, 0.0);
      return;
    }
    vec4 rim = bTab(127, 1);
    turn = bAll(c, 0.5 * m, rim.x, d, E.y - rim.y);
    vec2 cs = vec2(sin(B_AT), -cos(B_AT));
    float s = g.x, r, y;
    T = vec4(from + turn, s, g.w, 0.0);
    if (g.y > 0.5) {
      // (its hem, tucked in behind the wall: their corners are not the same)
      P = bAcross(bHalf(rim.y - 0.0012, H, 0.0).x - 0.0003, B_AT);
      P.y = rim.y - 0.0012;
      return;
    }
    if (!open_) {
      float ri = bHalf(H - 0.006, H, 0.0).y;
      y = rim.y - 0.006 * (g.w < 2.5 ? max(s * 1.5 - 0.5, 0.0) : 1.0);
      // (as square as the bottle is up there: a machine's tank)
      P = bAcross(g.w < 2.5 ? mix(rim.x, ri, min(s * 3.0, 1.0)) : ri, B_AT) * (g.w < 2.5 ? 1.0 : 1.0 - s);
      P.y = y;
      return;
    } else {
      // over the rim, down its inside, across the drink's face
      vec3 up = bTurn(vec4(-aTurn.xyz, aTurn.w), vec3(0.0, 1.0, 0.0));
      float foam = bTab(7, 0).w, level = bv0.z + (bv0.y - bv0.z) * aHow.x + foam * step(0.02, aHow.x);
      float rl = bHalf(level, H, 0.0).y, ye = clamp((level * up.y - dot(cs, up.xz) * rl) / max(up.y, 0.2), bv0.z, rim.y);
      if (g.w < 2.5) {
        if (s < 0.15) {
          float f = s / 0.15 * 3.14159265, ri = bHalf(rim.y, H, 0.0).y, h = 0.5 * (rim.x - ri);
          r = ri + h + h * cos(f); y = rim.y + h * 0.9 * sin(f);
        } else { y = mix(rim.y, ye, (s - 0.15) / 0.85); r = bHalf(y, H, 0.0).y; }
      } else {
        if (aHow.x < 0.02) return;
        r = rl * (1.0 - s);
        y = (level * up.y - dot(cs * r, up.xz)) / max(up.y, 0.2);
      }
    }
    P = vec3(cs.x * r, y, cs.y * r);
  }`;

const VARY = /* glsl */ `
  varying vec3 vPos, vNl;            // the place on the mesh; a handle's normal
  varying vec4 vTSP;                 // how far round, how far along its line, its part, how wide its ring is there
  flat varying vec3 vGap;            // the two of its line's samples its face runs between (its first corner's ring and the next: bottles.rs
                                     // strip); 1 a plastic one's feet are in its mesh, 2 more a face that runs out rather than up
  flat varying vec3 vEye, vRx, vRy, vRz;
  flat varying vec4 vAt, vHow; flat varying vec3 vFoot;
  flat varying float vRoof;
  flat varying vec3 vCase;           // in a fridge: how bright its lamps are (0: in none), how far along its shelf it stands, 1 in the second line`;

/** the painted lamps' light where it stands, read once for the whole of it in the vertex shader (materials.ts streetLight, and
 *  streetLit's terms at half, as the goods beside it take them in trade.ts), as a light that falls on it. Nothing by day */
const STREET = /* glsl */ `
  #ifdef BOTTLE_STREET
    uniform highp sampler2DArray uNightTex;
    uniform vec4 uGroundRect, uNightWin; uniform float uNight, uNightSize; uniform vec2 uLLFade;
    flat varying vec3 vStreet; flat varying vec4 vBar;
    ${BAR_LIGHT}
    ${BAR_LIT}
    vec3 bStreet(vec3 wp) {
      vec2 g = vec2((wp.x - uGroundRect.x) * uGroundRect.z, (uGroundRect.y + wp.z) * uGroundRect.w);
      if (uNight <= 0.0 || g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) return vec3(0.0);
      float k = clamp(min(min(wp.x - uNightWin.x, uNightWin.z - wp.x), min(-wp.z - uNightWin.y, uNightWin.w + wp.z)) * 8.0 / uNightSize, 0.0, 1.0);
      vec3 l = vec3(0.0);
      if (k < 1.0) l = textureLod(uNightTex, vec3(g, 1.0), 0.0).rgb * (1.0 - k);
      if (k > 0.0) l += textureLod(uNightTex, vec3(wp.xz / uNightSize, 0.0), 0.0).rgb * k;
      if (uLLFade.x > 0.0) {
        float w = l.b / max(l.r, 1e-4), own = smoothstep(0.15, 0.2, w) * (1.0 - smoothstep(0.62, 0.85, w));
        l *= mix(mix(uLLFade.y, max(uLLFade.y, 0.8), own), 1.0, smoothstep(0.8 * uLLFade.x, uLLFade.x, length(wp.xz - cameraPosition.xz)));
      }
      float y = dot(l, vec3(0.2126, 0.7152, 0.0722));
      return uNight * 0.5 * 1.9 * 3.14159265 * y * mix(vec3(y), l, 0.7);
    }
  #endif`;
const STREET_AT = /* glsl */ `
  #ifdef BOTTLE_STREET
    vec3 bWhere = (modelMatrix * vec4(aAt.xyz, 1.0)).xyz;
    vBar = barLight(aLit, bWhere);
    vStreet = bStreet(bWhere) * barWash(vBar);
  #endif`;
/** a material's part of it */
const lamplit = (m: THREE.MeshStandardMaterial, { night, room }: BottleMaps): void => { if (night) m.defines = { ...m.defines, BOTTLE_STREET: '' }; if (room) m.defines = { ...m.defines, BOTTLE_ROOM: '' }; };

/** the light round about, once a frame (src/render/tradeDrinks.ts frame): the way to the sun; what the ground gives back of its
 *  light, and whether the scene's map holds the sky alone, as the city's does (1), or all there is (0, the drinks' page) */
export const bottleAround = { uToSun: { value: new THREE.Vector3(0.3, 0.9, 0.3) }, uGroundLit: { value: new THREE.Vector4(0.3, 0.26, 0.2, 1) } };
/** set by the lights of the scene they stand in */
export function lightAround(sun: THREE.Vector3, colour: THREE.Color, intensity: number, skyAlone = true): void {
  bottleAround.uToSun.value.copy(sun);
  // (sand and swept earth, between them)
  const k = intensity * Math.max(sun.y, 0) / Math.PI;
  bottleAround.uGroundLit.value.set(0.44 * colour.r * k, 0.375 * colour.g * k, 0.29 * colour.b * k, skyAlone ? 1 : 0);
}

// The city's map holds the sky and one pale colour under it, and glass shows what stands round it more than itself. So what a
// bottle has round it is worked out for each look: under a roof the thatch or iron overhead, dark; the back wall behind; the
// eave, two posts and people outside as dark shapes before the light; the ground out there in the sun, beyond the roof's own
// shadow; the counter it stands on. The front is the stand's, whichever way a bottle is turned. In the open: the ground, and
// what stands along the horizon
const AROUND_AT = /* glsl */ `
  vec3 aSky = vec3(-1.0);
  float aPix = 0.0;                   // how far the way that is mirrored turns from one pixel to the next (0: not told)
  // how high over what it stands on; one hung by its foot, mouth down, has nothing under it
  #ifdef AROUND_BOARD
    float bStand() { return vRy.y < -0.5 ? 9.0 : max(vLoc.y, 0.0); }
  #endif
  // (which way the stand looks out from under its roof: a turn's part over the number that says there is one: 1 a dark wall
  //  behind, 2 none, 3 a pale one, 4 in a fridge)
  vec2 aFront() { float a = 6.2831853 * (vRoof - 1.0); return vec2(sin(a), -cos(a)); }
  // the light of the fridge's own lamps on something that faces that way
  vec3 aCase(vec3 n) {
    if (vCase.x <= 0.0) return vec3(0.0);
    vec2 f = aFront();
    return vCase.x * CASE_WHITE * caseLight(vec3(dot(n.xz, vec2(-f.y, f.x)), n.y, dot(n.xz, f)), vCase.y, vCase.z);
  }
  // (a lamp of the bar's shines into a fridge through its door alone: how much of it comes in, by the way to it)
  float aDoor(vec3 l) { return vCase.x > 0.0 ? smoothstep(0.25, 1.1, dot(l.xz, aFront()) / max(l.y, 0.15)) : 1.0; }
  #ifdef BOTTLE_ROOM
    // a room's light where it stands (render/lights bounce.ts: four numbers a colour, of which way the light comes), read once a pixel: what falls on
    // something that faces that way. Where nothing was baked (Low), the sky lamp's
    vec4 aHere[3]; bool aGot = false;
    vec3 aFalls(vec3 n) {
      #if defined(LL_ROOMS) && !defined(LL_ROOM_FLAT)
        if (!aGot) {
          aGot = true;
          // (of the volumes baked, the first it stands in: upstairs has its own. Read out from the shelf as far as a wall's is: glsl.ts llRoomAt)
          for (int i = 0; i < 8; i++) {
            if (float(i) >= llRooms.x) break;
            vec4 g = llRoom[i * 5 + 4], h = llRoom[i * 5 + 3]; float gap = max(0.15, 1.24 * h.x / max(g.x - 1.0, 1.0));
            vec3 p = vFoot + (viewMatrix * vec4(aFront().x * gap, 0.10, aFront().y * gap, 0.0)).xyz, q = vec3(dot(llRoom[i * 5], vec4(p, 1.0)), dot(llRoom[i * 5 + 1], vec4(p, 1.0)), dot(llRoom[i * 5 + 2], vec4(p, 1.0))), o = abs(q) - h.xyz;
            if (max(o.x, max(o.y, o.z)) > 0.05 && i + 1 < int(llRooms.x)) continue;
            vec3 t = 0.5 + (clamp(q / max(h.xyz - LL_ROOM_INSET, vec3(0.01)), -1.0, 1.0) * 0.5 + 0.5) * (g.xyz - 1.0), size = vec3(textureSize(llRoomTex, 0));
            for (int k = 0; k < 3; k++) aHere[k] = h.w * textureLod(llRoomTex, vec3(t.xy, t.z + g.w + float(k) * g.z) / size, 0.0);
            break;
          }
        }
        vec4 q = vec4(1.0, n);
        return max(vec3(dot(aHere[0], q), dot(aHere[1], q), dot(aHere[2], q)), 0.0);
      #elif NUM_HEMI_LIGHTS > 0
        return getHemisphereLightIrradiance(hemisphereLights[0], (viewMatrix * vec4(n, 0.0)).xyz);
      #else
        return vec3(1.0);
      #endif
    }
  #endif
  vec3 aMap(vec3 d, float rough) {
    #ifdef BOTTLE_ROOM
      return aFalls(d) * RECIPROCAL_PI;
    #endif
    #ifdef ENVMAP_TYPE_CUBE_UV
      return textureCubeUV(envMap, envMapRotation * d, rough).rgb * envMapIntensity;
    #else
      return vec3(0.4);
    #endif
  }
  float aHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float aNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(aHash(i), aHash(i + vec2(1.0, 0.0)), f.x), mix(aHash(i + vec2(0.0, 1.0)), aHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // how much of the shade's light comes from that side
  float aSide(vec3 n) {
    #ifdef BOTTLE_ROOM
      // (the shelf over it and its neighbours: what light there is comes in at the front)
      return max(0.30, 0.66 + 0.36 * dot(n.xz, aFront())) * (1.0 - 0.30 * max(n.y, 0.0));
    #endif
    if (uGroundLit.w < 0.5 || vRoof < 0.5) return 1.0;
    if (vRoof >= 2.0 && vRoof < 3.0) return 0.95 * (1.0 - 0.36 * max(n.y, 0.0));
    vec2 f = aFront();
    if (vRoof >= 4.0) return max(0.16, 0.36 + 0.44 * dot(n.xz, f)) * (1.0 - 0.45 * max(n.y, 0.0)) * (vCase.z > 0.5 ? 0.6 : 1.0);
    return max(0.30, 0.74 + 0.42 * dot(n.xz, f) + 0.10 * abs(n.x * f.y - n.z * f.x)) * (1.0 - 0.36 * max(n.y, 0.0));
  }
  // the soft light there is on something that faces that way: the map's and the sky lamp's, as three lights a label by them, and
  // the street's and the bar's lamps' at night
  vec3 aLamp(vec3 n) {
    #ifdef BOTTLE_ROOM
      return aMap(n, 1.0);
    #endif
    vec3 aBar = BAR_COLOUR * barRound(vBar, n);
    #if NUM_HEMI_LIGHTS > 0
      return aBar + aMap(n, 1.0) + (getHemisphereLightIrradiance(hemisphereLights[0], (viewMatrix * vec4(n, 0.0)).xyz) + vStreet) * RECIPROCAL_PI;
    #else
      return aBar + aMap(n, 1.0) + vStreet * RECIPROCAL_PI;
    #endif
  }
  vec3 bSoft(vec3 n) { return aLamp(n) * aSide(n) + aCase(n); }
  // (a can's foot turns in over what it stands on, into its own shadow)
  float tinFoot(float ny, float y) { return 1.0 - smoothstep(-0.12, -0.55, ny) * mix(0.86, 0.42, smoothstep(0.0, 0.0065, y)); }
  #ifdef BOTTLE_ROOM
  // what a shelf looks out on: the aisle and the goods across it, some light and some dark; the lit fronts of two shops or a doorway, upright and bright;
  // the ceiling's square lamps; the underside of the shelf over it; the pale back behind; its neighbours to the sides; the board it stands on
  vec3 aRoom(vec3 d, float rough) {
    vec2 f = aFront();
    float run = max(length(d.xz), 1e-3), z = dot(d.xz, f) / run, x = (d.x * f.y - d.z * f.x) / run, t = d.y / run, w = 0.012 + 0.70 * rough, fine = smoothstep(0.30, 0.06, w), u = x / max(z, 0.12);
    vec3 open_ = aMap(d, rough), ahead = aMap(vec3(f.x, 0.0, f.y), rough), c = open_;
    float shelf = floor(t * 5.0 + 9.0), n = fine > 0.0 && abs(t) < 0.62 ? aNoise(vec2(u * 6.0 + 40.0, shelf * 3.7)) : 0.0, gap = smoothstep(0.10 + w, 0.04, abs(fract(t * 5.0 + 9.0) - 0.06));
    c *= mix(1.0, mix(0.40, 1.65, smoothstep(0.40 - w, 0.62 + w, n)) * (1.0 - 0.5 * gap), fine * smoothstep(0.62, 0.45, abs(t)));
    // (as much light in all when it is dull: as it widens it pales)
    float s1 = smoothstep(0.17 + w, 0.17 - w, abs(u - 0.62)), s2 = smoothstep(0.09 + w, 0.09 - w, abs(u + 0.95)), tall = smoothstep(0.42 + w, 0.42 - w, abs(t - 0.12));
    c += ahead * tall * (7.0 * s1 * 0.17 / (0.17 + 0.5 * w) + 4.5 * s2 * 0.09 / (0.09 + 0.5 * w)) * smoothstep(0.0, 0.2, z);
    if (d.y > 0.25) {
      vec2 g = vec2(x, z) / t * 1.5, q = abs(fract(g / vec2(2.4, 2.4) + vec2(0.31, 0.12)) - 0.5) * 2.4;
      float lamp = smoothstep(0.30 + 2.0 * w, 0.30 - 0.3 * w, max(q.x, q.y)) / (1.0 + 14.0 * w);
      c += aMap(vec3(0.0, 1.0, 0.0), rough) * 16.0 * lamp * smoothstep(0.25, 0.45, d.y);
    }
    c = mix(c, open_ * vec3(0.26, 0.25, 0.24), smoothstep(1.5, 2.6, t / max(z, 0.05)));
    // (the noise only where it shows)
    float nigh = smoothstep(0.80 - w, 0.97 + w, abs(x)) * smoothstep(1.2, 0.8, abs(t));
    if (nigh > 0.0) c = mix(c, ahead * mix(vec3(0.30), vec3(0.16, 0.15, 0.14), fine > 0.0 ? fine * smoothstep(0.35, 0.65, aNoise(vec2(atan(x, z) * 7.0, 3.0))) : 0.0), nigh);
    c = mix(c, ahead * vec3(0.36, 0.355, 0.34), smoothstep(w, -w, z + 0.05));
    #ifdef AROUND_BOARD
      float b = 0.005 + 0.12 * rough;
      c = mix(c, ahead * vec3(0.42, 0.41, 0.385) * (0.55 + 0.45 * smoothstep(-0.4, 0.6, z)), smoothstep(-b, b, -0.22 * t - bStand()));
    #else
      c = mix(c, open_ * 0.5, smoothstep(w, -w, t + 0.5));
    #endif
    return c;
  }
  #endif
  vec3 aRound(vec3 d, float rough) {
    #ifdef BOTTLE_ROOM
      return aRoom(d, rough);
    #endif
    if (uGroundLit.w < 0.5) return aMap(d, rough);
    if (aSky.x < 0.0) aSky = aLamp(vec3(0.0, 1.0, 0.0));
    float w = 0.012 + 0.70 * rough, run = max(length(d.xz), 1e-3), t = d.y / run, down = max(-d.y, 0.0);
    vec3 sky = aMap(vec3(d.x, max(d.y, 0.03), d.z), rough), lit = uGroundLit.rgb + aSky * vec3(0.36, 0.31, 0.24), dim = aSky * vec3(0.27, 0.225, 0.175);
    // (what stands about out there: people, chairs, umbrellas, trees, houses; dark ones before the light, a few light ones)
    float dark = 0.0, pale = 0.0;
    if (w < 0.25 && t < 0.24 && t > -0.46) {
      vec2 q = d.xz / (abs(d.x) + abs(d.z) + 1e-4);
      float n = aNoise(vec2((d.z > 0.0 ? q.x : 2.0 - q.x) * 8.5 + 40.0, t * 6.5 + 20.0)) * 0.72 + aNoise(vec2((d.z > 0.0 ? q.x : 2.0 - q.x) * 27.0 + 9.0, t * 15.0 + 7.0)) * 0.28, e = 0.02 + 0.8 * w, there = smoothstep(0.24, 0.08, t) * smoothstep(-0.46, -0.24, t) * smoothstep(0.25, 0.10, w);
      dark = there * smoothstep(0.52 - e, 0.52 + e, n); pale = there * smoothstep(0.30 + e, 0.30 - e, n);
    }
    if (vRoof < 0.5) {
      vec3 o = mix(mix(mix(sky, lit, smoothstep(w, -w, d.y)), dim, 0.72 * dark), lit * 1.5, 0.6 * pale);
      #ifdef AROUND_BOARD
        // (close under it is what it stands on: in the sun on one side, in its own shadow on the other)
        float bo = 0.005 + 0.12 * rough, sunny = smoothstep(-0.25, 0.40, dot(d.xz, uToSun.xz) / (run * max(length(uToSun.xz), 1e-3)));
        o = mix(o, uGroundLit.rgb * vec3(0.62, 0.56, 0.50) * sunny + aSky * vec3(0.17, 0.132, 0.098), smoothstep(-bo, bo, -0.22 * t - bStand()));
      #endif
      return o;
    }
    vec3 c, over = aSky * vec3(0.115, 0.088, 0.060) + lit * 0.05;
    vec2 push = uToSun.xz * (2.4 / max(uToSun.y, 0.25));        // (which way the sun pushes the roof's shadow)
    float wall = 0.0, out_, sun, posts = 0.0;
    if (vRoof >= 2.0 && vRoof < 3.0) {
      // an umbrella or a cloth, 1.15 m up and as far out, the light coming through it, and the day all round
      out_ = smoothstep(-w, w, (0.92 * run - d.y) * 0.736);
      sun = smoothstep(-w, w, (length(d.xz * 1.15 + push * down) - 1.25 * down) / 1.7);
      c = mix(over * 1.6 + uGroundLit.rgb * 0.40, sky * 1.6, out_);
    } else {
      vec2 f = aFront();
      float z = dot(d.xz, f), x = d.x * f.y - d.z * f.x;
      // the wall behind; the roof's edges, 1.25 m up, 1.6 m out before it and 2.3 to its sides
      wall = smoothstep(-w, w, (-z * 2.3 - abs(x) * 1.5) / 2.75); out_ = smoothstep(-w, w, max((z * 1.25 - 1.6 * d.y) / 2.03, (abs(x) * 1.25 - 2.3 * d.y) / 2.62)) * (1.0 - wall);
      vec3 back = vRoof >= 3.0 ? aSky * vec3(0.31, 0.31, 0.295) : dim * 0.9;                      // (3: a shop's pale shelf, a fridge)
      if (wall > 0.0 && w < 0.3 && vRoof < 3.0) {
        // (shelves on it: their boards, and light and dark things standing on each)
        float up_ = t * 4.5 + 0.3, n = aNoise(vec2(x / max(-z, 0.05) * 8.0 + 30.0, floor(up_) * 5.3 + 2.0));
        back *= mix(1.0, mix(0.35, 1.75, smoothstep(0.36 - w, 0.64 + w, n)) * (1.0 - 0.65 * smoothstep(0.12 + w, 0.06, fract(up_))), smoothstep(0.3, 0.08, w));
      }
      // (out there it is as much brighter than in here as a day is, not as the game's shade has it)
      c = mix(mix(over, back, wall), sky * 1.6, out_);
      sun = smoothstep(-w, w, max(z * 1.15 - (1.6 - dot(push, f)) * down, abs(x * 1.15 + (push.x * f.y - push.y * f.x) * down) - 2.3 * down) / 2.2) * (1.0 - wall);
      // two posts at the eave (gone where a bottle has them a pixel or two wide: they were black scratches down every one of a row)
      posts = smoothstep(0.065 + 1.6 * w, 0.055, abs(abs(x / max(z, 0.05) * 1.55 - 0.3) - 1.15)) * step(0.05, z) * smoothstep(0.6, 0.25, rough) * smoothstep(2.3 * aPix, 6.2 * aPix + 1e-4, 0.12 + 1.6 * w);
    }
    // the ground: in the roof's shadow, and beyond it (a pale wall is right behind, down to the board)
    c = mix(c, mix(dim, lit * 1.6, sun), smoothstep(w, -w, d.y) * (vRoof >= 3.0 ? 1.0 - wall : 1.0));
    c = mix(mix(c, dim * 0.75, 0.80 * dark * (1.0 - wall)), lit * 2.1, 0.7 * pale * (1.0 - wall) * max(out_, sun));
    c = mix(c, dim * 0.45, posts);
    // the board it stands on, as far as its edge
    #ifdef AROUND_BOARD
      float b = 0.005 + 0.12 * rough;
      c = mix(c, aSky * (vRoof >= 3.0 ? vec3(0.27, 0.25, 0.21) : vec3(0.135, 0.092, 0.058)), smoothstep(-b, b, -0.22 * t - bStand()));
    #endif
    return c;
  }
  // in a fridge that is what is seen out through the door. The rest is white: its walls, what is over it and the board it stands on, with
  // the bottles next to it upright before them; and the two lamps, a finger wide and as high as the door
  vec3 bAround(vec3 d, float rough) {
    vec3 c = aRound(d, rough);
    if (vCase.x <= 0.0) return c;
    if (aSky.x < 0.0) aSky = aLamp(vec3(0.0, 1.0, 0.0));
    vec2 f = aFront();
    float run = max(length(d.xz), 1e-3), x = dot(d.xz, vec2(-f.y, f.x)) / run, z = dot(d.xz, f) / run, t = d.y / run, w = 0.012 + 0.70 * rough;
    vec3 white = vCase.x * CASE_WHITE;
    float next = smoothstep(0.42 - w, 0.58 + w, aNoise(vec2(atan(x, -z) * 4.5 + 40.0, 3.0))) * smoothstep(0.35, 0.12, w) * smoothstep(1.4, 0.7, abs(t));
    vec3 wall = white * mix(0.36, 0.13, next) + aSky * 0.14;
    #ifdef AROUND_BOARD
      float b = 0.01 + 0.12 * rough;
      wall = mix(wall, white * 0.27 + aSky * 0.12, smoothstep(-b, b, -0.30 * t - bStand()));
    #endif
    c = mix(c, wall, smoothstep(w, -w, z - 0.12));
    for (int k = 0; k < 2; k++) {
      vec2 to = vec2((k == 0 ? CASE_LAMP : -CASE_LAMP) - vCase.y, 0.09);
      float r = max(length(to), 0.05), wide = 0.007 / r, off = abs(x * to.y - z * to.x) / r;
      c += white * 7.0 * wide / (wide + 0.5 * w) * smoothstep(wide + w, max(wide - w, 0.0), off) * step(0.0, x * to.x + z * to.y) * smoothstep(0.75, 0.45, abs(t) * r) * (vCase.z > 0.5 ? 0.45 : 1.0);
    }
    return c;
  }
  #ifdef AROUND_BOARD
  // a cloudy drink before the light glows with it: its bits scatter mostly onwards, the milkier it is the less (the colour of
  // what comes through so many metres of it, and how much of all the light that is)
  vec4 aThrough(vec4 what, float run) {
    float thick = -log(1.0 - min(what.w, 0.985)) / 0.012, on = 1.0 / (1.0 + 0.75 * thick * run * mix(0.10, 1.2, smoothstep(0.84, 1.0, what.w)));
    return vec4(on * pow(max(what.rgb, vec3(1e-3)), vec3(25.0 * min(run, 0.075))), on);
  }
  // (and what that is, as soft as it comes through; behind its foot there is only what it stands on)
  // (looked down into, most of what goes on through it ends on the board)
  vec3 aBeyond(vec3 d) { return bAround(normalize(vec3(d.x, 0.10 * length(d.xz) + 1e-4, d.z)), 0.85) * mix(0.40, 1.0, smoothstep(0.0, 0.07, bStand())) * (1.0 - 0.55 * smoothstep(0.20, 0.85, -d.y / max(length(d), 1e-4))); }
  #endif`;
const AROUND = /* glsl */ `
  uniform vec3 uToSun; uniform vec4 uGroundLit;
  #ifdef BOTTLE_STREET
    flat varying vec3 vStreet; flat varying vec4 vBar;
  #else
    const vec3 vStreet = vec3(0.0); const vec4 vBar = vec4(0.0);
  #endif
  ${BAR_LIT}
  ${CASE_LIGHT}
  ${AROUND_AT}`;
/** the same for the goods' polished steel (trade.ts), that has the bar's lamps and `vRoof` declared itself */
export const AROUND_STEEL = /* glsl */ `
  uniform vec3 uToSun; uniform vec4 uGroundLit; const vec3 vStreet = vec3(0.0), vCase = vec3(0.0);
  ${CASE_LIGHT}
  ${AROUND_AT}`;
/** what three itself takes from the map, laid in after it has: the shade by the side it comes from, and the surroundings */
const AROUND_MAPS = /* glsl */ `#include <lights_fragment_maps>
  #if defined(BOTTLE_ROOM) && defined(RE_IndirectSpecular)
    vec3 aR = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, pow4(material.roughness))), viewMatrix);
    radiance = aRoom(aR, min(max(material.roughness, 0.6 * length(fwidth(aR))), 1.0));
    { vec3 aN = inverseTransformDirection(geometryNormal, viewMatrix); irradiance = aFalls(aN) * aSide(aN); }
    #undef LL_ROOMS        // (the room's light is in: not again by glsl.ts LL_ROOM_LIGHT)
  #endif
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular) && !defined(BOTTLE_ROOM)
    vec3 aR = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, pow4(material.roughness))), viewMatrix);
    float aRun = 0.6 * length(fwidth(aR));        // (over the whole pixel)
    if (uGroundLit.w > 0.5 || vCase.x > 0.0) {
      aPix = 1.67 * aRun;
      radiance = bAround(aR, min(max(material.roughness, aRun), 1.0));
      #ifdef USE_LIGHT_PROBES_GRID        // (a page that knows how open a place is has done it, but not in a fridge)
        if (vCase.x > 0.0)
      #endif
      { float aLit = aSide(inverseTransformDirection(geometryNormal, viewMatrix)); irradiance *= aLit; iblIrradiance *= aLit; }
      if (vCase.x > 0.0) irradiance += PI * aCase(inverseTransformDirection(geometryNormal, viewMatrix));
    }
  #endif
  #if defined(BOTTLE_STREET) && defined(RE_IndirectDiffuse)
    irradiance += vStreet;
    // (the bar's lamps where they are no real ones: as one, from where most of it comes, and what comes from all round)
    if (vBar.w > 0.0) {
      irradiance += PI * BAR_COLOUR * barRound(vBar, inverseTransformDirection(geometryNormal, viewMatrix));
      float aStraight = length(vBar.xyz);
      if (aStraight > 0.004) {
        IncidentLight aBulb;
        aBulb.direction = (viewMatrix * vec4(vBar.xyz / aStraight, 0.0)).xyz; aBulb.color = PI * BAR_COLOUR * aStraight; aBulb.visible = true;
        RE_Direct(aBulb, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
    }
  #endif`;

/** what stands in a mixed drink: ice, a straw, slices, leaves. Twelve things at most, three texels of its row each from 28 on
 *  (tools/trade/bottles/pack.py `contents`): its middle and how far it reaches (less than 0: it stays where it is when the drink goes
 *  down); its turn; half its sides, and what it is (0 ice, 1 a straw, 2 to 4 a slice of lime, orange, lemon, 5 a leaf of mint) */
const HOLD = /* glsl */ `
  const float ICE = 1.31;
  vec4 b24, b27;
  float bDown = 0.0;              // how far the drink stands under its full mark
  float bFine = 0.0005;           // metres a pixel
  vec3 iC, iH, iX; vec4 iQ; float iK = 0.0;        // the one last met: its middle, half its sides, the place on it (as it lies), its turn, what it is
  float iHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float iNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(iHash(i), iHash(i + vec2(1.0, 0.0)), f.x), mix(iHash(i + vec2(0.0, 1.0)), iHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // how far outside a lump a place is: a block, its edges melted round
  float iOff(vec3 p, vec3 h, out vec3 m) {
    float r = 0.20 * min(h.x, min(h.y, h.z));
    vec3 q = abs(p) - h + r;
    m = max(q, 0.0) * sign(p);
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
  }
  // (and its faces melted uneven)
  vec3 iSkin(vec3 m, vec3 p) {
    vec3 n = dot(m, m) > 1e-12 ? normalize(m) : vec3(0.0, 1.0, 0.0), q = p * 260.0 + iC * 900.0;
    return normalize(n + 0.085 * vec3(sin(q.y + 1.3 * sin(q.z)), sin(q.z * 1.1 + 1.3 * sin(q.x)), sin(q.x * 0.9 + 1.3 * sin(q.y))));
  }
  // the first of them on the way from P that is no further than most: how far, and which way it faces there
  bool bHold(vec3 P, vec3 d, inout float most, out vec3 n) {
    int many = int(b24.x + 0.5);
    bool hit = false;
    vec3 on = vec3(0.0, 1.0, 0.0);
    n = -d;
    for (int k = 0; k < 12; k++) {
      if (k >= many) break;
      vec4 c = bTab(28 + 3 * k, 0);
      if (c.w > 0.0) c.y -= bDown;
      vec3 o = P - c.xyz;
      float b = dot(o, d), D = b * b - dot(o, o) + c.w * c.w;
      if (D < 0.0) continue;
      D = sqrt(D);
      if (D - b < 0.0 || -b - D > most) continue;        // (behind, or too far)
      vec4 q = bTab(29 + 3 * k, 0), h = bTab(30 + 3 * k, 0);
      vec4 back = vec4(-q.xyz, q.w);
      vec3 p = bTurn(back, o), v = bTurn(back, d), m;
      v = mix(v, vec3(1e-6), vec3(lessThan(abs(v), vec3(1e-6))));
      float t;
      if (h.w < 0.5) {
        vec3 a = 1.0 / v, lo = -p * a - abs(a) * h.xyz, hi = -p * a + abs(a) * h.xyz;
        float z = min(hi.x, min(hi.y, hi.z)), f = 0.0;
        t = max(lo.x, max(lo.y, lo.z));
        if (t > z || t < 0.0 || t > most) continue;
        for (int j = 0; j < 5; j++) { f = iOff(p + v * t, h.xyz, m); t += f; }
        if (f > 1.5e-4 || t > most) continue;
        iX = p + v * t;
      } else {
        // (upright in its own frame, round or oval, flat at both ends)
        vec2 u = p.xz / h.xz, w = v.xz / h.xz;
        float A = dot(w, w), B = dot(u, w), E = B * B - A * (dot(u, u) - 1.0), a = 1.0 / v.y, end = -p.y * a - abs(a) * h.y;
        if (E < 0.0) continue;
        E = sqrt(E);
        t = max(end, (-B - E) / A);
        if (t > min(-p.y * a + abs(a) * h.y, (E - B) / A) || t < 0.0 || t > most) continue;
        vec3 X = p + v * t;
        // (a leaf runs to a point at both ends, its edge toothed)
        if (h.w > 4.5) { vec2 l = X.xz / h.xz; float s = 1.0 - l.y * l.y; if (abs(l.x) > s * (0.92 + 0.08 * abs(fract(l.y * 7.0) * 2.0 - 1.0)) * (0.80 - 0.20 * l.y)) continue; }
        iX = X;
        m = t > end ? vec3(X.x / (h.x * h.x), 0.0, X.z / (h.z * h.z)) : vec3(0.0, -sign(v.y), 0.0);
      }
      hit = true; most = t; on = m; iC = c.xyz; iQ = q; iH = h.xyz; iK = h.w;
    }
    if (hit) n = bTurn(iQ, iK < 0.5 ? iSkin(on, iX) : normalize(on));
    return hit;
  }
  // out of the lump of ice it is in: how far, which way that side faces, and how much milk lay on the way: the air caught in its core,
  // in streaks out from the middle, and a crack across it
  float bMelt(vec3 P, vec3 d, out vec3 n, out float milk) {
    vec4 back = vec4(-iQ.xyz, iQ.w);
    vec3 p = bTurn(back, P - iC), v = bTurn(back, d), m;
    v = mix(v, vec3(1e-6), vec3(lessThan(abs(v), vec3(1e-6))));
    vec3 a = 1.0 / v, hi = -p * a + abs(a) * iH;
    float t = min(hi.x, min(hi.y, hi.z));
    for (int j = 0; j < 4; j++) t -= iOff(p + v * t, iH, m);
    t = max(t, 0.0);
    n = bTurn(iQ, iSkin(m, p + v * t));
    milk = 0.0;
    float seed = iC.x * 731.0 + iC.y * 417.0;
    for (int j = 0; j < 3; j++) {
      vec3 u = (p + v * t * (0.2 + 0.3 * float(j))) / iH;
      float r = length(u), e = atan(u.z, u.x), f = u.y / max(r, 1e-3);
      // (needles as fine as a hair, in a fog that is thickest in the middle)
      float s = iNoise(vec2(e * 7.0 + seed, f * 8.0)) * 0.40 + iNoise(vec2(e * 19.0 - seed, f * 21.0 + r)) * 0.35 + iNoise(vec2(e * 47.0, f * 43.0 + r * 3.0)) * 0.25;
      milk += (1.0 - smoothstep(0.0, 0.92, r)) * (0.34 + 2.3 * smoothstep(0.42, 0.86, s)) + 0.05;
    }
    milk *= t / 0.020 / 3.0;
    vec3 c = normalize(vec3(sin(seed), 0.35 * cos(seed * 1.7), cos(seed * 1.3)));
    float g = dot(c, v), x = (0.25 * iH.x * sin(seed * 2.1) - dot(c, p)) / (abs(g) < 1e-3 ? 1e-3 : g);
    if (x > 0.0 && x < t) {
      vec3 X = p + v * x;
      float e = iNoise(X.yz * 160.0 + seed), f = iNoise(X.yz * 700.0 - seed) * 0.6 + iNoise(X.xz * 1900.0) * 0.4;
      milk += 0.42 * smoothstep(0.50, 0.62, e) * (0.35 + 0.65 * f) / max(abs(g), 0.40);
    }
    return t;
  }
  // the colour of a thing there that is not ice
  vec3 bHue() {
    if (iK < 1.5) {
      // (paper, striped round)
      float f = abs(fract(iX.y / max(b27.w, 1e-3) + atan(iX.x, iX.z) / 6.2831853) * 2.0 - 1.0);
      return b27.w > 0.0 ? mix(vec3(0.84, 0.82, 0.76), b27.rgb, smoothstep(-0.12, 0.12, f - 0.5)) : b27.rgb;
    }
    vec2 u = iX.xz / iH.xz;
    float r = length(u), a = atan(u.y, u.x), sharp = smoothstep(0.0014, 0.0004, bFine);
    if (iK > 4.5) {
      // (a leaf: a pale rib down it, veins off it, puffed between them)
      float rib = smoothstep(0.10, 0.03, abs(u.x)), vein = abs(fract(u.y * 4.5 - abs(u.x) * 1.6) - 0.5);
      return mix(vec3(0.045, 0.165, 0.020), vec3(0.17, 0.36, 0.065), max(0.8 * rib, 0.45 * smoothstep(0.12, 0.02, vein) * sharp) + 0.22 * vein);
    }
    vec3 flesh = iK < 2.5 ? vec3(0.50, 0.62, 0.115) : iK < 3.5 ? vec3(0.93, 0.36, 0.018) : vec3(0.90, 0.68, 0.10);
    vec3 rind = iK < 2.5 ? vec3(0.060, 0.205, 0.016) : iK < 3.5 ? vec3(0.86, 0.235, 0.010) : vec3(0.86, 0.60, 0.035);
    vec3 pith = iK < 2.5 ? vec3(0.76, 0.82, 0.52) : vec3(0.88, 0.80, 0.58);
    if (abs(iX.y) < 0.97 * iH.y) return rind;
    float f = abs(fract(a * 9.0 / 6.2831853 + 0.10 * sin(a * 2.0)) - 0.5), skin = max(smoothstep(0.80, 0.86, r), max(smoothstep(0.13, 0.08, r), smoothstep(0.5 - 0.055 / max(r, 0.12), 0.5 - 0.020 / max(r, 0.12), f)));
    float sac = iNoise(vec2(a * 17.0, r * 4.0)) * 0.6 + iNoise(vec2(a * 39.0, r * 9.0)) * 0.4;
    return mix(mix(flesh * (0.72 + 0.56 * mix(0.5, sac, sharp)), pith, skin), rind, smoothstep(0.92, 0.95, r));
  }`;

const TRACE = /* glsl */ `
  // ------------------------------------------------------------ what it is made of
  vec4 b0, b1, b2, b3, b4, b5, b6, b7, b15, b16, b17, b20, b21;
  bool bRoundOne, bThin;
  // (a shop's shelf holds sealed ones only: nothing stands in them, none is poured, none has a head or a handle. Left out before the
  //  compiler sees it, what a mixed drink needs costs them nothing)
  #ifdef BOTTLE_SHUT
    #define bOpen false
    #define B_HOLDS false
    #define B_FOAM 0.0
    #define B_ICE(s) false
    #define B_GRIPPED false
  #else
    bool bOpen;
    #define B_HOLDS (b24.x > 0.5)
    #define B_FOAM b7.w
    #define B_ICE(s) ((s) == 3)
    #define B_GRIPPED (part == 4)
  #endif
  vec3 bUp;                       // up, in its own frame
  float bLevel;                   // how high its drink stands along that
  const float GL = 1.52, WA = 1.35, CURL = 0.0024;
  float bHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float bNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // how far a head of foam hangs into its drink, by where round the wall
  #define FROTH(a) (0.0004 * bNoise(vec2((a) * 21.0, 3.0)) + 0.0004 * bNoise(vec2((a) * 80.0, 9.0)))
  // bubbles side by side: how far from the film between two, which one, how far from its middle
  vec3 bCells(vec2 p) {
    vec2 i = floor(p), f = p - i; float d0 = 9.0, d1 = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(float(x), float(y)), o = c + 0.5 + 0.40 * (2.0 * vec2(bHash(i + c), bHash(i + c + 31.7)) - 1.0) - f;
      float d = dot(o, o);
      if (d < d0) { d1 = d0; d0 = d; id = bHash(i + c + 5.3); } else if (d < d1) d1 = d;
    }
    return vec3(sqrt(d1) - sqrt(d0), id, sqrt(d0));
  }
  // how far outside a wall a place is (w 0: the outside, 1: the hollow), and which way that grows
  float bField(vec3 p, int w, out vec3 g) {
    vec4 a = bHalf(p.y, b0.x, 0.0);
    float ra = w == 0 ? a.x : a.y, sa = w == 0 ? a.z : a.w;
    if (bRoundOne) { float l = max(length(p.xz), 1e-5); g = vec3(p.x / l, -sa, p.z / l); return l - ra; }
    vec4 b = bHalf(p.y, b0.x, 1.0);
    float rb = w == 0 ? b.x : b.y, sb = w == 0 ? b.z : b.w, n = 2.0 + (b1.y - 2.0) * smoothstep(b1.z, b1.w, a.x);
    vec2 q = max(abs(p.xz) / vec2(ra, rb), vec2(1e-4)), u = pow(q, vec2(n - 1.0));
    float m = u.x * q.x + u.y * q.y, S = pow(m, 1.0 / n), c = S / m;
    g = ra * c * vec3(u.x / ra * sign(p.x), -(u.x * q.x * sa / ra + u.y * q.y * sb / rb), u.y / rb * sign(p.z));
    return ra * (S - 1.0);
  }
  // out through a wall from inside it: from the round upright of its own width here (a neck's), else of the one that holds it all,
  // then along the ray to the wall, always between the last place inside and the first outside: at a shoulder a step alone can
  // land far behind it (2.4 looks a ray, wrong for 0.4 % of them; five plain steps were wrong for 3.3 %: black bits in necks)
  float bLeave(vec3 P, vec3 d, int w, out vec3 g) {
    float A = dot(d.xz, d.xz), B = dot(P.xz, d.xz), C = dot(P.xz, P.xz), R = w == 0 ? b21.x : b21.y;
    float lo = 0.0, hi = A > 1e-7 ? (-B + sqrt(max(B * B - A * (C - R * R), 0.0))) / A : 1.0, t = hi;
    vec4 h = bHalf(P.y, b0.x, 0.0);
    if (A > 1e-7 && (bRoundOne || h.x < b1.z)) { float r = w == 0 ? h.x : h.y; t = clamp((-B + sqrt(max(B * B - A * (C - r * r), 0.0))) / A, 0.0, hi); }
    for (int i = 0; i < 8; i++) {
      float f = bField(P + d * t, w, g), s = dot(g, d), n = t - f / max(s, 1e-4);
      if (abs(f) < 5e-6 && s > 0.0) break;        // (on it and going out; going in is where it came from: a wine glass's foot)
      if (f > 0.0 && (s > 0.0 || t > 2e-4)) hi = t; else lo = t;
      t = s > 0.02 && n > lo && n < hi ? n : 0.5 * (lo + hi);
    }
    if (dot(g, d) < 0.02) g = d;
    return max(t, 0.0);
  }
  // a shallow dome, y = y0 + p (1 - (rho / R)^2)
  float bDome(vec3 P, vec3 d, float y0, float p, float R) {
    float k = p / (R * R), A = k * dot(d.xz, d.xz), B = d.y + 2.0 * k * dot(P.xz, d.xz), C = P.y - y0 - p + k * dot(P.xz, P.xz);
    if (A < 1e-7) { float t = -C / (abs(B) < 1e-6 ? 1e-6 : B); return t > 1e-6 ? t : 1e3; }
    float D = B * B - 4.0 * A * C;
    if (D < 0.0) return 1e3;
    float q = -0.5 * (B + (B < 0.0 ? -1.0 : 1.0) * sqrt(D)), t0 = q / A, t1 = C / (abs(q) < 1e-9 ? 1e-9 : q), lo = min(t0, t1), hi = max(t0, t1);
    return lo > 1e-6 ? lo : hi > 1e-6 ? hi : 1e3;
  }
  vec3 bDomeN(vec3 P, float p, float R) { float k = 2.0 * p / (R * R); return normalize(vec3(k * P.x, 1.0, k * P.z)); }
  // from the glass into the hollow, by its side or up through its floor (g out of the hollow)
  bool bInto(vec3 P, vec3 d, float most, out float t, out vec3 g) {
    float f = 0.0;
    t = 0.0;
    bool side = true;
    for (int i = 0; i < 5; i++) {
      f = bField(P + d * t, 1, g);
      float s = dot(g, d);
      if (s > -0.015 || i == 0 && f < 0.0) { side = false; break; }      // (going away from it, or under its floor)
      t -= f / s;
      if (t > most) { side = false; break; }
    }
    if (side && f < 4e-4) {
      t = max(t, 0.0);
      vec3 Q = P + d * t;
      if (Q.y < b0.x && Q.y > b0.z + b17.w * (1.0 - dot(Q.xz, Q.xz) / (b21.y * b21.y))) return true;
    }
    if (d.y > 0.0) {
      vec3 h;
      t = bDome(P, d, b0.z, b17.w, b21.y);
      vec3 Q = P + d * t;
      if (t < most && Q.y < b0.z + b17.w + 0.002 && bField(Q, 1, h) < 0.0) { g = -bDomeN(Q, b17.w, b21.y); return true; }
    }
    return false;
  }

  // ------------------------------------------------------------ its labels
  // which way round it a place is, and how far that is from the middle of its front along the wall
  float bRoundTo(vec3 P) { return bRoundOne ? atan(P.x, -P.z) : atan(P.x / bHalf(P.y, b0.x, 0.0).x, -P.z / bHalf(P.y, b0.x, 1.0).x); }
  float bArc(float a, float r) {
    float f = min(abs(a) / 3.14159265, 1.0) * 63.0, i = min(floor(f), 62.0);
    return sign(a) * r * mix(bTab(64 + int(i), 0).x, bTab(65 + int(i), 0).x, f - i);
  }
  // label k at a place: 0..1 across it and down it, and its sheet
  bool bLabelAt(int k, float arc, float whole, float y, out vec2 f, out vec4 uv, out float layer) {
    vec4 q = bTab(9 + 2 * k, 0);
    if (q.y <= 0.0) return false;
    if (k == 1) arc -= (arc < 0.0 ? -1.0 : 1.0) * whole;
    // (a wrap that shows its picture more than once: one of them faces front; its seam is between two, not down the middle of one)
    float times = floor(q.x / 16.0);
    if (mod(times, 2.0) < 0.5) arc += arc > whole * (1.0 - 1.0 / times) ? whole * (1.0 / times - 2.0) : whole / times;
    f = vec2(0.5 - arc / q.y, (q.w - y) / (q.w - q.z));
    if (f.x < 0.0 || f.x > 1.0 || f.y < 0.0 || f.y > 1.0) return false;
    uv = bTab(8 + 2 * k, 0); layer = mod(q.x, 16.0);
    f.x = fract(f.x * times * 0.99999);
    return true;
  }

  // ------------------------------------------------------------ the water a cold one draws out of the air
  const float WET_M = 0.24, WET = 1.33;
  // its picture's place for a spot this far round (rad, or the squared ones' way) and this high; one piece round the body, one
  // round the neck, and thin where they meet and at the seam behind, so no drop is cut
  vec3 bWetAt(float a, float y, float r, out float squeeze) {
    float k = r / b2.w, R = k > 0.66 ? b2.w : 0.46 * b2.w, h = dot(vec3(0.0, y, 0.0), bUp) - bLevel;
    squeeze = R / max(r, 1e-4);
    float on = vHow.y * mix(0.42, 1.0, smoothstep(0.030, -0.006, h)) * step(0.02, vHow.x);
    on *= smoothstep(0.0, 0.03, abs(k - 0.66)) * smoothstep(0.0, 0.0022, (3.14159265 - abs(a)) * r);
    return vec3(vec2(-bArc(a, R), -y) / WET_M + vHow.z * vec2(7.31, 3.77), on);
  }
  // how it leans there (to the right, up), how much of a drop it is, and the mist
  vec4 bWater(vec4 w, float on, float far) {
    float drop = smoothstep(-far, 0.03 + far, w.b - (1.0 - on)) * smoothstep(0.02, 0.06, w.b);
    return vec4((w.xy * 255.0 - 128.0) / 127.0 * drop, drop, w.a * smoothstep(0.05, 0.70, on));
  }
  vec3 bBead(vec3 n, vec2 s) {
    vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-6, 0.0, 0.0));
    return normalize(n * sqrt(max(1.0 - dot(s, s), 0.05)) + u * s.x + cross(n, u) * s.y);
  }

  // ------------------------------------------------------------ the way through
  vec3 bQ, bD, bCard, bCardN, bN2;
  float bWetLod = 0.0, bWetFar = 0.0, bWetLen, bGlassLen, bLeft, bNear = 0.0;        // (bNear: the glass this side of its drink)
  float bLeg = 0.0;               // how far through the drink to the first wall it meets
  float bCurl = 1.0;              // how much of the drink's curl at the wall is drawn: none once it is thinner than the pixels
  vec3 bInP;                      // where it first came into the drink
  float bIceBy;                   // the light its ice let by; what its ice gave back of the light, by colour
  vec3 bIceLit;
  int bIceAt;                     // 0 no ice on the way, 1 ice before any drink, 2 some of the drink before it
  int bEnd;                       // 0 out into the world, 1 on the back of a label, 2 on what it stands on, 3 under the cap, 4 foam, 5 lost
  bool bBack(vec3 P, vec3 n) {
    float r = bHalf(P.y, b0.x, 0.0).x, a = bArc(bRoundTo(P), r), whole = bArc(3.14159265, r), layer;
    vec2 f; vec4 uv;
    for (int k = 0; k < 3; k++) if (bLabelAt(k, a, whole, P.y, f, uv, layer)) {
      vec4 ink = textureLod(uInk, vec3(uv.xy + f * uv.zw, layer), 2.5);
      if (ink.a > 0.5) {
        // (paper from behind: its own white, the ink showing through; film: the ink's own back)
        bCard = b15.y > 0.5 && b15.y < 1.5 ? mix(vec3(0.62), ink.rgb, 0.55) : b15.y > 1.5 && b15.y < 2.5 ? mix(vec3(0.75), ink.rgb, 0.4) : mix(vec3(0.60, 0.57, 0.50), ink.rgb, 0.18);
        bCardN = n; bEnd = 1; bQ = P;
        return true;
      }
    }
    return false;
  }
  float bGone(float c) { return 0.04 + 0.96 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
  // out into the air: through the water on the far side, if there is any (from a glass or a drink of this strength)
  vec3 bOut(vec3 P, vec3 n, vec3 d, vec3 r, float ior) {
    if (vHow.y < 0.05) return r;
    float q, rr = bHalf(P.y, b0.x, 0.0).x;
    vec3 at = bWetAt(bRoundTo(P), P.y, rr, q);
    vec4 w = bWater(textureLod(uWetTex, at.xy, bWetLod), at.z, bWetFar);
    bLeft *= 1.0 - 0.30 * w.w;
    if (w.z < 0.05) return r;
    vec3 t = refract(d, -n, ior / WET), o = refract(t, -bBead(n, w.xy), WET);
    if (dot(o, o) < 0.5) { bLeft *= 1.0 - 0.6 * w.z; return r; }
    return normalize(mix(r, o, w.z));
  }
  void bTrace(vec3 P, vec3 d, int st) {
    bWetLen = bGlassLen = bLeg = 0.0; bLeft = bIceBy = 1.0; bIceLit = vec3(0.0); bIceAt = B_ICE(st) ? 1 : 0; bEnd = 5; bN2 = vec3(0.0); bInP = st == 1 ? P : vec3(0.0, -1.0, 0.0);
    vec3 g, n, r;
    float foam = B_FOAM * step(0.02, vHow.x);
    int back = 0;
    for (int e = 0; e < 18; e++) {
      if (back > 2 || e > 8 && !B_HOLDS) break;
      if (B_ICE(st)) {
        // ---- in a lump of ice: no drink on the way, its own milk instead
        float milk, t = bMelt(P, d, n, milk);
        P += d * t;
        if (milk > 0.003) {
          float by = exp(-milk);
          bIceLit += bIceBy * (1.0 - by) * pow(max(b3.rgb, vec3(1e-3)), vec3(bWetLen / 0.05));
          bIceBy *= by;
        }
        float h = dot(P, bUp) - bLevel;
        if (foam > 0.0 && h > 0.0 && h < foam) { bEnd = 4; bQ = P; bCardN = n; return; }
        bool wet = h < 0.0 && vHow.x > 0.02;
        r = refract(d, -n, wet ? ICE / WA : ICE);
        if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P -= n * 3e-5; continue; }
        d = r; P += n * 3e-5; st = wet ? 1 : 2;
        if (wet && bInP.y < 0.0) { bInP = P; bNear = bGlassLen; }
        continue;
      }
      if (st == 0) {
        // ---- in the glass
        float t = bLeave(P, d, 0, g), top = d.y > 1e-5 ? max(b0.x - P.y, 0.0) / d.y : 1e3, foot = d.y < 0.3 ? min(bDome(P, d, 0.0, b17.z, b20.z), d.y < -1e-5 ? max(P.y - 0.0004, 0.0) / -d.y : 1e3) : 1e3, ti;
        vec3 gi;
        float most = min(t, min(top, foot));
        if (bInto(P, d, e == 0 && most < 2e-4 ? 0.05 : most, ti, gi)) {
          P += d * ti; bGlassLen += ti;
          n = normalize(gi);
          float h = dot(P, bUp) - bLevel;
          if (foam > 0.0 && h > -FROTH(atan(P.x, -P.z)) && h < foam) { bEnd = 4; bQ = P; bCardN = n; return; }
          bool wet = h < 0.0 && vHow.x > 0.02;
          r = refract(d, n, wet ? GL / WA : GL);
          if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P += n * 2e-5; if (!wet && bN2 == vec3(0.0)) bN2 = n; continue; }
          if (!wet && bN2 == vec3(0.0)) { bN2 = n; bLeft *= 1.0 - bGone(-dot(r, n)); }
          // where the drink climbs the wall: a thin curl of it, seen edge on
          if (!wet && h < CURL && bCurl > 0.0 && vHow.x > 0.02 && foam <= 0.0) {
            float c = 1.35 * h / CURL;
            vec3 m = normalize(bUp * cos(c) - normalize(vec3(n.x, 1e-5, n.z)) * sin(c)), i_ = refract(d, n, GL / WA), o = refract(i_, -m, WA);
            if (dot(o, o) > 0.5) r = normalize(mix(r, o, bCurl));
            else if (bCurl > 0.5) { back++; d = reflect(i_, m); st = 1; P -= n * 2e-5; bLeg = 0.02; continue; }        // (a milky one's curl looks as the rest of it does)
          }
          d = r; P -= n * 2e-5; st = wet ? 1 : 2;
          if (wet && bInP.y < 0.0) { bInP = P; bNear = bGlassLen; }
          continue;
        }
        P += d * most; bGlassLen += most;
        if (most == top) {
          if (!bOpen && vHow.w < 0.5) { bEnd = 3; bQ = P; bD = d; return; }
          // (no cap on it: out through its rim, or down again within the wall)
          n = vec3(0.0, 1.0, 0.0); r = refract(d, -n, GL);
          if (dot(r, r) < 0.5) { back++; d.y = -d.y; P.y -= 2e-5; continue; }
          bEnd = 0; bQ = P; bD = r; bLeft *= 1.0 - bGone(dot(r, n));
          return;
        }
        if (most == foot) {
          n = bDomeN(P, b17.z, b20.z);
          r = refract(d, n, GL);
          if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P += n * 2e-5; continue; }
          bEnd = 2; bQ = P; bD = r; bLeft *= 1.0 - bGone(-dot(r, n));
          return;
        }
        n = normalize(g);
        if (bBack(P, n)) return;
        r = refract(d, -n, GL);
        if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P -= n * 2e-5; continue; }
        bEnd = 0; bQ = P; bLeft *= 1.0 - bGone(dot(r, n)); bD = bOut(P, n, d, r, GL);
        return;
      }
      // ---- in the hollow: 1 in the drink, 2 in the air over it
      float du = dot(d, bUp), h = bLevel + (st == 2 ? foam : 0.0) - dot(P, bUp), face = vHow.x > 0.02 && abs(du) > 1e-5 ? h / du : -1.0;
      float far = 1e3;
      bool met = B_HOLDS && bHold(P, d, far, n);
      if (met && !(face > 2e-6 && face < far)) {
        // (something stands in it)
        P += d * far;
        if (st == 1) { bWetLen += far; if (bLeg <= 0.0) bLeg = far; }
        if (iK > 0.5) { bCard = bHue(); bCardN = n; bEnd = 1; bQ = P; return; }
        if (st == 2) { bLeft *= 1.0 - bGone(-dot(n, d)); if (bN2 == vec3(0.0) || back == 0) bN2 = n; }
        if (bIceAt == 0) bIceAt = bWetLen > 0.0 ? 2 : 1;
        d = refract(d, n, (st == 1 ? WA : 1.0) / ICE); P -= n * 3e-5; st = 3;
        continue;
      }
      float t = met ? far : bLeave(P, d, 1, g), top = d.y > 1e-5 ? max(b0.x - P.y, 0.0) / d.y : 1e3, low = d.y < 0.3 ? bDome(P, d, b0.z, b17.w, b21.y) : 1e3;
      float most = min(t, min(top, low));
      if (face > 2e-6 && face < most) {
        P += d * face;
        if (st == 1) { bWetLen += face; if (bLeg <= 0.0) bLeg = face; }
        if (foam > 0.0) { bEnd = 4; bQ = P; bCardN = st == 1 ? -bUp : bUp; return; }
        // (its face curls up at the wall)
        vec3 gw;
        float w = bField(P, 1, gw), c = 1.3 * bCurl * exp(w / 0.0016);
        n = normalize(bUp - c * vec3(gw.x, 0.0, gw.z) / max(length(gw.xz), 1e-4));
        if (dot(n, d) > 0.0) { n = -n; if (st == 2) bLeg = 0.02; }
        r = refract(d, n, st == 1 ? WA : 1.0 / WA);
        if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P += n * 2e-5; continue; }
        d = r; P -= n * 2e-5; st = 3 - st;
        if (st == 1 && bInP.y < 0.0) { bInP = P; bNear = bGlassLen; }
        continue;
      }
      P += d * most;
      if (st == 1) { bWetLen += most; if (bLeg <= 0.0) bLeg = most; }
      float ior = st == 1 ? WA : 1.0;
      if (most == top) { bEnd = bOpen || vHow.w > 0.5 ? 0 : 3; bQ = P; bD = d; return; }
      if (most == low) {
        n = bDomeN(P, b17.w, b21.y);
        if (bThin && bOpen) {
          // (a cup's flat floor)
          r = refract(d, n, ior);
          if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P += n * 2e-5; continue; }
          bQ = P; bEnd = 2; bD = r; bLeft *= 1.0 - bGone(-dot(r, n));
          return;
        }
        if (bThin) {
          // (the feet of a plastic one, each a lens of its own)
          float a = atan(P.x, -P.z) * b17.x;
          n = normalize(n + 0.55 * sin(a) * vec3(-P.z, 0.0, P.x) / max(length(P.xz), 0.006) + 0.3 * vec3(P.x, 0.0, P.z) / b21.y);
          r = refract(d, n, ior);
          bQ = P;
          if (dot(r, r) < 0.5) { bEnd = 0; bD = normalize(reflect(d, n) + vec3(0.0, 0.25, 0.0)); bLeft *= 0.8; return; }
          bEnd = 2; bD = r;
          return;
        }
        r = refract(d, n, ior / GL);
        if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P += n * 2e-5; continue; }
        d = r; P -= n * 2e-5; st = 0;
        continue;
      }
      n = normalize(g);
      if (bThin) {
        if (bBack(P, n)) return;
        r = refract(d, -n, ior);
        if (dot(r, r) < 0.5) { back++; d = reflect(d, n); P -= n * 2e-5; continue; }
        bEnd = 0; bQ = P; bLeft *= 1.0 - bGone(dot(r, n)); bD = bOut(P, n, d, r, ior);
        return;
      }
      r = refract(d, -n, ior / GL);
      if (dot(r, r) < 0.5) r = d;
      if (st == 2) bLeft *= 1.0 - bGone(dot(d, n));
      d = r; P += n * 2e-5; st = 0;
    }
    bQ = P; bD = d; bLeft *= 0.85;
  }

  // ------------------------------------------------------------ a mug's handle
  // through a bent rod of glass from a place on it (a share s up it, so far round), straight as it is there: its far side (N out of it)
  bool bRod(float s, float turn, inout vec3 P, inout vec3 d, out vec3 N, out float len) {
    vec2 C, T, w, p = vec2(cos(turn), sin(turn));
    bGrip(s, C, T, w);
    vec3 M = vec3(T.y, -T.x, 0.0), L = vec3(T, 0.0);
    float on = 0.0;
    len = 0.0; N = M;
    for (int i = 0; i < 4; i++) {
      vec2 r = vec2(dot(d, M) / w.x, d.z / w.y);
      float t = clamp(-2.0 * dot(p, r) / max(dot(r, r), 1.0), 0.0, 0.05);
      p = normalize(p + r * t); len += t; on += dot(d, L) * t;
      N = normalize(M * (p.x / w.x) + vec3(0.0, 0.0, p.y / w.y));
      vec3 o = refract(d, -N, GL);
      if (dot(o, o) > 0.5) { P = vec3(C, 0.0) + M * (p.x * w.x) + vec3(0.0, 0.0, p.y * w.y) + L * on; d = o; return true; }
      d = reflect(d, N);
    }
    return false;
  }
  // the mug itself, met from outside
  bool bMeet(vec3 P, vec3 d, out float t, out vec3 g) {
    float A = dot(d.xz, d.xz), B = dot(P.xz, d.xz), C = dot(P.xz, P.xz) - b21.x * b21.x, D = B * B - A * C, f = 1.0;
    t = 0.0; g = d;
    if (A < 1e-6 || D < 0.0 || B > 0.0) return false;
    t = max((-B - sqrt(D)) / A, 0.0);
    for (int i = 0; i < 4; i++) {
      vec3 Q = P + d * t;
      if (Q.y < 0.0 || Q.y > b0.x) return false;
      f = bField(Q, 0, g);
      float s = dot(g, d);
      if (s > -0.02) return false;
      t = max(t - f / s, 0.0);
    }
    return abs(f) < 1e-3;
  }`;

const LOOK = /* glsl */ `
  // ------------------------------------------------------------ what lies beyond
  vec3 bW(vec3 d) { return vRx * d.x + vRy * d.y + vRz * d.z; }
  // (from the foot's place before the eye: the city's coordinates run to 20 km, where a float knows a place to a millimetre)
  vec4 bShot(vec3 w, float lod) {
    vec3 v = vFoot + mat3(viewMatrix) * (w - vAt.xyz);
    if (v.z > -0.01 || uBackLit.x < 0.5) return vec4(0.0);
    vec2 u = (v.xy * uBackEye.xy / -v.z - uBackEye.zw) * 0.5 + 0.5, m = smoothstep(vec2(0.0), vec2(0.07), u) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - u);
    return vec4(BSCENE(textureLod(uBack, u, lod).rgb), m.x * m.y);
  }
  // (the lod it is given is for what is endlessly far: of a shelf's back close behind, a pixel sees less the further the eye stands,
  //  and at night all but that shelf is dark. Not on a bar's boards: there it broke the light in the bottles' feet into specks)
  float bLod(float lod, float far) { if (vRoof < 3.0) return lod; far = max(far, 0.01); return max(lod + log2(far / (far + max(-vFoot.z, 0.0))), 0.0); }
  // what the lamps put on the pale back of a shop's shelf
  vec3 bWallLit = vec3(0.0), bFrontV = vec3(0.0);
  // from a place on its skin, that way: where it meets what the bottle stands on, else far off; a shop's shelf and a fridge have
  // their pale back a hand behind it, and clean glasses on a bar's shelf its wall or mirror (taken as far off, an empty
  // glass's least unevenness moved what is seen through it by centimetres: wavy streaks, as of crumpled film)
  vec3 bSeen(vec3 q, vec3 d, float rough, float lod) {
    #ifndef BOTTLE_SHUT
      vec3 e = bAround(d, rough);
    #else
      vec3 e = vec3(0.0);
    #endif
    float far = 3.0, down = (vAt.y - q.y) / min(d.y, -1e-4);
    if (d.y < -0.002 && down < far && vRy.y > -0.5) far = max(down, 0.0);
    if (vWall > 0.0) {
      vec2 f = aFront();
      float z = -dot(d.xz, f);
      if (z > 0.01) far = min(far, max((vWall + dot(q.xz - vAt.xz, f)) / z, 0.0));
      if (vRoof >= 3.0) e += bWallLit * vec3(0.159, 0.156, 0.153) * smoothstep(0.0, 0.3, z);
    }
    vec4 s = bShot(q + d * far, bLod(lod, far));
    #ifdef BOTTLE_SHUT
      // (the room round it is worked out only where the picture of what is behind has none: at the screen's edge)
      if (s.a >= 1.0) return s.rgb;
      e += bAround(d, rough);
    #endif
    return mix(e, s.rgb, s.a);
  }
  // what the lamps do beyond three's own part: seen through it, on a cloudy drink, on a label from behind
  vec3 bCoatV = vec3(0.0), bCoat = vec3(0.0), bGlint = vec3(0.0), bInto_ = vec3(0.0), bFrom_ = vec3(0.0), bBehindLit = vec3(0.0), bSecond = vec3(0.0), bOutV = vec3(0.0), bCardV = vec3(0.0), bN2V = vec3(0.0);
  float bWide = 0.0012;`;

const DIRECT = /* glsl */ `
  void RE_Direct_Bottle(const in IncidentLight L_, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
    IncidentLight L = L_;
    if (vCase.x > 0.0) L.color *= aDoor(inverseTransformDirection(L_.direction, viewMatrix));
    RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
    if (bEnd == 0) {
      float c = 1.0 - dot(L.direction, bOutV);
      bGlint += L.color * min(0.55 * exp(-c / bWide) / (B_2PI * bWide) + 0.16 * exp(-c / 0.02) / (B_2PI * 0.02), 14.0);
    } else bBehindLit += L.color * (0.22 * max(dot(L.direction, bCardV), 0.0) + 0.45 * max(-dot(L.direction, bCardV), 0.0));
    if (vRoof >= 3.0) {
      float far = 1.0 + 0.0625 * sqrt(max(L.color.r, max(L.color.g, L.color.b)));      // (as RE_Direct_Plain has it)
      bWallLit += L.color * max(dot(L.direction, bFrontV), 0.0) / (far * far);
    }
    float nl = dot(L.direction, gn);
    bInto_ += L.color * (max(nl * 0.8 + 0.2, 0.0) + 0.14 * max(-nl, 0.0)); bFrom_ += L.color * max(-nl, 0.0);
    if (dot(bCoatV, bCoatV) > 0.5) {
      float a = 1.0 - max(dot(bCoatV, normalize(L.direction + gv)), 0.0);
      bCoat += L.color * max(dot(L.direction, bCoatV), 0.0) * 0.5 * exp(-a / 0.0022);
    }
    if (dot(bN2V, bN2V) > 0.5) {
      vec3 h = normalize(L.direction + gv);
      float a = 1.0 - max(dot(bN2V, h), 0.0);
      bSecond += L.color * max(dot(L.direction, bN2V), 0.0) * min(0.030 * exp(-a / 0.0011) / 0.0035, 3.0);
    }
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Bottle
#define LL_WHOLE`;

/** where the pixel is on the bottle and what covers it there: label, scuffs, cap */
const SKIN = /* glsl */ `
  bR = int(vAt.w + 0.5);
  vLoc = vPos;
  b0 = bTab(0, 0); b1 = bTab(1, 0); b2 = bTab(2, 0); b3 = bTab(3, 0); b4 = bTab(4, 0); b5 = bTab(5, 0); b6 = bTab(6, 0); b7 = bTab(7, 0);
  b15 = bTab(15, 0); b16 = bTab(16, 0); b17 = bTab(17, 0); b20 = bTab(20, 0); b21 = bTab(21, 0);
  bRoundOne = b1.x > 0.999 && b1.y < 2.05; bThin = b15.w > 0.5;
  #ifndef BOTTLE_SHUT
    bOpen = b17.y > 0.5;
  #endif
  bUp = vec3(vRx.y, vRy.y, vRz.y);
  int part = int(vTSP.z + 0.5);
  vec3 bV = normalize(vPos - vEye);                                 // the way the eye looks
  if (part == 0 && bRoundOne && vTSP.y > bTab(97, 0).y && (b17.x < 0.5 || vPos.y > 0.034)) { vec4 h = bHalf(vPos.y, b0.x, 0.0); vLoc = bOnto(vPos, bV, h); }
  else if (part == 0 && !bRoundOne && vTSP.y > bTab(97, 0).y && vGap.z < 1.5) {
    // (one with corners: along the look to its true wall. Where the glass is thin the mesh lay in its hollow, and the look went by the
    // drink. Not on the flat of its lip: that is no wall)
    for (int i = 0; i < 2; i++) {
      vec3 g; float f = bField(vLoc, 0, g), c = dot(g, bV);
      if (c > -0.06) break;
      vLoc -= bV * clamp(f / c, -0.004, 0.004);
    }
  }
  {
    float lean = clamp(bUp.y, -1.0, 1.0), f = (1.0 - lean) * 0.5 * 31.0, i = min(floor(f), 30.0);
    float full = mix(bTab(64 + int(i), 2).x, bTab(65 + int(i), 2).x, f - i), least = b0.z * lean - 0.9 * b2.w * sqrt(max(0.0, 1.0 - lean * lean));
    bLevel = mix(least, full, vHow.x);
  }
  b24 = bTab(24, 0);
  {
    // (what has sunk under the rest, in wisps)
    vec4 lo = bTab(25, 0), gives = bTab(26, 0);
    if (lo.w > 0.0) {
      float a = atan(vLoc.x, -vLoc.z), low = 1.0 - smoothstep(b0.z, 2.0 * lo.w - b0.z, min(vLoc.y, bLevel) + 0.012 * (iNoise(vec2(a * 1.4 + 9.0 * vHow.z, vLoc.y * 55.0)) - 0.5) + 0.004 * sin(a * 3.0 + vLoc.y * 190.0));
      b3 = mix(b3, vec4(lo.rgb, gives.w), low); b4.rgb = mix(b4.rgb, gives.rgb, low);
    }
  }
  if (B_HOLDS) { b27 = bTab(27, 0); bDown = b0.y - bLevel; }
  vec3 bX = dFdx(vLoc), bY = dFdy(vLoc);
  float bPx = max(length(bX), length(bY));                          // metres a pixel
  bFine = bPx;
  bCurl = smoothstep(0.00075, 0.0003, bPx);
  float bAlong = 0.5 * fwidth(vTSP.y);
  // (how far round: on the wall by the place itself. Along a wide face of the mesh it does not go evenly, and a label came out narrow)
  float ang = part == 0 ? bRoundTo(vLoc) : vTSP.x - B_2PI * floor(vTSP.x / B_2PI + 0.5), clear_ = 1.0, rgh = 0.045, met = 0.0;
  vec3 bOwn = bSkinN(vLoc, part, ang, vTSP.y, bAlong, bPx, bUp), nl = bOwn;      // the skin's own normal
  vec3 alb = vec3(0.0), tanU = normalize(cross(vec3(0.0, 1.0, 0.0), nl) + vec3(1e-6, 0.0, 0.0)), tanV = cross(nl, tanU);   // to a reader's right, and up
  bool tin = abs(b5.x - 5.0) < 0.5;
  vec4 water = vec4(0.0);             // how it leans, a drop, mist
  float coat = 0.0, stip = 0.0;                   // drops standing on something that is not clear: a skin of their own over it
  vec3 dry = nl;
  if (vHow.y > 0.01 && part < 2) {
    float q = 1.0;
    vec3 at;
    vec2 gx, gy;
    if (part == 1 && nl.y > 0.6) { at = vec3(vLoc.xz / WET_M + vHow.z * 5.0, vHow.y * 0.75); gx = bX.xz / WET_M; gy = bY.xz / WET_M; }
    else {
      at = part == 1 ? vec3(vec2(-ang * b5.y, -vLoc.y) / WET_M + vHow.z * 9.0, vHow.y * 0.75) : bWetAt(ang, vLoc.y, bHalf(vLoc.y, b0.x, 0.0).x, q);
      gx = vec2(dot(bX, tanU) * q, -bX.y) / WET_M; gy = vec2(dot(bY, tanU) * q, -bY.y) / WET_M;
    }
    // (too small to see one by one: they are mist, the same all over)
    float small_ = smoothstep(1.2e-4, 5e-4, bPx);
    bWetFar = 0.55 * small_;
    water = bWater(textureGrad(uWetTex, at.xy, gx, gy), at.z, bWetFar);
    water.w = mix(water.w, 0.5 * at.z, 0.85 * small_); water.xyz *= 1.0 - 0.55 * small_;
    bWetLod = max(0.0, log2(bPx * 1.6 * 2048.0 / WET_M));
  }
  if (part == 1) {
    // ---- the cap
    clear_ = 0.0;
    float r = max(length(vLoc.xz), 1e-4), y = vLoc.y, up = (y - b5.z) / (b5.w - b5.z), fw = b6.w * bPx / r;
    vec3 tan_ = tan_0(ang);
    float ridge = sin(b6.w * ang), crest = 0.5 + 0.5 * cos(b6.w * ang), fine = 1.0 - smoothstep(0.7, 2.2, fw);
    alb = b6.rgb; rgh = 0.34;
    if (b5.x < 1.5) {
      // a crown cork: pressed tin, painted; its cut edge bare
      float w = 1.0 - smoothstep(b5.z, mix(b5.z, b5.w, 0.62), y);
      nl = normalize(nl + tan_ * (0.00050 * b6.w / r) * w * ridge);
      rgh = 0.26;
      alb *= mix(1.0, 0.72 + 0.28 * crest, w);
      // (half a millimetre of it: where a pixel is wider, spread over the pixel and as much fainter, not a line of dashes)
      float edge = max(0.0005, bPx), bare = (1.0 - smoothstep(0.6 * edge, 1.4 * edge, y - b5.z)) * 0.0005 / edge;
      alb = mix(alb, vec3(0.72, 0.70, 0.66), bare); met = bare;
      if (b5.z > b5.w) { float liner = smoothstep(0.0122, 0.0118, r) * step(0.7, bOwn.y); alb = mix(alb, vec3(0.50, 0.49, 0.45), liner); met *= 1.0 - liner; rgh = mix(rgh, 0.42, liner); }      // (on its back)
    } else if (b5.x < 2.5) {
      // a plastic screw cap: ribs, and under a cut the ring that stays behind
      float w = smoothstep(b5.z + 0.0030, b5.z + 0.0037, y) * (1.0 - smoothstep(b5.w - 0.0024, b5.w - 0.0013, y));
      nl = normalize(nl + tan_ * 0.95 * ridge * w * fine);
      alb *= 1.0 - w * 0.20 * (1.0 - crest * fine);
      float cut_ = smoothstep(0.0020, 0.0022, y - b5.z) * (1.0 - smoothstep(0.0027, 0.0030, y - b5.z));
      alb *= 1.0 - 0.75 * cut_ * step(0.12, fract(ang * 14.0 / B_2PI));
      rgh = 0.30 + 0.08 * bNoise(vLoc.xz * 900.0);
    } else if (b5.x < 3.5) {
      // rolled aluminium, lacquered: ribs up the skirt, a ring of slits where it breaks
      float w = smoothstep(b5.z + 0.0135, b5.z + 0.0142, y) * (1.0 - smoothstep(b5.w - 0.0030, b5.w - 0.0018, y));
      nl = normalize(nl + tan_ * 0.62 * ridge * w * fine);
      alb *= 1.0 - w * 0.16 * (1.0 - crest * fine);
      float slit = (1.0 - smoothstep(0.00028, 0.00040, abs(y - b5.z - 0.0118))) * step(0.22, fract(ang * 20.0 / B_2PI));
      alb *= 1.0 - 0.85 * slit;
      float grey = 1.0 - (max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) / max(max(alb.r, max(alb.g, alb.b)), 1e-3);
      met = 0.30 + 0.65 * smoothstep(0.7, 0.95, grey); rgh = 0.30;
      float line_ = smoothstep(0.0002, 0.0004, 0.0009 - abs(y - b5.z - 0.0062));
      alb = mix(alb, b7.rgb, line_);
    } else if (b5.x < 4.5) {
      // foil shrunk over the neck: creases, a band in the second colour
      float c = bNoise(vec2(ang * 9.0, y * 260.0) + vHow.z * 91.0), c2 = bNoise(vec2(ang * 23.0, y * 900.0) + vHow.z * 17.0);
      float near_ = smoothstep(5e-4, 1e-4, bPx);
      nl = normalize(nl + tan_ * (c - 0.5) * 0.22 * mix(0.5, 1.0, near_) + vec3(0.0, 1.0, 0.0) * (c2 - 0.5) * 0.13 * near_);
      met = 0.88; rgh = mix(0.40, 0.33, near_);
      float band = smoothstep(0.0, 0.0004, 0.0040 - abs(y - mix(b5.z, b5.w, 0.30))) + smoothstep(0.0, 0.0003, 0.0007 - abs(abs(y - mix(b5.z, b5.w, 0.30)) - 0.0056));
      alb = mix(alb, b7.rgb, clamp(band, 0.0, 1.0));
    } else if (tin) {
      // a can's end: bare aluminium
      met = 1.0; rgh = 0.27; alb = vec3(0.86, 0.87, 0.88);
    } else if (b5.x < 6.5) {
      // turned wood: its grain runs up it, its rings show on top; handled, so darker where a hand takes it
      vec2 q = nl.y > 0.6 ? vLoc.xz : vec2(cos(ang), sin(ang)) * r;
      float ringy = length(q + vec2(0.021, 0.008) + 0.0012 * vec2(bNoise(vec2(ang * 2.0, y * 60.0)), bNoise(vec2(y * 90.0, ang * 3.0)))) * 1500.0;
      float grain = 0.5 + 0.5 * sin(ringy + 3.0 * bNoise(vec2(ang * 3.0, y * 45.0 + vHow.z * 9.0))), pore = bNoise(vec2(ang * 95.0, y * 260.0));
      alb = mix(b6.rgb, b7.rgb, 0.25 + 0.55 * grain) * (0.80 + 0.30 * pore);
      nl = normalize(nl + tan_ * (pore - 0.5) * 0.10);
      rgh = 0.42 + 0.16 * pore;
    } else {
      // a bit of corn cob: rows of empty cups with papery rims, the pith on top
      vec2 g = vec2(ang * 14.0 / B_2PI, y / 0.0034);
      g.x += 0.5 * mod(floor(g.y), 2.0);
      vec2 c = floor(g), o = (g - c - 0.5) * vec2(1.0, 1.05) + 0.16 * (vec2(bHash(c), bHash(c + 7.0)) - 0.5);
      float d = length(o) * 2.0, cup = smoothstep(0.95, 0.35, d), rough_ = bNoise(vec2(ang * 80.0, y * 2400.0));
      vec3 husk = mix(b6.rgb, b7.rgb, 0.55 * cup + 0.35 * rough_);
      nl = normalize(nl + (tan_ * o.x + vec3(0.0, 1.0, 0.0) * o.y) * 1.5 * smoothstep(1.0, 0.6, d) * smoothstep(0.1, 0.4, d) + tan_ * (rough_ - 0.5) * 0.5);
      alb = husk * (1.0 - 0.28 * cup);
      if (bOwn.y > 0.75) { float q = r / b5.y; nl = normalize(bOwn + 0.35 * vec3(bNoise(vLoc.xz * 2600.0) - 0.5, 0.0, bNoise(vLoc.zx * 2600.0) - 0.5)); alb = mix(vec3(0.72, 0.62, 0.45), b7.rgb * 0.7, smoothstep(0.38, 0.62, q)) * (0.75 + 0.4 * bNoise(vLoc.xz * 1900.0)); }
      rgh = 0.92;
    }
    if (b15.x > 0.5 && nl.y > 0.2) {
      vec4 uv = bTab(14, 0);
      vec2 f = 0.5 - vLoc.xz / (2.0 * b5.y);
      if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
        vec4 ink = textureGrad(uInk, vec3(uv.xy + f * uv.zw, b15.x - 1.0), -bX.xz / (2.0 * b5.y) * uv.zw, -bY.xz / (2.0 * b5.y) * uv.zw);
        alb = mix(alb, ink.rgb, ink.a * smoothstep(0.2, 0.5, nl.y));
        if (tin) {
          vec2 e = textureGrad(uPrint, vec3(uv.xy + f * uv.zw, b15.x - 1.0), -bX.xz / (2.0 * b5.y) * uv.zw, -bY.xz / (2.0 * b5.y) * uv.zw).xy * 2.0 - 1.0;
          nl = normalize(nl + vec3(-e.x, 0.0, e.y) * 0.9);
          // (pulled open: its mouth, the flap folded down in it)
          vec2 m = (f - vec2(0.5, 0.5 + 0.0112 / (2.0 * b5.y))) * 2.0 * b5.y / vec2(0.0083, 0.0078);
          vec2 nose = ((f - 0.5) * 2.0 * b5.y + vec2(0.0, 0.0046)) / vec2(0.0080, 0.0112);
          if (vHow.w > 0.5 && dot(m, m) < 1.0 && dot(nose, nose) > 1.0) { alb = mix(vec3(0.02), b3.rgb * 0.05 + 0.03, smoothstep(0.2, -0.6, m.y)); met = 0.0; rgh = 0.25; }
        }
      }
    }
    if (water.z + water.w > 0.0) {
      coat = water.z;
      alb = mix(alb * (1.0 - water.z * (0.06 + 0.50 * water.y)), vec3(0.42), 0.14 * water.w);
    }
  } else if (part == 0) {
    // ---- the wall: not quite even glass, or plastic a hand has pressed; or a can's bare metal
    float r = length(vLoc.xz), seed = vHow.z * 61.0;
    vec3 q = vLoc * (bThin ? 150.0 : tin ? 90.0 : 210.0) + seed;
    bool tank = b5.x < 0.5 && !bOpen;            // (the juice machine's: moulded flat and even)
    float wavy = bThin ? 0.045 : tin ? 0.006 : tank ? 0.0022 : 0.011 + 0.014 * b15.z;
    if (tin) { clear_ = 0.0; met = 1.0; rgh = 0.28; alb = vec3(0.86, 0.87, 0.88) * (0.94 + 0.06 * sin(ang * 260.0) * smoothstep(3e-4, 5e-5, bPx)) * tinFoot(bOwn.y, vLoc.y); }
    nl = normalize(nl + wavy * vec3(sin(q.y * 0.8 + 1.9 * sin(q.x * 0.7)), 0.5 * sin(q.z * 1.2 + q.x), sin(q.y * 0.9 + 1.7 * sin(q.z * 0.8) + 2.0)));
    if (bThin && bOpen) {
      stip = smoothstep(b0.z + 0.0060, b0.z + 0.0022, vLoc.y);
      vec2 g = vec2(ang * r, vLoc.y) * 5200.0;
      nl = normalize(nl + stip * (tan_0(ang) * (bNoise(g) - 0.5) + vec3(0.0, 1.0, 0.0) * (bNoise(g + 9.0) - 0.5)) * 0.22 * smoothstep(2e-4, 5e-5, bPx));
      alb = mix(vec3(0.55), pow(max(b3.rgb, vec3(1e-3)), vec3(0.4)), 0.65 * step(0.02, vHow.x)) * 0.30 * stip; clear_ = 1.0 - 0.30 * stip; rgh = mix(rgh, 0.32, stip);
      // (its rolled lip, and the plastic's own faint cloud: before something dark only these say that a clear cup is there)
      float lip = 0.42 * smoothstep(b0.x - 0.0036, b0.x - 0.0022, vLoc.y) + 0.035;
      alb += vec3(0.80) * lip * clear_; clear_ *= 1.0 - lip; rgh = mix(rgh, 0.35, lip);
    }
    // where the two halves of the mould met
    if (!bThin && !tin && !tank && !bOpen && vLoc.y > 0.004) {
      float s = (abs(ang) - 1.5707963) * r / 1.7e-4;
      nl = normalize(nl + sign(ang) * tan_0(ang) * s * exp(-0.5 * s * s) * 0.34 * smoothstep(5e-4, 1.2e-4, bPx));
    }
    // worn white where bottles knock in their crates
    if (b15.z > 0.0) {
      float y = vLoc.y, band = exp(-pow((y - b20.x - 0.0050) / 0.0042, 2.0)) + 0.9 * exp(-pow((y - b20.y + 0.0040) / 0.0040, 2.0));
      vec2 p = vec2(ang * r, y);
      // (frosted, not painted: a mist of short scratches round it, thick only where the two rings touch the next bottle)
      float worn = bNoise(p * vec2(500.0, 3800.0) + seed) * 0.6 + bNoise(p * vec2(1700.0, 8200.0) - seed) * 0.4;
      float on = clamp(band * b15.z * (0.25 + 0.75 * bNoise(p * vec2(70.0, 90.0) + seed)), 0.0, 1.0);
      on = on * 0.35 + on * smoothstep(0.66 - 0.30 * on, 0.86 - 0.22 * on, worn) * mix(1.0, 0.45, smoothstep(1e-4, 4e-4, bPx));
      on = min(on, 1.0) * 0.62;
      alb = vec3(0.50, 0.51, 0.50) * on; clear_ = 1.0 - on; rgh = mix(rgh, 0.42, on);
    }
    float rw = bHalf(vLoc.y, b0.x, 0.0).x, arc = bArc(ang, rw), whole = bArc(3.14159265, rw), layer;
    vec2 f; vec4 uv = bTab(19, 0);
    // ---- what the mould pressed into it
    if (uv.y > 0.0 && vLoc.y > uv.z && vLoc.y < uv.w) {
      float u = 0.5 - arc / uv.y;
      if (uv.x > 31.5) u = fract(u);
      if (u > 0.0 && u < 1.0) {
        vec4 at = bTab(18, 0);
        vec2 mm = at.zw / vec2(uv.y, uv.w - uv.z), e = textureGrad(uPrint, vec3(at.xy + vec2(u, (uv.w - vLoc.y) / (uv.w - uv.z)) * at.zw, mod(uv.x, 16.0)), vec2(dot(bX, tanU), -bX.y) * mm, vec2(dot(bY, tanU), -bY.y) * mm).xy * 2.0 - 1.004;
        nl = normalize(nl + (tanU * e.x + tanV * e.y) * 0.85);
      }
    }
    // ---- its labels (none on what is under its foot: a can's dome is as high as the foot of its print)
    if (vTSP.y > bTab(97, 0).y) for (int k = 0; k < 3; k++) if (bLabelAt(k, arc, whole, vLoc.y, f, uv, layer)) {
      vec4 at = bTab(9 + 2 * k, 0);
      vec2 mm = vec2(floor(at.x / 16.0) / at.y, 1.0 / (at.w - at.z)) * uv.zw;
      vec2 gx = vec2(dot(bX, tanU), -bX.y) * mm, gy = vec2(dot(bY, tanU), -bY.y) * mm;
      vec3 c = vec3(uv.xy + f * uv.zw, layer);
      vec4 ink = textureGrad(uInk, c, gx, gy), prt = textureGrad(uPrint, c, gx, gy);
      float on = smoothstep(0.30, 0.70, ink.a);
      vec2 e = (prt.xy * 2.0 - 1.0) * 0.30;
      vec3 paper = bOwn + tanU * e.x + tanV * e.y;
      alb = mix(alb, ink.rgb, on); clear_ *= 1.0 - on;
      // (foil is pressed onto paper: it flashes, and between the flashes it is still gold ink)
      met = mix(met, prt.b * (tin ? 1.0 : 0.66), on); rgh = mix(rgh, max(prt.a, 0.30 * prt.b), on);
      if (vHow.y > 0.01) {
        // paper drinks some of the water, darker in patches and at its foot; film and foil let it stand
        bool paper_ = b15.y < 0.5;
        float soak = paper_ ? vHow.y * smoothstep(0.42, 0.75, bNoise(vec2(arc, vLoc.y) * 55.0 + vHow.z * 40.0) + 0.45 * smoothstep(0.75, 1.0, f.y)) : 0.0;
        alb = mix(alb, ink.rgb * mix(1.0, 0.62, soak), on); rgh = mix(rgh, 0.30, soak * on * 0.7);
        paper = normalize(paper + (bNoise(vec2(arc * 160.0, vLoc.y * 60.0)) - 0.5) * 0.10 * soak * tanU);
        water *= mix(1.0, paper_ ? 0.72 : 0.95, on);
        alb *= 1.0 - on * water.z * (0.04 + 0.55 * water.y);        // (a drop is a lens: dark over its top, light at its foot)
        alb = mix(alb, vec3(0.45), 0.13 * on * water.w);
      } nl = normalize(mix(nl, paper, on));
    }
    coat = water.z * (1.0 - clear_);
    if (water.z > 0.0) { nl = normalize(mix(nl, bBead(bOwn, water.xy), water.z * clear_)); rgh = mix(rgh, 0.03, water.z * clear_); }
    rgh = mix(rgh, 0.40, 0.8 * water.w * clear_);
  } else if (part == 3 && B_FOAM > 0.0) {
    // ---- a head of foam from above: soft lumps, and bubbles where they are bigger than a pixel, a few large among the fine
    clear_ = 0.0; rgh = 0.7;
    vec2 p = vLoc.xz * 900.0;
    float big = 0.0, dim = 0.0; vec2 lean = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      float size = i == 0 ? 0.55 : i == 1 ? 1.3 : 2.9, seen = smoothstep(0.55, 0.16, bPx * 900.0 * size);
      if (seen <= 0.0) break;
      vec2 g = p * size + float(i) * 17.0, c = floor(g);
      vec2 o = g - c - 0.5 - 0.3 * (vec2(bHash(c), bHash(c + 9.0)) - 0.5);
      float q = length(o) / (0.30 + 0.20 * bHash(c + 5.0)), in_ = step(q, 1.0) * step(i == 0 ? 0.72 : 0.25, bHash(c + 3.0));
      if (in_ > 0.5 && big < 0.5) { big = i < 2 ? seen : 0.0; dim = seen * smoothstep(0.55, 0.95, q); lean = o * q * seen; }
    }
    vec2 lump = vec2(bNoise(p * 0.13 + 5.0 * vHow.z), bNoise(p * 0.13 + 37.0)) - 0.5;
    nl = normalize(nl + 1.5 * vec3(lean.x, 0.0, lean.y) + 0.34 * vec3(lump.x, 0.0, lump.y));
    alb = mix(vec3(0.95, 0.905, 0.80), b4.rgb, 0.05 + 0.10 * big + 0.55 * smoothstep(0.85, 0.97, b3.w)) * (1.0 - 0.10 * dim) * (0.97 + 0.06 * bNoise(p * 0.30));
  } else if (part == 3 && !bOpen) { nl = -bV; rgh = 1.0; }
  else if (B_GRIPPED) {
    vec3 q = vLoc * 170.0 + vHow.z * 61.0;
    nl = normalize(nl + 0.020 * vec3(sin(q.y + 1.7 * sin(q.z)), sin(q.x * 1.3 + q.z), sin(q.y * 0.9 + 2.0)));
  }
  // looked at from above: what stands out of the drink, before its face and before the far side of the glass
  bool held = false;
  vec3 heldP = vLoc;
  if (B_HOLDS && (part == 2 || part == 3) && bV.y < -1e-3) {
    float t = (b0.x - vLoc.y) / -bV.y - 1e-4;
    vec3 M = vLoc + bV * (vLoc.y - b0.x) / -bV.y, n;
    if (t > 0.0 && bHold(M, bV, t, n)) {
      held = true; heldP = M + bV * t; nl = n;
      if (iK > 0.5) { alb = bHue(); clear_ = 0.0; rgh = 0.42; } else { alb = vec3(0.0); clear_ = 1.0; }
    }
  }
  // (a stopper pushed into its neck, through the glass)
  if (part == 0 && b5.x > 5.5 && vHow.w < 0.5 && vLoc.y > b5.z - 0.001 && abs(vLoc.x * bV.z - vLoc.z * bV.x) < (b5.y - 0.0024) * length(bV.xz)) { clear_ = 0.0; alb = 0.62 * b6.rgb; }
  nl = normalize(nl - bV * max(dot(nl, bV), 0.0));
  // how far the skin turns within the pixel. (Over the outline of one with corners the pixel's neighbours are no part of it and look
  // any way at all: it cannot turn further there than square to the eye. Else its light went dull, and it had black dashes down its sides)
  float bTurns = length(fwidth(nl));
  bool bCorners = part == 0 && !bRoundOne;
  if (bCorners) {
    float most = 1.5 * max(-dot(nl, bV), 0.0) + 0.02;
    vec3 w = max(abs(dFdx(bOwn)), abs(dFdy(bOwn)));
    bTurns = min(bTurns, most); rgh += min(max(w.x, max(w.y, w.z)), most);
  }
  diffuseColor = vec4(alb, 1.0);`;       // (alb: already by how much of the pixel it covers)

const THROUGH = /* glsl */ `
  bEnd = -1;
  vec3 coatN = nl;
  if (coat > 0.01) { coatN = bBead(dry, water.xy); bCoatV = normalize((viewMatrix * vec4(bW(coatN), 0.0)).xyz); }
  if (clear_ > 0.004) {
    vec3 n = stip > 0.0 ? normalize(mix(nl, bOwn, stip)) : nl, d = bV;
    if (dot(n, d) > -0.01) n = normalize(n - d * (dot(n, d) + 0.02));
    float h = dot(vLoc, bUp) - bLevel;
    bool wet = h < 0.0 && vHow.x > 0.02;
    if (held) bTrace(heldP - n * 3e-5, refract(d, n, 1.0 / ICE), 3);
    else if (B_GRIPPED) {
      // (its own glass, then what lies behind it: the mug with its beer, or the world)
      vec3 P = vLoc, in_ = refract(d, n, 1.0 / GL), N, g;
      float len, t;
      bool through = bRod(vTSP.y, ang, P, in_, N, len);
      float left = through ? 1.0 - bGone(dot(in_, N)) : 0.8;
      if (through && bMeet(P, in_, t, g)) {
        g = normalize(g);
        left *= 1.0 - bGone(-dot(g, in_));
        bTrace(P + in_ * t, refract(in_, g, 1.0 / GL), 0);
        bGlassLen += len; bLeft *= left;
      } else { bWetLen = bLeg = 0.0; bInP = vec3(0.0, -1.0, 0.0); bEnd = through ? 0 : 5; bQ = P; bD = in_; bGlassLen = len; bLeft = left; bIceBy = 1.0; bIceAt = 0; }
      bN2 = through ? -N : vec3(0.0);
    } else if (part == 2) {
      if (bThin) { bEnd = 0; bQ = vLoc; bD = d; bWetLen = bGlassLen = 0.0; bLeft = 0.92; bN2 = vec3(0.0); bInP = vec3(0.0, -1.0, 0.0); bIceBy = 1.0; bIceAt = 0; }
      else bTrace(vLoc - n * 2e-5, refract(d, n, 1.0 / GL), 0);
    } else if (part == 3 && !bOpen) bTrace(vLoc + bV * 1e-5, bV, h < 0.0 ? 1 : 2);        // (down its mouth)
    else if (part == 3) {
      vec3 g;
      float w = bField(vLoc, 1, g), c = 1.3 * bCurl * exp(w / 0.0016);
      n = normalize(bUp - c * vec3(g.x, 0.0, g.z) / max(length(g.xz), 1e-4));
      if (dot(n, d) > -0.02) n = normalize(n - d * (dot(n, d) + 0.03));
      nl = n;
      bTrace(vLoc - bUp * 3e-5, refract(d, n, 1.0 / WA), 1);
    } else if (bThin && bOpen && vLoc.y < b0.z + 0.0016) {
      bEnd = 0; bQ = vLoc; bD = normalize(d - 0.12 * n); bWetLen = 0.004; bGlassLen = 0.0; bLeft = 0.86; bN2 = vec3(0.0); bInP = vec3(0.0, -1.0, 0.0); bIceBy = 1.0; bIceAt = 0;
    } else if (bThin && B_FOAM > 0.0 && vHow.x > 0.02 && h < B_FOAM && h > -FROTH(ang)) {
      bEnd = 4; bQ = vLoc; bCardN = n; bWetLen = bGlassLen = 0.0; bLeft = 0.95; bN2 = vec3(0.0); bInP = vec3(0.0, -1.0, 0.0); bIceBy = 1.0; bIceAt = 0;
    } else {
      vec3 in_ = bThin ? wet ? refract(d, n, 1.0 / WA) : d : refract(d, n, 1.0 / GL);
      if (water.z > 0.05) {
        // (into the drop, then into the wall behind it)
        vec3 m = dry;
        if (dot(m, d) > -0.01) m = normalize(m - d * (dot(m, d) + 0.02));
        vec3 t = refract(d, n, 1.0 / WET), o = refract(t, m, bThin ? wet ? WET / WA : WET : WET / GL);
        if (dot(o, o) > 0.5) in_ = normalize(mix(in_, o, water.z));
      }
      bTrace(vLoc, in_, bThin ? wet ? 1 : 2 : 0);
    }
    if (bEnd == 2 && vRy.y < -0.5) bEnd = 0;        // (hung by it, its foot stands on nothing)
    bOutV = normalize((viewMatrix * vec4(bW(bD), 0.0)).xyz);
    if (vRoof >= 3.0) bFrontV = (viewMatrix * vec4(aFront().x, 0.0, aFront().y, 0.0)).xyz;
    bCardV = (viewMatrix * vec4(bW(bCardN), 0.0)).xyz;
    if (dot(bN2, bN2) > 0.5) bN2V = (viewMatrix * vec4(bW(normalize(mix(bN2, nl, 0.35))), 0.0)).xyz;
  }`;

const COMPOSE = /* glsl */ `
  if (clear_ > 0.004) {
    vec3 out_ = bW(bD), at = vAt.xyz + bW(bQ), eyeW = bW(bV);
    float spread = clamp(length(fwidth(bD)), 0.0, 1.2), rough = clamp(0.69 * sqrt(spread), 0.03, 0.6), lod = max(0.0, log2(max(spread * uBackPx, 1e-3))) + 2.0 * water.w;
    rough = max(rough, 0.30 * water.w);
    float nv = clamp(-dot(nl, bV) + 0.4 * bTurns, 0.0, 1.0);      // (over the whole pixel: a rim turns away within one)
    vec3 sky = bSoft(vec3(0.0, 1.0, 0.0)), side = bSoft(bW(nl)), c;
    if (bEnd == 0) c = bSeen(at, out_, rough, lod) + bGlint;
    else if (bEnd == 1) {
      c = bCard * (bBehindLit * 0.3183 + 0.28 * bSoft(bW(bCardN)) + 0.30 * side);
      // (a slice, a leaf, a paper straw let the day behind them through)
      if (iK > 0.5) c += bCard * (0.46 * (aBeyond(eyeW) + 0.3183 * bFrom_) + 0.12 * sky);
    }
    else if (bEnd == 2) { float far = max((vAt.y - at.y) / min(out_.y, -0.02), 0.0); vec4 s = bShot(at + out_ * far, max(bLod(lod, far), 1.0)); c = mix(0.15 * side, s.rgb, s.a); }
    else if (bEnd == 3) c = b6.rgb * 0.10 * side;
    else if (bEnd == 4) {
      // (the head from the side: bubbles flat against the wall where a pixel is smaller than they are, soft lumps, and its
      //  foot wet with the drink)
      vec2 p = (abs(dot(bCardN, bUp)) > 0.8 ? bQ.xz : vec2(atan(bQ.x, -bQ.z) * b2.w, bQ.y)) * 1000.0 + 90.0 * vHow.z;
      float up = dot(bQ, bUp) - bLevel, wet = exp(-max(up, 0.0) / 0.0016), px = bPx * 1000.0, v = 0.95 + 0.07 * (bNoise(p * 0.16) - 0.5) + 0.05 * (bNoise(p * 0.7) - 0.5);
      if (px < 0.34) {
        vec3 fine = bCells(p / 0.55), big = bCells(p / 1.9 + 7.0);
        float many = 0.80 - 0.22 * wet, on = smoothstep(many, many + 0.02, big.y) * smoothstep(0.02, 0.12, big.x);
        v *= 1.0 - smoothstep(0.34, 0.12, px) * (0.12 * smoothstep(0.03, 0.24, fine.x) * (0.4 + 0.6 * fine.y) - 0.03) * (1.0 - on);
        v *= 1.0 - on * (0.17 * smoothstep(0.55, 0.10, big.z) - 0.05);
      }
      // (and a part of its light has come through it, from behind and from above)
      c = mix(vec3(0.97, 0.915, 0.79), b4.rgb / max(b4.r, 1.0), 0.04 + 0.62 * wet + 0.34 * smoothstep(0.85, 0.97, b3.w)) * mix(bInto_ * 0.3183 * 0.9 + 0.60 * side + 0.50 * max(side, sky), aBeyond(eyeW) + 0.3183 * bFrom_, 0.50) * v;
    }
    // (kept within the wall till it was given up, as in a rim: light from every side of it, and no longer from one place)
    // (one hung up is looked at from below, through its thick shoulders, before the bright day: they are not dull)
    else c = vRy.y < -0.5 ? 0.16 * side + 0.06 * sky + 0.75 * bAround(out_, 0.10) : 0.45 * side + 0.15 * sky + 0.25 * bAround(out_, 0.6);
    // the light the glass and the drink kept
    vec3 G = pow(max(b2.rgb, vec3(1e-3)), vec3(bGlassLen / 0.006)), T = G * pow(max(b3.rgb, vec3(1e-3)), vec3(bWetLen / 0.05));
    c *= T * bLeft;
    vec3 ice_ = bIceAt > 0 ? bIceLit * G * vec3(0.93, 0.965, 1.0) * (0.3183 * 0.80 * bInto_ + 0.10 * bFrom_ + 0.60 * side + 0.22 * sky) : vec3(0.0);
    // a cloudy drink gives back light of its own; what settles is thickest low down
    // (a milky one has scattered it by the first wall it meets: what a mirror in the wall adds to its way is not seen)
    float run_ = bLeg > 0.0 ? mix(bWetLen, bLeg, smoothstep(0.05, 0.60, b3.w)) : bWetLen;
    float thick = -log(1.0 - min(b3.w, 0.985)) / 0.012, fog = run_ > 0.0 ? 1.0 - exp(-thick * (run_ + 0.014 * b3.w)) : 0.0, past = 0.0;
    // (with ice in it: the drink this side of the first lump, then the ice, then all that is behind)
    if (bIceAt == 2) { fog = 1.0 - exp(-thick * bLeg); past = bWetLen > bLeg + 1e-4 ? 1.0 - exp(-thick * (bWetLen - bLeg + 0.014 * b3.w)) : 0.0; }
    if (max(fog, past) > 0.0005) {
      // (what stood a while: the pulp sunk, its top uneven; thin and clearer over it, a rim of froth at the face. Below nothing:
      //  palm oil, set pale and solid low down, no froth)
      float part_ = clamp((vLoc.y - b0.z) / max(bLevel - b0.z, 1e-3), 0.0, 1.0), sunk = 0.0;
      float stood = abs(b4.w);
      if (stood > 0.0) {
        float a = atan(vLoc.x, -vLoc.z);
        sunk = stood * smoothstep(0.50, 0.24, part_ + 0.16 * (bNoise(vec2(a * 1.6 + vHow.z * 30.0, 1.0)) - 0.5) + 0.07 * (bNoise(vec2(a * 7.0, vLoc.y * 160.0)) - 0.5));
        fog = 1.0 - exp(-thick * run_ * mix(0.62, 2.2, sunk) * mix(1.0, 0.8 + 0.4 * bNoise(vec2(a * 9.0, vLoc.y * 120.0 + vHow.z * 9.0)), stood));
      }
      vec3 dye = b4.rgb * mix(vec3(1.0), b4.w < 0.0 ? vec3(1.75, 4.6, 7.0) : vec3(0.80), sunk);
      dye = mix(dye, vec3(0.90, 0.86, 0.76), 0.55 * max(b4.w, 0.0) * smoothstep(0.0028, 0.0006, abs(bLevel - 0.0012 - dot(vLoc, bUp))));
      vec4 thru = aThrough(b3, bIceAt == 2 ? max(bWetLen, 0.02) : run_);
      vec3 lit_ = dye * (bInto_ * 0.3183 * 0.85 + 0.62 * side + 0.16 * sky) * (1.0 - 0.45 * thru.w) + thru.rgb * (bEnd == 1 ? iK > 0.5 ? 0.85 : 0.3 : 1.0) * (aBeyond(eyeW) + 0.3183 * bFrom_);
      if (bIceAt == 2) c = mix(c, lit_ * 0.80, past) * bIceBy + ice_;
      // (in and out again through the wall this side of it)
      c = mix(c, lit_ * pow(max(b2.rgb, vec3(1e-3)), vec3(min(bNear, 0.03) / 0.003)) * (1.0 - 0.45 * water.z * water.y), fog);
    }
    else if (bIceAt == 2) c = c * bIceBy + ice_;
    if (bIceAt == 1) c = c * bIceBy + ice_;
    // (a milky one leaves its film on the wall over it, run down in streaks: on this side and on the far one)
    float over_ = dot(vLoc, bUp) - bLevel;
    if (b3.w > 0.5 && b4.w >= 0.0 && part == 0 && over_ > 0.0 && bWetLen <= 0.0) {
      float a = atan(vLoc.x, -vLoc.z), full = (b3.w - 0.5) * 2.0;
      vec2 near_ = vec2(a * 9.0 + 31.0 * vHow.z, vLoc.y * 38.0), far_ = vec2((3.1416 - a) * 9.0 + 31.0 * vHow.z, vLoc.y * 38.0 + 0.6);
      vec2 film = vec2(bNoise(near_) * 0.7 + bNoise(near_ * 3.1) * 0.3, bNoise(far_) * 0.7 + bNoise(far_ * 3.1) * 0.3);
      film = smoothstep(0.30, 0.95, film) * 0.30 + vec2(0.55 * exp(-over_ / 0.0016) + 0.05);
      film *= full * exp(-over_ / 0.030);
      c = mix(c, b4.rgb * (bInto_ * 0.3183 * 0.7 + 0.62 * side + 0.16 * sky), 1.0 - (1.0 - film.x) * (1.0 - 0.8 * film.y));
    }
    // bubbles: sitting on the wall, and in a poured one strings of them on their way up
    if (b20.w > 0.0 && bInP.y > 0.0 && bPx < 5e-4) {
      float ra = max(bHalf(bInP.y, b0.x, 0.0).y, 1e-3), up_ = bLevel - dot(bInP, bUp), lit = 0.0, dim = 0.0;
      vec2 p = vec2(bRoundTo(bInP) * ra, bInP.y);
      for (int i = 0; i < 2; i++) {
        bool rise = i == 1;
        if (rise && !(bOpen || vHow.w > 0.5)) break;
        vec2 cell = rise ? vec2(0.0075, 0.0055) : vec2(0.0030), q = p;
        vec2 col = vec2(floor(q.x / cell.x), 0.0);
        if (rise) q.y -= uTime * (0.045 + 0.03 * bHash(col + 3.0)) + bHash(col) * 0.7;
        vec2 id = floor(q / cell);
        float there = rise ? step(bHash(col + 11.0), 0.42 * b20.w) * step(0.2, bHash(id + 7.0)) : step(bHash(id + vHow.z * 13.0), 0.30 * b20.w);
        if (there < 0.5) continue;
        float r = (rise ? 0.00022 + 0.00016 * bHash(id + 5.0) : 0.00016 + 0.00034 * pow(bHash(id + 5.0), 3.0));
        vec2 o = q - (id + (rise ? vec2(0.5 + 0.12 * (bHash(id + 1.0) - 0.5), 0.3 + 0.4 * bHash(id + 2.0)) : 0.2 + 0.6 * vec2(bHash(id + 1.0), bHash(id + 2.0)))) * cell;
        float d = length(o) / r, on = smoothstep(1.0 + bPx / r, 1.0 - bPx / r, d) * smoothstep(0.0, 0.002, up_);
        dim = max(dim, on * smoothstep(0.35, 0.95, d)); lit = max(lit, on * (smoothstep(0.55, 0.15, length(o / r - vec2(-0.25, 0.35))) + 0.25 * smoothstep(0.7, 0.3, d)));
      }
      c = c * (1.0 - 0.45 * dim) + lit * G * (0.55 * side + 0.05 * bInto_);
    }
    // mist on it: the light it stands in, over what is behind
    if (water.w > 0.0) c = mix(c, 0.42 * (bInto_ * 0.3183 + side), 0.11 * water.w);
    c *= 1.0 - bGone(nv);
    // the hollow's own wall behind the empty part shines too
    if (dot(bN2V, bN2V) > 0.5) c += bSecond * T + 0.035 * bAround(reflect(eyeW, bW(normalize(mix(bN2, nl, 0.35)))), 0.06) * T;
    outgoingLight = part == 3 && !bOpen ? c : outgoingLight + clear_ * c;
  }
  if (coat > 0.01) outgoingLight = outgoingLight + coat * (bCoat + (0.02 + 0.98 * pow(1.0 - clamp(-dot(coatN, bV), 0.0, 1.0), 5.0)) * bAround(reflect(bW(bV), bW(coatN)), 0.05));
  // (a lamp's glint within one pixel: no brighter than the lamp, or the night's glow makes a star of it)
  outgoingLight = min(outgoingLight, vec3(16.0));
  diffuseColor.a = 1.0;`;

/** what a shader needs to look behind (uBackLit: whether there is a picture, the canvas's exposure) */
function behindUniforms(b: Behind): Record<string, THREE.IUniform> {
  return { uBack: b.tex, uBackEye: { value: b.eye }, uBackPx: b.px, uBackLit: { value: { get x() { return b.on.value; }, get y() { return b.exposure.value; }, isVector2: true } } };
}

/** seconds: bubbles rise by it */
export const bottleTime = { value: 0 };

/** the one material of them all */
export function bottleMaterial(maps: BottleMaps, behind: Behind, bug = '', carry?: BottleCarry): THREE.MeshStandardMaterial {
  const shut = !!maps.room && !carry;        // (on a shelf in a shop)
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  // (drawn after everything solid, whose picture it takes; it hides what is behind it itself, so nothing is mixed or sorted)
  m.transparent = true;
  m.blending = THREE.NoBlending;
  m.depthWrite = true;
  lamplit(m, maps);
  const uniforms = {
    ...tableUniforms(maps),
    uInk: { value: maps.ink }, uPrint: { value: maps.print }, uWetTex: { value: maps.wet }, ...behindUniforms(behind), uTime: bottleTime,
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, carry?.uniforms);
    // (how far behind its foot the wall is, 0: none near)
    placed(sh, carry, 'flat varying float vWall;', 'vWall = aHow.w >= 16.0 ? 0.14 : 0.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${shut ? '#define BOTTLE_SHUT' : ''}
        flat varying float vWall;
        uniform highp sampler2D uTab, uShape;
        uniform highp sampler2DArray uInk, uPrint;
        uniform sampler2D uBack, uWetTex;
        uniform vec4 uBackEye; uniform vec2 uShapeK, uBackLit; uniform float uBackPx, uTime;
        ${DISPLAY}
        ${VARY}
        vec3 vLoc;                    // the place on the bottle itself
        ${ROUND}\n${LOOKS}\n${HOLD}
        vec3 tan_0(float a) { return vec3(cos(a), 0.0, sin(a)); }
        ${TRACE}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n#define AROUND_BOARD\n${AROUND}\n${LOOK}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <map_fragment>', SKIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met * (1.0 - clear_);')
      .replace('#include <normal_fragment_begin>', `${THROUGH}
        float faceDirection = 1.0;
        vec3 bEdge = normalize(nl - bV * min(0.5 * bTurns, 0.55));      // (over the whole pixel: a side turns away within one)
        vec3 normal = normalize((viewMatrix * vec4(bW(bEdge), 0.0)).xyz), nonPerturbedNormal = bCorners ? vec3(0.0, 0.0, 1.0) : normalize((viewMatrix * vec4(bW(bOwn), 0.0)).xyz);`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_maps>', AROUND_MAPS)
      .replace('#include <opaque_fragment>', `${COMPOSE}\n${bug}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `tradeBottles${bug}${carry ? 'H' : ''}${maps.night ? 'N' : ''}${maps.room ? 'R' : ''}${shut ? 'S' : ''}`;
  behind.readers.push(m);
  return m;
}

// ------------------------------------------------------------ further off, and wherever there is no picture to look through
/** the plain ones' way through a drink with ice, a straw and slices in it: straight on, four things at most, no bend at any of them.
 *  What it meets adds up to a colour, and how much that hides. Left in pWays: metres of drink, metres of ice, how much of what
 *  hides is the drink's own cloud; in pOut: the way on behind the ice */
const HELD = /* glsl */ `
  vec3 pWays = vec3(0.0), pOut = vec3(0.0), pFace = vec3(0.0);
  bool pSolid = false;
  vec4 pHeld(vec3 P, vec3 v, float most, bool wet, vec3 left, float thick, vec3 own) {
    vec4 c = vec4(0.0);
    vec3 lg = wet ? log(max(left, vec3(1e-3))) / 0.05 : vec3(0.0), T = vec3(1.0);
    pWays = vec3(0.0); pOut = v; pSolid = false;
    for (int k = 0; k < 4; k++) {
      if (most <= 0.0 || c.a > 0.97) break;
      float t = most;
      vec3 n, o;
      bool hit = bHold(P, v, t, n);
      if (wet) {
        float f = (1.0 - c.a) * (1.0 - exp(-thick * t));
        c += f * vec4(own, 1.0); pWays.x += t; pWays.z += f; T *= exp(lg * t);
      }
      if (!hit) break;
      if (k == 0) pFace = n;
      if (iK > 0.5) { c += (1.0 - c.a) * vec4(T * bHue() * (0.80 + 0.20 * n.y), 1.0); pSolid = true; break; }
      float m, l = bMelt(P + v * t, v, o, m), e = smoothstep(0.46, 0.06, abs(dot(n, v))), g = smoothstep(0.40, 0.05, abs(dot(o, v)));
      // (its milk, and its edges, that send on light from the side)
      m = 1.0 - (1.0 - 0.34 * max(e, 0.7 * g)) * exp(-(wet ? 0.62 : 0.42) * m);
      c += (1.0 - c.a) * m * vec4(T * vec3(0.80, 0.86, 0.90), 1.0);
      pWays.y += l;
      if (!wet) { vec3 r = refract(v, n, 1.0 / 1.31), q = refract(r, -o, 1.31); pOut = dot(q, q) > 0.1 ? q : reflect(r, -o); }
      else pOut = normalize(pOut + 0.22 * (o + n));
      P += v * (t + l + 1e-4); most -= t + l + 1e-4;
    }
    return c;
  }`;

/** the plain ones' pixel: the same outline, labels, cap and drink, and one ray worked out as through an upright cylinder in
 *  place of the way through it. About a tenth of the work */
const PLAIN = /* glsl */ `
  bR = int(vAt.w + 0.5);
  vec4 b0 = bTab(0, 0), b2 = bTab(2, 0), b3 = bTab(3, 0), b4 = bTab(4, 0), b5 = bTab(5, 0), b6 = bTab(6, 0), b7 = bTab(7, 0), b15 = bTab(15, 0), b17 = bTab(17, 0);
  bool thin = b15.w > 0.5, open_ = b17.y > 0.5, tin = abs(b5.x - 5.0) < 0.5;
  vec4 b1 = bTab(1, 0), way_ = bHalf(vPos.y, b0.x, 0.0);
  vec3 up_ = vec3(vRx.y, vRy.y, vRz.y), d = normalize(vPos - vEye);
  int part = int(vTSP.z + 0.5);
  bool round_ = b1.x > 0.999 && b1.y < 2.05;
  vLoc = part == 0 && round_ && vTSP.y > bTab(97, 0).y && (b17.x < 0.5 || vPos.y > 0.034) ? bOnto(vPos, d, way_) : vPos;
  vec3 bX = dFdx(vLoc), bY = dFdy(vLoc);
  float along = 0.5 * fwidth(vTSP.y), px = max(length(bX), length(bY)), level;
  float ang = part != 0 ? vTSP.x - B_2PI * floor(vTSP.x / B_2PI + 0.5) : round_ ? atan(vLoc.x, -vLoc.z) : atan(vLoc.x / max(way_.x, 1e-5), -vLoc.z / max(bHalf(vLoc.y, b0.x, 1.0).x, 1e-5));
  vec3 own = bSkinN(vLoc, part, ang, vTSP.y, along, px, up_), nl = own, vWay;
  {
    // how far round from the middle of its front, how far to the middle of its back, how wide its hollow is here
    float f = min(abs(ang) / 3.14159265, 1.0) * 63.0, i = min(floor(f), 62.0);
    vWay = vec3(sign(ang) * way_.x * mix(bTab(64 + int(i), 0).x, bTab(65 + int(i), 0).x, f - i), way_.x * bTab(127, 0).x, way_.y);
  }
  {
    float lean = clamp(up_.y, -1.0, 1.0), f = (1.0 - lean) * 0.5 * 31.0, i = min(floor(f), 30.0);
    float full = mix(bTab(64 + int(i), 2).x, bTab(65 + int(i), 2).x, f - i), least = b0.z * lean - 0.9 * b2.w * sqrt(max(0.0, 1.0 - lean * lean));
    level = mix(least, full, vHow.x);
  }
  float clear_ = 1.0, rgh = 0.06, met = 0.0, high = dot(vLoc, up_) - level;
  vec3 alb = vec3(0.0), tu = normalize(cross(vec3(0.0, 1.0, 0.0), nl) + vec3(1e-6, 0.0, 0.0));
  vec4 water = vec4(0.0), over = vec4(0.0);          // (over: what stands in it before the drink itself, its colour and how much it hides)
  b24 = bTab(24, 0);
  bool mixed = b24.x > 0.5, bits = mixed && px < 0.006 && vHow.x > 0.02;
  if (mixed) {
    // (what has sunk under the rest, and what stands in it)
    vec4 lo = bTab(25, 0), gives = bTab(26, 0);
    float low = lo.w > 0.0 ? 1.0 - smoothstep(b0.z, 2.0 * lo.w - b0.z, min(vLoc.y, level) + 0.004 * sin(ang * 3.0 + vLoc.y * 190.0)) : 0.0;
    b3 = mix(b3, vec4(lo.rgb, gives.w), low); b4.rgb = mix(b4.rgb, gives.rgb, low);
    b27 = bTab(27, 0); bDown = b0.y - level; bFine = px;
    if (bits && part > 1 && part < 4 && d.y < -1e-3) {
      // (looked at from above: what stands out of the drink, before its face and before the far side of the glass)
      float t = (b0.x - vLoc.y) / -d.y - 1e-4;
      over = pHeld(vLoc - d * t, d, t, false, vec3(1.0), 0.0, vec3(0.0));
      if (over.a > 0.0) { nl = pFace; if (pSolid) rgh = 0.42; }
    }
  }
  float thick = b3.w > 0.0 ? -log(1.0 - min(b3.w, 0.985)) / 0.012 : 0.0;
  #ifdef PLAIN_WET
  if (vHow.y > 0.01 && part < 2) {
    float on = vHow.y * mix(0.42, 1.0, smoothstep(0.030, -0.006, high));
    vec2 at = vec2(-ang * b2.w, -vLoc.y) / 0.24 + vHow.z * vec2(7.31, 3.77);
    float k = b2.w / max(length(vLoc.xz), 0.01), far = smoothstep(1.2e-4, 5e-4, px);
    vec4 w = textureGrad(uWetTex, at, vec2(dot(bX, tu) * k, -bX.y) / 0.24, vec2(dot(bY, tu) * k, -bY.y) / 0.24);
    float drop = smoothstep(-0.55 * far, 0.03 + 0.55 * far, w.b - (1.0 - on)) * smoothstep(0.02, 0.06, w.b);
    water = vec4((w.xy * 255.0 - 128.0) / 127.0 * drop, drop, w.a * smoothstep(0.05, 0.70, on));
    water.xyz *= 1.0 - 0.55 * far;
  }
  #else
    water.w = 0.5 * vHow.y;
  #endif
  if (part == 1) {
    clear_ = 0.0;
    float y = vLoc.y, fine = 1.0 - smoothstep(0.7, 2.2, b6.w * px / max(length(vLoc.xz), 1e-4)), ridge = b5.x < 1.5 ? 0.5 : b5.x < 3.5 ? 0.8 : 0.0;
    alb = b6.rgb; rgh = b5.x > 5.5 ? 0.6 : 0.32;
    nl = normalize(nl + vec3(cos(ang), 0.0, sin(ang)) * ridge * sin(b6.w * ang) * fine * step(nl.y, 0.6));
    if (b5.x > 1.5 && b5.x < 3.5) alb *= 1.0 - 0.5 * smoothstep(0.0007, 0.0003, abs(y - b5.z - 0.0026));
    float grey = 1.0 - (max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) / max(max(alb.r, max(alb.g, alb.b)), 1e-3);
    met = b5.x > 2.5 && b5.x < 3.5 ? 0.30 + 0.65 * smoothstep(0.7, 0.95, grey) : b5.x > 3.5 && b5.x < 4.5 ? 0.85 : tin ? 1.0 : 0.0;
    if (tin) alb = vec3(0.86, 0.87, 0.88);
    if (b15.x > 0.5 && nl.y > 0.2) {
      vec4 uv = bTab(14, 0);
      vec2 f = 0.5 - vLoc.xz / (2.0 * b5.y);
      if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
        vec4 ink = textureGrad(uInk, vec3(uv.xy + f * uv.zw, b15.x - 1.0), -bX.xz / (2.0 * b5.y) * uv.zw, -bY.xz / (2.0 * b5.y) * uv.zw);
        alb = mix(alb, ink.rgb, ink.a * smoothstep(0.2, 0.5, nl.y));
      }
    }
  } else if (part == 0) {
    if (tin) { clear_ = 0.0; met = 1.0; rgh = 0.28; alb = vec3(0.81, 0.82, 0.83) * tinFoot(own.y, vLoc.y); }
    float whole = vWay.y;
    if (vTSP.y > bTab(97, 0).y) for (int k = 0; k < 3; k++) {
      vec4 q = bTab(9 + 2 * k, 0);
      if (q.y <= 0.0) continue;
      float arc = vWay.x, times = floor(q.x / 16.0);
      if (k == 1) arc -= (arc < 0.0 ? -1.0 : 1.0) * whole;
      if (mod(times, 2.0) < 0.5) arc += arc > whole * (1.0 - 1.0 / times) ? whole * (1.0 / times - 2.0) : whole / times;
      vec2 f = vec2(0.5 - arc / q.y, (q.w - vLoc.y) / (q.w - q.z));
      if (f.x < 0.0 || f.x > 1.0 || f.y < 0.0 || f.y > 1.0) continue;
      f.x = fract(f.x * times * 0.99999);
      vec4 uv = bTab(8 + 2 * k, 0);
      vec2 mm = vec2(times / q.y, 1.0 / (q.w - q.z)) * uv.zw, gx = vec2(dot(bX, tu), -bX.y) * mm, gy = vec2(dot(bY, tu), -bY.y) * mm;
      vec3 c = vec3(uv.xy + f * uv.zw, mod(q.x, 16.0));
      vec4 ink = textureGrad(uInk, c, gx, gy), prt = textureGrad(uPrint, c, gx, gy);
      float on = smoothstep(0.30, 0.70, ink.a);
      alb = mix(alb, ink.rgb, on); clear_ *= 1.0 - on;
      met = mix(met, prt.b * (tin ? 1.0 : 0.66), on); rgh = mix(rgh, max(prt.a, 0.30 * prt.b), on);
    }
    if (b15.z > 0.0) {
      float worn = b15.z * 0.30 * (exp(-pow((vLoc.y - bTab(20, 0).x - 0.0050) / 0.0042, 2.0)) + 0.9 * exp(-pow((vLoc.y - bTab(20, 0).y + 0.0040) / 0.0040, 2.0)));
      alb += vec3(0.5) * worn * clear_; clear_ *= 1.0 - worn;
    }
  } else if (part == 2) {
    // (the rim of an open glass gathers light from all round: a thin pale line, while it is wide enough for a pixel to show)
    float rim = 0.40 * (1.0 - smoothstep(0.10, 0.17, vTSP.y)) * (1.0 - smoothstep(0.0014, 0.0040, px));
    alb = vec3(0.70) * rim; clear_ = 1.0 - rim;
  }
  if (water.z + water.w > 0.0) {
    nl = normalize(nl + (tu * water.x + cross(nl, tu) * water.y) * water.z);
    alb = mix(alb * (1.0 - (1.0 - clear_) * water.z * (0.05 + 0.5 * water.y)), vec3(0.42), 0.13 * water.w * (1.0 - clear_));
    rgh = mix(rgh, 0.05, water.z);
    rgh = mix(rgh, 0.34, 0.6 * water.w * clear_);
  }
  // ---- the way through: as through an upright cylinder of what is in it
  float iced = 0.0, inside = 0.0;         // (inside: how much of what hides the way through is a thing that stands there, not the drink's cloud)
  bool wet = vHow.x > 0.02 && high < 0.0, head = b7.w > 0.0 && vHow.x > 0.02 && high >= 0.0 && high < b7.w;
  // (a stopper in its neck, and the way a neighbour past its outline looks, as above)
  if (part == 0 && b5.x > 5.5 && vHow.w < 0.5 && vLoc.y > b5.z - 0.001 && abs(vLoc.x * d.z - vLoc.z * d.x) < (b5.y - 0.0024) * length(d.xz)) { clear_ = 0.0; alb = 0.62 * b6.rgb; }
  nl = normalize(nl - d * max(dot(nl, d), 0.0));
  float pTurns = length(fwidth(nl));
  bool pCorners = part == 0 && !round_;
  if (pCorners) {
    float most = 1.5 * max(-dot(nl, d), 0.0) + 0.02;
    vec3 w = max(abs(dFdx(own)), abs(dFdy(own)));
    pTurns = min(pTurns, most); rgh += min(max(w.x, max(w.y, w.z)), most);
  }
  float nv = clamp(-dot(nl, d) + 0.4 * pTurns, 0.0, 1.0), cover = 0.0, sees = 0.0;         // (over the whole pixel: a rim turns away within one)
  // (a drawn beer's own light is over 1, for where it is traced and takes the dark behind it too: here it is laid on whole)
  vec3 T = vec3(1.0), way = d, dye = b4.rgb / max(b4.r, 1.0), foamy = mix(vec3(0.93, 0.89, 0.80), dye, 0.14 + 0.5 * smoothstep(0.85, 0.97, b3.w));
  vec4 thru = vec4(0.0);
  vec3 froth = vec3(0.0);                 // (light runs about in it too: in the shade it is not as grey as a painted board)
  bool onto = part == 3;
  vec3 face = vLoc;
  if ((part == 0 || part == 2) && open_ && !wet && !head && vHow.x > 0.02) {
    float down = dot(d, up_), t = (high - b7.w) / -down;
    if (down < -1e-3 && t > 0.0) {
      face = vLoc + d * t; onto = length(face.xz) < bHalf(level + b7.w, b0.x, 0.0).y;
      // (a mug's wall is thick: what comes down within it on this side, still on its way in, meets the side of what stands there. One
      //  on its way out again has passed over the drink: taken for the same, the drink stood up the sides of every cup)
      if (!onto && dot(face.xz, d.xz) < 0.0 && dot(d.xz, vLoc.xz) < 0.0) { head = b7.w > 0.0; wet = !head; }
    }
    if (onto) { nl = up_; nv = clamp(-dot(nl, d), 0.0, 1.0); }        // (lit as it is where it is seen past the rim)
  }
  if (clear_ > 0.004) {
    if (bits && part == 0 && !wet && vLoc.y > b0.z) {
      // (over the drink: what stands out of it, seen through the wall)
      float ch = max(length(d.xz), 1e-3), sn = clamp((d.x * own.z - d.z * own.x) / ch, -0.998, 0.998);
      over = pHeld(vLoc, d, onto ? length(face - vLoc) : 2.0 * vWay.z * sqrt(1.0 - sn * sn) / max(ch, 0.1), false, vec3(1.0), 0.0, vec3(0.0));
      iced = pWays.y;
    }
    if (part == 4) {
      // (a mug's handle: a rod of glass turns what is behind it over, and is dark down its edges)
      float e = smoothstep(0.30, 0.95, 1.0 - nv);
      vec3 r = refract(d, nl, 1.0 / 1.52), m = nl - 2.0 * dot(nl, r) * r;
      way = refract(r, -m, 1.52);
      T = vec3(mix(0.97, 0.42, e)); sees = 0.30 + 0.55 * e;
    } else if (onto) {
      if (b7.w > 0.0) { alb = mix(alb, foamy, clear_); froth = 0.55 * foamy * clear_; clear_ = 0.0; if (part == 3 && over.a <= 0.0) rgh = 0.6; }
      else {
        float deep = max(level - b0.z, 0.0) / max(sqrt(1.0 - (1.0 - d.y * d.y) / 1.8225), 0.4);
        T = pow(max(b3.rgb, vec3(1e-3)), vec3(deep / 0.05)); sees = open_ ? 1.0 : 0.0; way = refract(d, vec3(0.0, 1.0, 0.0), 1.0 / 1.35);
        cover = 1.0 - exp(-thick * (deep + 0.014 * b3.w));
        if (bits) {
          vec4 c = pHeld(face, way, deep, true, b3.rgb, thick, b4.rgb);
          T = pow(max(b3.rgb, vec3(1e-3)), vec3(pWays.x / 0.05)); cover = c.a; dye = c.rgb / max(c.a, 1e-3); inside = 1.0 - pWays.z / max(c.a, 1e-3);
        }
        if (!open_) { sees = 0.0; clear_ = 0.0; alb = vec3(0.02); }
      }
    } else {
      float ch = max(length(d.xz), 1e-3), ior = wet ? 1.35 : 1.0;
      vec2 dh = d.xz / ch, nh = nl.xz / max(length(nl.xz), 1e-3);
      float sn = clamp(dh.x * nh.y - dh.y * nh.x, -0.998, 0.998), st = sn / ior, ct = sqrt(1.0 - st * st);
      float wall = 2.0 * b0.w / max(sqrt(1.0 - 0.93 * sn * sn), 0.26), run = wet ? 2.0 * vWay.z * ct / sqrt(max(1.0 - d.y * d.y / 1.8225, 0.1)) : 0.0;
      // (at its edges the light runs along in the wall, and its foot is solid: that is where a tinted bottle has its colour)
      float s2 = sn * sn, s8 = s2 * s2 * s2 * s2, solid = smoothstep(b0.z + 0.002, b0.z - 0.003, vLoc.y);
      wall += 7.0 * b0.w * s8 + 1.3 * vWay.z * solid;
      run *= 1.0 - solid;
      vec3 G = pow(max(b2.rgb, vec3(1e-3)), vec3(wall / 0.006));
      vec4 c = vec4(0.0);
      if (bits && part == 0 && wet && solid < 0.5) {
        vec3 v = refract(d, own, 1.0 / 1.35);
        float most = run, rise = dot(v, up_);
        if (v.y < 0.0) most = min(most, (vLoc.y - b0.z) / -v.y);
        if (rise > 0.0) most = min(most, -high / rise);
        c = pHeld(vLoc, v, most, true, b3.rgb, thick, b4.rgb);
        iced = pWays.y; run = pWays.x;
      } else if (mixed && wet && !bits) {
        // (too small to tell one from another: a little paler for its ice)
        run *= 1.0 - b24.y; float m = 0.38 * b24.y; over = vec4(m * vec3(0.80, 0.86, 0.90) * pow(max(b3.rgb, vec3(1e-3)), vec3(0.2)), m);
      }
      T = G * pow(max(b3.rgb, vec3(1e-3)), vec3(run / 0.05));
      float a = wet ? -2.0 * (asin(sn) - asin(st)) : 0.0, ca = cos(a), sa = sin(a);
      way = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);
      if (part == 2) T = vec3(0.94);
      if (wet && b3.w > 0.0) { cover = 1.0 - exp(-thick * (run + 0.014 * b3.w * (1.0 - solid))); thru = aThrough(b3, run); thru.rgb *= G; dye *= G; }
      if (wet && c.a > 0.0) { cover = c.a; dye = G * c.rgb / c.a; thru.rgb *= pWays.z / c.a; inside = 1.0 - pWays.z / c.a; }
      if (head) { cover = 0.96; dye = foamy; }
      // (a drink bends all that is behind it out of its place; what is empty shows it as it is)
      // (what is clear lets the true picture by, unbent; what has a colour cannot tint that, so it shows what is likely there in it)
      float most = max(T.r, max(T.g, T.b)), least = min(T.r, min(T.g, T.b));
      sees = mix((wet ? 0.25 : 0.10) + 0.5 * s2 * s2, 0.92, smoothstep(0.08, 0.60, 1.0 - least / max(most, 1e-3)));
      // (at its edges it shows what is far off to the side through the most glass, and low down its thick foot, its own shadow and
      //  its neighbours: that is what makes it glass and not china)
      // (the deeper its colour the more so; what is clear stays clear)
      T *= mix(mix(1.0, 0.36, abs(sn * sn * sn)) * mix(0.42, 1.0, smoothstep(0.0, 0.055, bStand())), 1.0, 0.85 * dot(T, vec3(0.3, 0.5, 0.2))) * (1.0 - 0.45 * s8);
      if (part == 2) sees = 0.0;
      // (ice turns what is behind it about, more in the air than in a drink)
      if (iced > 0.0) { way = pOut; sees = max(sees, (wet ? 0.45 : 0.62) * smoothstep(0.0, 0.006, iced)); }
    }
    alb += clear_ * cover * dye * (1.0 - 0.45 * thru.w);
  }
  // (light runs about in a cloudy drink, so no dark line stands between its lit side and the one it glows through; and it comes at
  //  what stands in one from every side)
  vec3 milky = clear_ * cover * dye, inner = milky * inside;
  milky -= inner; inner += froth;
  if (over.a > 0.0) {
    float k = part == 0 ? max(clear_, step(0.5, float(onto))) : 1.0;
    alb = alb * (1.0 - k * over.a) + k * over.rgb; clear_ *= 1.0 - over.a; milky *= 1.0 - k * over.a; inner = inner * (1.0 - k * over.a) + k * over.rgb;
  }
  alb -= 0.25 * inner;
  diffuseColor = vec4(alb, 1.0);`;

const PLAIN_DIRECT = /* glsl */ `
  vec3 pThrough = vec3(0.0), pWay = vec3(0.0), pUpV = vec3(0.0), pFloor = vec3(0.0), pFront = vec3(0.0), pWall = vec3(0.0);
  void RE_Direct_Plain(const in IncidentLight L_, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
    IncidentLight L = L_;
    if (vCase.x > 0.0) L.color *= aDoor(inverseTransformDirection(L_.direction, viewMatrix));
    RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
    pThrough += L.color * min(0.16 * exp(-(1.0 - dot(L.direction, pWay)) / 0.02) / (B_2PI * 0.02), 6.0);
    pFloor += L.color * max(dot(L.direction, pUpV), 0.0);
    // (what the lamps and the sun put on the wall behind it: 14 cm further from a bare bulb of about 50 cd, whose light falls off
    //  with the square of the way, so the more there is of it here the more of it is lost by there)
    float far_ = 1.0 + 0.0625 * sqrt(max(L.color.r, max(L.color.g, L.color.b)));
    pWall += L.color * max(dot(L.direction, pFront), 0.0) / (far_ * far_);
    // (a cloudy drink glows with the sun behind it)
    float x = dot(L.direction, gn), w = 0.5 - 0.5 * x, e = 1.0 - abs(x);
    r.directDiffuse += L.color * (pBack * w * w + pSoft * e * e + pInner) * RECIPROCAL_PI;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Plain
#define LL_WHOLE`;

export function plainMaterial(maps: BottleMaps, wet: boolean, carry?: BottleCarry, bug = ''): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.transparent = true; m.depthWrite = true;
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  if (wet) m.defines = { ...m.defines, PLAIN_WET: '' };
  lamplit(m, maps);
  const uniforms = { ...tableUniforms(maps), uInk: { value: maps.ink }, uPrint: { value: maps.print }, uWetTex: { value: maps.wet } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, carry?.uniforms);
    placed(sh, carry);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D uTab, uShape;
        uniform highp sampler2DArray uInk, uPrint;
        uniform sampler2D uWetTex; uniform vec2 uShapeK;
        ${VARY}
        vec3 vLoc;                    // the place on the bottle itself
        ${ROUND}\n${LOOKS}\n${HOLD}\n${HELD}
        vec3 pBack = vec3(0.0), pSoft = vec3(0.0), pInner = vec3(0.0);`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n#define AROUND_BOARD\n${AROUND}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PLAIN_DIRECT}`)
      .replace('#include <map_fragment>', PLAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met * (1.0 - clear_);')
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        vec3 pEdge = normalize(nl - d * min(0.5 * pTurns, 0.55));       // (likewise)
        vec3 normal = normalize((viewMatrix * vec4(vRx * pEdge.x + vRy * pEdge.y + vRz * pEdge.z, 0.0)).xyz), nonPerturbedNormal = pCorners ? vec3(0.0, 0.0, 1.0) : normal;
        vec3 wayW = vRx * way.x + vRy * way.y + vRz * way.z;
        pWay = normalize((viewMatrix * vec4(wayW, 0.0)).xyz); pUpV = viewMatrix[1].xyz; pFront = vRoof >= 1.0 ? (viewMatrix * vec4(aFront().x, 0.0, aFront().y, 0.0)).xyz : vec3(0.0); pBack = clear_ * cover * thru.rgb + 0.14 * milky; pSoft = 0.24 * milky; pInner = 0.30 * inner;`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_maps>', AROUND_MAPS)
      .replace('#include <opaque_fragment>', `
        vec3 bBehind = vec3(0.0);
        if (clear_ > 0.004) {
          float F = 0.04 + 0.96 * pow(1.0 - nv, 5.0), seen = clear_ * (1.0 - cover) * (1.0 - F);
          // (no picture of what is behind it: looked down through, it is the ground or a table top, in the light the bottle itself
          //  stands in; looked up through, the sky, its blue let down by all the rest a drink gathers its light from)
          vec3 far_ = vec3(0.0);
          float below = smoothstep(0.05, -0.14, wayW.y);
          // (past the edge of what it stands on, for a look through its upper part: what is round about)
          below *= 1.0 - 0.75 * smoothstep(0.13, 0.30, bStand() * length(wayW.xz) / max(-wayW.y, 0.02));
          // (a pale wall a hand behind it is lit as its own front is; the board only where the look meets it sooner)
          bool paleBehind = vRoof >= 3.0;
          if (paleBehind) {
            below = smoothstep(0.015, -0.015, vLoc.y + 0.12 * wayW.y / max(length(wayW.xz), 0.1));
            far_ = vCase.x > 0.0 ? bAround(vec3(wayW.x, clamp(wayW.y, -0.3, 0.6), wayW.z), 0.30) : ((irradiance + iblIrradiance) * vec3(0.367, 0.362, 0.357) + pWall * vec3(0.50, 0.49, 0.48)) * RECIPROCAL_PI;
          }
          #if defined(ENVMAP_TYPE_CUBE_UV) || defined(BOTTLE_ROOM)
            else if (below < 0.99) {
              far_ = bAround(wayW, 0.16 + 0.2 * water.w);
              far_ = mix(vec3(dot(far_, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.06, 1.0, 0.88), far_, 0.45);
              if (vRoof >= 1.0 && vRoof < 2.0) far_ += pWall * vec3(0.24, 0.20, 0.16) * RECIPROCAL_PI * smoothstep(0.0, 0.3, -dot(wayW.xz, aFront()));
            }
          #endif
          // (a drink in a glass gathers light onto the board behind it, and is seen before that)
          far_ = mix(far_, (irradiance + iblIrradiance + pFloor) * vec3(0.35, 0.295, 0.235) * (b17.y > 0.5 && wet ? 1.8 : 1.0) * RECIPROCAL_PI, below);
          bBehind = far_;
          outgoingLight += seen * sees * T * (far_ + pThrough);
          #if defined(ENVMAP_TYPE_CUBE_UV) || defined(BOTTLE_ROOM)
            if (cover * thru.w > 0.02) outgoingLight += clear_ * cover * (1.0 - F) * thru.rgb * aBeyond(vRx * d.x + vRy * d.y + vRz * d.z);
          #endif
          diffuseColor.a = 1.0 - seen * (1.0 - sees) * dot(T, vec3(0.3, 0.5, 0.2));
          // (what little is let by takes the glass's colour: the rest of it is laid over)
          outgoingLight += seen * (1.0 - sees) * (T - dot(T, vec3(0.3, 0.5, 0.2))) * 0.25 * far_;
        }
        #if defined(ENVMAP_TYPE_CUBE_UV) || defined(BOTTLE_ROOM)
          if (inner.r + inner.g + inner.b > 0.01) outgoingLight += 0.46 * inner * aBeyond(vRx * d.x + vRy * d.y + vRz * d.z);
        #endif
        outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(16.0));
        ${bug ? bug + ' diffuseColor.a = 1.0;' : ''}
        #include <opaque_fragment>`)
      // (Low and Medium draw straight onto the screen: what a bottle lets by is mixed there in the screen's own values and not in light,
      //  and clear glass with the wall seen through it added up to white. What it lays on is worked out so that the two together are
      //  right for what most likely stands behind it, and near enough for anything else)
      .replace('#include <tonemapping_fragment>', `
        #ifdef TONE_MAPPING
          float bBy = 1.0 - gl_FragColor.a;
          gl_FragColor.rgb = linearToOutputTexel(vec4(toneMapping(gl_FragColor.rgb + bBy * bBehind), 1.0)).rgb;
          if (bBy > 0.0) gl_FragColor.rgb = max(gl_FragColor.rgb - bBy * linearToOutputTexel(vec4(toneMapping(bBehind), 1.0)).rgb, vec3(0.0));
        #endif`)
      .replace('#include <colorspace_fragment>', `
        #ifndef TONE_MAPPING
          #include <colorspace_fragment>
        #endif`);
  };
  m.customProgramCacheKey = () => `tradePlain${bug}${wet ? 'W' : ''}${carry ? 'H' : ''}${maps.night ? 'N' : ''}${maps.room ? 'R' : ''}`;
  return m;
}

/** the depth alone of what a bottle material draws, laid before it, so that where shelves of them stand behind one another only the nearest is
 *  worked out (28 Dec 2026: 1.1 ms of 7.9 at a fridge on High, 0.6 of 2.8 on Low; the picture is the same: they hide one another either way).
 *  A hair further off than the bottles themselves, whose own test then passes to the bit */
export function depthFirst(of: THREE.Material): THREE.Material {
  const m = of.clone();
  m.onBeforeCompile = (sh, r) => { of.onBeforeCompile(sh, r); sh.fragmentShader = 'void main() { gl_FragColor = vec4(0.0); }'; };
  m.customProgramCacheKey = () => `depthFirst${of.customProgramCacheKey()}`;
  m.colorWrite = false; m.depthWrite = true; m.transparent = true;        // (in the drawing's order with the rest)
  m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
  return m;
}

/** what stands on somebody's head goes where the head goes (src/render/tradeLoads.ts): GLSL that says where the carrier is and
 *  which way they face, and which of their load an instance is */
export interface BottleCarry { pars: string; place: string; uniforms: Record<string, THREE.IUniform> }

function tableUniforms(maps: BottleMaps): Record<string, THREE.IUniform> {
  return { uTab: { value: maps.tab }, uShape: { value: maps.shape }, uShapeK: { value: new THREE.Vector2(maps.shape.image.width, 1 / maps.shape.image.height) }, ...bottleAround, ...maps.night };
}

/** the vertices of a bottle where it stands, for any material (`more`: further varyings, `then`: what fills them) */
function placed(sh: THREE.WebGLProgramParametersWithUniforms, carry: BottleCarry | undefined, more = '', then = ''): void {
  const place = carry ? PLACE.replace('attribute vec4 aAt, aTurn, aHow; attribute float aLit;', `${carry.pars}\n  vec4 aAt, aTurn, aHow; const float aLit = 0.0;`) : PLACE;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VARY}\n${place}\n${CASE_ON}\n${STREET}\n${more}`)
    .replace('#include <beginnormal_vertex>', `${carry ? carry.place : ''}
        // (the eye in the frame the bottles are placed in, by a matrix worked out in full precision)
        vEye = bTurn(vec4(-aTurn.xyz, aTurn.w), -(transpose(mat3(modelViewMatrix)) * modelViewMatrix[3].xyz) - aAt.xyz);
        vec3 bP, bN; vec4 bT;
        bPlace(position, vEye, bP, bN, bT);
        vec3 objectNormal = bTurn(aTurn, bN);`)
    .replace('#include <begin_vertex>', `
        vec3 transformed = aAt.xyz + bTurn(aTurn, bP);
        vPos = bP; vNl = bN; vTSP = bT; vAt = aAt; vHow = vec4(aHow.xyz, mod(floor(aHow.w), 2.0)); vRoof = mod(floor(aHow.w), 4.0) > 1.5 ? (aHow.w >= 64.0 ? 4.0 : aHow.w >= 32.0 ? 1.0 : aHow.w >= 16.0 ? 3.0 : aHow.w >= 8.0 ? 2.0 : 1.0) + fract(aHow.w) : 0.0;
        vCase = vec3(0.0);
        if (aHow.w >= 64.0) {
          // (how far along the shelf it stands is told within the 32nd of a turn: wasm/accra-trade/src/drinks.rs CASE)
          float bT = fract(aHow.w) * 32.0;
          vRoof = 4.0 + floor(bT) / 32.0; vCase = vec3(caseOn(0.0), (fract(bT) - 0.5) * 0.6, step(8.0, mod(aHow.w, 16.0)));
        }
        vRx = bTurn(aTurn, vec3(1.0, 0.0, 0.0)); vRy = bTurn(aTurn, vec3(0.0, 1.0, 0.0)); vRz = bTurn(aTurn, vec3(0.0, 0.0, 1.0));
        vFoot = (modelViewMatrix * vec4(aAt.xyz, 1.0)).xyz;
        ${STREET_AT}
        #ifdef BOTTLE_STREET
          if (vCase.x > 0.0) { vCase.x = caseOn(uNight); vStreet = vec3(0.0); }
        #endif
        ${then}`);
}

/** a patch lies in the surface: it takes the depth of a place 2.5 mm above it on the same line of sight, so what it lies on does
 *  not cut it and what stands before it hides it. `P`: its place before the eye */
const LIFT = /* glsl */ `
  void bLift(vec3 P) {
    float high = -dot(P, viewMatrix[1].xyz), f = min(0.0025 / max(high, 1e-4), 0.04 / max(length(P), 1e-3));
    vec4 q = projectionMatrix * vec4(P * (1.0 - f), 1.0);
    // (from below there is nothing to see of it)
    if (high > 0.0) gl_Position.z = q.z / q.w * gl_Position.w; else gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

/** whether a place of a patch hangs past the edge of the counter: the sun goes on past it, to something at least a hand lower */
const PAST = /* glsl */ `
  float bPast() {
    #if NUM_SUN_LIGHT_SHADOWS > 0
      vec4 p = vec4(vSunShadowWorldPosition.xyz - uSunTo * 0.10, 1.0);
      float v = vSunShadowWorldPosition.w;
      for (int i = 0; i < SUN_LIGHT_CASCADES; i++) if (v < sunShadowCascade[i].y) return getShadow(sunShadowMap[0], sunLightShadows[0].shadowMapSize, 1.0, sunLightShadows[0].shadowBias, 0.5, sunShadowMatrix[i] * p);
      return 0.0;
    #elif NUM_DIR_LIGHT_SHADOWS > 0
      return getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0, directionalLightShadows[0].shadowBias, 0.5, vDirectionalShadowCoord[0] + vec4(0.0, 0.0, 0.10 / 59.0, 0.0));   // (the drinks' page: a camera 59 m deep)
    #else
      return 0.0;
    #endif
  }`;

const FOOT = /* glsl */ `
  float bPool = 0.0, bRingy = 0.0;
  vec3 bLeans = vec3(0.0);
  bR = int(vAt.w + 0.5);
  b0 = bTab(0, 0); b1 = bTab(1, 0); b2 = bTab(2, 0); b3 = bTab(3, 0); b4 = bTab(4, 0); b5 = bTab(5, 0); b15 = bTab(15, 0); b17 = bTab(17, 0); b20 = bTab(20, 0); b21 = bTab(21, 0);
  bRoundOne = b1.x > 0.999 && b1.y < 2.05; bThin = b15.w > 0.5; bOpen = b17.y > 0.5;
  vec3 bF = vLoc, bg;
  float bOff = bField(vec3(bF.x, min(b20.x, 0.012), bF.z), 0, bg), bR0 = b2.w;
  // how much of the light goes through the whole of it
  vec3 bAll = pow(max(b3.rgb, vec3(1e-3)), vec3(min(vHow.x, 1.0) * 1.5 * bR0 / 0.05)) * pow(max(b2.rgb, vec3(1e-3)), vec3(2.6 * b0.w / 0.006)) * (1.0 - 0.8 * b3.w);
  float bDark = 1.0 - 0.75 * dot(bAll, vec3(0.3, 0.5, 0.2));
  // the sky it takes from the counter: half of it at the wall, less further off, nothing where the quad ends; and the thin dark line
  // where it stands
  float bOut = max(bOff, 0.0), bOcc = asin(clamp(bR0 / (bR0 + bOut), 0.0, 1.0)) / 3.14159265 * b0.x * b0.x / (b0.x * b0.x + bOut * bOut) * bDark * smoothstep(0.034, 0.012, bOut);
  // (under the middle of it less: that light came down through the drink)
  bOcc = max(bOcc, mix(0.55, 0.92, bDark) * exp(-max(bOff + 0.003, 0.0) / 0.0032) * mix(0.45, 1.0, smoothstep(-0.014, -0.004, bOff)));
  // what ran down a cold one stands round its foot, and it was put down once before, a finger's breadth away
  if (vHow.y > 0.25) {
    float a = atan(bF.x, -bF.z), cold = smoothstep(0.25, 0.8, vHow.y), edge = cold * (0.0006 + 0.0058 * pow(bNoise(vec2(a * 1.1 + 40.0 * vHow.z, 3.0)), 1.6) + 0.0010 * bNoise(vec2(a * 5.0, 60.0 * vHow.z)));
    float px = length(fwidth(bF.xz));
    bPool = smoothstep(edge + 0.0002 + px, edge - 0.0002 - px, bOff) * smoothstep(0.0, 0.0008, edge);
    bLeans = normalize(bg * vec3(1.0, 0.0, 1.0) + 1e-5) * smoothstep(edge - 0.0013, edge, bOff) * 0.8;
    float t = B_2PI * fract(vHow.z * 7.0), d = length(bF.xz - vec2(cos(t), sin(t)) * (0.008 + 0.010 * fract(vHow.z * 13.0))) - b20.z;
    bRingy = cold * smoothstep(0.0013 + px, 0.0004, abs(d - 0.0006)) * smoothstep(0.30, 0.55, bNoise(vec2(a * 1.7 + 11.0, vHow.z * 50.0)));
  }
  // the sun: which way through the bottle the ray that ends here came
  float bRunOut = bOff;
  float bu = vRun.x, bv = vRun.y, bz = bu * uSunRun.z;
  vec3 du = vec3(vAlong.x, 0.0, vAlong.y), dv = vec3(-du.z, 0.0, du.x);
  vec4 ha = bHalf(bz, b0.x, 0.0);
  float bw = ha.x;
  if (!bRoundOne) {
    vec4 hb = bHalf(bz, b0.x, 1.0);
    float n = 2.0 + (b1.y - 2.0) * smoothstep(b1.z, b1.w, ha.x), m = n / (n - 1.0);
    bw = pow(pow(abs(ha.x * dv.x) + 1e-6, m) + pow(abs(hb.x * dv.z) + 1e-6, m), 1.0 / m);
  }
  float bc = sqrt(max(bw * bw - bv * bv, 0.0)), z1 = (bu - bc) * uSunRun.z, z2 = (bu + bc) * uSunRun.z, soft = 0.0007 + 0.0055 * max(bu, 0.0);
  float bIn = smoothstep(-soft, soft, bw - abs(bv)) * smoothstep(-soft, soft, bu + bc) * smoothstep(-soft, soft, b0.x / uSunRun.z + bc * 0.6 - bu);
  vec3 bLet = vec3(1.0);
  if (bIn > 0.0) {
    float q = bv / max(bw, 1e-4), zm = clamp(0.5 * (z1 + z2), 0.0, b0.x), level = b0.z + (b0.y - b0.z) * vHow.x;
    float full = smoothstep(level + 0.004, level - 0.004, zm) * step(0.02, vHow.x);
    // (a ray that comes down steeply is bent more, seen from above)
    float c2 = uSunRun.w * uSunRun.w, bend = sqrt(max(1.8225 - 1.0 + c2, 0.1)) / max(uSunRun.w, 0.12);
    float at = bend < 1.45 ? (bend - 1.35) / 0.10 : bend < 1.6 ? 1.0 + (bend - 1.45) / 0.15 : bend < 1.8 ? 2.0 + (bend - 1.6) / 0.2 : bend < 2.05 ? 3.0 + (bend - 1.8) / 0.25 : bend < 2.4 ? 4.0 + (bend - 2.05) / 0.35 : bend < 2.9 ? 5.0 + (bend - 2.4) / 0.5 : 6.0 + min((bend - 2.9) / 0.7, 1.0);
    float x = abs(q) / 1.25, y = (clamp((bu / max(bw, 1e-4) - 0.5) / 8.0, 0.0, 1.0) * 63.0 + 0.5) / 128.0;
    vec4 lo = textureLod(uGather, vec2(x, y), 0.0), hi = textureLod(uGather, vec2(x, y + 0.5), 0.0);
    float gi = min(floor(at), 6.0);
    float g0 = gi < 4.0 ? lo[int(gi)] : hi[int(gi) - 4], g1 = gi < 3.0 ? lo[int(gi) + 1] : hi[int(gi) - 3];
    float lens = mix(g0, g1, at - gi);
    if (!bRoundOne) lens = mix(lens, 0.85 + 1.2 * smoothstep(0.80, 0.93, abs(q)) * smoothstep(1.0, 0.95, abs(q)), smoothstep(2.6, 5.0, b1.y));
    float chord = 2.0 * bc / max(uSunRun.w, 0.35) * 0.8;
    vec3 wet = lens * pow(max(b3.rgb, vec3(1e-3)), vec3(chord / 0.05)) * (1.0 - 0.9 * b3.w);
    // (the empty part: a shell; its edges turn the light away)
    vec3 dry = vec3(0.80 * smoothstep(1.02, 0.80, abs(q)) + 0.5 * smoothstep(0.06, 0.0, abs(abs(q) - 0.74)));
    bLet = mix(dry, wet, full) * pow(max(b2.rgb, vec3(1e-3)), vec3(2.0 * b0.w / max(sqrt(max(1.0 - q * q, 0.04)), 0.2) / 0.006));
    // what is stuck on it, on the side the sun goes in and the side it comes out
    for (int s = 0; s < 2; s++) {
      float y1 = s == 0 ? z1 : z2;
      vec3 P = du * bc * (s == 0 ? 1.0 : -1.0) + dv * bv; P.y = y1;
      float r = bHalf(y1, b0.x, 0.0).x, layer; vec2 f; vec4 uv;
      float a = bArc(bRoundTo(P), r), whole = bArc(3.14159265, r);
      for (int k = 0; k < 3; k++) if (bLabelAt(k, a, whole, y1, f, uv, layer)) {
        vec4 ink = textureLod(uInk, vec3(uv.xy + f * uv.zw, layer), 3.0);
        bLet *= mix(vec3(1.0), b15.y > 0.5 && b15.y < 1.5 ? 0.10 + 0.45 * ink.rgb : vec3(0.10), smoothstep(0.3, 0.7, ink.a));
      }
    }
    if (abs(b5.x - 5.0) < 0.5) bLet = vec3(0.0);
    if (b5.x > 0.5 && vHow.w < 0.5) bLet *= 1.0 - smoothstep(b5.z - 0.002, b5.z + 0.001, zm) * 0.97;
  }`;

/** what a bottle does to what it stands on: the dark at its foot, its shadow, the sun it gathers in its own colour. One quad
 *  each, over the same instances: it multiplies what is drawn there, and only where there is something to stand on */
export function footMaterial(maps: BottleMaps, sun: THREE.Vector3, to = 1e4): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color: 0xffffff });
  m.transparent = true; m.depthWrite = false;
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  const run = new THREE.Vector4();
  const uniforms = { uTab: { value: maps.tab }, uShape: { value: maps.shape }, uShapeK: { value: new THREE.Vector2(maps.shape.image.width, 1 / maps.shape.image.height) }, uInk: { value: maps.ink }, uWetTex: { value: maps.wet }, uGather: { value: maps.gather }, uSunRun: { value: run }, uSunTo: { value: sun }, uFeetTo: { value: to } };
  m.userData.sun = () => { const l = Math.hypot(sun.x, sun.z), n = Math.hypot(l, sun.y); run.set(l > 1e-4 ? -sun.x / l : 1, l > 1e-4 ? -sun.z / l : 0, Math.max(sun.y, 0.05) / Math.max(l, 0.05), l / Math.max(n, 1e-6)); };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aAt, aTurn, aHow; attribute float aLit;
        uniform highp sampler2D uTab, uShape; uniform vec2 uShapeK; uniform float uFeetTo; uniform vec4 uSunRun;   // which way shadows run, the sun's height over its run, its level part
        ${ROUND}\n${LIFT}
        varying vec3 vLoc; varying vec2 vRun; flat varying vec2 vAlong; flat varying vec4 vAt, vHow, vTurn;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n bLift(mvPosition.xyz);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        bR = int(aAt.w + 0.5);
        vec4 f0 = bTab(0, 0);
        float R = bTab(21, 0).x, pad = R + 0.035, L = min(f0.x / uSunRun.z, 2.0 * f0.x);
        vRun = vec2(mix(-pad, L + pad, position.x), position.y * pad);
        vec3 off = vec3(uSunRun.x * vRun.x - uSunRun.y * vRun.y, 0.0, uSunRun.y * vRun.x + uSunRun.x * vRun.y);
        // (only under one that stands, and near)
        if (aAt.w < -0.5 || length((modelViewMatrix * vec4(aAt.xyz, 1.0)).xyz) > uFeetTo || mod(floor(aHow.w), 8.0) > 3.5 || bTurn(aTurn, vec3(0.0, 1.0, 0.0)).y < 0.985) off = vec3(0.0);
        vec3 transformed = aAt.xyz + off;
        vec4 back = vec4(-aTurn.xyz, aTurn.w);
        vLoc = bTurn(back, off); vAlong = bTurn(back, vec3(uSunRun.x, 0.0, uSunRun.y)).xz; vAt = aAt; vHow = vec4(aHow.xyz, mod(floor(aHow.w), 2.0)); vTurn = aTurn;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D uTab, uShape; uniform highp sampler2DArray uInk; uniform sampler2D uGather, uWetTex; uniform vec2 uShapeK; uniform vec4 uSunRun; uniform vec3 uSunTo;
        varying vec3 vLoc; varying vec2 vRun; flat varying vec2 vAlong; flat varying vec4 vAt, vHow, vTurn;
        ${ROUND}\n${HOLD}\n${TRACE}`)
      .replace('#include <map_fragment>', FOOT)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bPool + bRingy > 0.01 ? 0.07 : 1.0;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bTurn(vTurn, bLeans), 0.0)).xyz);')
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${PAST}`)
      .replace('#include <opaque_fragment>', `
        vec3 bSun = vec3(0.0);
        #if NUM_DIR_LIGHTS > 0 || NUM_SUN_LIGHTS > 0
          bSun = directLight.color * max(dot(directLight.direction, normal), 0.0);
          if (bIn > 0.0 && bRunOut > 0.02 && dot(bSun, vec3(1.0)) > 1e-3) bIn *= 1.0 - bPast();
        #endif
        vec3 bRest = max(reflectedLight.directDiffuse * 3.14159265 - bSun, vec3(0.0)) + reflectedLight.indirectDiffuse * 3.14159265, bWas = bSun + bRest;
        // (under it, seen through some other glass: in the colour of what stands there, not a black spot)
        vec3 bKeep = 1.0 - bOcc * (1.0 - 0.8 * smoothstep(0.0, -0.005, bOff) * sqrt(bAll));
        outgoingLight = (bRest * bKeep + bSun * mix(vec3(1.0), bLet, bIn) * (0.5 + 0.5 * bKeep)) / max(bWas, vec3(1e-4));
        // (wet wood is darker, and shines: over what a middling surface gives back, as it is multiplied in)
        outgoingLight *= 1.0 - 0.34 * max(bPool, 0.6 * bRingy);
        outgoingLight += max(bPool, 0.35 * bRingy) * min((reflectedLight.directSpecular * mix(vec3(1.0), bLet, bIn) + reflectedLight.indirectSpecular * (1.0 - bOcc)) / max(bWas * 0.10, vec3(1e-4)), vec3(24.0));
        diffuseColor.a = 1.0;
        #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
  };
  m.customProgramCacheKey = () => 'tradeBottleFeet';
  return m;
}

/** the same where the full one is not paid for (Low, Medium): the dark at its foot, and how wet it is there */
export function footPlainMaterial(maps: BottleMaps, to = 1e4): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...tableUniforms(maps), uFeetTo: { value: to } },
    vertexShader: /* glsl */ `
      attribute vec4 aAt, aTurn, aHow; attribute float aLit;
      uniform highp sampler2D uTab, uShape; uniform vec2 uShapeK; uniform float uFeetTo;
      ${ROUND}\n${LIFT}
      varying vec2 vOff; flat varying vec4 vOf;
      void main() {
        bR = int(aAt.w + 0.5);
        float R = bTab(2, 0).w, pad = R + 0.028;
        vec3 off = vec3((position.x * 2.0 - 1.0) * pad, 0.0, position.y * pad);
        if (aAt.w < -0.5 || length((modelViewMatrix * vec4(aAt.xyz, 1.0)).xyz) > uFeetTo || mod(floor(aHow.w), 8.0) > 3.5 || bTurn(aTurn, vec3(0.0, 1.0, 0.0)).y < 0.985) off = vec3(0.0);
        vec3 own = bTurn(vec4(-aTurn.xyz, aTurn.w), off);
        vOff = own.xz * vec2(1.0, 1.0 / bTab(1, 0).x); vOf = vec4(R, bTab(20, 0).z, bTab(0, 0).x, aHow.y);
        vec3 P = (modelViewMatrix * vec4(aAt.xyz + off, 1.0)).xyz;
        gl_Position = projectionMatrix * vec4(P, 1.0);
        bLift(P);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vOff; flat varying vec4 vOf;
      void main() {
        float l = length(vOff), o = max(l - vOf.x, 0.0);
        float sky = asin(clamp(vOf.x / (vOf.x + o), 0.0, 1.0)) / 3.14159265 * vOf.z * vOf.z / (vOf.z * vOf.z + o * o) * smoothstep(0.028, 0.012, o);
        float k = 1.0 - max(0.75 * sky, 0.8 * exp(-max(l - vOf.y, 0.0) / 0.0035));
        k *= 1.0 - 0.18 * smoothstep(0.3, 0.8, vOf.w) * smoothstep(0.006, 0.0, l - vOf.y);
        #ifdef TONE_MAPPING
          k = pow(k, 1.0 / 2.2);      // (straight onto the screen: a share of its values, not of the light)
        #endif
        gl_FragColor = vec4(vec3(k), 1.0);
      }` });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.userData.sun = () => {};
  return m;
}

// ------------------------------------------------------------ ice
/** a lump of it: a block with its corners melted round. `n` x `n` a side */
export function iceGeometry(n = 4): THREE.InstancedBufferGeometry {
  const box = new THREE.BoxGeometry(2, 2, 2, n, n, n), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', box.getAttribute('position')); g.setAttribute('normal', box.getAttribute('normal'));
  g.setIndex(box.getIndex());
  return g;
}

/** broken ice, wet: clear at its skin, milky in its heart where the air froze in, cracked; what lies behind comes through it
 *  bent. An instance: (x, y, z, half its size) · turn · (its own number, 1 under a roof, the way it looks out from there) */
export function iceMaterial(behind: Behind, night?: BottleMaps['night']): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0 });
  m.transparent = true; m.blending = THREE.NoBlending; m.depthWrite = true;
  if (night) m.defines = { ...m.defines, BOTTLE_STREET: '' };
  const uniforms = { ...behindUniforms(behind), ...bottleAround, ...night };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aAt, aTurn, aHow; attribute float aLit;
        varying vec3 vP, vNo; flat varying vec3 vEye, vRx, vRy, vRz; flat varying vec2 vOwn; flat varying float vRoof, vBig;
        vec3 bTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
        ${STREET}`)
      .replace('#include <beginnormal_vertex>', `
        // (each its own: longer one way than another, its corners gone more here than there)
        vec3 iK = 0.72 + 0.55 * fract(aHow.x * vec3(17.31, 43.77, 91.13)), iF = 6.2832 * fract(aHow.x * vec3(7.7, 23.1, 61.9));
        vec3 iR = normalize(position), iP = mix(position, iR * 1.12, 0.42 + 0.30 * fract(aHow.x * 131.7));
        float iD = 1.0 + 0.10 * sin(dot(iR, vec3(2.9, 1.7, 2.3)) + iF.x) + 0.07 * sin(dot(iR, vec3(-3.9, 4.3, 1.1)) + iF.y);
        iP *= iK * iD;
        vec3 iN = normalize(normalize(mix(normal, iR, 0.55)) / iK);
        vec3 objectNormal = bTurn(aTurn, iN);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = aAt.xyz + bTurn(aTurn, iP * aAt.w);
        vP = iP; vNo = iN; vOwn = vec2(aHow.x, 0.0); vRoof = aHow.y > 0.5 ? aHow.y + aHow.z : 0.0; vBig = aAt.w;
        vRx = bTurn(aTurn, vec3(1.0, 0.0, 0.0)); vRy = bTurn(aTurn, vec3(0.0, 1.0, 0.0)); vRz = bTurn(aTurn, vec3(0.0, 0.0, 1.0));
        vEye = bTurn(vec4(-aTurn.xyz, aTurn.w), -(transpose(mat3(modelViewMatrix)) * modelViewMatrix[3].xyz) - aAt.xyz) / aAt.w;
        ${STREET_AT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uBack; uniform vec4 uBackEye; uniform vec2 uBackLit; uniform float uBackPx;
        varying vec3 vP, vNo; flat varying vec3 vEye, vRx, vRy, vRz; flat varying vec2 vOwn; flat varying float vRoof, vBig; const vec3 vCase = vec3(0.0);
        ${DISPLAY}
        float iH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float iNoise(vec3 p) {
          vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(iH(i), iH(i + vec3(1,0,0)), f.x), mix(iH(i + vec3(0,1,0)), iH(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(iH(i + vec3(0,0,1)), iH(i + vec3(1,0,1)), f.x), mix(iH(i + vec3(0,1,1)), iH(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        vec3 iOutV = vec3(0.0), iThrough = vec3(0.0);`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${AROUND}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Direct_Ice(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
          RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
          float c = 1.0 - dot(L.direction, iOutV);
          iThrough += L.color * (min(0.10 * exp(-c / 0.03) / 0.19, 3.0) + 0.018);
          r.directDiffuse += L.color * m.diffuseColor * 0.45 * RECIPROCAL_PI * (0.35 + 0.65 * max(-dot(L.direction, gn), 0.0));   // (light runs all through it)
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Ice
#define LL_WHOLE`)
      .replace('#include <map_fragment>', `
        float own = vOwn.x * 57.0, px = max(length(dFdx(vP)), length(dFdy(vP)));
        vec3 nl = normalize(vNo), d = normalize(vP - vEye);
        // (melting: its faces dished)
        nl = normalize(nl + 0.34 * (vec3(iNoise(vP * 2.3 + own), iNoise(vP * 2.3 + own + 19.0), iNoise(vP * 2.3 + own + 41.0)) - 0.5) + 0.10 * (vec3(iNoise(vP * 9.0 + own), iNoise(vP * 9.0 + own + 7.0), iNoise(vP * 9.0 + own + 13.0)) - 0.5) * smoothstep(0.12, 0.03, px));
        if (dot(nl, d) > -0.02) nl = normalize(nl - d * (dot(nl, d) + 0.03));
        vec3 r = refract(d, nl, 1.0 / 1.31);
        // the way through its middle, and how far
        float b = dot(vP, r), far_ = sqrt(max(b * b - dot(vP, vP) + 1.15, 0.0)) - b, near_ = length(vP + r * clamp(-b, 0.0, far_));
        vec3 at = vP + r * clamp(-b, 0.0, far_);
        float air = 0.35 + 0.65 * fract(own * 3.7);
        float milk = air * smoothstep(0.80, 0.10, near_ + 0.5 * (iNoise(at * 3.1 + own) - 0.5));
        milk += (1.0 - milk) * 0.42 * smoothstep(0.66, 0.90, iNoise(at * vec3(16.0, 4.0, 16.0) + own)) * smoothstep(1.0, 0.45, near_);      // needles of air round it
        // cracks: two sheets through it, seen where the way crosses them
        for (int i = 0; i < 2; i++) {
          vec3 q = normalize(vec3(iH(vec3(own, float(i), 1.0)), iH(vec3(own, float(i), 2.0)), iH(vec3(own, float(i), 3.0))) - 0.5);
          float t = (0.35 * (iH(vec3(own, float(i), 4.0)) - 0.5) - dot(vP, q)) / (dot(r, q) + 1e-4);
          if (t > 0.0 && t < far_) { vec3 c = vP + r * t; milk += (1.0 - milk) * 0.5 * smoothstep(0.50, 0.72, iNoise(c * 3.4 + own + 5.0)) * smoothstep(0.35, 0.65, iNoise(c * 13.0 + own)); }
        }
        diffuseColor = vec4(vec3(0.86, 0.90, 0.92) * milk, 1.0);`)
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        vec3 outW = vRx * r.x + vRy * r.y + vRz * r.z;
        vec3 normal = normalize((viewMatrix * vec4(vRx * nl.x + vRy * nl.y + vRz * nl.z, 0.0)).xyz), nonPerturbedNormal = normal;
        iOutV = normalize((viewMatrix * vec4(outW, 0.0)).xyz);`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_maps>', AROUND_MAPS)
      .replace('#include <opaque_fragment>', `
        vec3 back = vec3(0.0);
        #if defined(ENVMAP_TYPE_CUBE_UV) || defined(BOTTLE_ROOM)
          back = bAround(outW, 0.25);
        #endif
        vec3 v = -vViewPosition + mat3(viewMatrix) * (outW * (far_ * vBig + 0.03));
        if (uBackLit.x > 0.5 && v.z < -0.01) {
          vec2 u = (v.xy * uBackEye.xy / -v.z - uBackEye.zw) * 0.5 + 0.5, e = smoothstep(vec2(0.0), vec2(0.07), u) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - u);
          back = mix(back, BSCENE(textureLod(uBack, u, clamp(log2(uBackPx * 0.010 / -v.z), 0.0, 5.0)).rgb), e.x * e.y);
        }
        outgoingLight += (1.0 - min(milk, 1.0)) * (1.0 - 0.04) * exp(-far_ * vBig * vec3(9.0, 2.6, 1.6)) * (back + iThrough);
        diffuseColor.a = 1.0;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (night ? 'tradeIceN' : 'tradeIce');
  behind.readers.push(m);
  return m;
}

/** a set of them at one level of detail: `room` at most */
export class BottleSet {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  readonly rec: Float32Array<ArrayBuffer>;
  private buf: THREE.InstancedInterleavedBuffer;

  constructor(g: THREE.InstancedBufferGeometry, readonly room: number, material: THREE.Material) {
    this.rec = new Float32Array(room * BOTTLE_REC);
    this.buf = new THREE.InstancedInterleavedBuffer(this.rec, BOTTLE_REC, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('aHow', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.setAttribute('aLit', new THREE.InterleavedBufferAttribute(this.buf, 1, 12));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.receiveShadow = true;
  }

  /** `n` of them, laid into `rec` before */
  show(n: number): void {
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    if (n > 0) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * BOTTLE_REC); this.buf.needsUpdate = true; }
  }
}

/** what they do to what they stand on, by the same records: two triangles each (`footMaterial`, `footPlainMaterial`) */
export function footSet(room: number, foot: THREE.Material): BottleSet {
  const q = new THREE.InstancedBufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  q.setIndex([0, 2, 1, 1, 2, 3]);
  const s = new BottleSet(q, room, foot);
  s.mesh.onBeforeRender = () => { (foot.userData.sun as () => void)(); };
  return s;
}
