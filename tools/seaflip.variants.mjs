// What tools/seaflip.mjs flips between: for each of the sea's pipelines, words of its shader swapped and its constants set.
const FS = `fn fsMain(in: VSOut, front: bool) -> AccraOut {`, FLAT = [[FS, `${FS}\n  if (u.time > -1.0) { return AccraOut(vec4f(0.1, 0.2, 0.2, 1.0), vec4f(0.0)); }`]];
const SETS = { grid: ['envGridPipeline', 'fillGridPipeline'], ribbon: ['envRibbonPipeline', 'fillRibbonPipeline'], sheet: ['envSheetPipeline', 'fillSheetPipeline'], lip: ['envLipPipeline', 'fillLipPipeline'] };
export const on = (names, w) => ({ pipes: Object.fromEntries(names.flatMap((n) => SETS[n]).map((k) => [k, w])) });
const ALL = Object.keys(SETS);
export default {
  'grid flat': on(['grid'], { subs: FLAT }), 'ribbon flat': on(['ribbon'], { subs: FLAT }), 'sheet flat': on(['sheet', 'lip'], { subs: FLAT }), 'all flat': on(ALL, { subs: FLAT }),
  'no wakes, hulls': on(ALL, { constants: { WAKES: 0, HULLS: 0 } }),
  'no spray': { js: 'Object.defineProperty(S.sea.ocean, "drops", { configurable: true, get: () => 0, set() {} });', undo: 'delete S.sea.ocean.drops;' },
};
// what there may be (wave_common.wgsl MAY): each bit left out by itself, then all of them
const less = (bits, more = {}) => on(ALL, { constants: { MAY: (0xffffffff & ~bits) >>> 0, ...more } });
export const may = { 'none of them': less(127, { WAKES: 0, HULLS: 0 }), 'none but boats': less(127), 'no port': less(1), 'no boats': less(0, { WAKES: 0, HULLS: 0 }) };
// the smallest program for what there is (src/render/gpuocean/programs.ts) against the whole one everywhere
export const programs = { 'one program for all': { js: 'S.sea.ocean.programs.off = true;', undo: 'S.sea.ocean.programs.off = false;' } };
// how much whole pieces of the sea could leave out, on top of the smallest program ('small')
const SM = { MAY: 0, WAKES: 0, HULLS: 0 }, small = on(ALL, { constants: SM });
const also = (names, subs) => ({ pipes: { ...small.pipes, ...on(names, { constants: SM, subs }).pipes } });
const NOSURF = [`if (SURF > 0.5 && (sbF < 1.0 || gOff > 0.2)) {`, `if (SURF > 1.5) {`], NOBED = [`  let tHit = column * lateral * u.distortionScale;`, `  trans = vec3f(0.0);\n  let tHit = column * lateral * u.distortionScale;`], NOHAND = [`    if (hand > 0.0) {`, `    if (hand > 2.0) {`];
const NOWHITE = [`  // ACCRA (WAKES): the wakes of boats under way: their slope`, `  S.roll = 0.0; S.old = 0.0; S.foam = 0.0; S.airy = 0.0;\n  // ACCRA (WAKES): the wakes of boats under way: their slope`];
const NOLIP = [`if (onSheet && in.sect.y > -0.2 && in.sect.y < 1.0) {`, `if (SURF > 1.5) {`], NOCAPS = [`    if (accR > 0.12) {`, `    if (accR > 2.0) {`], NOGLIT = [`if (SURF > 0.5 && specSun > 0.002) {`, `if (SURF > 1.5) {`];
export const pieces = {
  small, 'open grid': also(['grid'], [NOSURF, NOBED, NOHAND]), 'open grid, no caps': also(['grid'], [NOSURF, NOBED, NOHAND, NOCAPS]),
  'sheet, no white': also(['sheet', 'lip'], [NOWHITE]), 'sheet, no lip': also(['sheet'], [NOLIP]), 'sheet, no white, lip': also(['sheet'], [NOLIP, NOWHITE]),
  'sheet, no caps': also(['sheet'], [NOCAPS]), 'no glitter': also(ALL, [NOGLIT]), 'wash, no surf': also(['ribbon'], [NOSURF]), 'wash, no surf, caps': also(['ribbon'], [NOSURF, NOCAPS]),
};
// what the pictures' way into the game's own renderer costs: the second one's, both
const still = (t) => `Object.defineProperty(S.sea.ocean.${t}, 'needsUpdate', { set() {}, get: () => false, configurable: true });`, go = (t) => `delete S.sea.ocean.${t}.needsUpdate;`;
export const copies = { 'second not copied': { js: still('auxTexture'), undo: go('auxTexture') }, 'none copied': { js: still('auxTexture') + still('texture'), undo: go('auxTexture') + go('texture') } };
// what each of the small passes before the surface costs: left out, its picture as it was (a method put over the class's own)
const rest = (path) => ({ js: `const o = S.sea.ocean, p = ${path}; if (p) p.render = () => {};`, undo: `const o = S.sea.ocean, p = ${path}; if (p) delete p.render;` });
export const passes = { 'no waves': rest('o.waveField'), 'no ripples': rest('o.capField'), 'no wind sea': rest('o.windSea'), 'no wakes': rest('o.wakes'), 'no breakers': rest('o.columns'), 'no foam': rest('o.foam'), 'no film foam': rest('o.filmFoam') };
// what is left of the water, mesh by mesh: not drawn at all
const undrawn = (ms) => ({ js: `const o = S.sea.ocean, P = Object.getPrototypeOf(o); o.drawPieces = function (p, f, n, m) { if (!${JSON.stringify(ms)}.includes(m)) P.drawPieces.call(o, p, f, n, m); };`, undo: 'delete S.sea.ocean.drawPieces;' });
export const left = { 'no grid': undrawn(['grid']), 'no wash': undrawn(['wash']), 'no wave mesh': undrawn(['surf', 'lip']), 'no lip': undrawn(['lip']), 'no surface': undrawn(['grid', 'wash', 'surf', 'lip']), 'no spray': { js: 'Object.defineProperty(S.sea.ocean, "drops", { get: () => 0, configurable: true });', undo: 'delete S.sea.ocean.drops;' } };
// the most a shore map of its own could give (the shore's distance and the bed's height for nothing)
const OFF = [`if (!calmSea) { off = surfOff(at); }`, `if (!calmSea) { off = 40.0; }`], TY = [`{ ty = terrainHeight(in.world.xz); }`, `{ ty = -2.0; }`];
export const reads = { small, 'no shore read': also(ALL, [OFF]), 'no bed read': also(ALL, [TY]), neither: also(ALL, [OFF, TY]) };

