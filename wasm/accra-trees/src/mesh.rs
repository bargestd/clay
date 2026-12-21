//! Meshing a grown tree for the game: bark tubes at three levels of detail from the one skeleton, twig cards on the
//! shoot tips (cut to their leaves' 8-sided outline), and the merged cards of the middle and far crowns.
use crate::grow::{Lobe, Tree};
use crate::math::{smoothstep, v3, Rng, V3, UP};
use crate::paint::{Cell, SpeciesCells};
use crate::species::{Species, Twig};
use std::f32::consts::{PI, TAU};

#[derive(Default)]
pub struct Mesh {
    pub pos: Vec<V3>,
    pub nrm: Vec<V3>,
    pub uv: Vec<[f32; 2]>,
    /** a card's: its centre; a tube's: unused */
    pub card: Vec<V3>,
    /** a card's: rank (0..1) */
    pub rank: Vec<f32>,
    /** a card's: exposure, variation, limb; a tube's: occlusion, limb, wraps (+ 0.5: its bark in rings, palm.rs `ringed`) */
    pub a: Vec<[f32; 3]>,
    pub idx: Vec<u32>,
    pub cards: usize,
    /** a palm frond's card (KIND_PALM): the way from its centre to the point its frond is attached at, in 5 cm steps,
     *  that the game turns the whole frond about in the wind (src/render/vegetation.ts palmSwing); a vertex past its
     *  end has none (0). Empty in every other mesh, whose bytes stay as they were (palms session, 12 Dec 2026) */
    pub piv: Vec<[i8; 3]>,
}

/** light reaching a point from the sky through the crown: a coarse grid of leaf density, rays out to the sky */
pub struct Shade { lo: V3, cell: f32, n: [usize; 3], d: Vec<f32> }
impl Shade {
    pub fn new(pts: &[V3]) -> Shade {
        let mut lo = v3(1e9, 1e9, 1e9);
        let mut hi = v3(-1e9, -1e9, -1e9);
        for p in pts { lo = lo.min(*p); hi = hi.max(*p); }
        let cell = 0.6;
        lo = lo - v3(2.0, 2.0, 2.0);
        hi = hi + v3(2.0, 2.0, 2.0);
        let n = [((hi.x - lo.x) / cell) as usize + 1, ((hi.y - lo.y) / cell) as usize + 1, ((hi.z - lo.z) / cell) as usize + 1];
        let mut d = vec![0.0f32; n[0] * n[1] * n[2]];
        for p in pts {
            let i = ((p.x - lo.x) / cell) as usize + n[0] * (((p.y - lo.y) / cell) as usize + n[1] * ((p.z - lo.z) / cell) as usize);
            d[i] += 1.0;
        }
        Shade { lo, cell, n, d }
    }
    fn at(&self, p: V3) -> f32 {
        let q = (p - self.lo) * (1.0 / self.cell);
        if q.x < 0.0 || q.y < 0.0 || q.z < 0.0 { return 0.0; }
        let (x, y, z) = (q.x as usize, q.y as usize, q.z as usize);
        if x >= self.n[0] || y >= self.n[1] || z >= self.n[2] { return 0.0; }
        self.d[x + self.n[0] * (y + self.n[1] * z)]
    }
    /** 0 (deep in the crown) .. 1 (open sky) */
    pub fn exposure(&self, p: V3, k: f32) -> f32 {
        let dirs = [UP, v3(0.7, 0.7, 0.0), v3(-0.7, 0.7, 0.0), v3(0.0, 0.7, 0.7), v3(0.0, 0.7, -0.7), v3(0.5, 0.85, 0.5)];
        let mut sum = 0.0;
        for d in dirs {
            let mut acc = 0.0;
            for s in 1..12 { acc += self.at(p + d * (s as f32 * 0.5)); }
            sum += (-acc * k).exp();
        }
        sum / dirs.len() as f32
    }
}

pub struct Lod { pub min_r: f32, pub stride: usize, pub sides: fn(f32) -> usize, pub tile: f32 }

