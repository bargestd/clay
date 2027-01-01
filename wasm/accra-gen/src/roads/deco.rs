//! What is painted, spilt or worn on the roads' surfaces (src/gen/roads.ts: ribbonDecal, edgeDust, scatterBlobs, the grates
//! and covers, hatchArea; Rust since 20 Dec 2026, bit for bit).
use super::line::{at, hash32, hash_at, length, rand01, u32_of, walk, Step};
use super::mesh::Decal;
use super::poly::{area, hi, lo, Areas, Rings};
use super::surf::ROAD_Y;
use super::{on_border, Chunk};
use crate::roadlook::RoadLooks;
use crate::walls::{hyp, jround};
use accra_ground::drape::On;

/// roadKinds.ts DECAL_Y, DK; roadLooks.ts ASK.on
const DECAL_Y: f64 = 0.012;
const DUST: u8 = 8;
const PATCH: u8 = 9;
const POTHOLE: u8 = 10;
const OIL: u8 = 11;
const GRATE: u8 = 12;
const MANHOLE: u8 = 13;
const PUDDLE: u8 = 15;
const ON: u8 = 2;

/// the look asked on a road at (x, y): its value in `rows` (one a look), or none
fn look(looks: &RoadLooks, rows: &[f64], x: f64, y: f64) -> Option<f64> {
    if rows.is_empty() { return None; }
    let c = looks.code_at(x, y, ON);
    (c >= 0).then(|| rows[(c >> 1) as usize])
}

/// a ribbon of paint along `p`, `hw` m either side
#[allow(clippy::too_many_arguments)]
pub fn ribbon(on: &On, p: &[f64], hw: f64, kind: u8, fade: u8, size: u8, seed: u8, along0: f64, ts: &mut Vec<f64>, d: &mut Decal) {
    let mut prev: Option<(u32, u32)> = None;
    walk(on, p, along0, ts, |s: Step| {
        let z = s.h + ROAD_Y + DECAL_Y;
        let prm = [kind, fade, seed, size];
        let l = d.v(s.x + s.nx * hw, s.y + s.ny * hw, z, s.along, -1.0, prm);
        let r = d.v(s.x - s.nx * hw, s.y - s.ny * hw, z, s.along, 1.0, prm);
        if let Some((pl, pr)) = prev { d.quad_up(pl, pr, r, l); }
        prev = Some((l, r));
    });
}

