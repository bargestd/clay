// Waste bins in Accra's compounds and streets (Kobina, 14 Dec 2026: "waste bins ... cheap, instanced, high quality,
// from my models"). Where each stands: the generation worker (src/gen/wasteBins.ts, wasm/accra-gen bins.rs), in a
// chunk's building detail as Props records (41 a bin, 42 a skip, 43 a heap of bags). The models (tools/houses/bins.py
// and the worklog, docs/worklog/bins-session.md):
//
//   0 the 240 L wheelie bin (BLENDERBROCPT, CC BY 4.0)   2 the painted oil-drum bin (made in code, tools/houses/binproc.py)
//   1 the skip with its refuse heaped over the rim (OBJ   3 a heap of tied bags and refuse (made in code)
//     scan, licence to ask Kobina; the refuse made in code)
//
//   4 the wheelie overfull (Kobina, 18 Dec 2026: "trash filled home bins"): the same model, its lid riding on the bags
//     heaped in it (tools/houses/wheelieopen.py, refuse.py); about a third of the city's home bins
//
// One plastic bin (Kobina, 15 Dec 2026: "I want us to use one, that we can instance only one mesh but then add a
// different color for each one we place"): every plastic bin is the wheelie, in a paint of its own; the ones placed
// from the editor's asset library (src/render/gameProps.ts) in the colour picked for each. The city's waste company,
// ZoomRat, and the Chale City logo are printed in white on the wheelie's front and the skip's long sides
// (tools/houses/binprint.py: one 512 x 256 coverage picture, 128 KB).
//
// drawn at three levels by distance:
//
//   near  (Quality.wasteBins m; the skip and heap BIG x that)   his models (the wheelie through his remesher at a near
//                                                               count, 1761 triangles; the skip as it is), his
//                                                               textures, the makers' logos painted out
//   mid   (to MID x that)                                       his remesher's middle level (316 and 748 triangles),
//                                                               its look baked from his textures (256 px)
//   far   (to FAR m, the skip and heap FAR_BIG)                 a box of ten triangles reading pictures of the middle
//                                                               level's sides, cut to its outline; the drum and heap
//                                                               eight-sided (24, 40 triangles)
//
// and none beyond, where a bin is under 3 px at 1080p. The city's own are changed one at a time in the editor
// (src/editor/modules/cityBins.tsx): world.json `bins` goes to wasm/accra-bins (setEdits), which lays it over each chunk's
// records as they come, so nothing is generated again and a frame pays nothing for it. Colour and wear are per bin in the shader, never a texture per
// variant: each model's paintable part is marked in its texture's alpha (its shading kept as grey detail, as bright as
// what is round it), painted the bin's colour (wasm/accra-bins: Zoomlion green the most, black, grey, blue, maroon;
// drums whatever paint was to hand); by its age, the plastic faded by the sun and scuffed, steel rusting where its paint
// has gone, grime at the foot, harmattan dust on what faces up.
//
// Cost (perf-gate): one program (a standard material reading texture arrays), fifteen draws at most (five models, three
// levels), the near and middle ones small shadow casters with the props. Which bin at which level is chosen in Rust
// (wasm/accra-bins) when the chunks change, the view changes (Quality.viewCull) or the camera has moved REFRESH m, never
// a frame otherwise; the lists copied once into the instance buffers. Downloads 560 KB of geometry, 1.1 MB of textures
// (KTX2) and the 128 KB print after the city is ready. With Quality.wasteBins 0 none of it: no module, no download, no
// draws (and the bins placed from the asset library are not drawn either).
import * as THREE from 'three';
import init, { Bins } from '../wasm/bins/accra_bins.js';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';
import { copyList, HEAP, REFUSE_TURN, Refuse } from './refuse';
import { binEdits } from './gameProps';
import type { BinEdit } from '../data/worldEdits';

