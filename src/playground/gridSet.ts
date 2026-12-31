// The grid page's place (playground/grid.html): gently rolling open ground in the game's own scans, a few plain blocks for
// scale, and the lines it opens with. For the page alone: in the game the ground is the city's.
import * as THREE from 'three';
import { ANTI_TILE_GLSL } from '../render/antiTile';
import { loadKtx2 } from '../render/ktx2';
import type { Quality } from '../core/quality';
import { buildWallMesh, GATE_REC } from '../gen/walls';
import { gateGeometry } from '../gen/place/gateModels';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { WallData } from '../data/pack';
import { boundary, type GridLine, type Pt, type Yard } from '../render/grid/doc';
import { TABORA_TOWERS, onMap, taboraYard } from '../render/grid/tabora';
import { PAINTED, TRIM } from '../render/kit/gates';
import { kitMaterial, kitTextures } from '../render/kit/material';
import { createBuildingMaterial, type SharedUniforms } from '../render/materials';
import { createWireMeshMaterial, wireGeometry } from '../render/wireMesh';
import { chunkGeometry } from '../stream/layers';
import initGen from '../wasm/pkg/accra_gen.js';

/** the ground's height (m), east and north; flat about the station's plot */
export function height(x: number, y: number): number {
  const h = 9 * Math.sin(x / 610 + 0.6) * Math.cos(y / 520 - 0.3) + 5 * Math.sin((x + y) / 270) + 2.2 * Math.sin(x / 95 - y / 140);
  let k = 1;
  for (const p of PLOTS) { const t = Math.min(1, Math.max(0, (Math.hypot(x - p[0], y - p[1]) - 70) / 160)); k *= t * t * (3 - 2 * t); }
  return h * k;
}
/** where the two substations it opens with stand */
export const PLOTS: Pt[] = [[0, -345], [430, -440]];