/// a surface's edges dusted inwards (`earth` 0), or an earth road's spill over the ground beside it
#[allow(clippy::too_many_arguments)]
pub fn dust(on: &On, c: &Chunk, rings: Rings, k: f64, roads: &Areas, sides: Option<&Areas>, earth: u8, looks: &RoadLooks, rows: &[f64], ts: &mut Vec<f64>, d: &mut Decal) {
    let outward = earth > 0;
    // (a spill starts half a metre inside the road (w -0.4 there) and runs out over the ground, so the road's straight edge
    // is under it: Kobina, 3 Dec 2026, "how the dirt grounds blend. it's sharp and not how real world dirt blends"; it
    // lies over open ground only: what is beside the road 0.4 m off its edge)
    const IN: f64 = 0.45;
    for (ri, r) in rings.each().enumerate() {
        let left = (ri == 0) == (area(r) > 0.0);
        let n = r.len() / 2;
        for e in 0..n {
            let f = (e + 1) % n;
            let (x0, y0, x1, y1) = (r[2 * e], r[2 * e + 1], r[2 * f], r[2 * f + 1]);
            let len = hyp(x1 - x0, y1 - y0);
            if len < 0.3 || on_border(&c.b, x0, y0, x1, y1) { continue; }
            let (mut nx, mut ny) = (-(y1 - y0) / len, (x1 - x0) / len);
            if !left { nx = -nx; ny = -ny; }
            let (mx, my) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0);
            if roads.at(mx - nx * 0.4, my - ny * 0.4, k) { continue; }
            let dusty = look(looks, rows, mx + nx * 0.5, my + ny * 0.5).unwrap_or(1.0);
            if dusty <= 0.0 { continue; }
            if outward { nx = -nx; ny = -ny; }
            let h0 = hash_at(mx, my, 4.0);
            let w = if outward { 0.9 + 1.2 * rand01(h0, 3) } else { 0.7 + 0.9 * rand01(h0, 3) };
            let fade = lo(255.0, jround((120.0 + jround(135.0 * rand01(h0, 5))) * dusty));
            if sides.is_some_and(|s| s.at(mx + nx * 0.4, my + ny * 0.4, -1.0)) { continue; }
            let prm = [DUST, u32_of(fade) as u8, h0 as u8, earth];
            ts.clear();
            on.line(x0, y0, x1, y1, ts);
            // (none where a drawn surface has taken the road's edge away or lies beside it: a fuel station's paving, whatever is drawn in the editor)
            let free = c.cut.as_ref().and_then(|q| q.areas.free_beside([x0, y0, x1, y1], [nx * 0.4, ny * 0.4]));
            for &[a0, a1] in free.as_deref().unwrap_or(&[[0.0, 1.0]]) {
                let mut prev: Option<[u32; 3]> = None;
                for f in std::iter::once(a0).chain(ts.iter().copied().filter(|t| *t > a0 && *t < a1)).chain(std::iter::once(a1)) {
                    let (x, y) = (x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
                    let a = d.v(x, y, on.h(x, y) + ROAD_Y + DECAL_Y * 0.5, len * f, 0.0, prm);
                    let (xi, yi) = (x + nx * w, y + ny * w);
                    let b = d.v(xi, yi, on.h(xi, yi) + if outward { DECAL_Y } else { ROAD_Y + DECAL_Y * 0.5 }, len * f, 1.0, prm);
                    if let Some(p) = prev { d.quad_up(p[0], a, b, p[1]); }
                    let mut q = [a, b, 0];
                    if outward {
                        let (xo, yo) = (x - nx * IN, y - ny * IN);
                        q[2] = d.v(xo, yo, on.h(xo, yo) + ROAD_Y + DECAL_Y * 0.5, len * f, -0.4, prm);
                        if let Some(p) = prev { d.quad_up(p[2], q[2], a, p[0]); }
                    }
                    prev = Some(q);
                }
            }
        }
    }
}

/// how far a repair patch's quad reaches past its outline (m): room for its ragged edge (to 0.1 m), its seam and its band
/// of tar (the decal shader's kind 9 takes the outline as the uv's 0..1, so this lives here alone)
const PATCH_M: f64 = 0.18;
/// the direction of the rings' nearest edge to (x, y), the metres to it, and how far the rings reach along it both ways
fn nearest_edge(rings: Rings, x: f64, y: f64) -> [f64; 4] {
    let (mut best, mut dir) = (f64::INFINITY, None);
    let edges = |f: &mut dyn FnMut(f64, f64, f64, f64)| for r in rings.each() {
        let n = r.len() / 2;
        for i in 0..n { let j = if i + 1 < n { i + 1 } else { 0 }; f(r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1]); }
    };
    edges(&mut |ax, ay, bx, by| {
        let (ex, ey) = (bx - ax, by - ay);
        let l2 = ex * ex + ey * ey;
        if l2 < 1e-6 { return; }
        let t = hi(0.0, lo(1.0, ((x - ax) * ex + (y - ay) * ey) / l2));
        let (dx, dy) = (ax + ex * t - x, ay + ey * t - y);
        let d = dx * dx + dy * dy;
        if d < best { best = d; dir = Some((ey, ex)); }
    });
    let ang = dir.map_or(0.0, |(y, x): (f64, f64)| y.atan2(x));
    let (cs, sn) = (ang.cos(), ang.sin());
    let (mut fwd, mut back) = (f64::INFINITY, f64::INFINITY);
    edges(&mut |px, py, qx, qy| {
        let (ax, ay, ex, ey) = (px - x, py - y, qx - px, qy - py);
        let den = ex * sn - ey * cs;
        if den.abs() < 1e-9 { return; }
        let s = (ax * sn - ay * cs) / -den;
        if !(0.0..=1.0).contains(&s) { return; }
        let tr = (ax + ex * s) * cs + (ay + ey * s) * sn;
        if tr >= 0.0 { fwd = lo(fwd, tr); } else { back = lo(back, -tr); }
    });
    [ang, best.sqrt(), fwd, back]
}