// the heightmaps left unread where the beach's own bed is all there is (near the shore, by the shore's distance)
const SEA0 = `  var bed = accraBed(xz);
  // Away from the coast field the heightmap stands in for the distance: the shelf falls 1:50 from 0.3 m at the shore,`;
const SEA1 = `  if (SURF > 0.5 && accra.coastRect.w > 0.5 && accraEdge(xz, accra.coastBounds) >= 300.0) {
    let near = accraTap(sdfTex, accra.coastRect, xz);
    if (abs(near) <= 55.0) {
      let own = accraBeach(near, xz);
      if (own.y >= 1.0) { return vec2f(near - accra.surf.x / u.slope, own.x - accra.surf.x); }
    }
  }
` + SEA0;
export const bed = { small, 'bed unread': also(ALL, [[SEA0, SEA1]]) };
// the drawn beds' half of every look at the surf's tables left out; and the night's and the cloud's share
const OWN = [[`  if (own <= 0.01) { return surfRow(at, row, bar, 0.0); }`, `  if (own <= 0.01 || SURF > 0.5) { return surfRow(at, row, bar, 0.0); }`], [`  if (own <= 0.01) { return surfWayRow(at, bar, 0.0); }`, `  if (own <= 0.01 || SURF > 0.5) { return surfWayRow(at, bar, 0.0); }`], [`  if (own <= 0.01) { return surfComesRow(to, bar, 0.0) + up; }`, `  if (own <= 0.01 || SURF > 0.5) { return surfComesRow(to, bar, 0.0) + up; }`]];
const BAR = ['surfRow(at: f32, row', 'surfWayRow(at', 'surfComesRow(to'];
const BARS = [[`  if (bar <= 0.01) { return surfTap(at, row, block); }`, `  if (SURF > 0.5) { return surfTap(at, row, block + 1.0); }`], [`  if (bar <= 0.01) { return surfWayTap(at, block); }`, `  if (SURF > 0.5) { return surfWayTap(at, block + 1.0); }`], [`  if (bar <= 0.01) { return surfComesTap(to, block); }`, `  if (SURF > 0.5) { return surfComesTap(to, block + 1.0); }`]];
export const own = { small, 'no drawn bed': also(ALL, OWN), 'nor a bar': also(ALL, [...OWN, ...BARS]) };
export const far = { small, 'open grid': also(['grid'], [NOSURF, NOBED, NOHAND]), 'grid, no surf': also(['grid'], [NOSURF]) };
// the drawn beds' code put back though none is there
export const drawn = { 'with the drawn beds': { js: 'const p = S.sea.ocean.programs, P = Object.getPrototypeOf(p); p.begin = (m, s) => P.begin.call(p, m | 128, s);', undo: 'delete S.sea.ocean.programs.begin;' } };
// the foam's own sums in halves: its photographs, then how it is laid and lit as well (a wrap at the end hands f32 back)
const H1 = [['let net = photoOne(p / 1.15, 1, 0.0, PF.x / 1.15, PF.y / 1.15).w;', 'let net = f32(photoOne(p / 1.15, 1, 0.0, PF.x / 1.15, PF.y / 1.15).w);'], ['fn photoOne(q: vec2f, i: i32, f: f32, dx: vec2f, dy: vec2f) -> vec4f {\n  var a = vec4f(0.0);\n  if (f < 0.97) { a = textureSampleGrad(foamPlates, plates, q, i, dx, dy); }', 'fn photoOne(q: vec2f, i: i32, f: f16, dx: vec2f, dy: vec2f) -> vec4h {\n  var a = vec4h(0.0);\n  if (f < 0.97) { a = vec4h(textureSampleGrad(foamPlates, plates, q, i, dx, dy)); }'],
  ['let b = textureSampleGrad(foamPlates, plates, q + vec2f(0.37, 0.61), i + 1, dx, dy);', 'let b = vec4h(textureSampleGrad(foamPlates, plates, q + vec2f(0.37, 0.61), i + 1, dx, dy));'],
  ['P: Px, n: f32, side: f32) -> vec4f {', 'P: Px, n: f32, side: f32) -> vec4h {'], ['let f = smoothstep(0.1, 0.9, l - f32(i));\n  let q = p / side;', 'let f = f16(smoothstep(0.1, 0.9, l - f32(i)));\n  let q = p / side;'],
  ['let t = fract(n * 9.0);\n  var a = vec4f(0.0);\n  var b = vec4f(0.0);', 'let t = f16(fract(n * 9.0));\n  var a = vec4h(0.0);\n  var b = vec4h(0.0);'],
  ['struct Laid { t: vec4f, by: f32 }', 'struct Laid { t: vec4h, by: f32 }'], ['var o: Laid;\n  o.by = exp2(k + t);\n  var a = vec4f(0.0);\n  var b = vec4f(0.0);', 'var o: Laid;\n  o.by = exp2(k + t);\n  var a = vec4h(0.0);\n  var b = vec4h(0.0);'],
  ['o.t = mix(a, b, smoothstep(0.25, 0.75, t + 0.4 * (b.a - a.a)));', 'o.t = mix(a, b, smoothstep(0.25, 0.75, f16(t) + 0.4 * (b.a - a.a)));'], ['  let T = laid.t;', '  let T = vec4f(laid.t);']];
