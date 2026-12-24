/**
 * The street's hairstyles, baked for the game (Kobina, 19 Nov 2026: "bring it in as our new hair system, by default,
 * wire the hairstyles into the NPCs. choose the lowest fidelity for now").
 *
 * His hair project (src/hair/vendor, copied as it is from ~/WebstormProjects/web-3D-hair-PoC) grows each style on the
 * head it is worn on and builds its four levels of detail; this takes the coarsest, level 3, which is what his project
 * gives a game engine (its glTF export): the style's own cards, the cards that stand in for short hair and an afro's
 * coat, and an afro's body. It runs his own code headless (HairSystem builds only three.js objects), so the cards are
 * his to the vertex; the one change is the place: each head's fit to his reference cranium is undone, so the cards sit
 * on the street people's heads in their rest pose (tools/hair/heads.py, bake-head.ts).
 *
 * The heads' shoulders: his bust has them, the street's heads end at the neck, so long hair (box braids, a silk press)
 * is grown against the head's distance field joined to a neck and shoulders laid round the skeleton (`bust`).
 *
 *   bun tools/hair/bake.ts                         every slot, into public/data/v1/npc/hair.bin and hair.json
 *                                                  and the same styles light (level 2) into hair2.bin and hair2.json
 *   bun tools/hair/bake.ts --light-only            the light ones alone
 *   bun tools/hair/bake.ts --only=3,11 --stats     some slots, counts only
 *   bun tools/hair/bake.ts --slots=<file>          the slots from a file (the editor's, unsaved: tools/vite.hair.ts)
 *
 * The slots, their styles and settings: src/hair/slots.ts (the editor's hair library saves its changes in the world
 * edits, settings.hair, which this reads).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { decodeHeadAsset } from '../../src/hair/vendor/head/headAsset';
import { decodeSdfGrid, SdfGrid } from '../../src/hair/vendor/head/sdfGrid';
import { hairCollisionSdf, setHeadField } from '../../src/hair/vendor/head/headSdf';
import { normalizeScalpConfig, setScalpConfig } from '../../src/hair/vendor/head/scalp';
import { DEFAULT_FACE } from '../../src/hair/vendor/head/face';
import { generateHair, scalpCandidates } from '../../src/hair/vendor/hair/generate';
import { resolveStyle, type StyleSettings } from '../../src/hair/vendor/hair/settings';
import { styleById } from '../../src/hair/vendor/hair/styles';
import type { GroomOp } from '../../src/hair/vendor/hair/groom';
import { HairSystem } from '../../src/hair/vendor/render/HairSystem';
import { HAIR_VERTEX, PACK_VERSION, SCALP_SIZE, headScalp, octDecode, slotsFrom, type HairPackMeta, type PackedSlot } from '../../src/hair/slots';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = new Map(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1'] as [string, string]; }));
const only = args.get('only')?.split(',').map(Number);
const statsOnly = args.has('stats');
/** the level of detail of the full hair: his finest, for the nearest few alone since 20 Dec 2026 (Quality.hairFull) */
const LOD = Number(args.get('lod') ?? 0);
/** and the light one everybody but the nearest few wears (Quality.hairFull) */
const LIGHT = 2;

interface HeadMeta { joint: number[]; centre: number[]; neck: number[]; chest: number[]; armL: number[]; armR: number[]; bone: number; cut: number }
const heads = JSON.parse(readFileSync(`${ROOT}/tools/hair/heads/heads.json`, 'utf8')) as Record<'m' | 'f', HeadMeta>;

/** a head's fit to the reference cranium (bake-head.ts's line): game rest pose -> his head space is s * (p - c) + t */
function fitOf(sex: 'm' | 'f'): { s: number; o: [number, number, number] } {
  const line = readFileSync(`${ROOT}/tools/hair/heads/${sex}/bake.txt`, 'utf8');
  const m = /fit: scale ([\d.]+), offset \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/.exec(line);
  if (!m) throw new Error(`no fit in tools/hair/heads/${sex}/bake.txt`);
  return { s: Number(m[1]), o: [Number(m[2]), Number(m[3]), Number(m[4])] };
}

// ---- the bust: the head's own field, joined to a neck and shoulders about the skeleton (his head space)
const sdCapsule = (p: number[], a: number[], b: number[], r: number) => {
  const pa = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = Math.min(1, Math.max(0, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2])));
  return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - r;
};
const sdEllipsoid = (p: number[], c: number[], r: number[]) => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2];
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k1 < 1e-12 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

