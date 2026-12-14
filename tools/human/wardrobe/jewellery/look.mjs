// The jewellery on the bodies (Kobina's rule: every piece looked at on the body before it is reported). Each piece is
// placed by the editor's own code (src/human/wardrobe/jewellery/jewel.ts: placeFrame, placement, chainRest) on the
// reference bodies at rest, and drawn close:
//   - hands.png: the rings on the five fingers and the bracelet on the wrist, the back of the hand and its side, the
//     women's and the men's adult, the teen, the child; the right hand's mirror;
//   - ears.png: each earring, stud and piercing at the lobe and the upper ear, from the side and the front;
//   - face.png: the nose's, the brow's, the lip's and the navel's piercings;
//   - chains.png: each chain round the neck, from the front and the side.
//
//   node tools/human/wardrobe/jewellery/look.mjs [hands,ears,face,chains]
import '../../ts_hooks.mjs';
import { readFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import * as L from '../lib.mjs';
import { OUT } from './import.mjs';

const J = await import(new URL(`file://${here('src/human/wardrobe/jewellery/jewel.ts')}`).href);
const DOCS = here('docs/adam/wardrobe/jewellery');
const contractJson = JSON.parse(readFileSync(here('public/data/v1/npc/human/contract.json'), 'utf8'));
const faceJson = JSON.parse(readFileSync(here('public/data/v1/npc/human/face.json'), 'utf8'));
const FACE = Object.fromEntries(faceJson.landmarks.map((l) => [l.id, l.vertex]));
/** the ears' base vertices: face.json's region 'ears' (a byte a base vertex in face-parts.bin) */
const EARS = (() => {
  const bin = readFileSync(here('public/data/v1/npc/human/face-parts.bin')), [at, n] = faceJson.regions.at, k = faceJson.regions.names.indexOf('ears');
  const out = [];
  for (let v = 0; v < n; v++) if (bin[at + v] === k) out.push(v);
  return out;
})();

const pieces = new Map();
export function piece(id) {
  if (!pieces.has(id)) {
    const m = JSON.parse(readFileSync(`${OUT}/${id}/piece.json`, 'utf8'));
    const b = readFileSync(`${OUT}/${id}/mesh.bin`);
    pieces.set(id, { m, mesh: J.readJewelMesh(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), m) });
  }
  return pieces.get(id);
}

/** a reference body as the jewellery reads it */
export function jewelBody(b) {
  return {
    pos: b.pos, nrm: b.normals, labels: L.contract.labels, regions: contractJson.regions, base: L.BASE_POS,
    sockets: contractJson.sockets, landmarks: contractJson.landmarks, face: FACE, ears: EARS, tri: L.TRI, skin: { pos: b.pos, tri: L.TRI },
  };
}

const METAL = [222, 184, 98], STONE = [150, 200, 240], MADE = [214, 170, 110];
/** a worn piece on a body: its mesh drawn where it is, and its frame */
export function worn(jb, w, cache = {}) {
  const place = J.placeOf(w.place), { m, mesh } = piece(w.piece);
  const f = J.placeFrame(jb, place);
  let extra;
  if (place.spot === 'neck') {
    cache.skin ??= J.chainSkin(jb, (v) => jb.labels[v], f.o);
    extra = J.chainRest(cache.skin.index, cache.skin.tri, cache.skin.pos, J.chainPoints(mesh.pos), (r) => J.placement(f, m, w, place.spot, r), f);
  }
  const M = J.placement(f, m, w, place.spot, extra);
  // (a ring's hole grown to its finger, as placed.ts's vertex shader does: each vertex out from its axis by the grow at
  // its way round)
  const g = J.ringGrow(f, m, w, place.spot, extra);
  const pos = g ? grown(mesh.pos, g) : mesh.pos;
  const color = new Uint8Array(3 * m.triangles);
  for (const g of m.groups) {
    const role = m.materials[g.material].role, c = role === 'stone' ? STONE : role === 'made' ? MADE : METAL;
    for (let t = g.first; t < g.first + g.count; t++) color.set(c, 3 * t);
  }
  return { mesh: { pos: J.mapAll(M, pos), tri: mesh.index, color }, f, M, extra };
}
/** placed.ts RING_MAIN on the piece's own vertices */
function grown(P, g) {
  const n = g.length, out = Float32Array.from(P);
  for (let v = 0; v < P.length / 3; v++) {
    const x = P[3 * v], z = P[3 * v + 2], l = Math.hypot(x, z);
    if (l <= 1e-7) continue;
    const u = ((Math.atan2(z, x) + Math.PI) * n) / (2 * Math.PI) - 0.5, f = Math.floor(u), k0 = ((f % n) + n) % n, k1 = (k0 + 1) % n;
    const d = (g[k0] * (1 - (u - f)) + g[k1] * (u - f)) / l;
    out[3 * v] = x + x * d; out[3 * v + 2] = z + z * d;
  }
  return out;
}