const H2 = [...H1.slice(0, -1), ['  let T = laid.t;', '  let T = laid.t;\n  let fullH = f16(full);'],
  ['let soft = mix(0.34, 1.0, smoothstep(0.006, 0.08, pw));', 'let soft = f16(mix(0.34, 1.0, smoothstep(0.006, 0.08, pw)));'], ['clamp((T.w - 1.0 + full * (1.0 + soft)) / soft, 0.0, 1.0)', 'clamp((T.w - 1.0 + fullH * (1.0 + soft)) / soft, 0.0, 1.0)'],
  ['hide *= mix(0.62, 0.97, smoothstep(0.1, 0.8, full));', 'hide *= mix(0.62h, 0.97h, smoothstep(0.1h, 0.8h, fullH));'], ['let fine = 1.0 - smoothstep(0.012, 0.05, pw);\n  var lean = (T.yz - vec2f(0.502)) * (-9.0 * accra.foamLook.y * fine);\n  let near = min(', 'let fine = f16(1.0 - smoothstep(0.012, 0.05, pw));\n  var lean = (T.yz - vec2h(0.502)) * (-9.0 * f16(accra.foamLook.y) * fine);\n  let near = f16(min('],
  ['(1.0 - smoothstep(0.003, 0.010, P.w));\n  var b: Bub;', '(1.0 - smoothstep(0.003, 0.010, P.w)));\n  var b: Bub;'], ['struct Bub { film: f32, tilt: vec2f, dome: f32 }', 'struct Bub { film: f16, tilt: vec2h, dome: f16 }'],
  ['let t = textureSampleGrad(bubTex, plates, p * k + vec2f(k * 1.7, k * 0.9), P.x * k, P.y * k);\n  let on = smoothstep(0.0, 0.05, full - t.a);', 'let t = vec4h(textureSampleGrad(bubTex, plates, p * k + vec2f(k * 1.7, k * 0.9), P.x * k, P.y * k));\n  let on = smoothstep(0.0, 0.05, f16(full) - t.a);'],
  ['let nb = normalize(N + vec3f(lean.x', 'let Lh = vec3h(I.L); let Vh = vec3h(I.V); let sunH = vec3h(I.sun); let skyH = vec3h(I.sky);\n  let nb = normalize(vec3h(N) + vec3h(lean.x'], ['let nl = dot(nb, I.L);', 'let nl = dot(nb, Lh);'],
  ['mix(0.68, T.x, fine))) * mix(0.86, 1.0, full);\n  F.col = (I.sun * (0.2 + 0.8 * max(nl, 0.0)) + I.sky * (0.4 + 0.6 * nb.y)) * deep;', 'mix(0.68, T.x, fine))) * mix(0.86h, 1.0h, fullH);\n  var col = (sunH * (0.2 + 0.8 * max(nl, 0.0)) + skyH * (0.4 + 0.6 * nb.y)) * deep;'],
  ['let far = max(-dot(b.tilt, I.L.xz), 0.0);\n    F.col += I.sun *', 'let far = max(-dot(b.tilt, Lh.xz), 0.0);\n    col += sunH *'], ['let g = max(dot(nb, normalize(I.L + I.V)), 0.0);', 'let g = max(dot(vec3f(nb), normalize(I.L + I.V)), 0.0);'],
  ['let edge = 1.0 - max(dot(nb, I.V), 0.0);\n    F.col += (I.sun * (pow(g, 420.0) * 9.0 + pow(g, 40.0) * 0.3) + I.mirror *', 'let edge = 1.0 - max(dot(nb, Vh), 0.0);\n    col += (sunH * f16(pow(g, 420.0) * 9.0 + pow(g, 40.0) * 0.3) + vec3h(I.mirror) *'], ['  F.hide = hide;\n  return F;', '  F.col = vec3f(col);\n  F.hide = f32(hide);\n  return F;']];
