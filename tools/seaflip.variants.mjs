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