const MODELS = 5;
const M_HEAP = 3;
const LEVELS = 3;
const REFRESH = 8;
/** the middle level to this times the near range; the skip and heap's levels BIG times the bins' */
const MID = 4;
const BIG = 1.5;
/** the far level to FAR m, the skip and heap to FAR_BIG */
const FAR = 150;
const FAR_BIG = 250;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** the key the bins placed from the asset library are kept under (wasm/accra-bins set_placed). Props hands every key it
 *  is given to set() as well, the placed street lamps' -1 among them (src/traffic/placedPoles.ts), so this one is a key no
 *  chunk or other layer uses: -1 had the lamps wipe the placed bins */
const PLACED_KEY = -7_101;

const BIN_GLSL = /* glsl */ `
  float wbHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wbNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(wbHash(i), wbHash(i + vec2(1, 0)), u.x), mix(wbHash(i + vec2(0, 1)), wbHash(i + vec2(1, 1)), u.x), u.y);
  }
  // the print (tools/houses/binprint.py): ZoomRat and the Chale City logo, each its rectangle in the picture (u0, v0 its
  // top, u1, v1); a mark laid on a face in the model's own metres (p: across as seen from in front, up), over \`box\`
  // (left, bottom, right, top). Sampled whatever the face, so its mipmap is chosen as everywhere else, and kept only
  // inside its box
  const vec4 WB_ZOOMRAT = vec4(0.0156, 0.0469, 0.9844, 0.3594);
  const vec4 WB_CHALE = vec4(0.1719, 0.4375, 0.8281, 0.9688);
  float wbMark(sampler2D t, vec2 p, vec4 box, vec4 uv) {
    vec2 q = (p - box.xy) / (box.zw - box.xy);
    float c = texture(t, vec2(mix(uv.x, uv.z, clamp(q.x, 0.0, 1.0)), mix(uv.w, uv.y, clamp(q.y, 0.0, 1.0)))).r;
    return q.x >= 0.0 && q.x <= 1.0 && q.y >= 0.0 && q.y <= 1.0 ? c : 0.0;
  }
`;

/** the bins' material: `tex` the level's arrays (albedo with the paint mask in alpha, normals, occlusion-roughness-
 *  metal); `far`: the far pictures (only the albedo, its alpha 0 outside the outline and 0.5 + 0.5 mask inside) */