export const halves = { small, 'photographs': also(ALL, H1), 'foam': also(ALL, H2) };
// the two pictures sent as one: the least it can cost (the second not sent at all, and both laid on one sheet on the card first)
export const merged = { 'second not sent': copies['second not copied'], 'as one sheet': { js: `const o = S.sea.ocean, d = o.shared?.device ?? o.device, w = o.canvas.width, h = o.canvas.height;
  const T = () => d.createTexture({ size: [w, h], format: 'rgba8unorm', usage: 3 }), t = [T(), T()];
  Object.defineProperty(o.auxTexture, 'needsUpdate', { set() { const e = d.createCommandEncoder(); for (let k = 0; k < 2; k++) e.copyTextureToTexture({ texture: t[k] }, { texture: t[1 - k] }, [w, h]); d.queue.submit([e.finish()]); }, get: () => false, configurable: true });`, undo: go('auxTexture') } };
// the wash's strip: coloured by nothing, and only where water stands over the sand (above 0.5 mm)
const DRY = [`  if (stX < -500.0 && ty >= 0.0) {`, `  if (stX > 0.0 && in.world.y - ty < 0.0005) { return AccraOut(vec4f(0.0), vec4f(0.0)); }\n  if (stX < -500.0 && ty >= 0.0) {`];
export const wash = { small, 'wash flat': { pipes: { ...small.pipes, ...on(['ribbon'], { constants: SM, subs: FLAT }).pipes } }, 'wash, dry left out': also(['ribbon'], [DRY]) };
// what the wash's own colouring is made of: a part of it left out at a time, in the wash's program alone (the picture is wrong then)
const W = (...subs) => also(['ribbon'], subs);
const FILM = [[`  let sbF = simBlend(stX);`, `  let sbF = 1.0;`], [`  let gOff = dot(in.seaward, in.seaward);`, `  let gOff = 0.0;`], [`    if (accR > 0.12) {`, `    if (accR > 2.0) {`], [`edgeFade > 0.0 && foamOn && (SURF < 0.5 || stX < 0.0)`, `edgeFade > 0.0 && SURF < 0.5`]];
export const film = { small, 'all as film': W(...FILM), 'no foam drawn': W([`fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;`, `fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;\n  if (SURF > 0.5) { return F; }`]),
  'no foam shade': W([`if (P.w < 0.028 && column > 0.004) {`, `if (SURF > 1.5) {`]), 'no clouds mirrored': W([`if (accra.air.w > 0.0 && rSky.y > 0.0) {`, `if (SURF > 1.5) {`]),
  'no hand': W(NOHAND), 'flat': { pipes: { ...small.pipes, ...on(['ribbon'], { constants: SM, subs: FLAT }).pipes } } };
// the sheet on the sand as film alone: what is certain there (no whitecaps, no rafts, none of the open sea's layers), and with no wave over it either (that is not)
const SURE = [...FILM.filter((s) => !s[0].includes('gOff')), [`accR *= k; raft *= k; }`, `accR = 0.0; raft = 0.0; }`]];
export const sheet = { small, 'film, sure': W(...SURE), 'film, no wave': W(...SURE, FILM[1]) };
// the wash in its parts (lod.rs CUTS, ocean.wgsl FILM) against the wash whole, both by the smallest programs otherwise
export const wash2 = { 'wash in one': { js: 'const p = S.sea.ocean.programs, P = Object.getPrototypeOf(p); p.take = (o) => P.take.call(p, o & 3);', undo: 'delete S.sea.ocean.programs.take;' } };
// the wash's parts, each not drawn: the strip where it goes over into the sea, the sheet a wave may stand on, the sheet above that
const skip = (test) => ({ js: `const o = S.sea.ocean, P = Object.getPrototypeOf(o); o.drawPieces = function (p, f, n, m) { if (m !== 'wash') return P.drawPieces.call(this, p, f, n, m); const d = this.sea.draws; for (let k = f; k < f + n; k++) { const w = d[k * 5 + 3]; if (!(${test})) P.drawPieces.call(this, p, k, 1, m); } };`, undo: 'delete S.sea.ocean.drawPieces;' });
export const parts = { 'no strip': skip('!(w & 4)'), 'no wet sheet': skip('(w & 12) === 4'), 'no dry sheet': skip('w & 8'), 'none': skip('true') };
// how the sea's two pictures are handed to the game (they are on another device, and a browser has no way to share one between WebGPU and WebGL): as a bitmap that is
// given away, not copied out of the canvas; both, or the first alone; against no copy at all, the most one device for all could save of it
const given = (t, c) => `{ const T = o.${t}, P = Object.getPrototypeOf(Object.getPrototypeOf(T)).constructor === Object ? Object.getPrototypeOf(T) : Object.getPrototypeOf(T); let was = null; const up = Object.getOwnPropertyDescriptor(P, 'needsUpdate');
  Object.defineProperty(T, 'needsUpdate', { configurable: true, get: () => false, set(v) { if (!v) return; const b = o.${c}.transferToImageBitmap(); T.image = b; up.set.call(T, true); was?.close(); was = b; } }); }`;
