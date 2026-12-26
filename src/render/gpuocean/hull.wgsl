// The boats the sea is kept out of (Quality.hulls; docs/research/sea-shore/CONTRACT.md, "The hull block"): each hull is a
// volume, half its width, its floor and its side at sixteen places along it, and what of the water is inside one is not drawn.
// So nothing is masked by what covers what on the screen: it holds seen from any side, over a side and where two boats overlap.
// The block is made in wasm/accra-sea hull.rs (`inside` there does these same sums). Nothing of it is compiled with HULLS at 0.
// What of the water lies behind a boat as the eye sees it is drawn, and says which boat (`hullSide`, and the end of fsMain): composite.ts
// lays none of that over her planks, and all that lies before her.
override HULLS: f32 = 0.0;
@group(0) @binding(21) var<storage, read> hulls: array<f32>;

// how wide she is at the height y, against her width there, `s` her half width, floor and side (hull.rs `wide`)
fn hullWide(a: i32, y: f32, s: vec3f) -> f32 {
  let rail = hulls[a + 10];
  if (rail > 0.0) {
    let u = y / rail - 1.0;
    return select(sqrt(clamp((y - s.y) / max(rail - s.y, 0.01), 0.0, 1.0)), max(0.86 - 0.17 * u * u, 0.0), y > rail);
  }
  let t = (y - s.y) / max(s.z - s.y, 0.01);
  return sqrt(max(t * (2.0 - t), 0.0));
}
// whether the line from the water at `l`, under the flare of her planks, up towards the eye (`to`; all in her own frame, `s` what she is there)
// goes in through them. Tried where it comes nearest to doing so: at her rail if it leans in over her, the lower down the more it leans out
// (what she is at `x` along her: half her width, her floor and her side)
fn hullAt(a: i32, x: f32) -> vec3f {
  let u = clamp((x / hulls[a + 7] + 0.5) * 15.0, 0.0, 14.999);
  let b = a + 12 + i32(u) * 3;
  return mix(vec3f(hulls[b], hulls[b + 1], hulls[b + 2]), vec3f(hulls[b + 3], hulls[b + 4], hulls[b + 5]), fract(u));
}
fn hullOver(a: i32, l: vec3f, to: vec3f, s: vec3f) -> bool {
  if (to.y < 1e-4) { return false; }
  let rail = hulls[a + 10];
  let tall = max(select(s.z, rail, rail > 0.0) - s.y, 0.01);
  let low = clamp((l.y - s.y) / tall, 0.0, 1.0);
  // (how far it goes out while it climbs from her floor to her rail, against how wide she is)
  let out = to.z * select(-1.0, 1.0, l.z > 0.0) / to.y * tall / max(s.x, 0.01);
  var t = 1.0;
  if (out > 0.0) { t = select(1.0 - out / sqrt(1.0 + out * out), min(0.25 / (out * out), 1.0), rail > 0.0); }
  var p = l + to * ((max(t, low) - low) * tall / to.y);
  var m = hullAt(a, p.x);
  // (her side falls from her ends to her middle: a line that leans that way as it climbs is over it there, and was through it lower down.
  // Not asked, there was a long slot of sea in the far side of a canoe looked down into, 24 Dec 2026)
  if (p.y > m.z) {
    p = l + to * (max(m.z - 0.01 - l.y, 0.0) / to.y);
    m = hullAt(a, p.x);
  }
  return abs(p.x) < 0.5 * hulls[a + 7] && p.y >= m.y && p.y < m.z + 0.05 && abs(p.z) < m.x * hullWide(a, p.y, m);
}
// the water at `p` and the boats near it, as `eye` sees them (both in the local frame, whose zero lies at `zero` in the world: thousands of metres
// out a number holds half a millimetre at best, and her outline, cut there, was a pixel in or out by a rounding, 24 Dec 2026; how many hulls there are is
// accra.spray.w). x: how far outside the nearest hull it is (m, level; -1: inside her, 9: none near), y: how far along her (m from her middle):
// for the foam and the shade that lie along her side. z: the number of the farthest boat it lies behind, -1: none. (The nearest boats have the
// lowest numbers: what lies behind one lies behind all that are nearer.)
// Behind her: past her outline, under the flare of her planks, or under her where she is out of the water. The first goes by which way her side
// faces where the water is nearest to it: towards the eye, and it lies before her; away from it, and she stands between. (Until 24 Dec 2026 the line from the eye was tried on her
// volume at some places of it, here and once more in composite.ts, and where the two did not agree there was a slit or a flap of sea in a jet
// ski's bottom.)
// `boats`: a bit for each that has to do with this piece of the water (lod.rs Boats): the others are not gone through (24 Dec 2026)
fn hullSide(p: vec3f, eye: vec3f, zero: vec3f, boats: u32) -> vec3f {
  var o = vec3f(9.0, 0.0, -1.0);
  let way = p - eye;
  for (var left = boats & ((1u << u32(accra.spray.w)) - 1u); left != 0u; left &= left - 1u) {
    let k = i32(countTrailingZeros(left));
    let a = 3 + k * 60;
    let mid = vec3f(hulls[a], hulls[a + 1], hulls[a + 2]) - zero;
    let e1 = eye - mid;
    let r = hulls[a + 8] + 1.0;
    // (how near the line passes her, level)
    let near = e1.xz + way.xz * clamp(-dot(e1.xz, way.xz) / max(dot(way.xz, way.xz), 1e-6), 0.0, 1.0);
    if (dot(near, near) > r * r) { continue; }
    let d = p - mid;
    let q = -vec3f(hulls[a + 3], hulls[a + 4], hulls[a + 5]);
    let t = 2.0 * cross(q, d);
    let l = d + hulls[a + 6] * t + cross(q, t);
    let long = hulls[a + 7];
    let x = clamp((l.x / long + 0.5) * 15.0, 0.0, 15.0);
    let i = min(i32(x), 14);
    let b = a + 12 + i * 3;
    let s0 = vec3f(hulls[b], hulls[b + 1], hulls[b + 2]);
    let s1 = vec3f(hulls[b + 3], hulls[b + 4], hulls[b + 5]);
    let s = mix(s0, s1, x - f32(i));
    let ends = max(abs(l.x) - 0.5 * long, 0.0);
    let side = abs(l.z) - s.x * hullWide(a, clamp(l.y, s.y, s.z), s);
    // (nor what stands over her rail there, up to a wave's height: the tops of the waves at her side stood inside her, on her thwarts, 24 Dec 2026)
    // (straight up from her opening, not square to it: over a canoe on her side that was the open sea beside her, and the sand showed in a hole the shape
    // of her; so it did past a jet ski's bow and stern as she pitched, 25 Dec 2026)
    let over = l.y - s.z;
    var within = ends <= 0.0 && side < 0.0;
    if (over > 0.0 && over <= 0.7) {
      let tu = 2.0 * cross(q, vec3f(0.0, 1.0, 0.0));
      let up = vec3f(0.0, 1.0, 0.0) + hulls[a + 6] * tu + cross(q, tu);
      let under = l - up * (over / max(up.y, 0.2));
      let m = hullAt(a, under.x);
      within = up.y > 0.2 && abs(under.x) < 0.5 * long && abs(under.z) < m.x * hullWide(a, m.z, m);
    }
    if (within && l.y >= s.y && over <= 0.7) { return vec3f(-1.0, l.x, -1.0); }
    // behind her?
    let te = 2.0 * cross(q, e1);
    let e0 = e1 + hulls[a + 6] * te + cross(q, te);
    let across = select(-1.0, 1.0, l.z > 0.0);
    var faces = vec2f((s0.x - s1.x) * 15.0 / long, across);
    if (ends > 0.0) { faces = vec2f(sign(l.x) * ends, across * max(abs(l.z) - s.x, 0.0)); }
    var hid = dot(faces, e0.xz - l.xz) < 0.0;
    if (ends <= 0.0) {
      // (under her floor: past her keel from the eye, or through her: hullOver. All that lay there counted as behind her, and where she stood high on
      // a wave her keel, her screw and her rudder were drawn with no water before them, 26 Dec 2026)
      if (abs(l.z) < s.x) { hid = select(hid && l.y <= s.z, l.z * e0.z < 0.0, l.y < s.y); }
      hid = hid || (l.y <= s.z && hullOver(a, l, e0 - l, s));
    }
    if (hid) {
      // (and the line passes near by her: in the measure in which her outline is a circle, and no higher up than she is. Measured where it comes
      // nearest to her middle at whatever height, that was at the eye itself for whoever looked down into her, and the sea filled her, 24 Dec 2026)
      let round = vec2f(2.0 / long, 1.0 / max(hulls[a + 33], 0.1));
      let from1 = e0.xz * round;
      let go = l.xz * round - from1;
      let high = clamp((e0.y - 0.2 * long - 0.6) / max(e0.y - l.y, 0.001), 0.0, 1.0);
      let at = clamp(-dot(from1, go) / max(dot(go, go), 1e-6), high, 1.0);
      let by = from1 + go * at;
      if (dot(by, by) < 2.2) { o.z = f32(k); }
    }
    if (dot(d.xz, d.xz) > r * r) { continue; }
    // (where her floor stands clear of the water, or the water over her side, there is no side to it)
    let e = length(vec2f(ends, max(side, 0.0))) + 3.0 * (max(s.y - l.y, 0.0) + max(l.y - s.z, 0.0));
    if (e < o.x) { o = vec3f(e, l.x, o.z); }
  }
  return o;
}
