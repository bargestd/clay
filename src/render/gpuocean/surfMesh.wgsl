// Accra Flight's breaking waves: the surf's own mesh (wasm/accra-sea sheet.rs), after ocean.wgsl, whose pixels it is shaded by.
// The surf's surface is one height a place (surf.wgsl) and the open sea's grid carries it where its cells are small enough:
// not past some sixty metres, and never the lip, which hangs over the water before it. Here every wave has a strip along the
// shore, whose rows gather at its crest and its front. While the wave falls they leave the one-height surface for the lip's own shape: out
// from the crest as a thrown thing flies, back under itself to the wall of the hollow, and down that in one curve to the flat water, which
// it meets a wave's height and more out (Kobina, 23 Dec 2026: "there isn't a proper bend to hit the main water before crashing into it").
// Then the lip has landed, and what stands there is a heap of white water with the hollow shut under it.
// Nothing is simulated, a wave's age says all of it.

const SHEET_BACK: f32 = 20.0;
const SHEET_AHEAD: f32 = 19.0;

// a wave's front on one line out from the shore, in its own heights: how wide it is, how far its lip has come (0 it starts, 1 it lands),
// how far before the crest it lands, how much of a curl there is, how far the broken heap reaches and how much of a heap it is, how far the
// water before it is drawn down
struct Fall { wide: f32, q: f32, lands: f32, curl: f32, toe: f32, heap: f32, draw: f32 }
fn curveAt(a: vec2f, b: vec2f, c: vec2f, d: vec2f, t: f32) -> vec2f {
  let v = 1.0 - t;
  return a * (v * v * v) + b * (3.0 * v * v * t) + c * (3.0 * v * t * t) + d * (t * t * t);
}
// how far ahead of the crest the lip's tip is by now
fn tipOf(F: Fall) -> f32 { return 0.24 + (F.lands - 0.24) * clamp(F.q, 0.0, 1.15); }
// row `r` of the front (0 its crest, SHEET_FRONT its foot) while the lip flies: x ahead of the crest, y up
fn lipAt(r: f32, F: Fall) -> vec2f {
  let q = clamp(F.q, 0.0, 1.15);
  let q1 = min(q, 1.0);
  let tip = tipOf(F);
  let fall = 1.13 / (F.lands * F.lands);
  if (r <= SHEET_TOP) {
    let x = tip * (1.0 - pow(max(1.0 - r / SHEET_TOP, 0.0), 1.35));
    return vec2f(x, 1.0 - fall * x * x);
  }
  let end = vec2f(tip, 1.0 - fall * tip * tip - 0.012);
  let wall = vec2f(mix(0.31, 0.16, q1), mix(0.60, 0.50, q1));
  if (r <= SHEET_TOP + SHEET_UNDER) {
    let slope = -2.0 * fall * tip;
    let a = 0.62 * q1 * (tip - 0.1) / sqrt(1.0 + slope * slope);
    return curveAt(end, end - vec2f(a, a * slope + 0.10 * q1), wall + vec2f(-0.02 * q, mix(0.22, 0.34, q1)), wall, (r - SHEET_TOP) / SHEET_UNDER);
  }
  return curveAt(wall, wall - vec2f(0.0, 0.42), vec2f(0.83, -0.13), vec2f(1.95, -0.13), (r - SHEET_TOP - SHEET_UNDER) / SHEET_DOWN);
}
// how high it stands `x` ahead of its crest before that and after (surf.wgsl surfFront)
fn swellUp(x: f32, F: Fall) -> f32 {
  let t = x / F.wide;
  let a = 1.0 + t * t;
  return 1.0 / (a * sqrt(a)) - F.draw * smoothstep(0.4, 1.95, x) * (1.0 - smoothstep(1.95, 6.5, x));
}
// `fit`: how much of its rows' reach there is room for before the next wave
fn frontAt(r: f32, F: Fall, fit: f32) -> vec2f {
  var x = 0.30 * r / SHEET_TOP;
  if (r > SHEET_TOP) { x = 0.30 + 0.5 * (r - SHEET_TOP) / SHEET_UNDER; }
  if (r > SHEET_TOP + SHEET_UNDER) { let v = (r - SHEET_TOP - SHEET_UNDER) / SHEET_DOWN; x = 0.8 + 3.2 * v * sqrt(v); }
  x *= F.wide * fit;
  var p = vec2f(x, swellUp(x, F));
  if (F.curl > 0.001) { p = mix(p, lipAt(r, F), F.curl); }
  if (F.heap > 0.001) { let v = pow(r / SHEET_FRONT, 0.9); p = mix(p, vec2f(v * F.toe, surfHeapUp(v)), F.heap); }
  return p;
}

// a line out from the shore: where it starts, the way up the beach, how far off the mean waterline its start is
struct Rail {
  p: vec2f,
  n: vec2f,
  off: f32,
  place: vec4f,
  // seconds from the deep end to the water's edge there
  ends: f32,
}
// the place `s` m off the shore on it, by the shore's own field (as the ribbon stands: ocean.wgsl ribbonVertex)
fn railAt(R: Rail, s: f32) -> vec2f {
  let on = R.p - R.n * (s - R.off);
  return on + R.n * clamp(surfOff(on) - s, -8.0, 8.0);
}

// how far off the mean waterline wave `i`'s crest is on this line (below 0: up the beach from there)
fn railCrest(R: Rail, i: i32) -> f32 {
  let wave = accra.waves[clamp(i, 0, N_WAVES - 1)];
  let to = R.ends + surfLate(R.place, R.p) - surfAge(wave, R.p + accra.origin.xy);
  let s = surfComes(to, R.place.x, R.place.w);
  if (to <= 0.0) { return s; }
  let on = railAt(R, s);
  let here = surfPlace(on);
  let way = surfWay(s, here.x, here.w);
  return max(s + (way.x + surfLate(here, on) - surfAge(wave, on + accra.origin.xy)) * way.z, -T_IN);
}

// whether a line out from the shore, from the beach to where that mesh ends, lies wholly to one side of the picture or behind the eye
fn railUnseen(R: Rail, cell: f32) -> bool {
  let a = R.p - R.n * (-10.0 - R.off);
  let b = R.p - R.n * (SHEET_OUT + 10.0 - R.off);
  let m = transpose(u.viewProj);
  let room = 5.0 + 3.0 * cell;
  var sides = array<vec4f, 3>(m[3] + m[0], m[3] - m[0], m[3]);
  for (var k = 0; k < 3; k++) {
    let q = sides[k];
    let l = -room * length(q.xyz);
    if (dot(q, vec4f(a.x, 0.0, a.y, 1.0)) < l && dot(q, vec4f(b.x, 0.0, b.y, 1.0)) < l) { return true; }
  }
  return false;
}