const back = (t, c) => `{ const T = o.${t}; delete T.needsUpdate; T.image = o.${c}; }`;
export const hand = { 'none copied': copies['none copied'], 'both given': { js: `const o = S.sea.ocean; ${given('texture', 'canvas')} ${given('auxTexture', 'auxCanvas')}`, undo: `const o = S.sea.ocean; ${back('texture', 'canvas')} ${back('auxTexture', 'auxCanvas')}` },
  'first given': { js: `const o = S.sea.ocean; ${given('texture', 'canvas')}`, undo: `const o = S.sea.ocean; ${back('texture', 'canvas')}` } };
// only a part of the rows sent: straight to the texture three made, from row `f` of the height down (the picture above is what it was)
const rowsOf = (t, c, f, type, give) => `{ const T = o.${t}; let was = null; Object.defineProperty(T, 'needsUpdate', { configurable: true, get: () => false, set(v) { if (!v) return;
  const gl = document.getElementById('pg-view').getContext('webgl2'), id = keep.tex.get(T); if (!id) { Up.set.call(T, true); return; }
  const w = o.${c}.width, h = o.${c}.height, y = Math.floor(h * ${f}), src = ${give} ? o.${c}.transferToImageBitmap() : o.${c};
  const b = gl.getParameter(gl.TEXTURE_BINDING_2D), p = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_SKIP_ROWS, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.UNPACK_ALIGNMENT], had = keep.had ??= p.map((k) => gl.getParameter(k));
  gl.bindTexture(gl.TEXTURE_2D, id); gl.pixelStorei(p[0], false); gl.pixelStorei(p[1], true); gl.pixelStorei(p[3], gl.NONE); gl.pixelStorei(p[2], y);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, h - y, gl.RGBA, gl.${type}, src); gl.pixelStorei(p[2], 0); gl.bindTexture(gl.TEXTURE_2D, b); was?.close?.(); was = ${give} ? src : null; } }); }`;
const find = `const Up = Object.getOwnPropertyDescriptor(o.texture.constructor.prototype, 'needsUpdate'); keep.tex ??= new Map(); { const gl = document.getElementById('pg-view').getContext('webgl2');
  if (!keep.ear) { keep.ear = true; const was = gl.texSubImage2D; gl.texSubImage2D = function (...a) { const c = a[a.length - 1]; if (c === o.canvas) keep.tex.set(o.texture, gl.getParameter(gl.TEXTURE_BINDING_2D)); else if (c === o.auxCanvas) keep.tex.set(o.auxTexture, gl.getParameter(gl.TEXTURE_BINDING_2D)); return was.apply(this, a); }; } }`;