/** bark tubes along the tree's chains (each child that is not its parent's thickest starts a chain of its own) */
pub fn tubes(t: &Tree, sp: &Species, lod: &Lod, shade: &Shade) -> Mesh {
    let n = &t.nodes;
    let mut main = vec![u32::MAX; n.len()];
    for i in 0..n.len() {
        if let Some(&k) = t.kids[i].iter().max_by(|a, b| n[**a as usize].r.total_cmp(&n[**b as usize].r)) { main[i] = k; }
    }
    let mut m = Mesh::default();
    let mut starts = vec![0u32];
    starts.extend((1..n.len() as u32).filter(|&c| main[n[c as usize].parent as usize] != c));
    for &s in &starts {
        let s = s as usize;
        if n[s].r < lod.min_r { continue; }
        // the chain's nodes, from its parent (so it grows out of it)
        let mut ch: Vec<usize> = Vec::new();
        if n[s].parent >= 0 { ch.push(n[s].parent as usize); }
        let mut c = s;
        loop {
            if n[c].r < lod.min_r * 0.6 { break; }
            ch.push(c);
            if main[c] == u32::MAX { break; }
            c = main[c] as usize;
        }
        if ch.len() < 2 { continue; }
        // thinned out by the level's stride, the ends kept
        let mut sel: Vec<usize> = ch.iter().copied().step_by(lod.stride).collect();
        if *sel.last().unwrap() != *ch.last().unwrap() { sel.push(*ch.last().unwrap()); }
        if sel.len() < 2 { continue; }
        let trunk = n[s].limb == 0 && s == 0;
        let r_start = n[s].r;
        let sides = (lod.sides)(r_start).max(3);
        let urep = ((TAU * r_start / lod.tile).round()).max(1.0);
        let mut frame = (sel[1] as isize, V3::default());
        let _ = &mut frame;
        let mut nrm_prev = (n[sel[1]].p - n[sel[0]].p).norm().perp();
        let mut along = 0.0f32;
        let base = m.pos.len() as u32;
        let foot_phase = (sp.seed % 7) as f32;
        // the rings' places: one a node, but where the chain turns sharply (a fork's leader, 20 degrees or more) three on a
        // curve round the node, a girth or so either side of it, so the rings on the inside of the bend never cross
        let mut fr: Vec<(V3, V3, usize, bool)> = Vec::with_capacity(sel.len() + 8);
        for (k, &i) in sel.iter().enumerate() {
            let p = n[i].p;
            if k == 0 {
                // a side chain's first ring: inside its parent, a little back down it and square to it, so the limb
                // grows out of the parent's wood instead of starting as a collar on its surface
                if !trunk { let pd = n[i].dir.norm(); fr.push((p - pd * (n[i].r * 0.6), pd, i, true)); } else { fr.push((p, (n[sel[1]].p - p).norm(), i, false)); }
                continue;
            }
            if k + 1 == sel.len() { fr.push((p, (p - n[sel[k - 1]].p).norm(), i, false)); continue; }
            let (vin, vout) = (p - n[sel[k - 1]].p, n[sel[k + 1]].p - p);
            let (din, dout) = (vin.norm(), vout.norm());
            if din.dot(dout) < 0.94 {
                let f = (n[i].r * 1.1).min(0.4 * vin.len()).min(0.4 * vout.len());
                let (a, b) = (p - din * f, p + dout * f);
                fr.push((a, din, i, false));
                fr.push((a * 0.25 + p * 0.5 + b * 0.25, (din + dout).norm(), i, false));
                fr.push((b, dout, i, false));
            } else {
                fr.push((p, (din + dout).norm(), i, false));
            }
        }
        for (k, &(p, tng, i, side)) in fr.iter().enumerate() {
            if k > 0 { along += (p - fr[k - 1].0).len(); }
            nrm_prev = (nrm_prev - tng * nrm_prev.dot(tng)).norm();
            let bin = tng.cross(nrm_prev);
            // a side chain's first ring sits inside its parent at its own girth
            let mut r = if side { n[sel[1]].r.min(n[i].r * 0.8) } else { n[i].r };
            let y = p.y.max(-0.35);
            if trunk {
                r *= 1.0 + sp.flare * (-(y.max(0.0)) / sp.flare_h).exp();
            }
            let ao_ground = 0.6 + 0.4 * smoothstep(-0.3, 1.6, y);
            let ao = ao_ground * (0.55 + 0.45 * shade.exposure(p, 0.06));
            for j in 0..=sides {
                let a = j as f32 / sides as f32 * TAU;
                let mut rr = r;
                if trunk {
                    rr *= 1.0 + sp.foot_amp * (-(y.max(0.0)) / (sp.flare_h * 1.6)).exp() * (sp.foot_lobes as f32 * a + foot_phase).cos();
                }
                let dir = nrm_prev * a.cos() + bin * a.sin();
                m.pos.push(p + dir * rr);
                m.nrm.push(dir);
                m.uv.push([j as f32 / sides as f32 * urep, along / lod.tile]);
                m.a.push([ao, n[i].limb as f32, urep]);
            }
        }
        let rings = fr.len() as u32;
        let s1 = sides as u32 + 1;
        for k in 0..rings - 1 {
            for j in 0..sides as u32 {
                let a = base + k * s1 + j;
                let b = a + s1;
                m.idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]);
            }
        }
        // a cap on the thin end: its point a little beyond the last ring
        let last = *sel.last().unwrap();
        {
            let tng = (n[last].p - n[sel[sel.len() - 2]].p).norm();
            let len = if t.kids[last].is_empty() || n[last].r < lod.min_r { 2.0 } else { 0.45 };
            let tip = m.pos.len() as u32;
            m.pos.push(n[last].p + tng * (n[last].r * len));
            m.nrm.push(tng);
            m.uv.push([0.5 * urep, (along + n[last].r * len) / lod.tile]);
            m.a.push([0.9, n[last].limb as f32, urep]);
            let r0 = base + (rings - 1) * s1;
            for j in 0..sides as u32 { m.idx.extend_from_slice(&[r0 + j, tip, r0 + j + 1]); }
        }
    }
    m
}

