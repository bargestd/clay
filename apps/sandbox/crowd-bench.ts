// The crowd bench (PLAN.md Phase 10; ADR-0002, ADR-0014): Adam's street people drawn as Clay's people program
// draws its own (src/npc/materials.ts, read for the model, not run): the archetype variants baked to the street levels,
// one instanced draw a variant a level in view; each vertex skinned on the GPU from a baked clip texture (3 texels a
// bone and frame: near 4 bones and 2 frames, middle 2 and 2, far 1 and 1), reshaped by Clay's bodyShape (`build`,
// imported from Clay, not copied), scaled; and the identity row: k coefficient texels... ⌈k/4⌉ from the people's row
// texture by the person, k basis texels from the variant's half-float basis by the vertex (near: k; middle: the body's
// two; far: none). Per preset: Clay's people cap and radius, the level bands its lifeDetail gives a person
// (quality.ts), the people over the view at the densest pose (half within the middle level's reach, the rest out to
// the radius, area-uniform).
// ?dressed=1 (Phase J6, ADR-0026): the people in their clothes as the wardrobe's street pack made them
// (tools/human/wardrobe/street_pack.mjs; src/human/wardrobe/runtime/dressed.ts): each variant drawn in one of the outfit
// kinds packed for it (kindShares: Clay's shares, the print kinds 1 in 40 of the sex), a mesh a level as before (so the same draws), each vertex coloured by its
// class from the person's palette (streetPalette.ts: Clay's palettes, a print only on a print outfit, a hat by a bit), the identity
// row carried to the cloth from the skin under it, and the walk on the shoes' stance (each foot's pitch, the hips'
// lift). With ?show=<variant>, the undressed variant at each level on the left and the dressed on the right.
// Configurations, interleaved over rounds: k = 0, 4, 8, and k = 0 unskinned (the rest pose: the skinning's share).
// GPU ms a frame from timer queries (EXT_disjoint_timer_query_webgl2), each configuration's median of its rounds'
// medians. tools/human/crowd_bench.mjs drives it: ?preset=low|medium|high|ultra&frames=<n>&rounds=<n>.
// Adam's own work: Clay's bodyShape chunk is the only thing of Clay's in it.
import * as THREE from 'three';
import { BODY_SHAPE } from '../../src/npc/bodyShape';
import { OUTFIT_KINDS, PALETTES } from '../../src/npc/clothing';
import { DRESSED_CLASSES, readDressed, type DressedIndex, type DressedLevel, type DressedRecord } from '../../src/human/wardrobe/runtime/dressed';
import { kindShares, personPalette } from '../../src/human/wardrobe/runtime/streetPalette';
import { HumanClient } from '../../src/human/client';
import { isMinorVariant, loadArchetypes, pickVariants, sampleRow, type Variant } from '../../src/human/archetypes';
import { CLAY_PEOPLE, HUMAN_QUALITY, type Preset } from '../../src/human/quality';
import { crowdLines, type CrowdStats } from '../../src/human/stats';
import type { LevelTopology } from '../../src/human/protocol';
import { loadBaseLayer } from '../../src/human/baseLayer';
import { farLayer, streetMesh, variantLayer } from '../../src/human/street';

type Config = 'k0' | 'k4' | 'k8' | 'rest';
const CONFIGS: Config[] = ['k0', 'k4', 'k8', 'rest'];
const q = new URLSearchParams(location.search);
const PRESET = (q.get('preset') ?? 'high') as Preset, FRAMES = Number(q.get('frames') ?? 180), ROUNDS = Number(q.get('rounds') ?? 3);
// ?show=<variant id>: a look, not a measure: one person of the variant at each level (near, middle, far), side by side
const SHOW = q.get('show');
const DRESSED = q.get('dressed') === '1';
const note = document.getElementById('note')!;
const canvas = document.getElementById('view') as HTMLCanvasElement;
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
const F = 32; // the clip's frames
const NB = 18; // Clay's street bones
const FOOT_L = 13, FOOT_R = 16; // (the street rig's footL and footR)
const LEVELS = ['near', 'middle', 'far'] as const;
const INFL = { near: 4, middle: 2, far: 1 }, FRAMES_READ = { near: 2, middle: 2, far: 1 };