/// patches, potholes, oil stains or puddles scattered over a surface by area (`tris`: its triangles as earcut cut it)
#[allow(clippy::too_many_arguments)]
pub fn scatter(on: &On, rings: Rings, tris: &[u32], density: f64, seed: u32, fresh: bool, puddles: bool, looks: &RoadLooks, rows: &[f64], d: &mut Decal) {
    let mut seed = hash32(seed);
    let mut rnd = || { seed = hash32(seed.wrapping_add(0x9e37_79b9)); seed as f64 / 4294967296.0 };
    let at = |i: u32| (rings.v[2 * i as usize], rings.v[2 * i as usize + 1]);
    for t in tris.chunks_exact(3) {
        let ((ax, ay), (bx, by), (dx, dy)) = (at(t[0]), at(t[1]), at(t[2]));
        let mut n = (((bx - ax) * (dy - ay) - (by - ay) * (dx - ax)).abs() / 2.0) * density;
        while n > 0.0 {
            if n < 1.0 && rnd() > n { break; }
            n -= 1.0;
            let (mut u, mut v) = (rnd(), rnd());
            if u + v > 1.0 { u = 1.0 - u; v = 1.0 - v; }
            let (x, y) = (ax + (bx - ax) * u + (dx - ax) * v, ay + (by - ay) * u + (dy - ay) * v);
            let r = rnd();
            // (a road whose wear was set in the editor: fewer of them the newer it is; twice as many are never laid)
            if let Some(w) = look(looks, rows, x, y) { if !w.is_nan() && rnd() > w * 2.0 { continue; } }
            let kind = if puddles { PUDDLE } else if fresh { if r < 0.7 { PATCH } else { OIL } } else if r < 0.45 { PATCH } else if r < 0.8 { POTHOLE } else { OIL };
            let size = match kind { PUDDLE => 0.5 + 1.4 * rnd(), PATCH => 0.6 + 1.3 * rnd(), POTHOLE => 0.25 + 0.45 * rnd(), _ => 0.4 + 0.8 * rnd() };
            let turn = rnd() * std::f64::consts::PI;
            let sx = if kind == PATCH { 0.6 + 0.8 * rnd() } else { 1.0 };
            let s8 = (rnd() * 255.0).floor();
            let fade = 160.0 + (rnd() * 95.0).floor();
            // A repair patch is cut square to the road and sized as the road wear's patches are on High and Ultra
            // (roadMaterial.ts patchAt: 0.45 to 3.5 m half along it, most of them short, 0.35 m half across to about a
            // lane). Turned at random and up to 7 m long it was a dark diamond across the lanes (Ring Road, Medium, 10 Dec
            // 2026). Its quad reaches PATCH_M past its outline for the shader's ragged edge, seam and tar, and the whole
            // of it stays on the road: cut narrower or shorter where the road's edge is nearer than that, and left out
            // where that leaves less than a hand's width (it reached over the edge line to the kerb: Low, 10 Dec 2026).
            // Stains and holes are round: their turn and size as they were
            let patch = kind == PATCH;
            let (mut ang, mut hu, mut hv, mut mu, mut mv, mut past) = (turn, size, size, 0.0, 0.0, 0.0);
            if patch {
                let e = nearest_edge(rings, x, y);
                let q = (sx - 0.6) / 0.8;
                ang = e[0];
                hu = lo(0.45 + 3.05 * (q * q), lo(e[2], e[3]) - PATCH_M);
                hv = lo(0.35 + 1.25 * (size - 0.6) / 1.3, e[1] - PATCH_M);
                if hu < 0.3 || hv < 0.2 { continue; }
                mu = PATCH_M / (2.0 * hu);
                mv = PATCH_M / (2.0 * hv);
                past = PATCH_M;
            }
            let (cs, sn) = (ang.cos(), ang.sin());
            let (eu, ev) = (hu + past, hv + past);
            let prm = [kind, fade as u8, s8 as u8, lo(255.0, jround(size * 40.0)) as u8];
            let q = [[-1.0, -1.0, -mu, -mv], [1.0, -1.0, 1.0 + mu, -mv], [1.0, 1.0, 1.0 + mu, 1.0 + mv], [-1.0, 1.0, -mu, 1.0 + mv]].map(|[px, py, u0, v0]| {
                let (xx, yy) = (x + px * cs * eu - py * sn * ev, y + px * sn * eu + py * cs * ev);
                d.v(xx, yy, on.h(xx, yy) + ROAD_Y + DECAL_Y * 0.8, u0, v0, prm)
            });
            d.quad_up(q[0], q[1], q[2], q[3]);
        }
    }
}