/** a tile looking at `o` from `d` (a unit direction toward the viewer), `h` m high */
function view(meshes, o, d, h, w = 220, hh = 220) {
  const yaw = (Math.atan2(-d[0], d[2]) * 180) / Math.PI, pitch = (Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180) / Math.PI;
  return L.render(meshes, { w, h: hh, yaw, pitch, frame: { cx: o[0], cy: o[1], cz: o[2], h }, ss: 3 });
}
const neg = (v) => v.map((x) => -x);
const mix = (a, b, k) => L.unit(a.map((x, i) => x * (1 - k) + b[i] * k));

const BODIES = [['adult women', 'adult', 0], ['adult men', 'adult', 1], ['teen', 'teen', 0.5], ['child', 'child', 0.5]];
const bodies = () => BODIES.map(([label, band, sex]) => {
  const b = L.referenceAt(band, sex);
  return { label, b, jb: jewelBody(b), mesh: L.bodyMesh(b) };
});

const RING_SETS = [
  ['slim-band', 'rope-band', 'wave-band', 'round-signet', 'beaded-band'],
  ['lattice-band', 'open-wave', 'court-band', 'fine-band', 'flat-band'],
  ['bubble-band', 'ridged-band', 'crown-cocktail', 'square-cocktail', 'round-cocktail'],
  ['emerald-cut', 'cushion-solitaire', 'pave-band', 'slim-band', 'ridged-band'],
];
const FINGER = ['thumb', 'index', 'middle', 'ring', 'little'];

function hands(B) {
  const rows = B.map(({ label, jb, mesh }) => {
    const tiles = [];
    for (const [si, set] of [...RING_SETS.entries(), [4, RING_SETS[0]]]) {
      const side = si === 4 ? 'R' : 'L';
      const on = set.map((p, i) => worn(jb, { place: `${FINGER[i]}.${side}`, piece: p }));
      on.push(worn(jb, { place: `wrist.${side}`, piece: 'tennis-bracelet' }));
      const f = on[2].f, wrist = on[5].f, o = f.o.map((x, k) => (x + wrist.o[k]) / 2);
      const meshes = [mesh, ...on.map((x) => x.mesh)];
      tiles.push({ img: view(meshes, o, f.z, 0.17), label: `${si === 4 ? 'right' : `set ${si + 1}`} back` });
      // (from the thumb's side: across the knuckles)
      const across = side === 'L' ? f.x : f.x.map((x) => -x);
      tiles.push({ img: view(meshes, f.o, mix(neg(across), f.z, 0.35), 0.11), label: 'side' });
      if (si === 0) tiles.push({ img: view(meshes, f.o, neg(f.z), 0.11), label: 'palm' });
    }
    tiles[0].label = `${label} ${tiles[0].label}`;
    return tiles;
  });
  L.png(`${DOCS}/hands.png`, L.sheet(rows, 'Rings on the fingers and the tennis bracelet on the wrist'));
}