// ---- a strip's columns. How the shore lies there, where the wave's crest is, how high it stands, how broken it is, how it falls and the curve
// of its front are the column's own, the same for all its rows, and every vertex worked all of it out for itself, the whole front once more
// for each row of that (23 Dec 2026). One pass before the sea is drawn does it, once for each column of each strip (surfColumns.ts), and
// vs_surf reads what its row needs
const SHEET_ROWS: u32 = u32(SHEET_BACK + SHEET_FRONT + SHEET_AHEAD) + 1u;
// (surfColumns.ts FRONT)
const FRONT_ROWS: u32 = u32(SHEET_FRONT) + 1u;
// the most strips there are (wasm/accra-sea swell.rs strips; surfColumns.ts)
const STRIPS: u32 = 10u;
// (its bytes: surfColumns.ts BYTES)
struct Column {
  // the line out from the shore that it stands on (Rail)
  p: vec2f,
  n: vec2f,
  off: f32,
  // m off the shore: the crest, the strip's end out at sea, its end towards the land, where the wash has it
  sc: f32,
  sea: f32,
  land: f32,
  foot: f32,
  // how high the wave stands (m); the same but never under a hand, which its front is measured in
  high: f32,
  H: f32,
  F: Fall,
  // how the crest lies
  slant: f32,
  // how much higher the foot of its front stands than swell or heap would there, for the rows before it to go over from
  gap: f32,
  // 0: out of the picture or past the coast's end, and nothing else of it is set
  seen: f32,
  // the row its mesh begins with: more than 0 while its crest is out past the strip's end
  first: f32,
  // its front, in its own heights, x ahead of the crest and y up: its foot; for each row where it stands and which way the front runs there; and
  // how much of the way over it is still to go from there (0 to 1)
  last: vec2f,
  front: array<vec4f, FRONT_ROWS>,
  left: array<f32, FRONT_ROWS>,
}
// (column after column, the strips of each side by side)
@group(0) @binding(30) var<storage, read> columns: array<Column>;
// (the same as the pass writes it; and where the columns stand, the same for the wash's ribbon: metres along the shore, the cell's width)
@group(0) @binding(31) var<storage, read_write> columnsOut: array<Column>;
@group(0) @binding(32) var<storage, read> along: array<vec2f>;

// ---- the surface's three meshes in pieces, by how large they are seen (wasm/accra-sea lod.rs). No vertex is sent: a piece is four numbers, the last
// which of the boats there may be in it (VSOut.boats), and a vertex's own number says which of the piece's it is
const LOD_SIDE: u32 = 9u;
// a block of the open sea's grid. at: its corner in the local frame, in its own cells, and how wide those are, m
fn gridPiece(at: vec4f, v: u32) -> VSOut {
  let p = (at.xy + vec2f(f32(v % LOD_SIDE), f32(v / LOD_SIDE))) * at.z;
  var o = gridVertex(vec3f(p, cellSeen(distance(p, u.cameraPos.xz))));
  o.boats = u32(at.w);
  return o;
}
@vertex
fn vs_grid_lod(@location(0) at: vec4f, @builtin(vertex_index) v: u32) -> VSOut { return gridPiece(at, v); }
@vertex
fn vs_wash_lod(@location(0) at: vec4f, @builtin(vertex_index) v: u32) -> VSOut { return washPiece(at, v); }
@vertex
fn vs_sheet_lod(@location(0) at: vec4f, @builtin(vertex_index) v: u32) -> VSOut { return sheetPiece(at, v); }
// how much wider the waves in a mesh whose steps are `steps` times its own cell are held to: by a step of the level it may have, or half as wide again
fn lodHeld(steps: f32) -> f32 { return max(0.7 * steps, 1.0); }
// how much wider a cell of the shore's two meshes may be, `size` m now and seen from `d` m, before it is some pixels: at most `most` times
fn lodShore(d: f32, size: f32, most: f32) -> f32 {
  return lodHeld(clamp(accra.lod.x * lodDown(abs(u.cameraPos.y - accra.surf.x) / max(d, 0.01)) * d / max(accra.lod.y * size, 1e-3), 1.0, most));
}
const SURF_ROW: f32 = 0.35;
// the wash's ribbon: its rows, m up the beach from where the sea hands over (lod.rs WASH): two for the edge that hangs, ten over the hand-over, then the
// wash's own places, between which it is a straight line, and the last four by halves, where the water ends
const WASH_ROWS: u32 = 80u;
fn washRow(r: f32) -> f32 {
  const NODE = SIM_SPAN / f32(SIM_NODES - 1);
  if (r <= 2.0) { return SKIRT_W * (r - 2.0) - SIM_BAND; }
  if (r <= 12.0) { return SIM_BAND * ((r - 2.0) / 10.0 - 1.0); }
  if (r <= 71.0) { return (r - 12.0) * NODE; }
  return SIM_SPAN - 0.5 * NODE * (79.0 - r);
}
// at: the piece's first column
fn washPiece(at: vec4f, v: u32) -> VSOut {
  let c = along[u32(at.x) + v / WASH_ROWS];
  let t = u.simTCam + c.x;
  let p = mainCoastAt(t);
  let d = distance(u.cameraPos, vec3f(p.x, 0.0, p.y));
  var o = washVertex(washRow(f32(v % WASH_ROWS)), t, c.y * lodShore(d, c.y, 8.0));
  o.boats = u32(at.w);
  return o;
}

// a column's front. How much of the way over it is still to go goes row by row: in ten steps from every row's own place it ran by fits and
// starts, and foam and glints lay on the lip in little squares, 23 Dec 2026. (One sum run back from the
// foot, not a sum for every row: 25 additions, not 325, 24 Dec 2026)
fn frontOut(column: u32, F: Fall, fit: f32, first: f32) {
  var left = array<f32, FRONT_ROWS>();
  var at = frontAt(0.0, F, fit);
  var behind = at;
  for (var r = 0u; r < FRONT_ROWS; r++) {
    var ahead = at;
    var next = at;
    if (r + 1u < FRONT_ROWS) {
      ahead = frontAt(f32(r) + 0.5, F, fit);
      next = frontAt(f32(r) + 1.0, F, fit);
      left[r] = distance(at, next);
    }
    columnsOut[column].front[r] = vec4f(at, ahead - behind);
    behind = ahead;
    at = next;
  }
  for (var r = FRONT_ROWS - 1u; r > 0u; r--) { left[r - 1u] += left[r]; }
  let all = max(left[0], 0.01);
  for (var r = 0u; r < FRONT_ROWS; r++) { columnsOut[column].left[r] = left[r] / all; }
  // (cut by the strip's end somewhere between two rows: all before that stand there)
  let cut = first - SHEET_BACK;
  if (cut > 0.0 && cut < SHEET_FRONT) {
    let k = u32(cut);
    let p = frontAt(cut, F, fit);
    let on = frontAt(min(cut + 0.5, SHEET_FRONT), F, fit) - frontAt(max(cut - 0.5, 0.0), F, fit);
    let l = (left[k + 1u] + distance(p, columnsOut[column].front[k + 1u].xy)) / all;
    for (var r = 0u; r <= k; r++) {
      columnsOut[column].front[r] = vec4f(p, on);
      columnsOut[column].left[r] = l;
    }
  }
  let last = at;
  columnsOut[column].last = last;
  columnsOut[column].gap = last.y - mix(swellUp(last.x, F), surfHeapUp(min(last.x / F.toe, 1.0)), F.heap);
}