/// What the cars leave on a fuel station's forecourt (`rows`: src/fuel/row.ts): oil where they stand at the pumps, a dark patch by the nozzles where it drips; more of it the longer the
/// place has been let go. Each chunk lays what falls in it, so that it lies on that chunk's own ground
pub fn stains(on: &On, b: &[f64; 4], rows: &[f64], d: &mut Decal) {
    use accra_fuel::station::{rand01, read, Thing};
    for s in read(rows) { for (k, p) in s.places().iter().filter(|p| p.what == Thing::Pump).enumerate() {
        let (sn, cs) = p.h.to_radians().sin_cos();
        for (o, side) in [(0u32, 1.0), (1, -1.0)] {
            let r = |n: u32| rand01(s.seed, 4000 + 64 * k as u32 + 32 * o + n);
            let mut put = |n: u32, chance: f64, out: [f64; 2], along: f64, size: [f64; 2]| {
                if r(n) > chance { return; }
                let (f, a, z) = (side * (out[0] + (out[1] - out[0]) * r(n + 1)), along * (2.0 * r(n + 2) - 1.0), size[0] + (size[1] - size[0]) * r(n + 3) * r(n + 3));
                let (x, y) = (p.x + sn * f + cs * a, p.y + cs * f - sn * a);
                if x < b[0] || x >= b[2] || y < b[1] || y >= b[3] { return; }
                let prm = [OIL, (170.0 + 85.0 * r(n + 4) * (0.5 + 0.5 * s.wear)) as u8, (r(n + 5) * 255.0) as u8, lo(255.0, 128.0 + z * 40.0) as u8];
                let (c, t) = ((r(n + 6) * 6.3).cos(), (r(n + 6) * 6.3).sin()); let long = 1.0 + 0.9 * r(n + 7);
                let q = [[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0]].map(|[u, v]: [f64; 2]| { let (e, w) = (u * z * long, v * z); let (xx, yy) = (x + e * c - w * t, y + e * t + w * c); d.v(xx, yy, on.h(xx, yy) + ROAD_Y + DECAL_Y * 0.8, u * 0.5 + 0.5, v * 0.5 + 0.5, prm) });
                d.quad_up(q[0], q[1], q[2], q[3]);
            };
            put(0, 0.45 + 0.55 * s.wear, [1.7, 2.3], 1.5, [0.55, 1.3]);
            put(8, 0.15 + 0.7 * s.wear, [1.5, 2.6], 2.4, [0.3, 0.8]);
            put(16, 0.3 + 0.6 * s.wear, [0.95, 1.25], 0.6, [0.3, 0.6]);
        }
    } }
}