/** the shoot tips that carry a twig card, the outer ones first */
pub fn card_sites(t: &Tree, sp: &Species, rng: &mut Rng) -> Vec<usize> {
    let n = &t.nodes;
    // the shoots' ends, then (where they are too few) the nodes along the finest shoots, as EZ-Tree spreads its leaves
    // along its last level
    let top = n.iter().map(|x| x.order).max().unwrap_or(0);
    let mut tips: Vec<usize> = (0..n.len()).filter(|&i| t.kids[i].is_empty() && n[i].order >= 2).collect();
    if tips.len() < sp.cards {
        let mut more: Vec<usize> = (0..n.len()).filter(|&i| !t.kids[i].is_empty() && n[i].order == top && n[i].parent >= 0 && n[n[i].parent as usize].order == top).collect();
        // (every other node along a shoot, so its cards are spread along it)
        more.retain(|&i| i % 2 == 0);
        tips.extend(more);
    }
    let mut scored: Vec<(f32, usize)> = tips.iter().map(|&i| (rng.f(), i)).collect();
    scored.sort_by(|a, b| a.0.total_cmp(&b.0));
    scored.truncate(sp.cards);
    scored.into_iter().map(|(_, i)| i).collect()
}

pub struct Card { pub centre: V3, pub ex: f32, pub limb: u8 }

/** what a crown vertex is, in the top three bits of its limb byte (the limb in the low five: src/render/vegetation.ts
 *  leafMaterial): a card of the clumps (0), a fruit (1), a near card showing its species' first or second twig (2, 3),
 *  whose flowering twig is the cell under it (paint.rs atlas) */
pub const KIND_FRUIT: u8 = 1 << 5;
pub const KIND_TWIG: u8 = 2 << 5;
/// a card of the canopy's top (Eden Tree's crowns, eden.rs): the clump's cell lying over the crown's top, so the crown
/// reads as a canopy from above while the street keeps seeing its limbs; the game shrinks it away where Quality.vegCanopy
/// is 0 (src/render/vegetation.ts)
pub const KIND_CANOPY: u8 = 4 << 5;
/// a palm's frond, its stalk or its rib (palm.rs): turned whole about where it is attached (`Mesh::piv`), not fluttered
/// or swung by its limb (src/render/vegetation.ts)
pub const KIND_PALM: u8 = 5 << 5;