const rowSet = (f, give) => ({ js: `const o = S.sea.ocean, keep = window.__keep; ${find} ${rowsOf('texture', 'canvas', f, 'HALF_FLOAT', give)} ${rowsOf('auxTexture', 'auxCanvas', f, 'UNSIGNED_BYTE', give)}`, undo: go('texture') + go('auxTexture') });
export const rows = { 'none copied': copies['none copied'], 'all rows, straight': rowSet(0, false), 'lower half': rowSet(0.5, false), 'lower half, given': rowSet(0.5, true) };
// what the numbers a corner sends to the pixels cost: eight more of them (sixteen sets is the most there may be), read by every pixel (against small; what leaving some out could save is less)
const MORE = [[`struct VSOut {\n  @builtin(position) clip: vec4f,`, `struct VSOut {\n  @builtin(position) clip: vec4f,\n  @location(13) xa: vec4f, @location(14) xb: vec4f,`], [`struct VSCut {`, `struct VSCut {\n  @location(13) xa: vec4f, @location(14) xb: vec4f,`], [`var c: VSCut;`, `var c: VSCut; c.xa = o.fold; c.xb = o.sect;`], [FS, `${FS}\n  var o = fsMainOf(in, front);\n  o.aux.w += dot(in.xa + in.xb, vec4f(1.0e-9));\n  return o;\n}\n${FS.replace('fsMain(', 'fsMainOf(')}`]];
export const sent = { small, 'eight more': also(ALL, MORE) };
// the foam on the beach with no ruled sides (surf.wgsl, ocean.wgsl, 24 Dec 2026): without what it added; and the same shader made again, for what two makings differ by
export const ruled = {
  'made again': on(ALL, { subs: [['if (SURF > 0.5 && b > -2.4) {', 'if (SURF > 0.5 && b > -2.40) {']] }),
  'as it was, ruled': on(ALL, { subs: [['if (SURF > 0.5 && b > -2.4) {', 'if (false) {'], ['if (foamToo && low > 0.0) {', 'if (false) {'], ['if (foamToo && s + accra.surf.x / u.slope < 9.0) {', 'if (false) {']] }),
};
// the boats' outline from the local frame's zero (hull.wgsl hullSide); and from the world's, as it was till 24 Dec 2026
export const hullfar = { 'from the world': on(ALL, { subs: [['hullSide(in.world + vec3f(0.0, in.lvl, 0.0), u.cameraPos, vec3f(accra.origin.x, 0.0, accra.origin.y))', 'hullSide(in.world + vec3f(accra.origin.x, in.lvl, accra.origin.y), u.cameraPos + vec3f(accra.origin.x, 0.0, accra.origin.y), vec3f(0.0))']] }) };
// what simpler drawing could save (24 Dec 2026, "do the simpler wash and far water"): each by itself, over all of the meshes, then the wash's own
const PHOTOLESS = [`  let laid = photoAt(p, full, P, castAt(p));\n  let T = laid.t;`, `  var laid: Laid;\n  laid.by = 1.0;\n  if (P.w > 0.03) { laid.t = vec4f(0.7, 0.502, 0.502, 0.5); laid.by = P.w / 0.1; } else { laid = photoAt(p, full, P, castAt(p)); }\n  let T = laid.t;`];
const ONCE = [[`  let t = fract(n * 9.0);\n  var a = vec4f(0.0);`, `  let t = select(fract(n * 9.0), 0.0, P.w > 0.02);\n  var a = vec4f(0.0);`], [`  let t = smoothstep(0.3, 0.7, far - k);`, `  let t = select(smoothstep(0.3, 0.7, far - k), 0.0, P.w > 0.02);`]];
const RIPS = [`    let s = sheetAt(xz, i, cutAt(i, dist), P);`, `    if (i == 2 && P.w > 0.04) { o.z += a.w * h * h; continue; }\n    let s = sheetAt(xz, i, cutAt(i, dist), P);`];
const FLATWIND = [`  for (var i = 0; i < 3; i++) {\n    let a = accra.sheets[2 * i];\n    let h = select(hold[i], short, i == 2);`, `  if (SURF > 0.5) { return o; }\n  for (var i = 0; i < 3; i++) {\n    let a = accra.sheets[2 * i];\n    let h = select(hold[i], short, i == 2);`];
const NOPATCH = [[`if (accra.look.z > 0.0 && P.w < 12.0) {`, `if (accra.look.z > 0.0 && P.w < 0.0) {`], [`    if (P.w < 14.0) { rough =`, `    if (P.w < 0.0) { rough =`]];
const NONET = [`if (SURF > 0.5 && focus > 0.0) { let s = sunDirWater();`, `if (SURF > 1.5 && focus > 0.0) { let s = sunDirWater();`], NOCLOUD = [`if (accra.air.w > 0.0 && rSky.y > 0.0) {`, `if (SURF > 1.5) {`], NOMILK = [`if (S.on > 0.0 && raft > 0.04) {`, `if (SURF > 1.5) {`];
export const plain1 = { small, 'foam unpictured far': also(ALL, [PHOTOLESS]), 'foam one picture far': also(ALL, ONCE), 'short ripples near only': also(ALL, [RIPS]), 'no wind ripples': also(ALL, [FLATWIND]), 'no patches': also(ALL, NOPATCH) };
export const plain2 = { small, 'no net': also(ALL, [NONET]), 'no clouds': also(ALL, [NOCLOUD]), 'no glitter': also(ALL, [NOGLIT]), 'no milk': also(ALL, [NOMILK]), 'those four': also(ALL, [NONET, NOCLOUD, NOGLIT, NOMILK]), 'no foam at all': also(ALL, [[`fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;`, `fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {\n  var F: Froth;\n  if (SURF > 0.5) { return F; }`]]) };
const R = (...s) => also(['ribbon'], s);
const NOSHADE = [`if (P.w < 0.028 && column > 0.004) {`, `if (SURF > 1.5) {`], ONESHEET = [`    sheetK = select(smoothstep(0.5, 0.85, fract(at)), 1.0 - smoothstep(0.0, 0.35, fract(at)), fract(at) < 0.5);`, `    sheetK = 0.0;`];
const NOWANDER = [`if (SURF > 0.5 && b > -2.4) {`, `if (SURF > 1.5) {`], NOLIES = [`    if (column < 0.16) {\n    let lies`, `    if (SURF > 1.5) {\n    let lies`], NOCLOUDY = [`if (sbF > 0.0) { cloudy = slowAt(`, `if (SURF > 1.5) { cloudy = slowAt(`];
const NOSTRING = [`if (column < 0.03 && sbF > 0.0) {`, `if (SURF > 1.5) {`], NOSURFFOAM = [`else { S = surfHere(at, foamXZ, off, in.calm, true); }`, `else { S = surfHere(at, foamXZ, off, in.calm, stX < -500.0); }`];
export const plainwash = { small, 'one sheet': R(ONESHEET), 'no shade': R(NOSHADE), 'no wander, patches, string': R(NOWANDER, NOLIES, NOCLOUDY, NOSTRING), 'surf without its foam': R(NOSURFFOAM), 'no surf': R(NOSURF), 'all but the last': R(ONESHEET, NOSHADE, NOWANDER, NOLIES, NOCLOUDY, NOSTRING, NOSURFFOAM, NOCLOUD, NONET) };
// the sharp filtering (up to eight looks along the way one looks) against plain, of the wind's sheets, of the foam's pictures; the wind's cells; how little of it is worth having
const ISOWIND = [`textureSampleGrad(seaTex, plates,`, `textureSampleGrad(seaTex, samp,`], ISOFOAM = [[`textureSampleGrad(matTex, plates,`, `textureSampleGrad(matTex, samp,`], [`textureSampleGrad(foamPlates, plates,`, `textureSampleGrad(foamPlates, samp,`]];
const NOCELLS = [[`  if (i == 0) { return smoothstep(85.0, 135.0, dist); }`, `  if (SURF > 0.5) { return 0.0; }\n  if (i == 0) { return smoothstep(85.0, 135.0, dist); }`]];
const TWOSHEETS = [`    if (P.w * a.z > 0.12) {`, `    if (P.w * a.z > 0.12 || (i == 1 && P.w > 0.1)) {`];
const HALFREADS = [`const READ: f32 = 0.7;`, `const READ: f32 = 1.4;`];
export const plain3 = { small, 'wind filtered plainly': also(ALL, [ISOWIND]), 'foam filtered plainly': also(ALL, ISOFOAM), 'both': also(ALL, [ISOWIND, ...ISOFOAM]), 'wind not in cells': also(ALL, NOCELLS), 'first sheet alone far': also(ALL, [RIPS, TWOSHEETS]), 'blurred twice': also(ALL, [HALFREADS]) };
const NOFRAY = [`  if (foamToo && S.xq < 5.0 * hq && Q.z > -1.0 && Q.z < 2.5) {`, `  if (foamToo && SURF > 1.5) {`];
const PLAINSURF = [`if (onSheet) { S = surfOf(at, foamXZ, off, in.calm, true,`, `if (onSheet) { S = surfOf(at, foamXZ, off, in.calm, P.w < 0.05,`];
const NOCHURN = [`      boil = churn(p, max(S.hp, S.hq), u.sunDir, PF, which);`, `      if (P.w < 0.06) { boil = churn(p, max(S.hp, S.hq), u.sunDir, PF, which); } else { boil = vec4f(0.0, 0.0, 0.8, 0.5); }`];
const NOSURFFAR = [`  if (SURF > 0.5 && (sbF < 1.0 || gOff > 0.2)) {`, `  if (SURF > 0.5 && P.w < 0.0) {`];
export const plain4 = { small, 'no fraying': also(ALL, [NOFRAY]), 'surf foam near only': also(ALL, [PLAINSURF]), 'churn near only': also(ALL, [NOCHURN]), 'no surf at all': also(ALL, [NOSURFFAR]), 'triangles 16 px': { ...small, js: 'S.sea.ocean.lod = 16;', undo: 'S.sea.ocean.lod = 12;' }, 'all flat': also(ALL, FLAT) };
// the wind's sheets left to the roughness as soon as a pixel holds most of their waves (faded, no line), one cell of them for most pixels
const SOONER = (lo, hi) => [`    if (P.w * a.z > 0.12) { o.z += a.w * h * h; continue; }\n    let s = sheetAt(xz, i, cutAt(i, dist), P);\n    o += vec4f(s.xy * h, s.z * h * h, select(0.0, s.w, i == 0));`,
  `    let kept = 1.0 - smoothstep(${lo}, ${hi}, P.w * a.z);\n    if (kept <= 0.0) { o.z += a.w * h * h; continue; }\n    let s = sheetAt(xz, i, cutAt(i, dist), P);\n    o += vec4f(s.xy * (h * kept), mix(a.w, s.z, kept * kept) * h * h, select(0.0, s.w * kept, i == 0));`];
