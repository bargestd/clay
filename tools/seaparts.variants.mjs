// The pieces tools/seaparts.mjs can take out of the sea's shader, one at a time: [what stands there, what stands there instead].
const FS = `fn fsMain(in: VSOut, front: bool) -> AccraOut {`;
export default {
  // every pixel one colour: what is left is the meshes and the filling
  'no pixels': { wgsl: [[FS, `${FS}\n  if (u.time > -1.0) { return AccraOut(vec4f(0.1, 0.2, 0.2, 1.0), vec4f(0.0)); }`]] },
  'no spray': { js: 'Object.defineProperty(S.sea.ocean, "drops", { get: () => 0, set() {} });' },
  'no hulls': { wgsl: [[`if (HULLS > 0.5 && accra.spray.w > 0.5 && all(`, `if (HULLS > 1.5 && all(`]] },
  'no wakes': { wgsl: [[`if (WAKES > 0.5 && accra.wakes[0].w > 0.5) {`, `if (WAKES > 1.5) {`]] },
  'no wind waves': { wgsl: [[`wind = windWaves(rippleXZ, hold * vec3f(1.0, rough, rough), P, dist);`, `wind = vec4f(0.0, 0.0, 0.01 * rough, 0.0);`]] },
  'no surf in pixels': { wgsl: [[`if (SURF > 0.5 && (sbF < 1.0 || gOff > 0.2)) {`, `if (SURF > 1.5) {`]] },
  'no foam drawn': { wgsl: [[`fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;`, `fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;\n  if (u.time > -1.0) { return F; }`]] },
  'no churn': { wgsl: [[`boil = churn(p, max(S.hp, S.hq), u.sunDir, PF, which);`, `boil = vec4f(0.0, 0.0, 1.0, 0.5);`], [`let b = churn(foamXZ * 1.6, 0.5, u.sunDir, Px(PF.x * 1.6, PF.y * 1.6, PF.w * 1.6), castAt(foamXZ * 1.6));`, `let b = vec4f(0.0, 0.0, 1.0, 0.5);`]] },
  'no glitter': { wgsl: [[`if (SURF > 0.5 && specSun > 0.002) {`, `if (SURF > 1.5) {`]] },
  'no bed': { wgsl: [[`if (max(trans.r, max(trans.g, trans.b)) > 0.003) {`, `if (max(trans.r, max(trans.g, trans.b)) > 3.0) {`]] },
};

// the shader cut short at one place after another: what is asked of it by then is all that is worked out (what comes after is not even compiled)
const cut = (before, of) => ({ wgsl: [[before, `{ return AccraOut(vec4f(${of}), vec4f(0.0, 0.0, 1.0, 1.0)); }\n  ${before}`]] });
const a1 = 'vec3f(foamXZ.x + lip + edged + tipK, PF.w + P.w, hollow)', a2 = `${a1} + vec3f(ty, hullBy.x + hullBy.z, dist)`, a3 = `${a2} + vec3f(S.old + S.roll + S.hq + S.airy, chop + S.xq + S.kq, K.murk.x + S.rip + S.lip + S.bq)`, a4 = `${a3} + wake.xyz + wake.w`;
const a5 = `${a4} + ns.n + vec3f(ns.jac, ns.lost, ns.sigma)`, a6 = `${a4} + n + vec3f(ns.jac, ns.lost, ns.sigma + ns.sigmaP) + boil.xyz + boil.w + bedCol + hue + sigma + big`;
export const cuts = {
  'to: pixel size': cut('// ACCRA (SURF): where the sea\'s own foam lies: on the ribbon', 'P.x.x + fpxWave.x, P.y.y + fpyWave.y, P.w + fwWorld, 1.0'),
  'to: hulls': cut('// ACCRA (SURF): the surf at this very pixel', `${a2}, 1.0`),
  'to: surf': cut('// ACCRA (WAKES): the wakes of boats under way: their slope', `${a3}, 1.0`),
  'to: wakes': cut('// ACCRA: (and with the share of the waves that sheltered', `${a4}, 1.0`),
  'to: ripples': cut('// ACCRA: the water\'s own colour and the ground under it', `${a5}, 1.0`),
  'to: normal': cut('// ACCRA (RIPPLE): the rings round whoever wades: their slope here', `${a6}, 1.0`),
  'to: sun glint': cut('let fCenter = vec2f(u.foamCX, u.foamCZ);', `${a6} + spec * fresnel, 1.0`),
  'to: whitecaps': cut('// ACCRA (SURF): the wash\'s own foam, and how it lies', `${a6} + spec * fresnel + accR + raft, 1.0`),
  'to: bed': cut('// -v is the ray from the eye toward this fragment', `${a6} + spec * fresnel + accR + raft + filmCover + sand * trans + sss + filmThin + wall + through1, 1.0`),
  'to: shallows': cut('// ACCRA (SURF): the light that comes through a standing wave', `${a6} + spec * fresnel + accR + raft + filmCover + water + through + airy + wall + through1, 1.0`),
  'to: mirror': cut('// Dry sand above the runup line: matte', `${a6} + accR + raft + filmCover + color, hides`),
  'to: foam': cut('// The unbroken lip at the swash front', `color + foamNew.rgb, hides + foamNew.a`),
};

