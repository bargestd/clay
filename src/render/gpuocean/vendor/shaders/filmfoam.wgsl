// Film foam accumulation in the film's own (band, column) material space,
// so it works identically for the open mainland segment and the island
// loop. One texel row per chain column; x spans the ribbon band. The foam
// source is the film's compression relative to rest (see the ocean shader);
// channels mirror the world foam buffer: R decayed, G glow, B/A fresh.
@group(0) @binding(3) var prevFoam: texture_2d<f32>;

// Band metres of generating shore belt at shoreWidth = 1
const SHORE_BELT: f32 = 14.0;

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VSOut {
  let xy = vec2f(vec2u((vi << 1u) & 2u, vi & 2u));
  var out: VSOut;
  out.pos = vec4f(xy * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(xy.x, 1.0 - xy.y);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4f {
  let b = in.uv.x * (SIM_BAND + SIM_SPAN) - SIM_BAND;
  let col = in.uv.y * f32(SIM_COLS) - 0.5;
  let sim = simState(b, col);
  let e = 0.8;
  let restScale = REST_DEPTH / u.slope / SIM_SPAN;
  // ACCRA (FILM_SWALLOWS 0: with the surf): the squeeze at the film's first metre is that a little further on. At its very start
  // both ends of the difference were one node, it came out half, and a bare strip followed the white front up the beach
  let bs = select(max(b, e), b, FILM_SWALLOWS > 0.5);
  let compress = (simState(bs - e, col).x - simState(bs + e, col).x) / (2.0 * e * restScale);
  let sNow = simRestS(b) + sim.x;
  let sb = simBlend(b);
  // lapOvershoot lets a receding lap keep depositing past the instantaneous
  // swash tip, so its lace strands at the high-water mark instead of being cut
  // off exactly at the moving edge — that stationary tide line is what the
  // sparse plate is for
  let tip = sim.z + u.lapOvershoot;
  let inFilm = sb * (1.0 - smoothstep(tip - 0.3, tip + 0.1, sNow));
  // shoreWidth is the cross-shore extent of the generating belt, rolled off
  // over its landward 40% so the upper beach face stays clean
  let belt = 1.0 - smoothstep(0.6 * SHORE_BELT * u.shoreWidth, SHORE_BELT * u.shoreWidth, b);
  // surgeRate is the gain from swash convergence to foam birth
  var squeezed = smoothstep(0.25, 0.7, compress * u.surgeRate);
  // ACCRA: (none is made here at all: nothing to look for to either side)
  if (FILM_SWALLOWS < 0.5 && inFilm * belt <= 0.0) { squeezed = 0.0; }
  else if (FILM_SWALLOWS < 0.5) {
    // ACCRA (with the surf): the white is at the front; behind it, over the water between the sea and the film's first node, it thins out.
    // All of that strip took what the front made, and a white block with ruled sides followed each wave up the beach (23 Dec 2026).
    // Along the shore it is what the three metres to either side make together: from one column to the next it ended like a cut sheet
    var all = 0.28 * squeezed;
    for (var k = 1; k <= 3; k++) {
      let w = 0.36 - 0.09 * f32(k);
      for (var way = -1.0; way < 2.0; way += 2.0) {
        let j = col + way * 1.15 * f32(k);
        all += 0.5 * w * smoothstep(0.25, 0.7, (simState(bs - e, j).x - simState(bs + e, j).x) / (2.0 * e * restScale) * u.surgeRate);
      }
    }
    squeezed = all / 0.82 * mix(0.1, 1.0, smoothstep(-2.6, -0.1, b));
  }
  let gen = inFilm * belt * squeezed;
  // Foam on the beach face is swallowed where the waves flood over it again
  let sJ = -REST_DEPTH / u.slope + simState(0.0, col).x;
  let tyM = u.slope * simRestS(b);
  // ACCRA: `FILM_SWALLOWS` (host.ts FOAM_BEACH; 1 without the surf). With the surf the film's first metres are the water behind
  // the roller, drawn out over half the wash: its foam is torn open within two seconds, as the roller's own is
  let swallowed = select(0.22 * (1.0 - smoothstep(0.5, 6.0, b)), sb * smoothstep(0.3, -0.7, sNow - sJ) * smoothstep(-1.2, -0.3, tyM), FILM_SWALLOWS > 0.5);
  let decayR = mix(u.foamDecay, u.foamDecaySwallow, swallowed);
  // the mainland rows scroll with the film window; rows shifted in from
  // outside the segment have no history (island rows never move)
  var prevUV = in.uv;
  if (col < f32(MAIN_COLS)) {
    prevUV.y += u.simZShift / f32(SIM_COLS);
  }
  var prev = textureSampleLevel(prevFoam, samp, prevUV, 0.0);
  let pCol = prevUV.y * f32(SIM_COLS) - 0.5;
  if (col < f32(MAIN_COLS) && (pCol < -0.5 || pCol >= f32(MAIN_COLS) - 0.5)) {
    prev = vec4f(0.0);
  }
  let smoothR = mix(gen, prev.b, u.foamRise);
  let smoothG = mix(gen, prev.a, u.foamRise);
  return vec4f(max(prev.r * decayR, smoothR), max(prev.g * u.foamDecayG, smoothG), smoothR, smoothG);
}