const EAR_SET = [
  ['disc-drops', 'lobe'], ['butterfly-hoops', 'lobe'], ['butterfly-drops', 'lobe'], ['wave-drops', 'lobe'], ['hoops', 'lobe'],
  ['cushion-studs', 'lobe'], ['gem-stud', 'lobe'], ['bead-ring', 'lobe'], ['horseshoe', 'lobe'], ['j-curve', 'lobe'],
  ['cushion-studs', 'helix'], ['gem-stud', 'helix'], ['bead-ring', 'helix'], ['horseshoe', 'helix'],
];
function ears(B) {
  const rows = EAR_SET.map(([p, spot]) => B.flatMap(({ label, jb, mesh }, bi) => {
    const L1 = worn(jb, { place: `${spot}.L`, piece: p }), R1 = worn(jb, { place: `${spot}.R`, piece: p });
    const f = L1.f, fwd = L.cross(f.x, f.y).map((x) => -x);
    const big = p.includes('hoop') || p.includes('drops');
    const o = big ? f.o.map((x, k) => x - f.y[k] * 0.015) : f.o;
    const meshes = [mesh, L1.mesh, R1.mesh];
    const t = [
      { img: view(meshes, o, f.z, big ? 0.075 : 0.05, 180, 180), label: bi ? label : `${p} @${spot} ${label}` },
      { img: view(meshes, o, mix(L.cross(f.y, f.z), f.z, 0.25), big ? 0.075 : 0.05, 180, 180), label: 'front' },
    ];
    void fwd;
    if (bi === 0) t.push({ img: view(meshes, [0, f.o[1] - 0.03, f.o[2]], [0, 0, 1], 0.26, 180, 180), label: 'both' });
    return t;
  }));
  L.png(`${DOCS}/ears.png`, L.sheet(rows, 'Earrings, studs and piercings at the lobe and the upper ear'));
}

const FACE_SET = [
  ['bead-ring', 'nostril.L'], ['gem-stud', 'nostril.L'], ['bead-ring', 'septum'], ['horseshoe', 'septum'],
  ['bead-ring', 'brow.L'], ['barbell', 'brow.L'], ['bead-ring', 'lip'], ['gem-stud', 'lip'], ['barbell', 'navel'],
];
function face(B) {
  const rows = FACE_SET.map(([p, place]) => B.slice(0, 3).flatMap(({ label, jb, mesh }, bi) => {
    const w = worn(jb, { place, piece: p }), f = w.f;
    const meshes = [mesh, w.mesh];
    const side = L.cross(f.y, f.z);
    const h = place === 'navel' ? 0.07 : 0.05;
    return [
      { img: view(meshes, f.o, mix(f.z, [0, 0, 1], 0.5), h, 180, 180), label: bi ? label : `${p} @${place} ${label}` },
      { img: view(meshes, f.o, mix(side, f.z, 0.3), h, 180, 180), label: 'side' },
    ];
  }));
  L.png(`${DOCS}/face.png`, L.sheet(rows, 'Piercings on the face and the navel'));
}

const CHAINS = ['cable-chain', 'paperclip-chain', 'curb-chain', 'rope-chain', 'snake-chain', 'herringbone', 'box-chain', 'twist-chain', 'long-link-chain', 'flat-link-chain', 'fine-curb', 'cuban-link'];
function chains(B) {
  const caches = B.map(() => ({}));
  const rows = CHAINS.map((p) => B.slice(0, 3).flatMap(({ label, jb, mesh }, bi) => {
    const w = worn(jb, { place: 'neck', piece: p }, caches[bi]), f = w.f;
    const o = f.o.map((x, k) => x - f.y[k] * 0.06 + f.z[k] * 0.02);
    const meshes = [mesh, w.mesh];
    console.log(`${p.padEnd(16)} ${label.padEnd(12)} rest ${w.extra.at.map((x) => (x * 1000).toFixed(1)).join(', ')} mm, tilt ${w.extra.tilt}, size ${w.extra.size}`);
    return [
      { img: view(meshes, o, [0, 0, 1], 0.3, 180, 200), label: bi ? label : `${p} ${label}` },
      { img: view(meshes, o, [1, 0, 0], 0.3, 180, 200), label: 'side' },
    ];
  }));
  L.png(`${DOCS}/chains.png`, L.sheet(rows, 'Chains round the neck'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2] ? process.argv[2].split(',') : ['hands', 'ears', 'face', 'chains'];
  const B = bodies();
  for (const [k, fn] of Object.entries({ hands, ears, face, chains })) if (only.includes(k)) { const t = Date.now(); fn(B); console.log(`${k}: ${((Date.now() - t) / 1000).toFixed(1)} s`); }
}
