//! What a reshaped kerb does to the ground beside it (src/gen/roads.ts bedOf; Rust since 20 Dec 2026, bit for bit). Kobina,
//! 3 Dec 2026: "places where I reshaped the curbs ... revealed dirt below instead of the tarred road continuing". A city
//! kerb is the edge of its carriageway (the road on its left). Kerbs are dragged, extended, reversed and redrawn in the
//! editor, so old and new lines are not paired. Bare ground a reshaped kerb left in the road (the strip between a kerb
//! moved back and its carriageway, an island's tip pulled back) is found on a fine grid (pockets.rs) and laid as the
//! carriageway beside it (its layer and wear). Where a kerb now stands on the carriageway with a raised pavement behind it,
//! that pavement is carried forward to the kerb's back (rays from every half metre of the kerb, up to an edge an edited kerb
//! used to stand on).
use super::line::{at, length};
use super::poly::{box_of, grow, hi, lo, Area, Rings, NO_BOX};
use super::{clip, pockets};
use crate::walls::hyp;

const KERB_W: f64 = 0.18;
/// how far behind a kerb the carriageway's edge is looked for, and how near it an edited kerb must have stood
const REACH: f64 = 12.0;
const OLD: f64 = 0.8;
const PAVERS: f64 = 5.0;

/// a surface: its kind (the pack's: 0 and 3 carriageways, 1 a raised sidewalk), its layer, and its layer carried forward
struct Surf<'a> { r: Rings<'a>, a: Area, kind: u8, layer: f64, walk: f64 }
impl Surf<'_> {
    fn road(&self) -> bool { self.kind == 0 || self.kind == 3 }
    fn holds(&self, x: f64, y: f64) -> bool { !self.a.out_of_box(x, y) && self.a.holds(x, y) }
}
fn overlaps(a: &[f64; 4], b: &[f64; 4]) -> bool { a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1] }

/// an edited kerb: where it stood, where it stands (none: not moved, or nothing left of it), whether it still stands
struct Kerb<'a> { old: &'a [f64], now: &'a [f64], live: bool }

fn put(out: &mut Vec<f64>, rings: &[&[f64]]) {
    out.push(rings.len() as f64);
    out.extend(rings.iter().map(|r| r.len() as f64));
    for r in rings { out.extend_from_slice(r); }
}

/// Staged: how many edited kerbs, each its old line and its new one (a length, then the points), 1 while it stands; how
/// many surfaces, each its kind, its layer, its layer carried forward and its rings; every kerb as it stands (rings). Out,
/// in a chunk's bounds `b`: how many fills, each 1 where it is road laid out to a kerb moved back (0 a pavement carried
/// forward), its layer and its rings
pub fn fills(a: &[f64], b: &[f64; 4], out: &mut Vec<f64>) {
    out.push(0.0);
    let mut k = 1;
    let line = |k: &mut usize| { let n = a[*k] as usize; let p = &a[*k + 1..*k + 1 + n]; *k += 1 + n; p };
    let kerbs: Vec<Kerb> = (0..a[0] as usize).map(|_| {
        let (old, now) = (line(&mut k), line(&mut k));
        k += 1;
        Kerb { old, now, live: a[k - 1] != 0.0 }
    }).collect();
    k += 1;
    let surfs: Vec<Surf> = (0..a[k - 1] as usize).map(|_| {
        let (kind, layer, walk) = (a[k] as u8, a[k + 1], a[k + 2]);
        k += 3;
        let r = Rings::read(a, &mut k);
        Surf { r, a: Area::new(0.0, r, box_of(r.v)), kind, layer, walk }
    }).collect();
    let stand = Rings::read(a, &mut k);
    let olds: Vec<&[f64]> = kerbs.iter().map(|k| k.old).collect();

    // ---- the bare ground left in the road: the boxes round the edited kerbs merged where they overlap, each on its own
    let mut merged: Vec<[f64; 4]> = Vec::new();
    for e in &kerbs {
        let q = grow(box_of(e.old), e.now);
        let mut cur = [q[0] - 8.0, q[1] - 8.0, q[2] + 8.0, q[3] + 8.0];
        loop {
            let mut again = false;
            for q in (0..merged.len()).rev() {
                let m = merged[q];
                if !overlaps(&m, &cur) { continue; }
                cur = [lo(m[0], cur[0]), lo(m[1], cur[1]), hi(m[2], cur[2]), hi(m[3], cur[3])];
                merged.remove(q);
                again = true;
            }
            if !again { break; }
        }
        merged.push(cur);
    }
    let (mut ask, mut found) = (Vec::new(), Vec::new());
    for m in merged {
        let q = [hi(m[0], b[0]), hi(m[1], b[1]), lo(m[2], b[2]), lo(m[3], b[3])];
        ask.clear();
        ask.extend_from_slice(&q);
        ask.extend_from_slice(b);
        ask.extend_from_slice(&[KERB_W, 0.0]);
        for s in surfs.iter().filter(|s| overlaps(&s.a.bb, &q)) {
            ask[9] += 1.0;
            ask.extend_from_slice(&[s.road() as u8 as f64, s.layer, s.r.len.len() as f64]);
            ask.extend_from_slice(s.r.len);
            ask.extend_from_slice(s.r.v);
        }
        put(&mut ask, &stand.each().filter(|p| overlaps(&box_of(p), &q)).collect::<Vec<_>>());
        put(&mut ask, &olds);
        found.clear();
        pockets::find(&ask, &mut found);
        let mut k = 1;
        for _ in 0..found[0] as usize {
            let s = k;
            k += 1;
            Rings::read(&found, &mut k);
            out[0] += 1.0;
            out.push(1.0);
            out.extend_from_slice(&found[s..k]);
        }
    }
    // ---- a kerb now standing on the carriageway with a pavement behind: the pavement carried forward to its back
    for e in &kerbs { if e.live && e.now.len() >= 4 { carry(e.now, &surfs, &olds, b, out); } }
}