/// the canopy's top over a crown: the cards' centres in squares `g` wide (across), in each the highest card where it is
/// above the crown's middle; a clump card there, lying about level (tilted out a little), 1.3 to 1.55 squares wide, a
/// fifth of a square down into the leaves (wider and higher, they read as flat sheets from 25 m up). Into `m`,
/// `info` and `ranges` before they are ranked, so the top thins with the rest of the crown
pub fn canopy_cards(m: &mut Mesh, info: &mut Vec<(Vec<u32>, f32)>, ranges: &mut Vec<std::ops::Range<usize>>, cards: &[Card], lobe: &Lobe, cell: &Cell, g: f32, rng: &mut Rng) -> usize {
    if g <= 0.0 || cards.is_empty() { return 0; }
    let mut top: std::collections::HashMap<(i32, i32), usize> = std::collections::HashMap::new();
    for (i, c) in cards.iter().enumerate() {
        if c.centre.y < lobe.c.y { continue; }
        let key = ((c.centre.x / g).floor() as i32, (c.centre.z / g).floor() as i32);
        let e = top.entry(key).or_insert(i);
        if cards[*e].centre.y < c.centre.y { *e = i; }
    }
    let mut keys: Vec<_> = top.into_iter().collect();
    keys.sort_unstable();
    let n = keys.len();
    for (_, i) in keys {
        let c = &cards[i];
        let out = (c.centre - lobe.c).divv(lobe.r).horiz();
        let nn = (UP * 0.9 + out * 0.35 + rng.unit() * 0.12).norm();
        let t = nn.perp().rot(nn, rng.range(0.0, TAU));
        let s = nn.cross(t);
        let size = g * rng.range(1.3, 1.55);
        let at = c.centre - UP * (0.2 * g);
        let (tri, r) = put_card(m, cell, at, t, s, size, size, rng.f() < 0.5, true, lobe, 0.7, c.ex, rng.f(), c.limb.min(31) | KIND_CANOPY);
        info.push((tri, c.ex));
        ranges.push(r);
    }
    n
}

fn bend(n: V3, p: V3, lobe: &Lobe, out_w: f32) -> V3 {
    let o = (p - lobe.c).divv(lobe.r).norm();
    let f = if n.dot(o) < 0.0 { -n } else { n };
    (f * (1.0 - out_w) + o * out_w).norm()
}

pub fn rank_and_order(m: &mut Mesh, cards: &[(Vec<u32>, f32)], verts_of: &[std::ops::Range<usize>]) {
    // the golden-ratio sequence spreads any share of the cards through the crown; the outer ones a little ahead
    let nc = cards.len();
    let mut score: Vec<(f32, usize)> = (0..nc).map(|c| (0.72 * ((c as f32 * 0.618_034) % 1.0) + 0.28 * (1.0 - cards[c].1), c)).collect();
    score.sort_by(|a, b| a.0.total_cmp(&b.0));
    for (k, &(_, c)) in score.iter().enumerate() {
        let r = k as f32 / nc as f32;
        for v in verts_of[c].clone() { m.rank[v] = r; }
    }
    m.idx = score.iter().flat_map(|&(_, c)| cards[c].0.iter().copied()).collect();
    m.cards = nc;
}

/** one card: an 8-sided outline of a cell set in the plane (t, s) at `at` (the cell's foot middle, or its middle) */
pub fn put_card(m: &mut Mesh, cell: &Cell, at: V3, t: V3, s: V3, w: f32, h: f32, mirror: bool, centred: bool, lobe: &Lobe, out_w: f32, ex: f32, var: f32, limb: u8) -> (Vec<u32>, std::ops::Range<usize>) {
    let n = t.cross(s).norm();
    let base = m.pos.len();
    let mut cen = V3::default();
    let pts: Vec<V3> = cell.hull.iter().map(|&(x, y)| {
        let xx = if mirror { 1.0 - x } else { x };
        let p = at + t * ((xx - 0.5) * w) + s * (if centred { y - 0.5 } else { y } * h);
        cen += p;
        p
    }).collect();
    let cen = cen * (1.0 / 8.0);
    for (k, &(x, y)) in cell.hull.iter().enumerate() {
        m.pos.push(pts[k]);
        m.nrm.push(bend(n, pts[k], lobe, out_w));
        m.uv.push([cell.u0 + x * cell.du, cell.v0 + y * cell.dv]);
        m.card.push(cen);
        m.rank.push(0.0);
        m.a.push([ex, var, limb as f32]);
    }
    let b = base as u32;
    let mut tri = Vec::with_capacity(18);
    for k in 1..7u32 { tri.extend_from_slice(&[b, b + k, b + k + 1]); }
    (tri, base..base + 8)
}