@compute @workgroup_size(32)
fn cs_columns(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&along)) { return; }
  let own = along[id.x];
  let strip = id.y;
  let column = id.x * STRIPS + strip;
  columnsOut[column].seen = 0.0;
  let t = u.simTCam + own.x;
  if (t < u.padC || t > u.qPad1) { return; }
  let c = mainCoastAt(t);
  var R: Rail;
  R.p = c.xy;
  R.n = normalize(c.zw);
  R.off = surfOff(R.p);
  if (railUnseen(R, own.y)) { return; }
  R.place = surfPlace(R.p - R.n * 30.0);
  R.ends = surfEnds(R.place.x, R.place.w);
  let i = i32(accra.calmBed.w) + i32(strip);
  // ---- the strip: from half way to the wave behind it to half way to the one before it, between the wash and SHEET_OUT
  let foot = REST_DEPTH / u.slope + R.off - 0.5;
  let sc = railCrest(R, i);
  var sea = SHEET_OUT + 1.0;
  if (strip > 0u) { sea = clamp(0.5 * (sc + railCrest(R, i - 1)), foot, sea); }
  let land = clamp(0.5 * (sc + railCrest(R, i + 1)), foot, sea);
  // (the last metre before the mesh's end is no strip of its own but the one's before it, and a wave that is still out past it, or gone up the
  // beach, has none at all. They were let down three metres so as not to be seen from the air, and from in the water there they lay, a metre-wide
  // band of sea seen from above, ruled along the coast 110 m out: Kobina, 24 Dec 2026, "there's an issue under water")
  if (land > SHEET_OUT || sea - land < 0.02) { return; }
  if (sea > SHEET_OUT) { sea = SHEET_OUT + 1.0; }
  // the wave where its crest is
  let xc = railAt(R, clamp(sc, foot, SHEET_OUT));
  let wc = xc + accra.origin.xy;
  let pc = surfPlace(xc);
  let wave = accra.waves[clamp(i, 0, N_WAVES - 1)];
  let way = surfWay(sc, pc.x, pc.w);
  var W = surfWave(wave.y * surfPiece(wave.z, wc).y * pc.y * 2.0 * accra.surf.y * accra.coastRect.w, sc, pc.x, pc.w);
  let tear = surfTear(wave.z, wc);
  W.z += surfRagged(tear, W.z);
  W.w *= surfPlunges(sc, way.z, W.z);
  let high = W.x * smoothstep(-0.5, 2.0, sc + accra.surf.x / u.slope);
  let H = max(high, 0.1);
  var F: Fall;
  let falls = surfFall(high);
  F.wide = surfWide(surfSharp(high, way.y, way.z), high, W) / H;
  F.q = W.z / falls;
  F.lands = surfLands(W.w);
  // (no two strides of a lip come down together: with one moment for all of it it fell as a ruled edge, Kobina, 24 Dec 2026)
  let tooth = textureSampleLevel(matTex, plates, wc / 3.7 + vec2f(wave.z * 5.0, wave.z * 13.0), TORN, 5.0).a - 0.5;
  F.q += 0.75 * tooth * smoothstep(0.1, 0.6, F.q) * (1.0 - smoothstep(1.2, 1.7, F.q));
  F.heap = surfHeap(W, falls);
  F.draw = 0.13 * surfRears(W.z);
  F.toe = surfToe(W.z, falls, surfLobe(wave.z, tear, wc));
  // (none where the ribbon takes over, which knows nothing of it, nor on a wave no higher than a hand)
  F.curl = smoothstep(-0.9, 0.12, F.q) * step(-1.6, W.z) * smoothstep(0.12, 0.42, W.w) * smoothstep(0.22, 0.45, high) * sheetInner(xc, sc)
         * smoothstep(washFrom() + 0.4, washFrom() + 1.6, sc);
  let fit = min(1.0, 0.7 * max(sc - land, 0.0) / (4.0 * F.wide * H));
  // (how the crest lies: how much farther off the shore it is a metre along it, by how late the wave is either side. Taken from the mesh it
  // was one number a column, and the face stood in flat strips a hand wide, each with a glint of its own)
  let by = vec2f(R.n.y, -R.n.x) * 1.6;
  let slant = clamp(way.z * (surfPiece(wave.z, wc + by).x + surfLate(surfPlace(xc + by), xc + by) - surfPiece(wave.z, wc - by).x - surfLate(surfPlace(xc - by), xc - by)) / 3.2, -0.7, 0.7);
  columnsOut[column].p = R.p;
  columnsOut[column].n = R.n;
  columnsOut[column].off = R.off;
  columnsOut[column].sc = sc;
  columnsOut[column].sea = sea;
  columnsOut[column].land = land;
  columnsOut[column].foot = foot;
  columnsOut[column].high = high;
  columnsOut[column].H = H;
  columnsOut[column].F = F;
  columnsOut[column].slant = slant;
  // (its crest still out past the strip's end: the mesh begins with the row of its front, or of the water before that, which stands at the end.
  // Every row before it was held to that line and kept its own height, and there the swell stood as a wall, a metre and more of it straight
  // up, all along the shore 110 m out, 24 Dec 2026)
  var starts = 0.0;
  if (sc > sea) {
    let to = sc - sea;
    let last = frontAt(SHEET_FRONT, F, fit).x * H;
    if (to >= last) { starts = SHEET_BACK + SHEET_FRONT + (SHEET_AHEAD - 1.0) * pow(clamp((to - last) / max(sc - land - last, 1e-3), 0.0, 1.0), 0.6667); }
    else {
      var a = vec2f(0.0, SHEET_FRONT);
      for (var k = 0; k < 12; k++) {
        let m = 0.5 * (a.x + a.y);
        if (frontAt(m, F, fit).x * H < to) { a.x = m; } else { a.y = m; }
      }
      starts = SHEET_BACK + a.y;
    }
  }
  columnsOut[column].first = starts;
  frontOut(column, F, fit, starts);
  columnsOut[column].seen = 1.0;
}