function binMaterial(shared: SharedUniforms, alb: THREE.Texture, nrm: THREE.Texture | null, orm: THREE.Texture | null, far: boolean,
  print: THREE.Texture): THREE.MeshStandardMaterial {
  // (a 1 px stand-in as the normal map, so three declares its derivative frame: the array's normals are read instead)
  const dummy = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  dummy.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ normalMap: dummy, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.normalScale.set(1, -1);
  const u = { uAlb: { value: alb }, uNrm: { value: nrm ?? alb }, uOrm: { value: orm ?? alb }, uFar: { value: far ? 1 : 0 }, uPrint: { value: print } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aA;
        attribute vec4 aCol;
        attribute vec4 aInst;
        varying vec2 vUvB; varying vec4 vA; varying vec3 vCol; varying vec4 vInst; varying vec3 vPL; varying vec3 vNL; varying vec3 vPW;
        ${REFUSE_TURN}`)
      // (a skip's rubbish at the middle level: turned as the near one is, src/render/refuse.ts)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float wbTurn = aA.y == 2.0 && aA.x == 1.0 ? refuseTurn(instanceMatrix[3].xyz) : 1.0;
        objectNormal.xz *= wbTurn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.xz *= wbTurn;
        vUvB = uv; vA = vec4(aA.xy, aA.zw / 255.0); vCol = pow(aCol.rgb, vec3(2.2)); vInst = aInst; vPL = transformed; vNL = objectNormal;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb, uNrm, uOrm;
        uniform sampler2D uPrint;
        uniform float uFar, uNight;
        varying vec2 vUvB; varying vec4 vA; varying vec3 vCol; varying vec4 vInst; varying vec3 vPL; varying vec3 vNL; varying vec3 vPW;
        ${BIN_GLSL}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 wbUv = vec3(vUvB, vA.x);
        float wbKind = vA.y;
        vec4 wbT = wbKind < 0.5 ? texture(uAlb, wbUv) : vec4(1.0);
        float wbMask = 0.0;
        vec3 wbC;
        if (wbKind < 0.5) {
          // (his textures: the paintable part marked in alpha, its shading kept as grey at 0.214, so paint * t / 0.214)
          if (uFar > 0.5) { if (wbT.a < 0.25) discard; wbMask = clamp(wbT.a * 2.0 - 1.0, 0.0, 1.0); } else wbMask = wbT.a;
          wbC = mix(wbT.rgb, vInst.rgb * wbT.rgb * 4.67, wbMask);
        } else if (wbKind < 1.5) {     // (the drum's paint; an empty one shows its steel from inside, under the lining: bare and dark)
          wbMask = gl_FrontFacing ? 1.0 : 0.0;
          wbC = gl_FrontFacing ? vInst.rgb * vCol : vec3(0.045, 0.034, 0.027);
        }
        else wbC = vCol;                                                      // (refuse and bags: their own colours)
        vec3 wbN = normalize(vNL);
        // ---- ZoomRat and the city's logo, printed on the paint (white, or near-black on a light paint): the wheelie (layer 0) on its front (-Z, its
        // wheels behind), the logo over the name; the skip (layer 1) on both long sides (+-Z), the logo to the left of
        // the name as each side is seen. The instance's size is in its matrix: these are the model's own metres
        float wbSide = wbN.z < 0.0 ? -1.0 : 1.0;
        vec2 wbP = vec2(wbSide * vPL.x, vPL.y);
        bool wbSkip = vA.x > 0.5;
        float wbInk = wbSkip
          ? max(wbMark(uPrint, wbP, vec4(-0.27, 0.72, 1.33, 0.978), WB_ZOOMRAT), wbMark(uPrint, wbP, vec4(-1.33, 0.67, -0.43, 1.034), WB_CHALE))
          : max(wbMark(uPrint, wbP, vec4(-0.2, 0.668, 0.2, 0.733), WB_ZOOMRAT), wbMark(uPrint, wbP, vec4(-0.157, 0.785, 0.157, 0.912), WB_CHALE));
        // (on the faces turned outwards only: an empty skip shows its inner walls)
        float wbFace = wbSkip ? step(0.6, wbN.z * sign(vPL.z)) : step(0.6, -wbN.z);
        wbInk *= wbFace * step(0.5, wbMask) * step(wbKind, 0.5);
        // (white ink on a dark paint, near-black on a light one: beige, yellow, white bins)
        float wbInkTone = dot(vInst.rgb, vec3(0.2126, 0.7152, 0.0722)) > 0.3 ? 0.035 : 0.78;
        wbC = mix(wbC, vec3(wbInkTone) * clamp(wbT.rgb * 4.67, 0.0, 1.2), wbInk);
        // ---- its age (0 new .. 1 old), in the model's own frame
        float wbAge = vInst.a;
        float wbUp = smoothstep(0.35, 0.9, wbN.y);
        float wbLow = 1.0 - smoothstep(0.0, 0.35, vPL.y);
        float wbAlong = abs(wbN.z) > 0.5 ? vPL.x : vPL.z;
        float wbBlot = wbNoise(vec2(wbAlong, vPL.y) * 7.0 + vPW.xz * 0.37);
        float wbSteel = wbKind > 0.5 && wbKind < 1.5 || (wbKind < 0.5 && vA.x > 0.5) ? 1.0 : 0.0;
        // plastic: the sun fades its paint towards a chalky grey, scuffs show lighter
        float wbFade = (1.0 - wbSteel) * wbMask * wbAge;
        wbC = mix(wbC, mix(wbC, vec3(dot(wbC, vec3(0.33))) * 1.25 + 0.02, 0.6), wbFade * 0.55);
        // steel: rust where the paint has gone, more low down and with age
        float wbRust = wbSteel * wbMask * smoothstep(0.62, 0.86, wbNoise(vec2(wbAlong, vPL.y) * 11.0 + vPW.xz * 0.21) + 0.25 * wbLow) * wbAge;
        wbC = mix(wbC, vec3(0.20, 0.075, 0.03) * (0.7 + 0.6 * wbBlot), wbRust * 0.9);
        // grime at the foot and down the faces; harmattan dust on what faces up
        wbC *= 1.0 - wbAge * (0.25 * wbLow + 0.1 * wbBlot) * (1.0 - wbUp);
        wbC = mix(wbC, vec3(0.42, 0.34, 0.26) * (0.85 + 0.3 * wbBlot), wbUp * wbAge * (0.25 + 0.3 * wbBlot) * (wbKind > 1.5 ? 0.3 : 1.0));
        diffuseColor.rgb *= wbC;
        // (the made-in-code parts' occlusion, his textures' below)
        if (wbKind > 0.5) diffuseColor.rgb *= mix(1.0, vA.z, 0.7);`)
      .replace('#include <roughnessmap_fragment>', `
        vec3 wbO = wbKind < 0.5 && uFar < 0.5 ? texture(uOrm, wbUv).rgb : vec3(1.0, 0.7, 0.0);
        if (wbKind < 0.5 && uFar < 0.5) diffuseColor.rgb *= mix(1.0, wbO.r, 0.5);
        float roughnessFactor = wbKind < 0.5 ? wbO.g : mix(0.9, 0.22, vA.w);
        roughnessFactor = clamp(roughnessFactor + wbAge * (0.25 * wbUp + 0.3 * wbRust + 0.15 * wbFade), 0.2, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `
        float metalnessFactor = wbKind < 0.5 && uFar < 0.5 ? wbO.b * 0.3 * (1.0 - wbMask) * (1.0 - wbRust) : 0.0;`)
      .replace('#include <normal_fragment_maps>', `
        if (wbKind < 0.5 && uFar < 0.5) {
          vec3 mapN = texture(uNrm, wbUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'waste-bins';
  return m;
}

/** bins.bin (tools/houses/binpack.py): fifteen meshes, each a view of the file's own bytes (no copying, no loop) */
function parse(buf: ArrayBuffer): THREE.BufferGeometry[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  let o = 8 + n * 8;
  const out: THREE.BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    const nv = dv.getUint32(8 + k * 8, true), ni = dv.getUint32(12 + k * 8, true);
    const f = new THREE.InterleavedBuffer(new Float32Array(buf, o, nv * 10), 10);
    const b = new THREE.InterleavedBuffer(new Uint8Array(buf, o, nv * 40), 40);
    o += nv * 40;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(f, 3, 3));
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 6));
    // (layer, kind, occlusion, gloss as bytes; r, g, b as 0..1)
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 4, 32, false));
    g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(b, 4, 36, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
    o += ni * 2; o += (4 - (o % 4)) % 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    out.push(g);
  }
  return out;
}

