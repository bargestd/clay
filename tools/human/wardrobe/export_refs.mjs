// The reference bodies for garment artists (PROMPT §13, task 0.7; W1): one GLB per age band, in the rig's frame
// (metres, +Y up, +Z forward, +X the body's left, the floor at y = 0 between the feet), A-pose.
//   node tools/human/wardrobe/export_refs.mjs [--out <dir>]
// Each GLB holds:
//   - "body": the band's reference body (hm08, 13,380 vertices; DNA: the band's age, sex 0.5, every other field at its
//     default);
//   - "base-layer": the built-in base layer (contract.bin's field over its iso, contract.json's offset off the skin).
//     It is mandatory under 18 (W12), so a garment for the infant, child or teen band is authored over it; it is in the
//     adult file too, so every file is alike;
//   - one empty node per contract landmark, "landmark.<name>" (the openings, the eyewear and hat solvers, the heel).
// The asset's extras carry the band, the DNA, the units and the axes. The authoring guide is authoring-guide.md.
// Bespoke D5 (ADR-0029): the teen and adult bands' references at sex 0 and 1 too, women-<band>.glb and men-<band>.glb,
// the bodies the women's and men's lines are cut on.
import { here } from '../../clay.mjs';
import { references, referenceAt, SEXED, BANDS, REFERENCE_AGE, OUT_DOCS, contract, writeGlb, vertexNormals, LANDMARKS } from './lib.mjs';

const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : `${OUT_DOCS}/reference-bodies`;
const { iso, offset } = contract.json.baseLayer;
const refs = references();

const ALL = [...BANDS.map((band) => ({ band, sex: 0.5, b: refs[band], name: band })),
  ...[0, 1].flatMap((sex) => ['teen', 'adult'].map((band) => ({ band, sex, b: referenceAt(band, sex), name: `${SEXED[sex]}-${band}` })))];
for (const { band, sex, b, name } of ALL) {
  // the base layer: the triangles whose corners are all over the iso, lifted off the skin
  const keep = [], map = new Map(), P = [];
  for (let t = 0; t < b.tri.length; t += 3) {
    const c = [b.tri[t], b.tri[t + 1], b.tri[t + 2]];
    if (!c.every((v) => b.field[v] >= iso)) continue;
    for (const v of c) {
      if (!map.has(v)) {
        map.set(v, map.size);
        P.push(b.pos[v * 3] + b.normals[v * 3] * offset, b.pos[v * 3 + 1] + b.normals[v * 3 + 1] * offset, b.pos[v * 3 + 2] + b.normals[v * 3 + 2] * offset);
      }
      keep.push(map.get(v));
    }
  }
  const layerPos = Float32Array.from(P), layerTri = Uint32Array.from(keep);
  let lo = Infinity;
  for (let v = 1; v < b.pos.length; v += 3) lo = Math.min(lo, b.pos[v]);
  const file = `${OUT}/${name}.glb`;
  writeGlb(file, [
    { name: 'body', material: 'skin', positions: b.pos, normals: b.normals, indices: b.tri, color: [0.77, 0.59, 0.46] },
    { name: 'base-layer', material: 'base-layer (mandatory under 18)', positions: layerPos, normals: vertexNormals(layerPos, layerTri), indices: layerTri, color: [0.84, 0.83, 0.8] },
  ], LANDMARKS.map((name) => ({ name: `landmark.${name}`, translation: b.landmarks[name].map((x) => +x.toFixed(5)) })), {
    title: `Adam reference body: ${sex === 0.5 ? band : `${band}, the ${SEXED[sex]}'s line (sex ${sex})`}`,
    band, ageYears: REFERENCE_AGE[band], dna: { schemaVersion: 1, body: { age: REFERENCE_AGE[band], sex } },
    units: 'metres', axes: '+Y up, +Z forward (the body faces +Z), +X the body\'s left', origin: 'the floor between the feet',
    pose: 'A-pose (the base mesh rest)', topology: 'hm08 (13,380 vertices): never edit the body',
    baseLayer: `the built-in base layer, ${(offset * 1000).toFixed(1)} mm off the skin: mandatory under 18 (W12); author ${band === 'adult' ? 'adult garments' : 'every garment'} to clear it`,
    lowestPointM: +lo.toFixed(5), guide: 'docs/adam/wardrobe/authoring-guide.md',
  });
  console.log(`${file.replace(here('') + '/', '')}: ${b.pos.length / 3} body vertices, ${layerPos.length / 3} base-layer vertices, ${LANDMARKS.length} landmarks; floor ${lo.toFixed(4)} m`);
}