// at: the piece's first column, which strip it is of
fn sheetPiece(at0: vec4f, v: u32) -> VSOut {
  var out: VSOut;
  out.boats = u32(at0.w);
  out.cut = 1.0;
  out.clip = vec4f(0.0, 0.0, 2.0, 1.0);
  // (its column's numbers: cs_columns)
  let strip = u32(at0.y);
  let place = u32(at0.x) + v / SHEET_ROWS;
  let ownRow = f32(v % SHEET_ROWS);
  let column = place * STRIPS + strip;
  if (columns[column].seen < 0.5) { return out; }
  var R: Rail;
  R.p = columns[column].p;
  R.n = columns[column].n;
  R.off = columns[column].off;
  let i = i32(accra.calmBed.w) + i32(strip);
  let sc = columns[column].sc;
  let sea = columns[column].sea;
  let land = columns[column].land;
  let foot = columns[column].foot;
  let high = columns[column].high;
  let H = columns[column].H;
  let F = columns[column].F;
  let slant = columns[column].slant;
  // ---- this row: how far before the crest it stands, how high
  let row = max(ownRow, columns[column].first);
  let ahead = SHEET_BACK + SHEET_FRONT;
  var x = 0.0;
  var dx = 0.0;
  var own = 0.0;
  // (over: how far along the front it is, 0 at the crest to 1 at the foot; less behind, more before. face: which way it faces, up the beach
  // and up)
  var over = row / SHEET_BACK - 1.0;
  var face = vec2f(0.0, 1.0);
  var slip = 0.0;
  var low = land;
  // (its first row and its last hang under the next strip's: where two strips met each had the water a finger higher or lower than the other,
  // and the sand showed between them, a brown thread through the shallows, 23 Dec 2026)
  var skirt = select(0.0, 0.5, ownRow < 0.5);
  if (row < SHEET_BACK) {
    let q = min(1.0 - (row - 1.0) / (SHEET_BACK - 1.0), 1.0);
    let wide = sea - sc;
    x = -wide * q * sqrt(q);
    dx = abs(wide) * 1.5 * sqrt(q) / (SHEET_BACK - 1.0);
  } else if (row <= ahead) {
    let r = row - SHEET_BACK;
    let p = columns[column].front[u32(r)].xy;
    let on = columns[column].front[u32(r)].zw;
    over = r / SHEET_FRONT;
    x = p.x * H;
    own = p.y;
    dx = length(on) * H;
    if (r > 0.0 && r < SHEET_FRONT) { face = vec2f(-on.y, on.x) / max(length(on), 1e-5); }
    // (the water of the front, foam and ripples and all, is what lay before it: from its crest to its foot it is drawn out evenly over all of
    // the curve. Laid from straight above it was combed into hair down a wave's face, 23 Dec 2026)
    let last = columns[column].last.x;
    slip = x - last * H + (last + 1.0) * H * columns[column].left[u32(r)];
    if (F.curl > 0.01) { low = max(land - 2.2 * H, foot); }
  } else {
    let w = min((row - ahead) / (SHEET_AHEAD - 1.0), 1.0);
    if (row > ahead + SHEET_AHEAD - 0.5) { skirt = -0.5; }
    let last = columns[column].last;
    let wide = max(sc - land - last.x * H, 0.0);
    over = 1.0 + w;
    x = last.x * H + wide * w * sqrt(w);
    // (at its end the spacing the next strip's back begins with, so that both read the ripples alike there: they stood apart by a
    // finger's breadth, a brown thread of ground between two waves)
    dx = mix(wide, max(sc - land, 0.0), w) * 1.5 * sqrt(w) / (SHEET_AHEAD - 1.0);
    own = mix(swellUp(x / H, F), surfHeapUp(min(x / (H * F.toe), 1.0)), F.heap);
    own += columns[column].gap * (1.0 - smoothstep(0.0, 3.0, x / H - last.x));
  }
  let s = clamp(sc - x, low, sea);
  if (row < SHEET_BACK || row > ahead) { x = sc - s; }
  let xz = railAt(R, s + skirt);
  let calm = accraCalm(xz);
  let chop = surfChop(s) * (1.0 - surfLook(xz).calm);
  // (and as wide as a level of it may have made them there)
  let seenFrom = distance(u.cameraPos, vec3f(xz.x, 0.0, xz.y));
  let wide = along[place].y;
  let cell = max(max(wide * lodShore(seenFrom, wide, 8.0), dx * lodShore(seenFrom, SURF_ROW, 4.0)), 0.5 * u.warpCell);
  var ripple = sampleWaves(xz, cell);
  let keep = (1.0 - accra.calmLook.z * calm) * chop;
  ripple.height = ripple.height * keep + windHigh(xz, cell) * (1.0 - 0.85 * calm);
  ripple.disp *= keep;
  let S = surfOf(xz, xz, s, calm, false, i, select(max(x, 0.0), min(x, -1e-4), row < SHEET_BACK));
  var y = ripple.height;
  var heap = 0.0;
  var stands = 0.0;
  if (S.on > 0.0) {
    var up = 0.0;
    if (row < SHEET_BACK) { up = surfEta(S, 0.0); } else { up = own * high + surfRest(S, 0.0); }
    // (broken water comes in in lumps, where the cells are small enough for them)
    if (S.roll > 0.02) {
      // (none where the wash's ribbon takes over, which has none)
      heap = heapsUp(surfRoll(S, xz, -R.n), cell) * S.roll * max(S.hp, S.hq) * smoothstep(washFrom() + 0.2, washFrom() + 2.0, s);
      up += heap;
    }
    stands = up * surfHeld(S, warpCellAt(distance(u.cameraPos.xz, xz)), xz, s);
    y += stands;
  }
  // (the heaps on its front hang forward as much as they stand up)
  let at = xz + ripple.disp + R.n * (0.7 * heap * smoothstep(-0.2 * H, 0.5 * H, x));
  let offAt = surfOff(at);
  let ty = terrainHeight(at);
  if (WAKES > 0.5) { y += wakeHigh(at, cell); }
  y = softClamp(y, ty);
  // (its outer edge turned down, under the grid's)
  // (none of its edges with the eye in the water: from there each is a thread of the sea's upper side hung under it)
  let hangs = 1.0 - smoothstep(-0.3, 0.1, u.camDepth);
  y -= 0.15 * hangs * smoothstep(SHEET_OUT - 0.5, SHEET_OUT + 0.5, s);
  // (and its inner one, over a metre, under the wash's ribbon, which does the same the other way: cut on one line a hand's breadth apart, a
  // finger's difference between the two was a slit, seen from low down, and the sand in it a brown thread along the whole shore, 23 Dec 2026)
  y -= WASH_SINK * (1.0 - smoothstep(washFrom() - WASH_OVER + 0.1, washFrom() + 0.1, offAt)) + 0.3 * hangs * abs(skirt);
  out.world = vec3f(at.x, y, at.y);
  out.gridXZ = xz;
  // (no farther along the shore than the grid is let down)
  out.cut = distance(xz, accra.film.xy) - accra.place.w + 2.0;
  // (and no nearer in than the wash's ribbon begins, but for a crest that leans over it)
  out.cut = max(out.cut, washFrom() - WASH_OVER - offAt);
  out.st = vec2f(-1000.0, 0.0);
  out.waveXZ = xz;
  out.stretch = 1.0;
  out.lvl = accraLevel(xz);
  out.calm = calm;
  out.seaward = -R.n;
  // (which wave, how far its lip has come, how high it stands, how far off the shore its crest is)
  out.shoreN = vec4f(f32(i), F.q, high, max(sc, 0.01));
  // (the foam's place on the water: as the ribbon has it where that takes over)
  // (on the wave's back what its front took up is given back a little at a time, over some metres. By the height alone it was laid from the
  // side there, and foam and ripples were combed into streaks down the back and over the crest, 23 Dec 2026)
  if (row < SHEET_BACK) { slip = mix(H, stands, smoothstep(0.0, clamp(0.9 * (sea - sc), 0.5, 8.0 * H), -x)); }
  else if (row > ahead) { slip = stands * smoothstep(0.0, 3.0 * H, x - columns[column].last.x * H); }
  slip = mix(stands, slip, smoothstep(washFrom() + 0.3, washFrom() + 3.0, s));
  out.fold = vec4f(slip, F.curl, F.lands, stands);
  out.sect = vec4f(x, over, face);
  out.rode = vec2f(slant, 0.0);
  out.clip = u.viewProj * vec4f(out.world.x, out.world.y + out.lvl, out.world.z, 1.0);
  return out;
}