// ------------------------------------------------------------------ what is under a yard, for the page alone (in the game the ground
// is the ground's own), and what is about it: the game's own drawn walls, fences and gates, built and drawn by their own code.
const MAX = 8;
const uYa = { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uYb = { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uYn = { value: 0 };
const about = new THREE.Group(), NONE = new Uint16Array(0);
/** no city: a pack of walls with nothing in it, so the walls' own job builds what is drawn alone */
const NO_WALLS = { chunks: [], mat: NONE, h: NONE, typ: NONE, cs: NONE, pal: NONE, len: NONE, vert: new Uint32Array(0), verts: new Int32Array(0), gq: new Int16Array(0), gHead: NONE, gW: NONE, gTyp: NONE, gCs: NONE, gPal: NONE, quant: 0.1, bytes: 0 } as unknown as WallData;
let wallMat: THREE.Material | null = null, gateMat: THREE.Material | null = null, wire: ReturnType<typeof createWireMeshMaterial> | null = null;
/** the game's walls' and gates' own code and materials (src/gen/walls.ts, src/render/kit) */
export async function fences(renderer: THREE.WebGLRenderer, shared: SharedUniforms, q: Quality): Promise<void> {
  await initGen();
  wallMat = createBuildingMaterial(shared, true, { glass: 0, relief: q.facadeRelief, ssr: false, roofKit: 0 });
  gateMat = kitMaterial(shared, THREE.FrontSide);
  if (q.wireMesh > 0) wire = createWireMeshMaterial(q.wireMesh, shared.uHaze);
  await kitTextures(renderer, q.kitTex);
}
const madeGates = new Map<string, THREE.BufferGeometry>();
function gateMesh(look: number, w: number, h: number, paint: number, trim: number): THREE.BufferGeometry {
  const key = [look, w, h, paint, trim].join();
  let g = madeGates.get(key);
  if (g) return g;
  const m = gateGeometry(look, w, h, 0), col = new Float32Array(m.color.length), c = [new THREE.Color(paint), new THREE.Color(trim)];
  for (let i = 0; i < col.length; i += 3) { const k = m.aKit[(i / 3) * 4 + 2], p = k === PAINTED ? c[0] : k === TRIM ? c[1] : null; col[i] = (m.color[i] / 255) * (p?.r ?? 1); col[i + 1] = (m.color[i + 1] / 255) * (p?.g ?? 1); col[i + 2] = (m.color[i + 2] / 255) * (p?.b ?? 1); }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aKUv', new THREE.BufferAttribute(m.aKUv, 2)); g.setAttribute('aKit', new THREE.BufferAttribute(m.aKit, 4)); g.setIndex(new THREE.BufferAttribute(m.index, 1));
  madeGates.set(key, g);
  return g;
}
let builtOf = '';
export function yards(list: Yard[], rects: Float32Array, floors: Float32Array): THREE.Group {
  uYn.value = Math.min(MAX, list.length);
  list.slice(0, MAX).forEach((y, k) => {
    const a = (y.turn_deg * Math.PI) / 180;
    uYa.value[k].set(y.at[0], y.at[1], Math.cos(a), Math.sin(a) + (y.ground === 'gravel' ? 0 : y.ground === 'earth' ? 10 : 20)); uYb.value[k].fromArray(floors, k * 4);
  });
  const all = list.map((y, k) => boundary(y, rects.subarray(k * 4, k * 4 + 4))), key = JSON.stringify(all);
  if (!wallMat || key === builtOf) return about;
  builtOf = key;
  about.traverse((o) => { if (o instanceof THREE.Mesh && o.name !== 'props') o.geometry.dispose(); });
  about.clear();
  const put = (m: THREE.Mesh, name: string): void => { m.name = name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; about.add(m); };
  all.forEach(({ walls, gates }, k) => {
    if (!walls.length && !gates.length) return;
    const c = buildWallMesh(NO_WALLS, k, 0, list[k].at, { heightAt: height } as unknown as TerrainSampler, undefined, { walls: { added: walls }, gates: { added: gates } }, [], true, 500, true, true, false, !!wire);
    if (c?.indices.length) put(new THREE.Mesh(chunkGeometry(c, []), wallMat!), `walls_${k}_0`);
    if (c?.wire && wire) { const w = new THREE.Mesh(wireGeometry(c.wire, c.wireIdx!, null, null), wire.mat); w.customDepthMaterial = wire.depth; w.onBeforeRender = wire.before; put(w, `wire_${k}_0`); }
    const r = c?.gates ?? new Float32Array(0);
    for (let i = 0; i < r.length; i += GATE_REC) { const m = new THREE.Mesh(gateMesh(r[i + 6], r[i + 4], r[i + 5], r[i + 7], r[i + 12]), gateMat!); m.position.set(r[i], r[i + 2], -r[i + 1]); m.rotation.y = -r[i + 3]; put(m, 'props'); }
  });
  return about;
}

const HALF = 3600, STEP = 18;
export async function ground(renderer: THREE.WebGLRenderer, q: Quality): Promise<{ mesh: THREE.Mesh; blocks: THREE.InstancedMesh }> {
  const tex = await loadKtx2(renderer, ['ground_albedo.ktx2', 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false, false], aniso: q.texAniso });
  const road = await loadKtx2(renderer, ['roads_albedo.ktx2', 'roads_normal.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false], aniso: q.texAniso });
  const n = Math.round((HALF * 2) / STEP), g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, n, n).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), -p.getZ(i)));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGa: { value: tex.textures[0] }, uGn: { value: tex.textures[1] }, uGo: { value: tex.textures[2] }, uRa: { value: road.textures[0] }, uRn: { value: road.textures[1] }, uYa, uYb, uYn });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      uniform highp sampler2DArray uGa, uGn, uGo, uRa, uRn; uniform vec4 uYa[8]; uniform vec4 uYb[8]; uniform int uYn; varying vec3 vG; ${ANTI_TILE_GLSL}
      float gH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + 1.0), f.x), f.y); }`)
      .replace('#include <map_fragment>', /* glsl */ `
        // (laterite and thin grass, parted by a noise; past a few hundred metres their means)
        vec2 gp = vG.xz; float gb = smoothstep(0.42, 0.6, 0.55 * gN(gp / 46.0) + 0.3 * gN(gp / 13.0 + 7.0) + 0.15 * gN(gp / 3.1));
        float gd = length(vViewPosition), gf = 1.0 - smoothstep(160.0, 420.0, gd * (0.8 + 0.4 * gN(gp / 23.0)));
        vec2 dx = dFdx(gp), dy = dFdy(gp); vec3 a = vec3(0.0), b = vec3(0.0), gm = vec3(0.0); vec4 na = vec4(0.0), nb = vec4(0.0);
        vec3 ma = textureLod(uGa, vec3(0.5, 0.5, 0.0), 16.0).rgb, mb = textureLod(uGa, vec3(0.5, 0.5, 2.0), 16.0).rgb;
        if (gf > 0.0) {
          vec2 u1 = gp / 2.6, u2 = gp / 2.1; AtHex h1 = atHex(u1 / AT_C), h2 = atHex(u2 / AT_C);
          AtS s1 = atAt(h1, u1, vec2(0.0), true), s2 = atAt(h2, u2, vec2(0.0), true);
          AT_ALBM(a, s1, uGa, 0.0, dx / 2.6, dy / 2.6, ma) AT_ALBM(b, s2, uGa, 2.0, dx / 2.1, dy / 2.1, mb)
          AT_NRM3(na, s1, uGn, 0.0, dx / 2.6, dy / 2.6) AT_NRM3(nb, s2, uGn, 2.0, dx / 2.1, dy / 2.1)
        }
        a = mix(ma, a, gf); b = mix(mb, b, gf);
        vec3 gc = mix(a * vec3(0.95, 1.0, 1.05), b * vec3(1.0, 0.86, 0.85), gb * (0.45 + 0.4 * gN(gp / 5.0 + 3.0)));
        diffuseColor.rgb = mix(vec3(dot(gc, vec3(0.3, 0.6, 0.1))), gc, 0.62) * (0.9 + 0.3 * gN(gp / 170.0));
        vec2 gridSlope = mix(na.xy, nb.xy, gb) * gf;
        // (a yard's gravel, its edge a hand's breadth ragged; oil and dust in it; its sandy lane down the middle rows)
        for (int k = 0; k < 8; k++) { if (k >= uYn) break;
          float kind = floor((uYa[k].w + 1.5) / 10.0), sn = uYa[k].w - kind * 10.0;
          vec2 r = vec2(gp.x, -gp.y) - uYa[k].xy, l = vec2(uYa[k].z * r.x + sn * r.y, uYa[k].z * r.y - sn * r.x);
          vec2 e = min(l - uYb[k].xy, uYb[k].zw - l); float in1 = smoothstep(-0.1, 0.25, min(e.x, e.y) + 0.3 * (gN(gp * 2.3) - 0.5));
          if (in1 <= 0.0 || kind > 0.5 && kind < 1.5) continue;
          float lay = kind > 1.5 ? 3.0 : 10.0, sz = kind > 1.5 ? 3.0 : 2.0; vec2 u3 = gp / sz; AtHex h3 = atHex(u3 / AT_C); AtS s3 = atAt(h3, u3, vec2(0.0), true);
          vec3 mr = textureLod(uRa, vec3(0.5, 0.5, lay), 16.0).rgb, cr = mr; vec4 nr = vec4(0.0);
          AT_ALBM(cr, s3, uRa, lay, dx / sz, dy / sz, mr) AT_NRM3(nr, s3, uRn, lay, dx / sz, dy / sz)
          float gk = 1.0 - smoothstep(60.0, 260.0, gd); cr = mix(mr, cr, gk) * (kind > 1.5 ? 1.0 : 2.3);
          mat2 tn = mat2(0.8, 0.6, -0.6, 0.8); float dust = 0.42 * gN(tn * gp / 8.0 + 11.0) + 0.28 * gN(gp / 3.1) + 0.18 * gN(tn * tn * gp / 1.3) + 0.12 * gN(gp / 0.45);
          cr = mix(cr, ma * vec3(0.95, 1.0, 1.05), smoothstep(0.42, 0.9, dust) * 0.6) * (0.86 + 0.28 * gN(gp / 13.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, cr, in1); gridSlope = mix(gridSlope, nr.xy * gk, in1);
        }`.replace(/AT_C\b/g, '0.6'))
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gridSlope.x, 0.0, gridSlope.y, 0.0)).xyz * 0.8);');
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'terrain'; mesh.receiveShadow = true;
  // plain blocks: a man's height, a container, a storey, houses, so a tower's size reads
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), blocks = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xb9ab95, roughness: 0.95 }), 60), o = new THREE.Object3D();
  let s = 7;
  const rnd = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 60; i++) {
    const x = -1100 + rnd() * 2200, y = [60, 130, -90, -140][i % 4] + (rnd() - 0.5) * 30, w = 9 + rnd() * 9;
    o.position.set(x, height(x, y) - 0.4, -y); o.scale.set(w, 3.4 + (rnd() < 0.3 ? 3.2 : 0), 8 + rnd() * 6); o.rotation.y = rnd() * 0.5;
    o.updateMatrix(); blocks.setMatrixAt(i, o.matrix); blocks.setColorAt(i, new THREE.Color().setHSL(0.08, 0.1 + rnd() * 0.25, 0.5 + rnd() * 0.25));
  }
  blocks.name = 'chunk_blocks'; blocks.castShadow = blocks.receiveShadow = true;
  return { mesh, blocks };
}

/** a small walled one as Tabora No. 2 is laid out, and a big open one with a line that ends on its gantry */
export const YARDS: (Partial<Yard> & { at: Pt })[] = [
  taboraYard([0, -345]),
  { name: 'Bulk supply, 161/33 kV', at: [430, -440], turn_deg: 180, kv: 161, lines: 3, transformers: 3, transformer: 'fins', building: 'right', building_m: [22, 10], wall: 'mesh', age: 0.3 },
];
type Start = Partial<GridLine> & { pts: Pt[] };
/** a line of each kind that stands in Accra */
export const START: Start[] = [
  { name: 'Three arms a side, 161 kV', tower: 'three', kv: 161, pts: [[-1340, -40], [-1000, -30], [-665, -20], [-330, -10], [0, 0], [300, 95], [610, 190], [930, 290]] },
  { name: 'Slim, one circuit, 161 kV', tower: 'triangle', kv: 161, age: 0.5, pts: [[-840, -200], [-560, -195], [-280, -190], [0, -180], [270, -120], [540, -60]] },
  { name: 'Wide, 330 kV', tower: 'delta', kv: 330, twin: true, age: 0.2, pts: [[-1140, 220], [-760, 230], [-380, 240], [0, 250], [370, 330], [740, 410]] },
  { name: 'Tall, into the ground', tower: 'multi', kv: 161, age: 0.15, pts: [[-780, 440], [-520, 440], [-260, 440], [0, 440]], own: { 3: { tower: 'cable' } } },
  { name: 'To the bulk supply, 161 kV', tower: 'three', kv: 161, age: 0.3, pts: [[430, -467], [470, -700], [640, -980], [900, -1230]] },
  { name: 'Flower Street, 33 kV', tower: 'low', kv: 33, age: 0.45, pts: [onMap([0, -345], ...TABORA_TOWERS.flower), [150, -215], [290, -190], [430, -165], [580, -150]], clearance_m: 7, own: { 0: { tower: 'terminal' } } },
  { name: 'West corner, 33 kV', tower: 'low', kv: 33, age: 0.45, pts: [onMap([0, -345], ...TABORA_TOWERS.west), [-190, -308], [-350, -250]], clearance_m: 7, own: { 0: { tower: 'terminal' } } },
];