/** the near crown: a twig card on each chosen tip */
pub fn twig_cards(t: &Tree, sp: &Species, cells: &SpeciesCells, sites: &[usize], shade: &Shade, rng: &mut Rng) -> (Mesh, Vec<Card>) {
    let n = &t.nodes;
    let mut m = Mesh::default();
    let mut cards = Vec::new();
    let mut ranges = Vec::new();
    let mut info = Vec::new();
    let hang = sp.twig == Twig::Casuarina;
    for &i in sites {
        let p = n[i].p;
        let dir = if n[i].parent >= 0 { (p - n[n[i].parent as usize].p).norm() } else { UP };
        let lobe = t.lobe_of(p);
        let out = (p - lobe.c).divv(lobe.r).norm();
        let size = sp.card * rng.range(0.82, 1.15);
        let mut s = (dir * 0.45 + out * 0.55 - UP * sp.droop + rng.unit() * 0.25).norm();
        if hang { s = (out * 0.3 + dir * 0.2 + UP * 0.6 + rng.unit() * 0.15).norm(); }
        let pref = (out + UP * 0.6).norm();
        let mut tt = s.cross(pref);
        if tt.len() < 0.1 { tt = s.perp(); }
        let tt = tt.norm().rot(s, rng.range(-0.5, 0.5));
        let foot = if hang { p - s * (size * 0.9) } else { p - s * (size * 0.12) };
        let ex = shade.exposure(p, 0.07);
        let which = rng.below(2);
        let cell = &cells.twigs[which];
        let (tri, r) = put_card(&mut m, cell, foot, tt, s, size, size, rng.f() < 0.5, false, &lobe, 0.6, ex, rng.f(), n[i].limb | KIND_TWIG + ((which as u8) << 5));
        cards.push(Card { centre: m.card[r.start], ex, limb: n[i].limb });
        info.push((tri, ex));
        ranges.push(r);
    }
    m.rank = vec![0.0; m.pos.len()];
    rank_and_order(&mut m, &info, &ranges);
    (m, cards)
}

/** fruit hanging among the near cards (mango, orange): small rounded bodies a little under the outer cards, each on
 *  its card's limb so it sways with it, marked as fruit (the shader colours them and shows them on a share of the
 *  trees). Added to `m` after its cards, never thinned out with them */
pub fn fruits(m: &mut Mesh, sp: &Species, cells: &SpeciesCells, cards: &[Card], rng: &mut Rng) {
    let (n, r, long, drop) = match sp.twig {
        Twig::Mango => (34, 0.055, 1.5, 0.28),
        Twig::Orange => (48, 0.042, 1.0, 0.08),
        _ => return,
    };
    if cards.is_empty() { return; }
    let cell = &cells.twigs[0];
    let (cu, cv) = (cell.u0 + 0.5 * cell.du, cell.v0 + 0.5 * cell.dv);
    let (lon, lat) = (6usize, 4usize);
    // (the outer cards, by exposure: fruit shows at the crown's skin)
    let mut order: Vec<usize> = (0..cards.len()).collect();
    order.sort_by(|&a, &b| cards[b].ex.total_cmp(&cards[a].ex));
    order.truncate((cards.len() * 2 / 3).max(1));
    for k in 0..n {
        let c = &cards[order[(k * 7919 + rng.below(order.len())) % order.len()]];
        let at = c.centre - UP * (drop * rng.range(0.7, 1.2)) + rng.unit() * 0.12;
        let rr = r * rng.range(0.85, 1.15);
        let base = m.pos.len() as u32;
        for i in 0..=lat {
            let th = i as f32 / lat as f32 * PI;
            for j in 0..=lon {
                let ph = j as f32 / lon as f32 * TAU;
                let o = crate::math::v3(th.sin() * ph.cos(), th.cos() * long, th.sin() * ph.sin());
                m.pos.push(at + o * rr);
                m.nrm.push(o.norm());
                m.uv.push([cu + 0.04 * cell.du * th.sin() * ph.cos(), cv + 0.04 * cell.dv * th.cos()]);
                m.card.push(at);
                m.rank.push(-1.0 / 32767.0);
                m.a.push([c.ex.min(1.0), rng.f(), (c.limb | KIND_FRUIT) as f32]);
            }
        }
        let w = lon as u32 + 1;
        for i in 0..lat as u32 {
            for j in 0..lon as u32 {
                let a = base + i * w + j;
                m.idx.extend_from_slice(&[a, a + w, a + 1, a + 1, a + w, a + w + 1]);
            }
        }
    }
}