// ---- is it something that makes everything slow?
const LOD = 'log2(max(P.w, 1e-6) * k * 1024.0)', seaLod = 'log2(max(P.w * READ * a.z * 256.0, 1e-3))';
const sheetTaps = ['q', 'q + c.a', 'q + c.b', 'q + c.c'].map((q) => [`textureSampleGrad(seaTex, plates, ${q}, i, gx, gy)`, `textureSampleLevel(seaTex, plates, ${q}, i, ${seaLod})`]);
const plateTap = [`textureSampleGrad(matTex, plates, turnBy(p, c) * k, layer, turnBy(P.x, c) * k, turnBy(P.y, c) * k)`, `textureSampleLevel(matTex, plates, turnBy(p, c) * k, layer, ${LOD})`];
export const odd = {
  'plates, one level': { wgsl: [plateTap] },
  'sheets, one level': { wgsl: sheetTaps },
  'both, one level': { wgsl: [plateTap, ...sheetTaps] },
  'four long layers': { wgsl: [[`for (var i = 0; i < i32(u.numLayers); i++) {\n    let l = u.layers[i];\n    let dir`, `for (var i = 0; i < min(i32(u.numLayers), 2); i++) {\n    let l = u.layers[i];\n    let dir`]] },
};

// ---- how much of it is triangles: the meshes' levels (Quality.seaLod, wasm/accra-sea lod.rs), and each of the three left out
const lod = (n) => ({ js: `keep.lod ??= S.sea.ocean.lod; S.sea.ocean.lod = ${n};`, undo: 'S.sea.ocean.lod = keep.lod;' });
const skip = (what) => ({ js: `S.sea.ocean.skip.${what} = true;`, undo: `S.sea.ocean.skip.${what} = false;` });
// (no pixel is thrown away: the card may then leave out what a nearer one hides before it is worked out)
const NONE = 'return AccraOut(vec4f(0.0), vec4f(0.0));', kept = [['fn fsMain(in: VSOut, front: bool) -> AccraOut {\n  if (in.cut > 0.0) {\n    discard;\n  }', 'fn fsMain(in: VSOut, front: bool) -> AccraOut {'], ['  let ty = terrainHeight(in.world.xz);\n  if (in.st.x < -500.0 && ty >= 0.0) {', `  if (in.cut > 0.0) { ${NONE} }\n  let ty = terrainHeight(in.world.xz);\n  if (in.st.x < -500.0 && ty >= 0.0) {`], ['smoothstep(1.05, 1.25, in.shoreN.y))) { discard; }', `smoothstep(1.05, 1.25, in.shoreN.y))) { ${NONE} }`]];
const FLAT = [FS, `${FS}\n  if (u.time > -1.0) { return AccraOut(vec4f(0.1, 0.2, 0.2, 1.0), vec4f(0.0)); }`];
const NOCUT = [['  @builtin(clip_distances) ends: array<f32, 1>,\n', ''], ['c.ends[0] = -o.cut;', '']], LIP = ['smoothstep(1.05, 1.25, in.shoreN.y))) { discard; }', `smoothstep(1.05, 1.25, in.shoreN.y))) { ${NONE} }`];
export const floor = { '24 px': lod(24), '48 px': lod(48), '48 px, no pixels': { wgsl: [FLAT], ...lod(48) }, 'no pixels': { wgsl: [FLAT] } };
export const why = { 'no clipping': { wgsl: NOCUT }, 'lip whole': { wgsl: [LIP] }, 'both': { wgsl: [...NOCUT, LIP] }, 'no pixels': { wgsl: [FLAT] }, 'no spray': { js: 'Object.defineProperty(S.sea.ocean, "drops", { configurable: true, get: () => 0, set() {} });', undo: 'delete S.sea.ocean.drops;' }, '12, no spray': { js: 'Object.defineProperty(S.sea.ocean, "drops", { configurable: true, get: () => 0, set() {} }); keep.l = S.sea.ocean.lod; S.sea.ocean.lod = 12;', undo: 'delete S.sea.ocean.drops; S.sea.ocean.lod = keep.l;' } };
export const hidden = { 'no pixels': { wgsl: [FLAT] }, 'no pixels, 24 px': { wgsl: [FLAT], ...lod(24) } };
export const triangles = { 'every cell': lod(0), '8 px': lod(8), '12 px': lod(12), '16 px': lod(16), 'no surf mesh': skip('sheet'), 'no wash ribbon': skip('ribbon') };

// ---- the meshes by themselves: every pixel one colour, and a piece of what their corners work out left out
const corners = (...w) => ({ wgsl: [[FLAT[0], FLAT[1]], ...w] });
const NOSPRAY = { js: 'Object.defineProperty(S.sea.ocean, "drops", { configurable: true, get: () => 0, set() {} });', undo: 'delete S.sea.ocean.drops;' };
export const verts = {
  'flat': corners(),
  'flat, no spray': { ...corners(), ...NOSPRAY },
  'flat, no long waves': corners([`var ripple = sampleWaves(xz, cell);`, `var ripple = WaveSample(0.0, vec2f(0.0));`]),
  'flat, no wind waves': corners([`ripple.height = ripple.height * keep + windHigh(xz, cell) * (1.0 - 0.85 * calm);`, `ripple.height = ripple.height * keep;`]),
  'flat, no heaps': corners([`if (S.roll > 0.02) {\n      // (none where the wash's`, `if (S.roll > 2.0) {\n      // (none where the wash's`]),
  'flat, no wakes': corners([`if (WAKES > 0.5) { y += wakeHigh(at, cell); }`, ``]),
  'flat, 24 px': { ...corners(), ...lod(24) },
};