/// Gully grates along a kerb, or manhole covers along a centre line (Kobina, 18 Dec 2026: "drains inside intersections
/// (usually at the inner edges of where medians stop or start). pls remove whateveer causes that". A road drains to its
/// outer edges: no grate along a median or an island, on a kerb's corner or at its end, or where the kerb is dropped for
/// a crossing). `own`: a kerb drawn in the editor, which crosses blocks: each lays the grates that fall in it. `half`:
/// a cover's half length and width; `rows`: 0 where a look has none of them
#[allow(clippy::too_many_arguments)]
pub fn grates(on: &On, c: &Chunk, p: &[f64], kerb: bool, own: bool, half: [f64; 2], roads: &Areas, medians: &Areas, looks: &RoadLooks, rows: &[f64], dec: &mut Decal) {
    let b = &c.b;
    let total = length(p);
    let step = if kerb { 26.0 } else { 70.0 };
    let h0 = hash_at(p[0], p[1], 4.0);
    let salt = |d: f64, s: u32| rand01(u32_of(h0 as f64 + jround(d)), s);
    let here = |d: f64, x: f64, y: f64, nx: f64, ny: f64| {
        if medians.at(x - nx * 0.6, y - ny * 0.6, -1.0) { return false; }
        if [1.0, 2.2, 3.5, 5.0, 7.0, 9.0].iter().any(|b| roads.at(x - nx * b, y - ny * b, -1.0)) { return false; }
        for e in [-5.0, 5.0] {
            if let Some(q) = at(p, d + e) { if q[2] * nx + q[3] * ny < 0.94 { return false; } continue; }
            // (the line ends short of there: its own end, or only the chunk's edge, where the next chunk carries it on)
            let i = if e < 0.0 { 0 } else { p.len() - 2 };
            if !on_border(b, p[i], p[i + 1], p[i], p[i + 1]) { return false; }
        }
        c.drop.as_ref().is_none_or(|q| [-1.0, 0.0, 1.0].iter().all(|u| q.kerb(x + ny * u, y - nx * u) < 0.02))
    };
    let mut d = 6.0 + rand01(h0, 9) * step;
    while d < total - 2.0 {
        let at_d = d;
        d += step * (0.8 + 0.4 * salt(d, 11));
        if !kerb && salt(at_d, 13) > 0.55 { continue; }
        let Some([x, y, nx, ny]) = at(p, at_d) else { break };
        if own && (x < b[0] || x >= b[2] || y < b[1] || y >= b[3]) { continue; }
        if kerb && !here(at_d, x, y, nx, ny) { continue; }
        let (tx, ty) = (ny, -nx);
        let off = if kerb { 0.32 } else { 0.0 };
        let (cx, cy) = (x + nx * off, y + ny * off);
        if look(looks, rows, cx, cy) == Some(0.0) { continue; }
        let prm = [if kerb { GRATE } else { MANHOLE }, 230, h0 as u8, 0];
        let q = [[-1.0, -1.0, 0.0, 0.0], [1.0, -1.0, 1.0, 0.0], [1.0, 1.0, 1.0, 1.0], [-1.0, 1.0, 0.0, 1.0]].map(|[a, b, u, v]| {
            let (xx, yy) = (cx + tx * a * half[0] + nx * b * half[1], cy + ty * a * half[0] + ny * b * half[1]);
            dec.v(xx, yy, on.h(xx, yy) + ROAD_Y + DECAL_Y * 0.9, u, v, prm)
        });
        dec.quad_up(q[0], q[1], q[2], q[3]);
    }
}

/// a hatched area's draped pieces, u along its main axis (ux, uy) and w across it, metres about (mx, my)
pub fn hatch(on: &On, pieces: &accra_ground::drape::Pieces, m: [f64; 2], u: [f64; 2], prm: [u8; 4], d: &mut Decal) {
    for k in 0..pieces.end.len() {
        let first = d.base + d.nv;
        let p = pieces.get(k);
        for q in p.chunks_exact(2) {
            let (dx, dy) = (q[0] - m[0], q[1] - m[1]);
            d.v(q[0], q[1], on.h(q[0], q[1]) + ROAD_Y + DECAL_Y, dx * u[0] + dy * u[1], -dx * u[1] + dy * u[0], prm);
        }
        for i in 1..(p.len() as u32 / 2).saturating_sub(1) { d.tri_up(first, first + i, first + i + 1); }
    }
}

/// an arrow's quad from the line's first point to its last, `hw` m either side
pub fn arrow(on: &On, p: &[f64], hw: f64, prm: [u8; 4], d: &mut Decal) {
    let (x0, y0, x1, y1) = (p[0], p[1], p[p.len() - 2], p[p.len() - 1]);
    let len = hyp(x1 - x0, y1 - y0);
    if len < 1.0 { return; }
    let (tx, ty) = ((x1 - x0) / len, (y1 - y0) / len);
    let (nx, ny) = (-ty, tx);
    let q = [[0.0, -1.0], [1.0, -1.0], [1.0, 1.0], [0.0, 1.0]].map(|[u, v]| {
        let (x, y) = (x0 + tx * len * u + nx * hw * v, y0 + ty * len * u + ny * hw * v);
        d.v(x, y, on.h(x, y) + ROAD_Y + DECAL_Y, u, v, prm)
    });
    d.quad_up(q[0], q[1], q[2], q[3]);
}