function bust(head: SdfGrid, meta: HeadMeta, fit: { s: number; o: number[] }): SdfGrid {
  const to = (p: number[]) => [fit.s * p[0] + fit.o[0], fit.s * p[1] + fit.o[1], fit.s * p[2] + fit.o[2]];
  const neckA = to(meta.neck), neckB = to(meta.joint), armL = to(meta.armL), armR = to(meta.armR), chest = to(meta.chest);
  // (the shoulders a little in from the arms' heads, the deltoids round them; the chest under them, its back flat)
  const sh = (a: number[]) => [a[0] * 0.85, a[1] + 0.012 * fit.s, a[2]];
  const L = sh(armL), R = sh(armR);
  const half = Math.abs(armL[0]) + 0.03 * fit.s;
  const torsoC = [0, 0.5 * (armL[1] + chest[1]), chest[2] - 0.005 * fit.s];
  const torsoR = [half, 0.5 * (armL[1] - chest[1]) + 0.05 * fit.s, 0.105 * fit.s];
  const torso = (p: number[]) => smin(smin(sdCapsule(p, neckA, neckB, 0.052 * fit.s), sdCapsule(p, L, R, 0.06 * fit.s), 0.05 * fit.s), sdEllipsoid(p, torsoC, torsoR), 0.06 * fit.s);
  const cell = head.cell;
  const min: [number, number, number] = [Math.min(head.min[0], -half - 0.08), Math.min(head.min[1], chest[1]), Math.min(head.min[2], torsoC[2] - torsoR[2] - 0.04)];
  const top = head.max;
  const max = [Math.max(top[0], half + 0.08), top[1], Math.max(top[2], torsoC[2] + torsoR[2] + 0.04)];
  const dims: [number, number, number] = [0, 1, 2].map((a) => Math.ceil((max[a] - min[a]) / cell) + 1) as [number, number, number];
  const values = new Float32Array(dims[0] * dims[1] * dims[2]);
  const p = [0, 0, 0];
  for (let k = 0, i = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let x = 0; x < dims[0]; x++, i++) {
    p[0] = min[0] + x * cell; p[1] = min[1] + j * cell; p[2] = min[2] + k * cell;
    values[i] = Math.min(head.sample(p[0], p[1], p[2]), torso(p));
  }
  return new SdfGrid(min, cell, dims, values);
}

// ---- a slot: his generation, his level of detail, moved onto the street's head
interface Built { pos: Float32Array; nrm: Int8Array; tan: Int8Array; uv: Uint16Array; data: Uint8Array; index: Uint16Array | Uint32Array; scalp: Uint8Array; cards: number; standIns: number; body: number; triangles: number; ms: number }

/**
 * How much the scalp under a style shows as hair (0 skin .. 1 hair), as his head material paints it at this level
 * (render/headMaterial.ts: the soft tone under the strands, his follicles at their mean and the tone the stand-in cards
 * give the skin; no strands of the shell), on an octahedral map of directions from his scalp map's centre (slots.ts octDecode). The
 * street people's skin takes the hair's colour by it, under the cards (no bald skin between them) and on its own
 * where no cards are drawn: the far level, beyond Quality.hairCards, under a cap.
 */
function scalpCover(hs: HairSystem): Uint8Array {
  const map = hs.scalpMap, c = map.centre, n = SCALP_SIZE, out = new Uint8Array(n * n);
  const d = [0, 0, 0], sm = [0, 0, 0, 0];
  const edge = (e: number) => { const t = Math.min(1, Math.max(0, (e + 0.2) / 1.0)); return t * t * (3 - 2 * t); };
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    octDecode((i + 0.5) / n, (j + 0.5) / n, d);
    // (where the direction leaves the head: walked out along its distance field, as ScalpMap.surface does)
    let t = 0.03, hit = false;
    for (let s = 0; s < 80 && t < 0.3; s++) {
      const dist = hairCollisionSdf(c.x + d[0] * t, c.y + d[1] * t, c.z + d[2] * t);
      if (dist > -1.5e-4) { hit = true; break; }
      t += Math.max(-dist * 0.9, 3e-4);
    }
    if (!hit) continue;
    map.sample(c.x + d[0] * t, c.y + d[1] * t, c.z + d[2] * t, sm);
    const e = edge(sm[0]), cover = Math.min(1, Math.max(0, sm[2])) * e;
    // (his soft tone, and his follicles at their mean, 0.3 of the coverage x 1.25: the street's grain draws them close)
    let hair = Math.min(1, cover * cover * (0.55 + 0.4 * ss(0.8, 1.0, cover)) + 0.375 * cover);
    hair = Math.max(hair, (0.6 + 0.32 * ss(0.004, 0.009, sm[1])) * sm[3] * e * ss(0.0002, 0.0035, sm[1]));
    out[j * n + i] = Math.round(Math.min(1, hair) * 255);
  }
  return out;
}