// ---- the water thrown into the air (accra.spray.x: how many pieces there are, .y: how many waves have a strip). Nothing is kept:
// each piece belongs to a place on the shore and to a wave that is broken or breaking there, lives its second there, and then
// another in its stead a step farther on. Three things: the splashes all along the broken crest and where the lip comes down, each a
// short film of water thrown up (froth.rs splashed); the low ones that run along its foot; and single drops, round and clear close
// by, drawn out the way they fly. (Soft puffs of mist hung over it like thumb marks on the picture, and are gone, 24 Dec 2026)
struct SprayOut {
  @builtin(position) clip: vec4f,
  // a splash: where on its picture; else along the way it flies, across it
  @location(0) uv: vec2f,
  // how much of it there is, a splash (1) or a drop (0), a number of its own, how old (0 to 1)
  @location(1) k: vec4f,
  // a drop: how large it is on the picture (pixels across); a splash: the plate's level, and how far a pixel lies up it (0 to 1)
  @location(2) m: vec2f,
  // a splash: the way its picture's right points (x, z), mirrored or not
  @location(3) side: vec3f,
}
// how far it is from one burst of it to the next (m)
const BURST: f32 = 4.4;
fn sprayHash(n: u32) -> vec4f {
  var x = n * 747796405u + 2891336453u;
  var o = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
    x = (x >> 22u) ^ x;
    o[i] = f32(x >> 8u) / 16777216.0;
    x = x * 747796405u + 2891336453u;
  }
  return o;
}
// froth.rs: the frames of a splash, how many there are, how much of one a cell shows across and up, where the water stands in it
const SPLASH_FRAMES: f32 = 8.0;
const SPLASH_SEEN: f32 = 1.24;
const SPLASH_FOOT: f32 = 0.06;
// ---- each is worked out once a frame, before the sea is drawn (sprayDrops.ts), and those that are nowhere are left out: every one of its four corners
// did all of these sums, and most of them came to nothing (24 Dec 2026). What the corners have between them: a square on the picture
struct Drop {
  // its first corner on the picture, and the way from there to the two beside it
  clip: vec4f,
  across: vec4f,
  up: vec4f,
  // (SprayOut.uv) at that corner, and what it goes on by to the corner across from it
  uv: vec4f,
  // (SprayOut.k)
  k: vec4f,
  // a splash: SprayOut.side, and its plate's level but for how far off a corner is; else SprayOut.m in the first two
  more: vec4f,
}
// (sprayDrops.ts HEAD) what the draw is told, a bit for each drop that there is, and then their numbers in their own order: they lie one over another, and
// taken in the order they are done in, no two frames would lay them alike
const DROPS_AT: u32 = 384u;
@group(0) @binding(34) var<storage, read> drops: array<Drop>;
@group(0) @binding(35) var<storage, read> dropList: array<u32>;
@group(0) @binding(36) var<storage, read_write> dropsOut: array<Drop>;
@group(0) @binding(37) var<storage, read_write> dropListOut: array<u32>;
var<workgroup> dropBits: atomic<u32>;
@compute @workgroup_size(32)
fn cs_drops(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) j: u32, @builtin(workgroup_id) g: vec3u) {
  var o: Drop;
  if (id.x < u32(accra.spray.x) && dropAt(id.x, &o)) {
    dropsOut[id.x] = o;
    atomicOr(&dropBits, 1u << j);
  }
  workgroupBarrier();
  if (j == 0u) { dropListOut[4u + g.x] = atomicLoad(&dropBits); }
}
// the numbers of those there are: each word of bits goes after all that the words before it have
@compute @workgroup_size(64)
fn cs_dropList(@builtin(global_invocation_id) id: vec3u) {
  let words = (u32(accra.spray.x) + 31u) / 32u;
  if (id.x >= words) { return; }
  var at = 0u;
  for (var w = 0u; w < id.x; w++) { at += countOneBits(dropListOut[4u + w]); }
  var bits = dropListOut[4u + id.x];
  while (bits != 0u) {
    dropListOut[DROPS_AT + at] = id.x * 32u + countTrailingZeros(bits);
    at++;
    bits &= bits - 1u;
  }
  if (id.x == words - 1u) { dropListOut[0] = 4u; dropListOut[1] = at; dropListOut[2] = 0u; dropListOut[3] = 0u; }
}
@vertex
fn vs_spray(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SprayOut {
  let d = drops[dropList[DROPS_AT + i]];
  let c = vec2f(f32(v & 1u), f32(v >> 1u));
  var out: SprayOut;
  out.clip = d.clip + d.across * c.x + d.up * c.y;
  out.uv = d.uv.xy + d.uv.zw * c;
  out.k = d.k;
  out.side = d.more.xyz;
  // (a splash: its plate's level goes by how large it is seen there)
  out.m = select(d.more.xy, vec2f(clamp(d.more.w + log2(max(out.clip.w, 0.1)), 0.0, 5.0), c.y), d.k.y > 0.5);
  return out;
}
fn dropAt(n: u32, out: ptr<function, Drop>) -> bool {
  let h = sprayHash(n);
  // of every twelve: four splashes on the crest, one at the foot, three handfuls of drops, the rest single drops
  let of12 = n % 12u;
  let splash = of12 < 5u;
  let foot = of12 == 4u;
  let hand = of12 > 4u && of12 < 8u;
  let life = select(mix(0.45, 0.95, h.y), mix(0.55, 0.95, h.y), splash);
  let clock = u.time / life + h.z * 9.0;
  let turn = u32(max(clock, 0.0));
  let age = fract(clock) * life;
  let old = age / life;
  let g = sprayHash(n * 5u + turn * 7919u + 13u);
  let e = sprayHash(n * 3u + turn * 104729u + 77u);
  // (closer together near the eye; and never twice in one place)
  let far = h.x * 2.0 - 1.0;
  var t = u.simTCam + accra.place.w * far * abs(far) * sqrt(abs(far)) + (g.z - 0.5) * 2.4;
  // (thrown up in bursts, some metres from one to the next, each of its own size and gone after a second or two: strewn evenly they stood on the
  // crest like the teeth of a comb, 24 Dec 2026)
  let spot = floor(t / BURST);
  let its = sprayHash(u32(i32(spot) + 40000) * 977u + 5u);
  let burst = sprayHash(u32(i32(spot) + 40000) * 613u + u32(max(floor((u.time - age) / 1.7 + its.x * 7.0), 0.0)) * 4177u + 29u);
  let big = burst.x * burst.x;
  t = (spot + 0.5 + 0.5 * (burst.y - 0.5)) * BURST + (t - (spot + 0.5) * BURST) * mix(0.34, 0.62, burst.z);
  if (t < u.padC || t > u.qPad1) { return false; }
  // (no more of them to a metre than make a fringe, where the eye is close and they stand thickest; what is left out for that alone
  // goes before the waves are looked through)
  let thick = clamp(pow(abs(t - u.simTCam) / 5.0, 0.6), 0.25, 1.0);
  if (e.x > thick * mix(0.22, 1.25, big)) { return false; }
  let c = mainCoastAt(t);
  // (single drops are a few millimetres across: from a hundred metres on there is nothing of them to see)
  if (of12 > 7u && distance(u.cameraPos.xz, c.xy) > 80.0 + 50.0 * g.x) { return false; }
  var R: Rail;
  R.p = c.xy;
  R.n = normalize(c.zw);
  R.off = surfOff(R.p);
  R.place = surfPlace(R.p - R.n * 30.0);
  R.ends = surfEnds(R.place.x, R.place.w);
  let strips = i32(accra.spray.y);
  let first = i32(h.w * f32(strips));
  for (var j = 0; j < strips; j++) {
    let i = i32(accra.calmBed.w) + (first + j) % strips;
    let sc = railCrest(R, i);
    if (sc < washFrom() - 1.6 || sc > SHEET_OUT) { continue; }
    let xc = railAt(R, sc);
    let pc = surfPlace(xc);
    let wave = accra.waves[clamp(i, 0, N_WAVES - 1)];
    let W = surfWave(wave.y * surfPiece(wave.z, xc + accra.origin.xy).y * pc.y * 2.0, sc, pc.x, pc.w);
    let H = W.x;
    if (H < 0.12 || (W.y < 0.3 && W.z < 0.0)) { continue; }
    let speed = surfWay(sc, pc.x, pc.w).z;
    // how long since its lip came down when this piece was thrown (since it broke, where it spills). The most is thrown then; after that less
    // and less, but never none. Here in a heap and there hardly any (the wave's own number, so it stays with it as it comes in)
    let gone = W.z + surfRagged(surfTear(wave.z, xc + accra.origin.xy), W.z);
    let hard = smoothstep(0.15, 0.4, W.w * surfPlunges(sc, speed, gone));
    let born = gone - age - hard * surfFall(H);
    if (born < select(0.0, 0.6, foot)) { continue; }
    let fierce = smoothstep(-0.1, 0.3, born) * exp(-max(born - 0.9, 0.0) / 1.6);
    // (it is over where the wave forms again: it stood in the air there with no white under it)
    let still = smoothstep(0.7, 1.0, W.y) * (1.0 - 0.75 * smoothstep(1.6, 3.6, born));
    if (still <= 0.0) { continue; }
    // (nor does any run along a foot that is not there yet: little combs of white stood on the green before the heap)
    if (foot && surfHeap(W, surfFall(H)) < 0.95) { return false; }
    let lump = textureSampleLevel(matTex, plates, vec2f(t / 13.0 + wave.z * 5.0, wave.z * 11.0), TORN, 3.0).a;
    let force = mix(0.45, 1.0, fierce) * mix(0.6, 1.2, lump) * smoothstep(0.12, 0.45, H) * smoothstep(washFrom() - 1.6, washFrom() + 0.6, sc);
    if (e.x > thick * still * mix(0.65, 1.0, fierce) * mix(0.22, 1.25, big) * mix(0.6, 1.0, smoothstep(0.2, 0.6, lump)) * smoothstep(0.1, 0.4, H)) { return false; }
    // ---- where on the wave (m before its crest), and how high that stands
    // (first along the line where the lip came down, then all over the heap, then on its crest)
    let lands = surfLands(W.w);
    var x = mix(mix(-0.15, 0.4, g.y), mix(lands - 0.45, lands + 0.3, g.y), hard * (1.0 - smoothstep(0.1, 0.8, born))) * H;
    if (foot) { x = mix(1.2, 1.85, g.y) * H; }
    let q = clamp(x / (1.9 * H), 0.0, 1.0);
    // (and lower where the wash's sheet takes the wave over, ocean.wgsl ribbonVertex: it hung in the air there)
    let stands = H * surfHeapUp(q) * select(1.0, 1.0 - 0.5 * min(-x / H, 1.0), x < 0.0);
    let side = vec2f(-R.n.y, R.n.x);
    // (it is left behind a little by the wave that threw it)
    let slips = mix(-0.25, 0.7, e.y);
    var p = xc + R.n * (x + slips * age) + side * ((e.z - 0.5) * 1.2 * age);
    p += accra.wind.xy * (accra.air.z * 0.5 * age * age);
    let lvl = accraLevel(p);
    if (splash) {
      // ---- a splash stands on the wave, its foot a little in it, its height the square of the speed it was thrown at
      var tall = H * mix(0.42, 1.25, e.w * e.w * e.w) * mix(0.55, 1.55, big) * mix(0.55, 1.0, force) + 0.10;
      if (foot) { tall = H * mix(0.16, 0.42, e.w * e.w); }
      let y0 = stands - 0.16 * tall - 0.03;
      let ty = terrainHeight(p);
      let at0 = vec3f(p.x, max(y0, ty) + lvl, p.y);
      let clip0 = u.viewProj * vec4f(at0, 1.0);
      if (clip0.w < 0.3) { return false; }
      let view = normalize(u.cameraPos - at0);
      let right = normalize(vec3f(-view.z, 0.0, view.x) + vec3f(1e-5, 0.0, 0.0));
      // (upright; seen from above it leans to the eye, or there would be nothing of it)
      let up = normalize(vec3f(0.0, 1.0, 0.0) + (cross(right, view) * sign(cross(right, view).y + 1e-4) - vec3f(0.0, 1.0, 0.0)) * smoothstep(0.35, 0.9, view.y));
      let wide = mix(1.3, 2.3, g.w);
      // (only as much of the cell as its water has got to)
      let reach = min(4.0 * old * (1.0 - old) + 0.32, 1.0);
      let qx = SPLASH_SEEN * min(0.62 + 0.5 * old, 1.0);
      let qy = reach * 1.12 + SPLASH_FOOT;
      (*out).clip = u.viewProj * vec4f(at0 - right * (0.5 * qx * wide * tall) - up * (SPLASH_FOOT * tall), 1.0);
      (*out).across = u.viewProj * vec4f(right * (qx * wide * tall), 0.0);
      (*out).up = u.viewProj * vec4f(up * (qy * tall), 0.0);
      let frame = min(floor(old * SPLASH_FRAMES), SPLASH_FRAMES - 1.0);
      let kind = floor(g.x * 3.999);
      let flip = select(1.0, -1.0, e.z > 0.5);
      let row = (kind - 2.0 * floor(kind * 0.5)) * 2.0 + floor(frame / 4.0);
      let inCell = vec2f(flip * qx, qy) / SPLASH_SEEN;
      (*out).uv = vec4f(vec2f(frame - 4.0 * floor(frame / 4.0) + 0.5 - 0.5 * inCell.x, row), inCell) * 0.25;
      // (one that fills much of the view is seen through)
      // (and from above, where one lies on the next with only the white wave behind them: they came to one flat grey sheet)
      let close = (1.0 - 0.9 * smoothstep(0.11, 0.42, tall / clip0.w)) * (1.0 - 0.85 * smoothstep(0.22, 0.6, view.y));
      (*out).k = vec4f(close * smoothstep(0.0, 0.05, old) * (1.0 - smoothstep(0.86, 1.0, old)), 1.0, f32(SPLASH) + floor(kind * 0.5), old);
      (*out).more = vec4f(right.x, right.z, flip, log2(256.0 / (SPLASH_SEEN * tall * accra.spray.z * accra.frame.y * 0.5)));
      return true;
    }
    // ---- a drop: up, and on with the wave
    let up = sqrt(19.6 * H * mix(0.1, 1.35, g.x * g.x) * mix(0.6, 1.7, big)) * mix(0.6, 1.0, force);
    let on = speed + slips;
    let sway = (e.z - 0.5) * 2.2;
    p += side * (sway * age);
    let y = stands + up * age - 4.9 * age * age;
    if (y < max(terrainHeight(p), 0.0)) { return false; }
    let clip = u.viewProj * vec4f(p.x, y + lvl, p.y, 1.0);
    if (clip.w < 0.25) { return false; }
    if (hand) {
      // ---- a handful of drops, parting as they fly: round, of every size (Kobina, 24 Dec 2026: "I see not real water droplets in splashes")
      let R = mix(0.07, 0.24, g.y) * (0.5 + 0.7 * min(H, 1.4)) * (0.5 + 1.4 * old);
      let half = (R * accra.spray.z) / vec2f(accra.frame.x / accra.frame.y, 1.0);
      (*out).clip = clip - vec4f(half, 0.0, 0.0);
      (*out).across = vec4f(2.0 * half.x, 0.0, 0.0, 0.0);
      (*out).up = vec4f(0.0, 2.0 * half.y, 0.0, 0.0);
      (*out).uv = vec4f(-1.0, -1.0, 2.0, 2.0);
      let show = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.8, 1.0, old)) * (1.0 - smoothstep(0.25, 0.6, R / clip.w));
      (*out).k = vec4f(show, -1.0, 7.0 + 61.0 * g.z, old);
      (*out).more = vec4f(2.0 * clip.w / (accra.spray.z * accra.frame.y * R), 0.010 / R, 0.0, 0.0);
      return true;
    }
    // the way it flies, on the picture
    let go = R.n * on + side * sway;
    let climb = up - 9.8 * age;
    let next = u.viewProj * vec4f(p.x + go.x * 0.02, y + lvl + climb * 0.02, p.y + go.y * 0.02, 1.0);
    let aspect = vec2f(accra.frame.x / accra.frame.y, 1.0);
    var way = (next.xy / max(next.w, 0.1) - clip.xy / clip.w) * aspect;
    let fast = length(way) * clip.w / (0.02 * accra.spray.z);
    way = select(vec2f(0.0, 1.0), normalize(way), fast > 0.01);
    // m a pixel there
    let px = 2.0 * clip.w / (accra.spray.z * accra.frame.y);
    let size = mix(0.004, 0.012, g.y * g.y * g.y * g.y) * (0.6 + 0.5 * min(H, 1.0));
    // (round, as drops are, but for a little of the way they fly: drawn out to four times their breadth they were strokes of a brush)
    let long = min(1.0 + fast * 0.0015 / size, 1.5);
    let wide = max(size, 0.7 * px);
    let e1 = way * (long * wide) * accra.spray.z / aspect;
    let e2 = vec2f(-way.y, way.x) * wide * accra.spray.z / aspect;
    (*out).clip = clip - vec4f(e1 + e2, 0.0, 0.0);
    (*out).across = vec4f(2.0 * e1, 0.0, 0.0);
    (*out).up = vec4f(2.0 * e2, 0.0, 0.0);
    (*out).uv = vec4f(-1.0, -1.0, 2.0, 2.0);
    let thin = size / wide;
    // (one that fills much of the view is seen through)
    let close = 1.0 - smoothstep(0.012, 0.03, size / clip.w);
    let show = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.8, 1.0, old));
    (*out).k = vec4f(pow(thin, 1.1) * close * show, 0.0, g.z, old);
    (*out).more = vec4f(2.0 * wide / px, 0.0, 0.0, 0.0);
    return true;
  }
  return false;
}
/** a drop seen into, at q from its middle (1 at its rim): the bright sky upside down in its lower half, dark round the rim, the sun's glint above */
fn bowlOf(q: vec2f, r: f32) -> f32 { return smoothstep(0.1, 0.9, 0.5 - 0.6 * q.y) * smoothstep(1.0, 0.7, r); }
fn dropOf(q: vec2f, r: f32, bowl: f32, sky: f32, sun: f32) -> vec3f {
  let lens = vec3f(0.30, 0.48, 0.5) * (0.5 + 0.5 * (1.0 - r * r)) + vec3f(0.62, 0.74, 0.76) * bowl;
  return lens * (sky + 0.7 * sun) + vec3f(3.0) * (smoothstep(0.24, 0.05, distance(q, vec2f(-0.3, 0.38))) * sun);
}
/** round drops, one to a cell of a field of N across the handful, each its own size, fewer towards its edge and as it goes; pix: a pixel in the
 *  handful's own measure, and the largest drop there is (premultiplied, before the light) */