/** one of the city's own as the city has it: its type (PROP), place, foot, heading (radians clockwise from north) and
 *  variant, and the key of the edit that is its, if it has one */
export interface CityBin { type: number; x: number; y: number; z: number; head: number; variant: number; edit: string | null }
const cityBin = (r: Float32Array, i: number, edits: Record<string, BinEdit> | undefined): CityBin =>
  ({ type: r[i], x: r[i + 1], y: r[i + 2], z: r[i + 3], head: r[i + 4], variant: r[i + 5], edit: r[i + 6] < 0 ? null : Object.keys(edits ?? {})[r[i + 6]] ?? null });

export class WasteBins {
  readonly group = new THREE.Group();
  /** bins in the buffers now: near, middle, far */
  readonly shown = [0, 0, 0];
  private kept: Bins | null = null;
  private mem: WebAssembly.Memory | null = null;
  /** chunks that came before the module did */
  private readonly early = new Map<number, Float32Array | null>();
  private earlyPlaced: Float32Array | null = null;
  private edits: Record<string, BinEdit> | undefined;
  /** level x MODELS + model */
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(LEVELS * MODELS).fill(null);
  private geoms: THREE.BufferGeometry[] | null = null;
  private mats: THREE.MeshStandardMaterial[] | null = null;
  private readonly view = new Float32Array(33);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity; private lastZ = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  /** the near rubbish, the flies, the roaches (src/render/refuse.ts) */
  private readonly refuse: Refuse;