function build(sex: 'm' | 'f', styleId: string, settings: StyleSettings, edits: GroomOp[], scalpCfg: unknown, ctx: Ctx, lod: number): Built {
  const t0 = performance.now();
  const base = styleById(styleId);
  if (!base) throw new Error(`no hairstyle ${styleId}`);
  setHeadField(ctx.field);
  setScalpConfig(normalizeScalpConfig((scalpCfg ?? headScalp(sex)) as never));
  const style = resolveStyle(base, settings);
  const asset = generateHair(style, scalpCandidates(ctx.head.positions), edits);
  const hs = new HairSystem(ctx.head, ctx.scalp, new THREE.Texture(), new THREE.Texture());
  // (the head's hair and its sideburns only: the faces keep their own brows, lashes and beards for now)
  hs.show({ hair: true, sideburns: true, beard: false, moustache: false, brows: false });
  hs.setFace(DEFAULT_FACE);
  hs.setStyle(asset);
  const cards = asset.lods[lod];
  const stand = (hs as unknown as { standIn(l: number): { opaque: THREE.BufferGeometry; cards: number } | null }).standIn(lod);
  const body = hs.exportStandIns().body;
  // (parts: kind 0 the style's cards, 1 short hair standing in for strands, 2 a clump of coils on an afro's coat, 3 the
  // afro's body; what the game's material does with each: src/hair/material.ts)
  type Part = { pos: ArrayLike<number>; nrm: ArrayLike<number> | null; nrmF?: ArrayLike<number>; tan: ArrayLike<number> | null; uv: ArrayLike<number> | null; data: ArrayLike<number> | null; kind: (v: number) => number; index: ArrayLike<number>; count: number };
  const parts: Part[] = [];
  if (cards && cards.index.length) parts.push({ pos: cards.position, nrm: cards.normal, tan: cards.tangent, uv: cards.uv, data: cards.data, kind: () => 0, index: cards.index, count: cards.index.length });
  let standCards = 0;
  if (stand && (stand.opaque.getIndex()?.count ?? 0) > 0) {
    const g = stand.opaque;
    const tint = g.getAttribute('hTint').array as Uint8Array;
    standCards = stand.cards;
    parts.push({ pos: g.getAttribute('position').array as Float32Array, nrm: g.getAttribute('hNormal').array as Int8Array, tan: g.getAttribute('hTangent').array as Int8Array,
      uv: g.getAttribute('uv').array as Float32Array, data: g.getAttribute('hData').array as Uint8Array,
      kind: (v) => (tint[v * 4 + 3] < 64 ? 2 : 1), index: g.getIndex()!.array as ArrayLike<number>, count: g.getIndex()!.count });
  }
  let bodyTris = 0;
  if (body && (body.getIndex()?.count ?? 0) > 0) {
    const n = body.getAttribute('normal').array as Float32Array;
    const ao = body.getAttribute('aAO')?.array as Float32Array | undefined;
    // (the way the coat on it is combed, as his mass material takes its strands' direction: render/massMaterial.ts)
    const comb = body.getAttribute('aComb')?.array as Float32Array | undefined;
    const vc = body.getAttribute('position').count;
    const bp = body.getAttribute('position').array as Float32Array;
    const root = body.getAttribute('aRoot')?.array as Float32Array | undefined, len = body.getAttribute('aLen')?.array as Float32Array | undefined;
    const data = new Uint8Array(vc * 4);
    // (low down the body ends on the hair's outline, as his mass material cuts it: render/massMaterial.ts discards where
    // a vertex not of the mass's own lies within 4 mm of its root on the scalp and the outline there is under 0.25. Here
    // per vertex, the share kept in the data's last byte (the game cuts at a half: src/hair/street.ts), and a triangle
    // with none of it kept dropped)
    const sm = [0, 0, 0, 0];
    for (let v = 0; v < vc; v++) {
      data[v * 4 + 1] = (v * 97) % 255; data[v * 4 + 2] = Math.round((ao ? ao[v] : 1) * 255);
      let keep = 1;
      if (root && len && len[v] < 0) {
        const lift = Math.hypot(bp[v * 3] - root[v * 3], bp[v * 3 + 1] - root[v * 3 + 1], bp[v * 3 + 2] - root[v * 3 + 2]);
        if (lift < 0.004) { hs.scalpMap.sample(root[v * 3], root[v * 3 + 1], root[v * 3 + 2], sm); keep = Math.min(1, Math.max(0, 0.5 + (sm[0] - 0.25) * 2)); }
      }
      data[v * 4 + 3] = Math.round(keep * 255);
    }
    const bi = body.getIndex()!.array as ArrayLike<number>, kept: number[] = [];
    for (let t = 0; t < bi.length; t += 3) if (data[bi[t] * 4 + 3] > 0 || data[bi[t + 1] * 4 + 3] > 0 || data[bi[t + 2] * 4 + 3] > 0) kept.push(bi[t], bi[t + 1], bi[t + 2]);
    bodyTris = kept.length / 3;
    const tan = new Int8Array(vc * 4);
    if (comb) for (let v = 0; v < vc; v++) {
      const l = Math.hypot(comb[v * 3], comb[v * 3 + 1], comb[v * 3 + 2]) || 1;
      for (let a = 0; a < 3; a++) tan[v * 4 + a] = Math.round((comb[v * 3 + a] / l) * 127);
    }
    parts.push({ pos: bp, nrm: null, nrmF: n, tan, uv: null, data, kind: () => 3, index: kept, count: kept.length });
  }
  // (only the vertices the indices use: a body's patch carries the bare scalp too)
  let vcount = 0;
  const maps = parts.map((p) => {
    const map = new Int32Array(p.pos.length / 3).fill(-1);
    for (let i = 0; i < p.count; i++) { const v = p.index[i]; if (map[v] < 0) map[v] = vcount++; }
    return map;
  });
  const pos = new Float32Array(vcount * 3), nrm = new Int8Array(vcount * 4), tan = new Int8Array(vcount * 4), uv = new Uint16Array(vcount * 2), data = new Uint8Array(vcount * 4);
  const icount = parts.reduce((n, p) => n + p.count, 0);
  const index = vcount > 65535 ? new Uint32Array(icount) : new Uint16Array(icount);
  const { s, o } = ctx.fit;
  let io = 0;
  parts.forEach((p, k) => {
    const map = maps[k];
    for (let v = 0; v < map.length; v++) {
      const d = map[v];
      if (d < 0) continue;
      // his head space -> the street person's rest pose
      for (let a = 0; a < 3; a++) pos[d * 3 + a] = (p.pos[v * 3 + a] - o[a]) / s;
      if (p.nrm) for (let a = 0; a < 3; a++) nrm[d * 4 + a] = p.nrm[v * 4 + a];
      else if (p.nrmF) for (let a = 0; a < 3; a++) nrm[d * 4 + a] = Math.round(p.nrmF[v * 3 + a] * 127);
      nrm[d * 4 + 3] = p.kind(v);
      if (p.tan) for (let a = 0; a < 4; a++) tan[d * 4 + a] = p.tan[v * 4 + a];
      if (p.uv) for (let a = 0; a < 2; a++) uv[d * 2 + a] = Math.round(Math.min(1, Math.max(0, p.uv[v * 2 + a])) * 65535);
      if (p.data) for (let a = 0; a < 4; a++) data[d * 4 + a] = p.data[v * 4 + a];
    }
    for (let i = 0; i < p.count; i++) index[io++] = map[p.index[i]];
  });
  return { pos, nrm, tan, uv, data, index, scalp: scalpCover(hs), cards: cards?.cards ?? 0, standIns: standCards, body: bodyTris, triangles: icount / 3, ms: performance.now() - t0 };
}