function rng(s: number) { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a walk's 18 bones over F frames, about each variant's own joints (rest frame): 3 texels a bone (a 3 x 4 matrix's rows) */
/** `heels`: a row's shoes' stance (J5: each foot's pitch about x, radians, and the hips' lift), or null barefoot */
function walkClip(joints: Float32Array[], parent: number[], heels: ({ pitch: [number, number]; lift: number } | null)[] = []): Float32Array {
  const out = new Float32Array(joints.length * F * NB * 12);
  const m = new THREE.Matrix4(), r = new THREE.Matrix4(), t = new THREE.Matrix4(), ti = new THREE.Matrix4(), e = new THREE.Euler();
  const deg = Math.PI / 180;
  joints.forEach((j, v) => {
    for (let f = 0; f < F; f++) {
      const s = Math.sin((2 * Math.PI * f) / F), c = Math.cos((2 * Math.PI * f) / F);
      const rot: Record<number, [number, number, number]> = {
        1: [2 * deg, 4 * deg * s, 0], 2: [0, -6 * deg * s, 0], 4: [3 * deg * c, 4 * deg * s, 0],
        5: [-22 * deg * s, 0, -70 * deg], 6: [-15 * deg - 10 * deg * s, 0, 0], 8: [22 * deg * s, 0, 70 * deg], 9: [-15 * deg + 10 * deg * s, 0, 0],
        11: [26 * deg * s, 0, 0], 12: [-30 * deg * Math.max(0, -s), 0, 0], 13: [10 * deg * c, 0, 0],
        14: [-26 * deg * s, 0, 0], 15: [-30 * deg * Math.max(0, s), 0, 0], 16: [-10 * deg * c, 0, 0],
      };
      const world: THREE.Matrix4[] = [];
      const heel = heels[v] ?? null;
      for (let b = 0; b < NB; b++) {
        const a = rot[b] ?? [0, 0, 0];
        r.makeRotationFromEuler(e.set(a[0], a[1], a[2]));
        // (the shoes' pitch on the feet, after the walk's own: withHeel's order, J5)
        if (heel && (b === FOOT_L || b === FOOT_R)) r.multiply(new THREE.Matrix4().makeRotationX(heel.pitch[b === FOOT_L ? 0 : 1]));
        t.makeTranslation(j[3 * b], j[3 * b + 1], j[3 * b + 2]);
        ti.makeTranslation(-j[3 * b], -j[3 * b + 1], -j[3 * b + 2]);
        m.copy(t).multiply(r).multiply(ti);
        if (b === 0) m.premultiply(new THREE.Matrix4().makeTranslation(0, 0.015 * Math.abs(c) + (heel?.lift ?? 0), 0));
        world.push(parent[b] >= 0 ? world[parent[b]].clone().multiply(m) : m.clone());
        const el = world[b].elements, o = ((v * F + f) * NB + b) * 12;
        for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) out[o + row * 4 + col] = el[col * 4 + row];
      }
    }
  });
  return out;
}

const VERT = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform sampler2D uClip, uBasis, uRows;
uniform float uTime;
uniform int uVariant;
in vec3 position, normal;
#if CHM_DRESSED
// (J6: a vertex's colour class, 16 more on an optional part; the person's colours as the instance's: the top and its
// print, the bottom and the hat, the shoes, the outer layer or the hat's; the skin the variant's, the rest fixed)
in float aCls;
in vec4 aTop, aBottom, aShoes, aOuter;
uniform vec3 uSkin;
// (the print's: the grid's place on the rest, and its second colour, the first where there is no print: two varyings
// more than the undressed, not five, as each is written out a vertex)
out vec2 vG;
out vec3 vC2;
#else
in vec3 color;
#endif
in vec4 aSI, aSW;
in vec4 aInst;   // x, z, yaw, scale
in vec4 aInst2;  // person, phase, build (bodyShape's floor(iM.z) code), 0
out vec3 vN;
out vec3 vC;
vec4 iM;
${BODY_SHAPE}
mat4 boneAt(int b, int f) {
  ivec2 p = ivec2(b * 3, uVariant * ${F} + f);
  vec4 r0 = texelFetch(uClip, p, 0), r1 = texelFetch(uClip, p + ivec2(1, 0), 0), r2 = texelFetch(uClip, p + ivec2(2, 0), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
void main() {
  vec3 rest = position;
  int person = int(aInst2.x + 0.5);
#if CHM_ROW_K > 0
  // the identity row (ADR-0002): the person's coefficients, then the variant's basis at this vertex
  vec4 c0 = texelFetch(uRows, ivec2(person, 0), 0);
  rest += c0.x * texelFetch(uBasis, ivec2(gl_VertexID, 0), 0).xyz + c0.y * texelFetch(uBasis, ivec2(gl_VertexID, 1), 0).xyz;
#if CHM_ROW_K > 2
  rest += c0.z * texelFetch(uBasis, ivec2(gl_VertexID, 2), 0).xyz + c0.w * texelFetch(uBasis, ivec2(gl_VertexID, 3), 0).xyz;
#endif
#if CHM_ROW_K > 4
  vec4 c1 = texelFetch(uRows, ivec2(person, 1), 0);
  rest += c1.x * texelFetch(uBasis, ivec2(gl_VertexID, 4), 0).xyz + c1.y * texelFetch(uBasis, ivec2(gl_VertexID, 5), 0).xyz
        + c1.z * texelFetch(uBasis, ivec2(gl_VertexID, 6), 0).xyz + c1.w * texelFetch(uBasis, ivec2(gl_VertexID, 7), 0).xyz;
#endif
#endif
  iM = vec4(0.0, 0.0, aInst2.z, 0.0);
  rest = bodyShape(rest);
  vec3 p = rest, n = normal;
#if CHM_SKIN > 0
  float ft = uTime * 30.0 + aInst2.y * ${F}.0;
  int f0 = int(mod(floor(ft), ${F}.0));
  mat4 sk = mat4(0.0);
#if CHM_FRAMES > 1
  int f1 = int(mod(float(f0 + 1), ${F}.0));
  float fa = fract(ft);
#endif
  for (int k = 0; k < CHM_SKIN; k++) {
    int b = int(aSI[k] + 0.5);
#if CHM_FRAMES > 1
    sk += aSW[k] * ((1.0 - fa) * boneAt(b, f0) + fa * boneAt(b, f1));
#else
    sk += aSW[k] * boneAt(b, f0);
#endif
  }
  p = (sk * vec4(rest, 1.0)).xyz;
  n = mat3(sk) * normal;
#endif
  p *= aInst.w;
  float cs = cos(aInst.z), sn = sin(aInst.z);
  p = vec3(cs * p.x + sn * p.z, p.y, -sn * p.x + cs * p.z) + vec3(aInst.x, 0.0, aInst.y);
  vN = vec3(cs * n.x + sn * n.z, n.y, -sn * n.x + cs * n.z);
#if CHM_DRESSED
  int code = int(aCls + 0.5), cls = code & 15;
  // (DRESSED_CLASSES: SKIN KNIT TOP BOTTOM SHOES OUTER ACC DARK WHITE SOLE GOLD)
  vec3 c = cls == 0 ? uSkin : cls == 1 ? vec3(0.337, 0.322, 0.305) : cls == 2 ? aTop.rgb : cls == 3 ? aBottom.rgb : cls == 4 ? aShoes.rgb
    : cls == 5 || cls == 6 ? aOuter.rgb : cls == 7 ? vec3(0.008, 0.009, 0.010) : cls == 8 ? vec3(0.888, 0.871, 0.831) : cls == 9 ? vec3(0.023, 0.023, 0.025) : vec3(0.578, 0.356, 0.045);
  vC = c;
  vC2 = cls == 2 && aTop.a > 0.5 ? aOuter.rgb : c;
  vG = vec2(position.x + 0.6 * position.z, position.y) * 16.0;
  // (an optional part the person doesn't wear: its triangles collapsed out of the view)
  if (code >= 16 && aBottom.a < 0.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
#else
  vC = color;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
in vec3 vN;
in vec3 vC;
#if CHM_DRESSED
in vec2 vG;
in vec3 vC2;
#endif
out vec4 outColor;
void main() {
  vec3 n = normalize(vN);
  float l = 0.35 + 0.5 * max(dot(n, normalize(vec3(0.4, 0.8, 0.45))), 0.0) + 0.15 * n.y;
  vec3 c = vC;
#if CHM_DRESSED
  // (a print: rings on a staggered grid over the rest position in the person's accent; elsewhere vC2 is vC)
  vec2 g = vG;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  float d = length(fract(g) - 0.5);
  c = mix(c, vC2, step(0.17, d) * step(d, 0.31) + step(d, 0.07));
#endif
  outColor = vec4(pow(c * l, vec3(1.0 / 2.2)), 1.0);
}`;

async function main(): Promise<void> {
  const client = new HumanClient();
  const load = await client.ask({ type: 'load', url: new URL('/data/v1/npc/human/', location.href).href });
  if (load.type !== 'load') throw new Error(`load: ${load.type}`);
  const topo = load.topology, levels = topo.levels!;
  const pack = await loadArchetypes('/data/v1/npc/human/');
  if (!pack) throw new Error('the pack has no archetypes: node tools/human/archetypes.mjs');
  const { archetypes, basis } = pack;
  // (PROMPT §2: a person under 18 always wears the base layer, here as in the editor: the child and teen variants' meshes
  // have it made into them, src/human/street.ts; without the contract they are not drawn at all)
  const baseData = await loadBaseLayer('/data/v1/npc/human/');
  if (!baseData) throw new Error('the pack has no body contract: the base layer cannot be made');
  const hq = HUMAN_QUALITY[PRESET], cp = CLAY_PEOPLE[PRESET], bands = { near: cp.near, middle: cp.middle };
  const variants = SHOW ? archetypes.variants.filter((v) => v.id === SHOW) : pickVariants(archetypes.variants, hq.humanVariants);
  if (!variants.length) throw new Error(`no variant ${SHOW}`);
  // every variant baked to every level (the bake queue a street fills once, at load)
  const t0 = performance.now(), bakeMs: number[] = [];
  const bakes = [];
  for (const v of variants) {
    const r = await client.ask({ type: 'bake', dna: JSON.stringify(v.dna), pose: 'street', levels: true });
    if (r.type !== 'bake' || !r.bake.levels || !r.bake.street) throw new Error(`bake ${v.id}: ${r.type}`);
    bakeMs.push(r.bake.ms);
    bakes.push(r.bake);
  }
  // J6: each variant's outfit (one kind of those packed for it, by Clay's shares; ?kind= to choose) and its meshes
  const dressedOf: (DressedRecord | null)[] = variants.map(() => null), dressedLevels: (DressedLevel[] | null)[] = variants.map(() => null);
  if (DRESSED) {
    const r = await fetch('/data/v1/npc/human/dressed/index.json');
    if (!r.ok) throw new Error('no dressed pack: node tools/human/wardrobe/street_pack.mjs');
    const index = (await r.json()) as DressedIndex, krnd = rng(11), want = q.get('kind');
    for (const [vi, v] of variants.entries()) {
      const mine = index.combos.filter((c) => c.variant === v.id);
      if (!mine.length) continue;
      // by kindShares: the print kinds 1 in 40 of the sex once packed (ADR-0015), the rest by Clay's shares
      const shares = kindShares(OUTFIT_KINDS.filter((o) => mine.some((c) => c.kind === o.name)));
      const share = (c: DressedRecord) => shares.get(c.kind) ?? 0;
      let x = krnd() * mine.reduce((sum, c) => sum + share(c), 0), pick = mine[mine.length - 1];
      for (const c of mine) { if (x < share(c)) { pick = c; break; } x -= share(c); }
      if (want) pick = mine.find((c) => c.kind === want) ?? pick;
      const b = await fetch(`/data/v1/npc/human/dressed/${pick.file}`);
      if (!b.ok) throw new Error(`${pick.file}: HTTP ${b.status}`);
      dressedOf[vi] = pick;
      dressedLevels[vi] = readDressed(await b.arrayBuffer());
    }
  }
  const loadMs = performance.now() - t0;
  // (the clip's rows: each variant barefoot, then, dressed, each on its shoes' stance)
  const joints = bakes.map((b) => b.street!.slice(0, 3 * NB));
  const clipRows = DRESSED ? 2 * variants.length : variants.length;
  const clip = walkClip(DRESSED ? [...joints, ...joints] : joints, topo.skin.parent.slice(0, NB), DRESSED ? [...variants.map(() => null), ...dressedOf.map((d) => d?.heel ?? null)] : []);
  const clipTex = new THREE.DataTexture(clip, NB * 3, clipRows * F, THREE.RGBAFormat, THREE.FloatType);
  clipTex.needsUpdate = true;

  // the people: Clay's cap, spread over the view out to the preset's radius, area-uniform
  const N = SHOW ? (DRESSED ? 2 : 1) * LEVELS.length : cp.people, R = cp.peopleRadius, rnd = rng(7);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 2000);
  camera.position.set(0, 1.7, 0);
  camera.lookAt(0, 1.5, -10);
  if (SHOW) { camera.position.set(0, 1.0, DRESSED ? 1.4 : 0.6); camera.lookAt(0, 0.75, -2.4); }
  const half = Math.atan(Math.tan((62 * Math.PI) / 360) * camera.aspect) * 0.95;
  const people: { variant: number; level: (typeof LEVELS)[number]; dressed: boolean; x: number; z: number; yaw: number; scale: number; build: number; phase: number }[] = [];
  const rowsTex = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) {
    const vi = Math.min(variants.length - 1, pickBy(variants, rnd())), v = variants[vi];
    // (the densest pose, ADR-0002: half the people within the middle level's reach, as at a market, the rest out to
    // the radius)
    const reach = i < N / 2 ? Math.max(bands.middle, 12) : R, d = 3 + Math.sqrt(rnd()) * (reach - 3), a = (rnd() * 2 - 1) * half;
    const level = SHOW ? LEVELS[i % LEVELS.length] : d < bands.near ? 'near' : d < bands.middle ? 'middle' : 'far';
    const dressed = DRESSED && !!dressedOf[vi] && (!SHOW || i >= LEVELS.length);
    const row = sampleRow(v, 8, rnd);
    rowsTex.set(row.subarray(0, 4), i * 4);
    rowsTex.set(row.subarray(4, 8), (N + i) * 4);
    const build = Math.max(-0.2, Math.min(0.3, Math.round((v.build.mean + v.build.sd * gauss(rnd)) / 0.01) * 0.01));
    if (SHOW) people.push({ variant: vi, level, dressed, x: DRESSED ? (i - 2.5) * 0.7 + (dressed ? 0.35 : -0.35) : (i - 1) * 0.75, z: -2.4, yaw: Number(q.get('yaw') ?? 0) * (Math.PI / 180), scale: v.scale.mean, build, phase: 0 });
    else people.push({ variant: vi, level, dressed, x: Math.sin(a) * d, z: -Math.cos(a) * d, yaw: rnd() * Math.PI * 2, scale: v.scale.mean + v.scale.sd * gauss(rnd), build, phase: rnd() });
  }
  const rowsTexture = new THREE.DataTexture(rowsTex, N, 2, THREE.RGBAFormat, THREE.FloatType);
  rowsTexture.needsUpdate = true;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8a8378);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x77706a }));
  scene.add(ground);
  const time = { value: Number(q.get('t') ?? 0) };
  const colours = [0x8d5a3f, 0x6b4430, 0xa87458, 0x5a3a28, 0x94664a].map((c) => new THREE.Color(c));
  // (each person's colours, J6: from Clay's palettes by their outfit's kind, as instance attributes)
  const palettes = Object.fromEntries(PALETTES.map((p) => [p.key, p.colours])), prnd = rng(13);
  const palOf = people.map((p) => {
    const c = colours[p.variant % colours.length], rec = dressedOf[p.variant], kind = rec?.kind;
    return p.dressed && kind ? personPalette(kind, palettes, [c.r, c.g, c.b], prnd, !!OUTFIT_KINDS.find((o) => o.name === kind)?.print, rec) : null;
  });
  const at = (name: string) => 4 * DRESSED_CLASSES.indexOf(name as (typeof DRESSED_CLASSES)[number]);
  const meshes: { mesh: THREE.Mesh; level: (typeof LEVELS)[number]; variant: number; mats: Map<Config, THREE.RawShaderMaterial> }[] = [];
  const texBytes = { basis: 0, rows: 0, clip: clip.byteLength };
  const lashes = topo.parts.findIndex((p) => p.id === 'lashes-01');
  const knit = new THREE.Color(0x9d9a95);
  const levelTris: Record<string, Record<string, { triangles: number; layer: number; vertices: number }>> = {};
  let drawsNow = 0;
  for (const [vi, v] of variants.entries()) {
    const vLayer = isMinorVariant(v) ? variantLayer(topo, bakes[vi], baseData) : null;
    levelTris[v.id] = {};
    if (dressedOf[vi]) levelTris[`${v.id}/${dressedOf[vi]!.kind}`] = {};
    for (const lname of LEVELS) for (const dressed of DRESSED ? [false, true] : [false]) {
      const li = levels.findIndex((l) => l.name === lname), lt = levels[li], lb = bakes[vi].levels![li];
      if (lt.groups[0]?.part !== -1) throw new Error(`${lname}: the body's triangles are not first`);
      const dl = dressed ? dressedLevels[vi]?.find((x) => x.name === lname) ?? null : null;
      if (dressed && !dl) continue;
      const g = new THREE.InstancedBufferGeometry();
      // (the mesh's vertices' basis columns: an undressed vertex its level vertex's (rowVertex), a dressed one the
      // blend of the three under it, J6)
      let nv: number, rowOf: (k: number) => [number[], number[]];
      if (dl) {
        nv = dl.vertices;
        g.setAttribute('position', new THREE.BufferAttribute(dl.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: 3 * nv }, (_, i) => dl.normal[4 * Math.floor(i / 3) + (i % 3)] / 127), 3));
        g.setAttribute('aSI', new THREE.BufferAttribute(Float32Array.from(dl.skinIndex), 4));
        g.setAttribute('aSW', new THREE.BufferAttribute(dl.skinWeight, 4, true));
        g.setAttribute('aCls', new THREE.BufferAttribute(Float32Array.from(dl.cls, (c, k) => c + (dl.opt[k] ? 16 : 0)), 1));
        g.setIndex(new THREE.BufferAttribute(dl.index, 1));
        levelTris[`${v.id}/${dressedOf[vi]!.kind}`][lname] = { triangles: dl.index.length / 3, layer: 0, vertices: nv };
        rowOf = (k) => { const w1 = dl.rowBary[2 * k] / 65535, w2 = dl.rowBary[2 * k + 1] / 65535; return [[dl.rowTri[3 * k], dl.rowTri[3 * k + 1], dl.rowTri[3 * k + 2]], [1 - w1 - w2, w1, w2]]; };
      } else {
        const sm = streetMesh(lt, lb, drawnIndex(lt, topo.parts, lashes), lt.groups[0].count, vLayer);
        nv = sm.rowVertex.length;
        levelTris[v.id][lname] = { triangles: sm.index.length / 3, layer: sm.layerTriangles, vertices: nv };
        g.setAttribute('position', new THREE.BufferAttribute(sm.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(sm.normal, 3));
        g.setAttribute('aSI', new THREE.BufferAttribute(Float32Array.from(sm.skinIndex), 4));
        g.setAttribute('aSW', new THREE.BufferAttribute(sm.skinWeight, 4));
        // (the knit on the layer's vertices; at the far level, on the vertices the hem field covers)
        const col = new Float32Array(3 * nv), c = colours[vi % colours.length], onFar = vLayer && !lt.uv ? farLayer(lt, vLayer) : null;
        for (let k = 0; k < nv; k++) { const x = sm.layer[k] || onFar?.[k] ? knit : c; col[3 * k] = x.r; col[3 * k + 1] = x.g; col[3 * k + 2] = x.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setIndex(new THREE.BufferAttribute(sm.index, 1));
        rowOf = (k) => [[sm.rowVertex[k]], [1]];
      }
      const who = people.filter((p) => p.variant === vi && p.level === lname && p.dressed === dressed);
      if (!who.length) continue;
      const inst = new Float32Array(4 * who.length), inst2 = new Float32Array(4 * who.length);
      who.forEach((p, k) => {
        inst.set([p.x, p.z, p.yaw, p.scale], 4 * k);
        inst2.set([people.indexOf(p), p.phase, (p.build + 0.2) * 100 + 0.5, 0], 4 * k);
      });
      g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
      g.setAttribute('aInst2', new THREE.InstancedBufferAttribute(inst2, 4));
      if (dressed) {
        // (the top and its print; the bottom and the hat; the shoes; the outer layer, or the hat's colour)
        const top = new Float32Array(4 * who.length), bottom = new Float32Array(4 * who.length), shoes = new Float32Array(4 * who.length), outer = new Float32Array(4 * who.length);
        who.forEach((p, k) => {
          const pal = palOf[people.indexOf(p)]!, kind = dressedOf[vi]!.kind;
          top.set([...pal.subarray(at('TOP'), at('TOP') + 3), pal[at('TOP') + 3]], 4 * k);
          bottom.set([...pal.subarray(at('BOTTOM'), at('BOTTOM') + 3), pal[at('ACC') + 3]], 4 * k);
          shoes.set([...pal.subarray(at('SHOES'), at('SHOES') + 3), 0], 4 * k);
          // (a uniform with its own colours: its outer layer's, the vest; its ACC, the vest's tape, then drawn in it too: the
          // bench has four colours a person, the game five, src/npc/materials.ts)
          const o = kind === 'suit' || dressedOf[vi]!.classColours?.OUTER ? at('OUTER') : at('ACC');
          outer.set([...pal.subarray(o, o + 3), 0], 4 * k);
        });
        g.setAttribute('aTop', new THREE.InstancedBufferAttribute(top, 4));
        g.setAttribute('aBottom', new THREE.InstancedBufferAttribute(bottom, 4));
        g.setAttribute('aShoes', new THREE.InstancedBufferAttribute(shoes, 4));
        g.setAttribute('aOuter', new THREE.InstancedBufferAttribute(outer, 4));
      }
      g.instanceCount = who.length;
      // the variant's basis at this level (near and middle), 8 planes of RGBA16F
      let basisTex: THREE.DataTexture | null = null;
      if (lname !== 'far') {
        const planes = basis.planes[archetypes.variants.indexOf(v)][lname === 'near' ? 0 : 1], lv = lt.vertices, rgba = new Uint16Array(nv * 8 * 4);
        for (let k = 0; k < nv; k++) {
          const [at, w] = rowOf(k);
          for (let kk = 0; kk < 8; kk++) for (let a = 0; a < 3; a++) {
            if (at.length === 1) { rgba[(kk * nv + k) * 4 + a] = planes[(kk * lv + at[0]) * 3 + a]; continue; }
            let x = 0;
            for (let j = 0; j < 3; j++) x += w[j] * THREE.DataUtils.fromHalfFloat(planes[(kk * lv + at[j]) * 3 + a]);
            rgba[(kk * nv + k) * 4 + a] = THREE.DataUtils.toHalfFloat(x);
          }
        }
        basisTex = new THREE.DataTexture(rgba, nv, 8, THREE.RGBAFormat, THREE.HalfFloatType);
        basisTex.needsUpdate = true;
      }
      const mats = new Map<Config, THREE.RawShaderMaterial>();
      for (const cfg of CONFIGS) {
        const k = cfg === 'k4' ? 4 : cfg === 'k8' ? 8 : 0, kLevel = lname === 'near' ? k : lname === 'middle' ? Math.min(k, 2) : 0;
        mats.set(cfg, new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
          defines: { CHM_ROW_K: kLevel, CHM_SKIN: cfg === 'rest' ? 0 : INFL[lname], CHM_FRAMES: FRAMES_READ[lname], CHM_DRESSED: dressed ? 1 : 0 },
          uniforms: { uClip: { value: clipTex }, uBasis: { value: basisTex ?? clipTex }, uRows: { value: rowsTexture }, uTime: time, uVariant: { value: dressed ? variants.length + vi : vi },
            uSkin: { value: new THREE.Vector3(colours[vi % colours.length].r, colours[vi % colours.length].g, colours[vi % colours.length].b) } },
          // (the near level's garments are open shells, seen into at a sleeve or a collar: both sides; the painted
          // levels are the body's closed mesh)
          side: dressed && lname === 'near' && q.get('sides') !== '1' ? THREE.DoubleSide : THREE.FrontSide,
        }));
      }
      const mesh = new THREE.Mesh(g, mats.get('k0')!);
      mesh.frustumCulled = false;
      scene.add(mesh);
      meshes.push({ mesh, level: lname, variant: vi, mats });
      drawsNow++;
    }
  }
  texBytes.rows = rowsTex.byteLength;

  const gl = renderer.getContext() as WebGL2RenderingContext;
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  const frame = () => new Promise<number>((ok) => requestAnimationFrame(ok));
  const run = async (cfg: Config) => {
    for (const m of meshes) m.mesh.material = m.mats.get(cfg)!;
    note.textContent = `${PRESET}: ${N} people · ${cfg}`;
    const gpu: number[] = [], wall: number[] = [], pending: WebGLQuery[] = [];
    const drain = () => {
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const qq = pending.shift()!;
        if (!gl.getParameter(ext!.GPU_DISJOINT_EXT)) gpu.push(Number(gl.getQueryParameter(qq, gl.QUERY_RESULT)) / 1e6);
        gl.deleteQuery(qq);
      }
    };
    let last = await frame();
    for (let f = 0; f < 30 + FRAMES; f++) {
      time.value = f / 60;
      const qy = ext ? gl.createQuery() : null;
      if (qy && ext) gl.beginQuery(ext.TIME_ELAPSED_EXT, qy);
      renderer.render(scene, camera);
      if (qy && ext) { gl.endQuery(ext.TIME_ELAPSED_EXT); if (f >= 30) pending.push(qy); else gl.deleteQuery(qy); }
      const now = await frame();
      if (f >= 30) wall.push(now - last);
      last = now;
      if (ext) drain();
    }
    for (let k = 0; k < 30 && pending.length; k++) { await frame(); drain(); }
    return { gpu, wall };
  };
  const got = new Map<Config, { gpu: number[]; wall: number[]; rounds: number[] }>(CONFIGS.map((c) => [c, { gpu: [], wall: [], rounds: [] }]));
  for (let r = 0; r < ROUNDS; r++) {
    const order = CONFIGS.map((_, i) => CONFIGS[(i + r) % CONFIGS.length]);
    for (const cfg of order) {
      const x = await run(cfg), g = got.get(cfg)!;
      g.gpu.push(...x.gpu);
      g.wall.push(...x.wall);
      g.rounds.push(pct(x.gpu.length ? x.gpu : x.wall, 0.5));
    }
  }
  const ms = (c: Config) => pct(got.get(c)!.rounds, 0.5);
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, people.filter((p) => p.level === l).length])) as Record<(typeof LEVELS)[number], number>;
  const trisOf = (l: (typeof LEVELS)[number]) => meshes.filter((m) => m.level === l).reduce((s, m) => s + ((m.mesh.geometry.index!.count / 3) * (m.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount), 0);
  // (the basis a runtime keeps at k: k RGBA16F planes a near vertex where the preset has a near level, the body's two a
  // middle one, over each variant's mesh as drawn, the layer's hem vertices included)
  const basisBytes = (k: number) => variants.reduce((s, v) => s + ((bands.near > 0 ? k * levelTris[v.id].near.vertices : 0) + Math.min(k, 2) * levelTris[v.id].middle.vertices) * 8, 0);
  const stats: CrowdStats = {
    preset: PRESET,
    people: { ...byLevel, close: 0 },
    bake: { queued: 0, done: variants.length, p50Ms: pct(bakeMs, 0.5), loadMs: +loadMs.toFixed(1) },
    triangles: { near: trisOf('near'), middle: trisOf('middle'), far: trisOf('far') },
    draws: drawsNow,
    skinningShare: +Math.max(0, (ms('k0') - ms('rest')) / ms('k0')).toFixed(3),
    textureBytes: { identity: basisBytes(hq.identityRowK), rows: N * Math.ceil(hq.identityRowK / 4) * 16, clip: texBytes.clip },
  };
  const rows = CONFIGS.map((c) => ({ config: c, gpuMs: ms(c), rounds: got.get(c)!.rounds, p90: pct(got.get(c)!.gpu.length ? got.get(c)!.gpu : got.get(c)!.wall, 0.9) }));
  const result = {
    preset: PRESET, people: N, radius: R, bands, variants: variants.map((v) => v.id), frames: FRAMES, rounds: ROUNDS, timer: !!ext,
    gpu: (gl.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(0x9246) : gl.getParameter(gl.RENDERER)) as string,
    rows, stats, lines: crowdLines(stats), levelTris,
    added: { k4: +(ms('k4') - ms('k0')).toFixed(3), k8: +(ms('k8') - ms('k0')).toFixed(3) },
    identityBytes: { k4: basisBytes(4), k8: basisBytes(8) },
  };
  for (const m of meshes) m.mesh.material = m.mats.get(hq.identityRowK === 8 ? 'k8' : hq.identityRowK === 4 ? 'k4' : 'k0')!;
  time.value = 0.4;
  renderer.render(scene, camera);
  note.textContent = `${PRESET}: done`;
  Object.assign(window, { __crowdBench: { done: true, result } });
}

function gauss(r: () => number): number { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

/** a variant by the shares of those drawn */
function pickBy(vs: Variant[], u: number): number {
  const total = vs.reduce((s, v) => s + v.weight, 0);
  let x = u * total;
  for (const [i, v] of vs.entries()) { if (x < v.weight) return i; x -= v.weight; }
  return vs.length - 1;
}

/** the level's triangles a person shows: the body, the eyes and one lash set (no teeth beyond the close level) */
function drawnIndex(l: LevelTopology, parts: { id: string; kind: string }[], lashes: number): Uint32Array {
  const keep: Uint32Array[] = [];
  for (const g of l.groups) {
    const p = g.part < 0 ? null : parts[g.part];
    if (p && (p.kind === 'teeth' || p.kind === 'tongue' || (p.kind === 'lashes' && g.part !== lashes))) continue;
    keep.push(l.index.subarray(g.first, g.first + g.count));
  }
  const out = new Uint32Array(keep.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of keep) { out.set(a, o); o += a.length; }
  return out;
}

main().catch((e: unknown) => { note.textContent = String(e); Object.assign(window, { __crowdBench: { done: true, error: String(e) } }); });