const ONECELL = [[`  w = w2 * w2 * w;\n  w *= inverseSqrt(dot(w, w));`, `  w = w2 * w2 * w2;\n  w *= w;\n  w *= inverseSqrt(dot(w, w));`], [`if (c.w.x > 0.04)`, `if (c.w.x > 0.1)`], [`if (c.w.y > 0.04)`, `if (c.w.y > 0.1)`], [`if (c.w.z > 0.04)`, `if (c.w.z > 0.1)`]];
const FARALL = [PHOTOLESS, SOONER('0.02', '0.045'), ...ONECELL, ...NOPATCH, NONET, NOCLOUD, NOGLIT, NOMILK, PLAINSURF, NOCHURN];
export const plain5 = { small, 'sheets sooner': also(ALL, [SOONER('0.02', '0.045')]), 'mostly one cell': also(ALL, ONECELL), 'both of those': also(ALL, [SOONER('0.02', '0.045'), ...ONECELL]), 'all far cuts': also(ALL, FARALL), 'and 16 px': { ...also(ALL, FARALL), js: 'S.sea.ocean.lod = 16;', undo: 'S.sea.ocean.lod = 12;' } };
// the surf's part of a pixel in pieces (oblique 2.1 ms, beside 1.4), and larger triangles
const NOFOAMTOO = [[`off, in.calm, true, i32(`, `off, in.calm, false, i32(`], NOSURFFOAM.map((s) => s.replace('stX < -500.0', 'false'))];
const NOWALL = [`  if (S.on > 0.0 && (in.world.y > 0.02 || lip > 0.01)) {`, `  if (SURF > 1.5) {`], NOFACE = [`  if (S.on > 0.0) {\n    let e = max(0.12, 0.6 * fwWorld);`, `  if (SURF > 1.5) {\n    let e = max(0.12, 0.6 * fwWorld);`], NOMEET = [`  if (S.on > 0.0 && S.hq > 0.15 && S.xq > 0.2) {`, `  if (SURF > 1.5) {`];
const tri = (n) => ({ ...small, js: `S.sea.ocean.lod = ${n};`, undo: 'S.sea.ocean.lod = 12;' });
export const plain6 = { small, 'surf, no foam in it': also(ALL, NOFOAMTOO), 'no white': also(ALL, [NOWHITE]), 'no wall': also(ALL, [NOWALL]), 'no face': also(ALL, [NOFACE]), 'no meeting': also(ALL, [NOMEET]), 'no foam, wall, face, meet': also(ALL, [...NOFOAMTOO, NOWHITE, NOWALL, NOFACE, NOMEET]) };
export const plain7 = { small, '16 px': tri(16), '20 px': tri(20), '24 px': tri(24), '32 px': tri(32) };
// the foam older waves left: worked out for nothing, but drawn as much; and what drawing it costs
const LEFTFREE = [[`    for (var k = 1; k <= 3; k++) {\n      let r = accra.waves[min(i + k, count - 1)];`, `    if (SURF > 0.5) { left = 0.45 * exp(-ap / 5.0) * smoothstep(0.1, 0.35, S.hp) * smoothstep(0.1, 1.7, ap); S.airy = 0.4 * left; }\n    for (var k = 1; k <= 3 && SURF < 0.5; k++) {\n      let r = accra.waves[min(i + k, count - 1)];`]];
const LEFTREADS = [[`    let wide = textureSampleLevel(matTex, plates, wt / 31.0, TORN, 3.0);\n`, `    let wide = vec4f(0.5);\n`], [`    let bits = textureSampleLevel(matTex, plates, wt.yx / 7.3, TORN, 3.0).x;\n`, `    let bits = 0.5;\n`], [`    let broad = textureSampleLevel(matTex, plates, wt / 197.0 + 0.4, TORN, 3.0).a;\n`, `    let broad = 0.5;\n`]];
export const plain8 = { small, 'left for nothing, waves': also(['sheet', 'lip'], [...LEFTFREE, ...LEFTREADS]), 'left for nothing, all': also(ALL, [...LEFTFREE, ...LEFTREADS]), 'surf, no foam in it': also(['sheet', 'lip'], NOFOAMTOO) };
// Quality.seaPlain as built (on in the page: the preset's own value) against the sea without it: its triangles, its programs, both. (Two sets of the frame's own programs, taken by turns)
const richly = `const p = S.sea.ocean.programs, o = S.sea.ocean.ocean, k = (window.__rich ??= { now: p.made, was: new Map(), meshes: o.meshes }); p.made = k.was; o.meshes = (more, ...r) => k.meshes({ PLAIN: 0, ...more }, ...r);`;
const plainly = `const k = window.__rich; S.sea.ocean.programs.made = k.now; S.sea.ocean.ocean.meshes = k.meshes;`;
export const plain = { 'triangles as they were': { js: 'window.__had ??= S.sea.ocean.plain; S.sea.ocean.plain = 0;', undo: 'S.sea.ocean.plain = window.__had;' }, 'programs as they were': { js: richly, undo: plainly }, 'both as they were': { js: `window.__had ??= S.sea.ocean.plain; S.sea.ocean.plain = 0; ${richly}`, undo: `S.sea.ocean.plain = window.__had; ${plainly}` } };
// what the spray costs, and its drops' own pass (sprayDrops.ts): the drops as they were a frame ago
export const spray = { 'no spray': left['no spray'], 'drops not made': { js: 'S.sea.ocean.thrown.render = () => {};', undo: 'delete S.sea.ocean.thrown.render;' } };
// a small pass done nine times over in place of once: what it saves is less than nothing, and an eighth of that is what it costs
const often = (at) => ({ js: `const o = S.sea.ocean.${at}, P = Object.getPrototypeOf(o); o.render = (...a) => { for (let k = 0; k < 9; k++) P.render.apply(o, a); };`, undo: `delete S.sea.ocean.${at}.render;` });
export const often9 = { 'wind sea x9': often('windSea'), 'breakers x9': often('columns') };
export const often9new = { ...often9, 'drops x9': often('thrown') };
// a pixel goes through all the boats there are, not its piece's alone
export const boats = { 'all boats asked': on(ALL, { subs: [[`accra.origin.y), in.boats);`, `accra.origin.y), 0xffffffffu);`]] }), 'no boats': on(ALL, { constants: { HULLS: 0 } }) };
// how the numbers of a drop of rain are made (--rain=1): by a sine, as till 24 Dec 2026
export const rain = { 'by a sine': on(ALL, { subs: [[`fn dropHash(a: vec3i) -> vec3f {`, `fn dropHash(a: vec3i) -> vec3f {\n  if (u.time > -1.0) { let n = vec2f(a.xy) + f32(a.z) * vec2f(3.1, 7.7); return vec3f(fract(sin(vec2f(dot(n, vec2f(127.1, 311.7)), dot(n, vec2f(269.5, 183.3)))) * 43758.5453), 0.0); }`]] }) };