/// a place along a kerb: where, the way its normal points (its left), how far behind it the carriageway ends (0: it does
/// not stand on one, or no pavement lies there), and that pavement
struct Ray { x: f64, y: f64, nx: f64, ny: f64, d: f64, walk: Option<f64> }

fn carry(now: &[f64], surfs: &[Surf], olds: &[&[f64]], b: &[f64; 4], out: &mut Vec<f64>) {
    let ln = length(now);
    if ln < 0.1 { return; }
    let q = grow(NO_BOX, now);
    let nb = [q[0] - REACH, q[1] - REACH, q[2] + REACH, q[3] + REACH];
    let list: Vec<&Surf> = surfs.iter().filter(|s| overlaps(&s.a.bb, &nb)).collect();
    if !list.iter().any(|s| s.road()) || !list.iter().any(|s| s.kind == 1) { return; }
    let road_at = |x: f64, y: f64| list.iter().any(|s| s.road() && s.holds(x, y));
    let near_old = |x: f64, y: f64| olds.iter().any(|o| (1..o.len() / 2).any(|i| {
        let (ax, ay) = (o[2 * i - 2], o[2 * i - 1]);
        let (dx, dy) = (o[2 * i] - ax, o[2 * i + 1] - ay);
        let l2 = dx * dx + dy * dy;
        let t = if l2 > 0.0 { hi(0.0, lo(1.0, ((x - ax) * dx + (y - ay) * dy) / l2)) } else { 0.0 };
        let (ex, ey) = (ax + dx * t - x, ay + dy * t - y);
        ex * ex + ey * ey < OLD * OLD
    }));
    let n = hi(2.0, (ln / 0.5).ceil() + 1.0) as usize;
    let mut ts = Vec::new();
    let rays: Vec<Ray> = (0..n).map(|i| {
        let d = lo(ln - 1e-6, (i as f64 / (n as f64 - 1.0)) * ln);
        let p = at(now, d).unwrap_or([now[now.len() - 2], now[now.len() - 1], 0.0, 0.0]);
        let (a, c) = (at(now, hi(0.0, d - 0.5)).unwrap_or(p), at(now, lo(ln - 1e-6, d + 0.5)).unwrap_or(p));
        let (mut nx, mut ny) = (a[2] + c[2], a[3] + c[3]);
        let nl = hyp(nx, ny);
        if nl < 1e-6 { nx = p[2]; ny = p[3]; } else { nx /= nl; ny /= nl; }
        let mut r = Ray { x: p[0], y: p[1], nx, ny, d: 0.0, walk: None };
        let (bx, by) = (p[0] - nx * (KERB_W + 0.06), p[1] - ny * (KERB_W + 0.06));
        if road_at(bx, by) {
            // where the carriageway ends behind the kerb (past each crossing of an edge, outside them all)
            ts.clear();
            for s in list.iter().filter(|s| s.road()) { crossings(bx, by, -nx, -ny, &s.a, &mut ts); }
            accra_ground::small::sort_f64(&mut ts);
            for &t in &ts {
                let (ex, ey) = (bx - nx * (t + 0.03), by - ny * (t + 0.03));
                if road_at(ex, ey) { continue; }
                r.walk = list.iter().find(|s| s.kind == 1 && s.holds(ex - nx * 0.3, ey - ny * 0.3)).map(|s| s.walk);
                if r.walk.is_some() && near_old(bx - nx * t, by - ny * t) { r.d = t + KERB_W + 0.06; }
                break;
            }
        }
        r
    }).collect();
    let mut i = 0;
    while i < n {
        if rays[i].d == 0.0 { i += 1; continue; }
        let start = i;
        while i + 1 < n && rays[i + 1].d != 0.0 && (rays[i + 1].d - rays[i].d).abs() < 1.0 { i += 1; }
        let end = i;
        i += 1;
        if end == start { continue; }
        let mut ring = Vec::with_capacity(4 * (end - start + 1));
        for r in &rays[start..=end] { ring.extend_from_slice(&[r.x - r.nx * KERB_W, r.y - r.ny * KERB_W]); }
        for r in rays[start..=end].iter().rev() { ring.extend_from_slice(&[r.x - r.nx * (r.d + 0.05), r.y - r.ny * (r.d + 0.05)]); }
        let len = [ring.len() as f64];
        let s = out.len();
        out.extend_from_slice(&[0.0, rays[(start + end) >> 1].walk.or(rays[start].walk).unwrap_or(PAVERS)]);
        if clip::rings(Rings { len: &len, v: &ring }, b, out) == 0 { out.truncate(s); } else { out[0] += 1.0; }
    }
}
/// where the ray (x, y) + t (nx, ny), t in (0, REACH], crosses a surface's edges: t
fn crossings(x: f64, y: f64, nx: f64, ny: f64, a: &Area, out: &mut Vec<f64>) {
    for &[xi, yi, ax, ay] in a.edges() {
        let (ex, ey) = (xi - ax, yi - ay);
        let den = nx * ey - ny * ex;
        if den.abs() < 1e-12 { continue; }
        let (t, u) = (((ax - x) * ey - (ay - y) * ex) / den, ((ax - x) * ny - (ay - y) * nx) / den);
        if t > 0.0 && t <= REACH && (0.0..=1.0).contains(&u) { out.push(t); }
    }
}