interface Ctx { head: ReturnType<typeof decodeHeadAsset>; scalp: ReturnType<typeof decodeHeadAsset>; field: SdfGrid; fit: { s: number; o: [number, number, number] } }

function context(sex: 'm' | 'f'): Ctx {
  const dir = `${ROOT}/tools/hair/heads/${sex}`;
  const ab = (f: string) => { const b = readFileSync(`${dir}/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  const fit = fitOf(sex);
  const t0 = performance.now();
  const field = bust(decodeSdfGrid(ab('head_sdf.bin')), heads[sex], fit);
  console.log(`${sex}: bust field ${field.nx}x${field.ny}x${field.nz} in ${(performance.now() - t0).toFixed(0)} ms`);
  return { head: decodeHeadAsset(ab('head.bin')), scalp: decodeHeadAsset(ab('scalp.bin')), field, fit };
}

// ---- the slots as the editor saved them (world edits' settings.hair), else as built
const world = JSON.parse(readFileSync(`${ROOT}/public/edits/world.json`, 'utf8')) as { settings?: Record<string, Record<string, unknown>> };
// (or, with --slots=<file>, as the editor holds them, saved or not: the dev server's /__hair, tools/vite.hair.ts)
const slotsFile = args.get('slots');
const slots = slotsFrom(slotsFile ? (JSON.parse(readFileSync(slotsFile, 'utf8')) as Record<string, unknown>) : world.settings?.hair);
const ctx: Partial<Record<'m' | 'f', Ctx>> = {};
/** every slot at a level of detail, into <name>.bin and <name>.json */
function bake(lod: number, name: string): void {
const out: Built[] = [];
const packed: PackedSlot[] = [];
let vtotal = 0, itotal = 0;
for (let k = 0; k < slots.length; k++) {
  const slot = slots[k];
  const sex = k < 8 ? 'm' : 'f';
  if (only && !only.includes(k)) continue;
  ctx[sex] ??= context(sex);
  const b = build(sex, slot.style, slot.settings, slot.edits, slot.scalp, ctx[sex]!, lod);
  const vc = b.pos.length / 3;
  console.log(`slot ${String(k).padStart(2)} ${sex} ${slot.style.padEnd(18)} cards ${String(b.cards).padStart(4)} + stand-ins ${String(b.standIns).padStart(4)} + body ${String(b.body).padStart(5)} tris = ${String(b.triangles).padStart(5)} triangles, ${String(vc).padStart(5)} vertices, ${b.ms.toFixed(0)} ms`);
  out.push(b);
  const st = styleById(slot.style)!;
  const r = resolveStyle(st, slot.settings);
  packed.push({ slot: k, style: slot.style, name: st.name, vertices: vc, indices: b.index.length, wide: b.index instanceof Uint32Array, triangles: b.triangles,
    cards: b.cards, standIns: b.standIns, body: b.body, roughness: r.roughness, softness: r.softness ?? 0.2, color: r.color });
  vtotal += vc;
  itotal += b.index.length;
}
console.log(`total ${vtotal} vertices, ${itotal / 3} triangles`);
if (!statsOnly) {
  // one file: each slot's vertices (HAIR_VERTEX bytes each, as five arrays one after another: positions, normals,
  // tangents, atlas places, data), then each slot's indices (4-byte aligned), then the scalp maps
  const vbytes = vtotal * HAIR_VERTEX;
  const ibytes = out.reduce((n, b) => n + ((b.index.byteLength + 3) & ~3), 0);
  const sbytes = out.length * SCALP_SIZE * SCALP_SIZE;
  const buf = new ArrayBuffer(vbytes + ibytes + sbytes);
  let vo = 0, ioff = vbytes;
  out.forEach((b, k) => {
    const vc = b.pos.length / 3;
    packed[k].vbyte = vo;
    for (const arr of [b.pos, b.nrm, b.tan, b.uv, b.data]) {
      new Uint8Array(buf, vo, arr.byteLength).set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
      vo += arr.byteLength;
    }
    packed[k].ibyte = ioff;
    new Uint8Array(buf, ioff, b.index.byteLength).set(new Uint8Array(b.index.buffer, b.index.byteOffset, b.index.byteLength));
    ioff += (b.index.byteLength + 3) & ~3;
  });
  // the slots' scalp maps after the indices, a slot's after another's, in the order of `slots`
  out.forEach((b, k) => new Uint8Array(buf, vbytes + ibytes + k * SCALP_SIZE * SCALP_SIZE, SCALP_SIZE * SCALP_SIZE).set(b.scalp));
  // (where his scalp map is looked up from, in each street head's rest pose)
  const centre = (sex: 'm' | 'f') => { const { s, o } = ctx[sex]?.fit ?? fitOf(sex); return [0, 1, 2].map((a) => +(([0, -0.01, 0][a] - o[a]) / s).toFixed(5)); };
  const meta: HairPackMeta = { v: PACK_VERSION, lod, vertex: HAIR_VERTEX, bytes: buf.byteLength, slots: packed, scalp: { size: SCALP_SIZE, byte: vbytes + ibytes },
    heads: { m: { bone: heads.m.bone, joint: heads.m.joint, centre: centre('m') }, f: { bone: heads.f.bone, joint: heads.f.joint, centre: centre('f') } } };
  const dir = `${ROOT}/public/data/v1/npc`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.bin`, new Uint8Array(buf));
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(meta));
  console.log(`wrote public/data/v1/npc/${name}.bin (${(buf.byteLength / 1024).toFixed(0)} kB) and ${name}.json`);
}
}
if (!args.has('light-only')) bake(LOD, 'hair');
if (!statsOnly || args.has('light-only')) bake(LIGHT, 'hair2');