fn handOf(at: vec2f, N: f32, seed: f32, q: f32, pix: vec2f, sky: f32, sun: f32) -> vec4f {
  let p = at * N + seed;
  let i = floor(p);
  let h = sprayHash(u32(i32(i.x) + 512) * 1973u + u32(i32(i.y) + 512) * 9277u + u32(seed * 64.0) * 26699u);
  let px1 = pix.x * N;
  let its = fract(h * 37.0);
  let rad = min((0.10 + 0.32 * h.z * h.z) / (0.5 + 1.5 * q), pix.y * N * (0.22 + 0.78 * its.w * its.w * its.w));
  let R = min(max(rad, 0.62 * px1), 0.42);
  // (anywhere in its cell it does not reach out of, and more than half the cells empty: near their middles they stood in rows, dots on a grid)
  let m = i + 0.5 + (h.xy - 0.5) * (1.0 - 2.0 * R);
  if (fract(h.w * 53.0) > 0.46) { return vec4f(0.0); }
  let d = p - m;
  let a = (1.0 - smoothstep(0.35, 1.0, length(m - seed) / N + 0.4 * its.x)) * step(q * 0.85, its.y) * (1.0 - smoothstep(R - 0.5 * px1, R + 0.5 * px1, length(d))) * pow(rad / max(R, rad), 0.9);
  if (a < 0.004) { return vec4f(0.0); }
  let e = d / R;
  let r = min(length(e), 1.0);
  let into = smoothstep(1.1, 2.6, rad / px1);
  let bowl = bowlOf(e, r);
  let c = mix(vec3f((sky + 0.7 * sun) * mix(0.8, 1.1, its.z) + 0.9 * sun * step(0.86, its.z)), dropOf(e, r, bowl, sky, sun), into);
  let k = a * mix(0.95, mix(0.75, 0.95, max(bowl, smoothstep(0.55, 0.95, r))), into);
  return vec4f(c * k, k);
}
@fragment
fn fs_spray(in: SprayOut) -> @location(0) vec4f {
  let SKY = skyNow;
  // (the roller's own white: ocean.wgsl I.sun, I.sky)
  let light = vec3f(0.94, 1.0, 1.01) * foamWhite(mix(vec3f(1.0), sunTint(SKY), 0.6 * accra.air.x)) * mix(0.45, 1.0, sunLevel(SKY)) * nightWhite(SKY);
  let sun = FOAM_SUN * accra.air.x;
  let sky = mix(FOAM_SKY.x, FOAM_SKY.y, accra.air.x);
  if (in.k.y > 0.5) {
    // ---- a splash: its picture, lit as thrown water is: the sun on the side of it that faces the sun, and through it where it is thin
    let t = textureSampleLevel(matTex, plates, in.uv, i32(in.k.z + 0.5), in.m.x);
    let a = min(t.r * 1.75, 1.0) * in.k.x * smoothstep(0.08, 0.32, in.m.y);
    if (a <= 0.006) { discard; }
    let lean = (t.gb - vec2f(0.502)) * 2.0;
    let face = vec3f(in.side.y, 0.0, -in.side.x);
    let n = normalize(vec3f(in.side.x, 0.0, in.side.y) * (lean.x * in.side.z) + vec3f(0.0, lean.y + 0.25, 0.0) + face * 0.55);
    let nl = dot(n, u.sunDir * select(-1.0, 1.0, u.sunDir.y > 0.0));
    let body = 0.45 + 0.55 * smoothstep(-0.5, 0.9, nl);
    let col = light * (sun * body + sky * mix(0.62, 1.0, 0.5 + 0.5 * n.y) + 0.10 * sun * (1.0 - t.a));
    return vec4f(col * a, a);
  }
  if (in.k.y < -0.5) {
    let a = handOf(in.uv, 4.1, in.k.z, in.k.w, in.m, sky, sun);
    let b = handOf(in.uv, 8.3, in.k.z + 19.0, in.k.w, in.m, sky, sun);
    let c = (a + b * (1.0 - a.a)) * in.k.x;
    if (c.a <= 0.004) { discard; }
    return vec4f(light * c.rgb, c.a);
  }
  let r2 = dot(in.uv, in.uv);
  if (r2 >= 1.0) { discard; }
  // ---- a drop. Small on the picture it is a white fleck; large enough to see into, a lens: the bright sky upside down in its
  // lower half, dark round the rim, the sun's glint above
  let r = sqrt(r2);
  let near = smoothstep(2.6, 6.0, in.m.x);
  let disc = 1.0 - smoothstep(1.0 - min(2.4 / max(in.m.x, 1.0), 0.9), 1.0, r);
  let bowl = bowlOf(in.uv, r);
  let col = light * mix(vec3f(0.98) * (sky + 0.7 * sun), dropOf(in.uv, r, bowl, sky, sun), near);
  let a = in.k.x * disc * mix(0.95, mix(0.7, 0.95, max(bowl, smoothstep(0.55, 0.95, r))), near);
  if (a <= 0.004) { discard; }
  return vec4f(col * a, a);
}