/** a cheaper crown: the near crown's cards gathered into `k` clumps, each two crossed clump cards */
pub fn clumps(t: &Tree, cells: &SpeciesCells, cards: &[Card], k: usize, rng: &mut Rng, grow: f32) -> Mesh {
    clumps_with(&|p| t.lobe_of(p), t.crown_c, cells, cards, k, rng, grow, 0.0)
}

/** the same, the crown's lobes given (Eden Tree's trees have one: the crown's ellipsoid, src/eden.rs) */
/// `top`: the canopy's top over the clumps (canopy_cards), in squares this wide; 0 for none
pub fn clumps_with(lobe_of: &dyn Fn(V3) -> Lobe, crown_c: V3, cells: &SpeciesCells, cards: &[Card], k: usize, rng: &mut Rng, grow: f32, top: f32) -> Mesh {
    let k = k.min(cards.len()).max(1);
    // k-means on the cards' centres, seeded spread through them
    let mut cen: Vec<V3> = (0..k).map(|i| cards[(i * cards.len()) / k].centre).collect();
    let mut owner = vec![0usize; cards.len()];
    for _ in 0..10 {
        for (ci, c) in cards.iter().enumerate() {
            let mut bd = f32::MAX;
            for (j, q) in cen.iter().enumerate() { let d = (c.centre - *q).len(); if d < bd { bd = d; owner[ci] = j; } }
        }
        let mut sum = vec![(V3::default(), 0.0f32); k];
        for (ci, c) in cards.iter().enumerate() { sum[owner[ci]].0 += c.centre; sum[owner[ci]].1 += 1.0; }
        for j in 0..k { if sum[j].1 > 0.0 { cen[j] = sum[j].0 * (1.0 / sum[j].1); } }
    }
    let mut m = Mesh::default();
    let mut info = Vec::new();
    let mut ranges = Vec::new();
    for j in 0..k {
        let mem: Vec<&Card> = cards.iter().enumerate().filter(|(ci, _)| owner[*ci] == j).map(|(_, c)| c).collect();
        if mem.is_empty() { continue; }
        let rms = (mem.iter().map(|c| (c.centre - cen[j]).dot(c.centre - cen[j])).sum::<f32>() / mem.len() as f32).sqrt();
        let ex = mem.iter().map(|c| c.ex).sum::<f32>() / mem.len() as f32;
        let size = (rms * 2.2 + grow) * 1.05;
        let lobe = lobe_of(cen[j]);
        let out = (cen[j] - crown_c).horiz().norm();
        let lim = 0u8;
        // one facing out, one facing the sky
        let na = (out + rng.unit() * 0.2).norm();
        let ta = UP.cross(na).norm();
        let sa = na.cross(ta);
        let (tri, r) = put_card(&mut m, &cells.clump, cen[j], ta, sa, size, size, rng.f() < 0.5, true, &lobe, 0.7, ex, rng.f(), lim);
        info.push((tri, ex)); ranges.push(r);
        let nb = (UP * 0.85 + out * 0.45 + rng.unit() * 0.15).norm();
        let tb = nb.perp().rot(nb, rng.range(0.0, TAU));
        let sb = nb.cross(tb);
        let (tri, r) = put_card(&mut m, &cells.clump, cen[j], tb, sb, size, size, rng.f() < 0.5, true, &lobe, 0.7, ex, rng.f(), lim);
        info.push((tri, ex)); ranges.push(r);
    }
    if top > 0.0 { canopy_cards(&mut m, &mut info, &mut ranges, cards, &lobe_of(crown_c), &cells.clump, top, rng); }
    m.rank = vec![0.0; m.pos.len()];
    rank_and_order(&mut m, &info, &ranges);
    m
}