  /** `near`: Quality.wasteBins (m of his models); `bugs`: Quality.binBugs (m; 0 none); `ground`: the drawn ground's
   *  height at local x, y */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: number, bugs: number, private readonly ground: (x: number, y: number) => number) {
    this.group.name = 'wastebins';
    scene.add(this.group);
    this.refuse = new Refuse(this.group, shared, near * BIG, bugs, ground);
  }

  /** the module, the models and their textures, after the city is ready */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const bin = (f: string) => fetch(`${TEX_ROOT}${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
    const [out, geo, pr, tn, tm, tf] = await Promise.all([
      init(), bin('bins.bin'), bin('bins_print.bin'),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}bins_${k}.ktx2`), { color: [true, false, false], aniso: 4, repeat: true }),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}binmid_${k}.ktx2`), { color: [true, false, false], aniso: 4, repeat: true }),
      loadKtx2(renderer, [`${TEX_ROOT}binfar_albedo.ktx2`], { color: [true] }),
      this.refuse.load(renderer, TEX_ROOT, parse),
    ]);
    this.mem = out.memory;
    this.kept = new Bins();
    // (the print: one channel, its mipmaps made by the GPU)
    const print = new THREE.DataTexture(new Uint8Array(pr), 512, 256, THREE.RedFormat, THREE.UnsignedByteType);
    print.generateMipmaps = true;
    print.minFilter = THREE.LinearMipmapLinearFilter;
    print.magFilter = THREE.LinearFilter;
    print.anisotropy = 4;
    print.needsUpdate = true;
    // (the vertices are uploaded twice, as floats and as bytes: two views of one file)
    memory.add('wastebins', tn.gpuBytes + tm.gpuBytes + tf.gpuBytes + 2 * geo.byteLength + Math.round(pr.byteLength * 4 / 3));
    this.geoms = parse(geo);
    this.mats = [binMaterial(this.shared, tn.textures[0], tn.textures[1], tn.textures[2], false, print),
      binMaterial(this.shared, tm.textures[0], tm.textures[1], tm.textures[2], false, print), binMaterial(this.shared, tf.textures[0], null, null, true, print)];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(this.group, [...this.refuse.warm(), ...[0, MODELS, 2 * MODELS].map((k) => {
      const w = new THREE.InstancedMesh(this.geoms![k].clone(), this.mats![(k / MODELS) | 0], 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = k < 2 * MODELS ? 'props' : 'detail_wastebins';
      w.castShadow = k < 2 * MODELS;
      return w;
    })], true);
    this.setEdits(this.edits);
    for (const [k, p] of this.early) this.kept.set(k, p ?? new Float32Array(0));
    this.early.clear();
    if (this.earlyPlaced) this.kept.set_placed(PLACED_KEY, this.earlyPlaced);
    this.earlyPlaced = null;
    this.dirty = true;
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('wastebins', old.instanceMatrix.count * 80); }
    // (the near heap is the near rubbish's own: its things, its atlas)
    const heap = k === M_HEAP, src = heap ? this.refuse.geoms[HEAP] : this.geoms![k];
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, heap ? this.refuse.mat! : this.mats![(k / MODELS) | 0], cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (near and middle: small shadow casters with the props; far: none)
    m.name = k < 2 * MODELS ? 'props' : 'detail_wastebins';
    m.castShadow = k < 2 * MODELS;
    memory.add('wastebins', cap * 80);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** a chunk's building detail (Props.set's array), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    if (!this.kept) { this.early.set(chunkKey, props); return; }
    if (this.kept.set(chunkKey, props ?? new Float32Array(0))) this.dirty = true;
  }

  /** the bins placed from the asset library (src/render/gameProps.ts): eight floats each (type, x, y, foot height,
   *  heading clockwise from north, variant, colour 0xRRGGBB + 1 or 0, size), all of them each time */
  setPlaced(recs: Float32Array): void {
    if (!this.kept) { this.earlyPlaced = recs; return; }
    if (this.kept.set_placed(PLACED_KEY, recs)) this.dirty = true;
  }

  /** the city's own as the editor changed them (world.json `bins`), all of them each time: as the world loads, and at a
   *  step in the editor */
  setEdits(edits: Record<string, BinEdit> | undefined): void {
    this.edits = edits;
    if (!this.kept) return;
    this.kept.set_edits(binEdits(edits, this.ground));
    this.dirty = true;
  }

  /** the city's own that a ray meets first, as far as they are drawn (the editor's click) */
  pick(ray: THREE.Ray): (CityBin & { distance: number }) | null {
    const { origin: o, direction: d } = ray;
    const r = this.visible ? this.kept?.pick(o.x, o.y, o.z, d.x, d.y, d.z, FAR, FAR_BIG) : undefined;
    return r?.length ? { ...cityBin(r, 1, this.edits), distance: r[0] } : null;
  }

  /** the city's own standing in a box of the ground, the ones taken out among them (the editor's list of a block's) */
  within(x0: number, y0: number, x1: number, y1: number): CityBin[] {
    const r = this.kept?.within(x0, y0, x1, y1) ?? new Float32Array(0), out: CityBin[] = [];
    for (let i = 0; i < r.length; i += 7) out.push(cityBin(r, i, this.edits));
    return out;
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** the nearest swarm of flies, for their sound (src/sound/ambience.ts) */
  swarm(p: THREE.Vector3): ReturnType<Refuse['swarm']> { return this.visible ? this.refuse.swarm(p) : null; }

  /** once a frame: the camera (three's axes) and the clock (s); the lists' refresh only when due */
  update(p: THREE.Vector3, t: number): void {
    if (this.warmed?.()) this.warmed = null;
    this.choose(p);
    this.refuse.update(p, t, this.visible);
  }

  private choose(p: THREE.Vector3): void {
    const kept = this.kept;
    if (!kept || !this.mem) return;
    if (!this.dirty && Math.abs(p.x - this.lastX) < REFRESH && Math.abs(p.z - this.lastZ) < REFRESH && Math.abs(p.y - this.lastY) < REFRESH
      && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = p.x; this.lastY = p.y; this.lastZ = p.z;
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    kept.select(this.view, p.x, p.y, p.z, this.near, this.near * MID, BIG, FAR, FAR_BIG);
    const buf = this.mem.buffer;
    this.shown[0] = this.shown[1] = this.shown[2] = 0;
    for (let k = 0; k < MODELS * LEVELS; k++) {
      const n = kept.count(k);
      let m = this.meshes[k];
      if (n && (!m || n > m.instanceMatrix.count)) m = this.mesh(k, Math.max(16, Math.ceil(n * 1.5)));
      if (!m) continue;
      m.count = n;
      m.visible = this.visible && n > 0;
      this.shown[(k / MODELS) | 0] += n;
      if (n) copyList(m, kept, buf, k, n);
    }
    this.refuse.refresh(kept, this.mem);
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
  /** records held */
  get total(): number { return this.kept?.total() ?? 0; }
}
