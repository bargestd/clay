//! The palms (11 Dec 2026; until then tools/veg/palms.mjs, whose middle-distance crowns of folded blades Kobina found
//! toy-ish): one unbranched stem as a tube (mesh.rs tubes, with our bark) and a crown of fronds. A frond is a strip
//! folded along its rachis in a shallow V that carries the whole painted frond (paint.rs frond), arching over and down
//! the older it is; the coconut palm's last fronds hang dead, its nuts sit in bunches under the crown; the royal
//! palm's fronds rise from a green crownshaft. Every frond is a limb of its own, so the wind
//! (src/render/vegetation.ts vegLimb) swings each one from the crown, stiffly, as palm fronds move; and every vertex
//! keeps the point of the rachis it belongs with as its card centre, so a frond narrows onto its rachis, whole, where
//! the crown thins with distance.
use crate::grow::{Lobe, Node, Tree};
use crate::math::{v3, Rng, V3, UP};
use crate::mesh::{Mesh, Shade};
use crate::paint::{Cell, SpeciesCells};
use crate::species::{Species, Twig};
use std::f32::consts::{PI, TAU};

pub struct Frond {
    base: V3,
    /** its heading (level) and the level side across it */
    head: V3,
    side: V3,
    len: f32,
    /** its angle from level at the foot, and how much it turns down over its length (rad) */
    elev: f32,
    bend: f32,
    width: f32,
    dead: bool,
    var: f32,
    limb: u8,
}

pub struct Palm {
    pub stem: Tree,
    fronds: Vec<Frond>,
    /** the royal palm's crownshaft: its foot, length and radius */
    shaft: Option<(V3, f32, f32)>,
    nuts: Vec<(V3, f32)>,
}

const GOLDEN: f32 = 2.399_963;

pub fn grow(sp: &Species) -> Palm {
    let royal = sp.twig == Twig::RoyalPalm;
    let mut rng = Rng::new(sp.seed * 31 + 7);
    // ---- the stem: nearly straight (a placement's own lean bends it in the game), a gentle bow on a coconut
    let n = 18;
    let bow = if royal { 0.0 } else { 0.22 };
    let bow_dir = v3(1.0, 0.0, 0.3).norm();
    let mut nodes: Vec<Node> = Vec::with_capacity(n + 1);
    for i in 0..=n {
        let t = i as f32 / n as f32;
        let p = UP * (sp.trunk_h * t) + bow_dir * (bow * (PI * t).sin());
        let r = if royal {
            // a column swelling in its middle, narrowing under the crownshaft
            sp.trunk_r * (0.86 + 0.24 * (PI * (0.12 + 0.8 * t)).sin() - 0.08 * t)
        } else {
            sp.trunk_r * (1.06 - 0.24 * t + 0.18 * ((t - 0.94) / 0.06).clamp(0.0, 1.0))
        };
        let dir = if i == 0 { UP } else { (p - nodes[i - 1].p).norm() };
        nodes.push(Node { p, parent: i as i32 - 1, dir, r, order: 0, limb: 0, scaffold: true });
    }
    let top = nodes[n].p;
    let r_top = nodes[n].r;
    let kids: Vec<Vec<u32>> = (0..=n).map(|i| if i < n { vec![i as u32 + 1] } else { vec![] }).collect();
    // ---- the crownshaft (royal)
    let shaft_len = 1.7;
    let shaft = if royal { Some((top, shaft_len, r_top * 1.12)) } else { None };
    let crown_foot = if royal { top + UP * shaft_len } else { top };
    // ---- the fronds, youngest first, on the golden angle
    let f = sp.limbs;
    let az0 = rng.range(0.0, TAU);
    let mut fronds = Vec::with_capacity(f);
    for i in 0..f {
        let a = i as f32 / (f - 1) as f32;
        let az = az0 + i as f32 * GOLDEN + rng.range(-0.12, 0.12);
        let head = v3(az.cos(), 0.0, az.sin());
        let side = v3(-head.z, 0.0, head.x);
        let dead = !royal && i + 2 >= f;
        let (elev, bend, len, lift) = if royal {
            (
                (72.0 - 100.0 * a.powf(1.1)).to_radians() + rng.range(-0.08, 0.08),
                sp.droop * (0.6 + 0.6 * a) * rng.range(0.9, 1.1),
                sp.limb_len * (0.5 + 0.5 * ((a + 0.1) * 3.0).min(1.0)) * rng.range(0.93, 1.05),
                0.35 * (1.0 - a),
            )
        } else if dead {
            ((-72.0f32).to_radians() + rng.range(-0.1, 0.1), 0.15, sp.limb_len * 0.8, 0.0)
        } else {
            (
                (82.0 - 140.0 * a.powf(1.05)).to_radians() + rng.range(-0.08, 0.08),
                sp.droop * (0.55 + 0.75 * a) * rng.range(0.85, 1.15),
                sp.limb_len * (0.42 + 0.58 * ((a + 0.06) * 2.6).min(1.0)) * rng.range(0.92, 1.06),
                0.95 * (1.0 - a),
            )
        };
        let base = crown_foot + head * (if royal { r_top * 0.9 } else { r_top * 1.2 }) + UP * lift;
        let width = sp.card * (len / sp.limb_len).sqrt() * if dead { 0.6 } else { 1.0 };
        fronds.push(Frond { base, head, side, len, elev, bend, width, dead, var: rng.f(), limb: (i % 31) as u8 + 1 });
    }
    // ---- the coconut's nuts: three bunches under the crown, between the fronds' feet
    let mut nuts = Vec::new();
    if !royal {
        for b in 0..3 {
            let az = az0 + 1.1 + b as f32 * TAU / 3.0 + rng.range(-0.3, 0.3);
            let head = v3(az.cos(), 0.0, az.sin());
            let c = top + head * (r_top + 0.32) + UP * rng.range(-0.15, 0.25);
            let k = 6 + rng.below(5);
            for _ in 0..k {
                let o = rng.unit();
                let p = c + v3(o.x * 0.26, o.y * 0.22 - 0.1, o.z * 0.26);
                nuts.push((p, rng.range(0.11, 0.15)));
            }
        }
    }
    // the crown's ellipsoid (for the lobes the tubes' shading asks after)
    let reach = sp.limb_len * 0.75;
    let crown_c = crown_foot + UP * 0.6;
    let crown_r = v3(reach, sp.crown_hh, reach);
    let stem = Tree {
        nodes,
        kids,
        lobes: vec![Lobe { c: crown_c, r: crown_r }],
        crown_c,
        crown_r,
        limbs: (f.min(31) + 1) as u8,
    };
    Palm { stem, fronds, shaft, nuts }
}

impl Frond {
    /** the rachis at s (0 foot, 1 tip): its point and direction, by `k` steps */
    fn rachis(&self, k: usize) -> Vec<(V3, V3)> {
        let mut out = Vec::with_capacity(k + 1);
        let mut p = self.base;
        let dir = |s: f32| {
            let th = self.elev - self.bend * s.powf(1.3);
            (self.head * th.cos() + UP * th.sin()).norm()
        };
        out.push((p, dir(0.0)));
        // (integrated finely, sampled at the steps)
        let fine = 48;
        let mut next = 1;
        for j in 1..=fine {
            let s0 = (j - 1) as f32 / fine as f32;
            p += dir(s0 + 0.5 / fine as f32) * (self.len / fine as f32);
            let s = j as f32 / fine as f32;
            while next <= k && (next as f32 / k as f32) <= s + 1e-4 {
                out.push((p, dir(s)));
                next += 1;
            }
        }
        out
    }
}

/** the fronds as strips: `k` steps along each, `mid` a middle column on each side (the leaflets' droop curved), every
 *  `every`th frond */
fn fronds(pl: &Palm, sp: &Species, cells: &SpeciesCells, k: usize, mid: bool, every: usize, shade: &Shade, m: &mut Mesh) {
    let royal = sp.twig == Twig::RoyalPalm;
    // (each side's leaflets held up from level by `vee`; the royal palm's in two ranks, one up and one down, for its
    // plume)
    let ranks: &[(f32, f32)] = if royal { &[(-1.0, 0.5), (-1.0, -0.42), (1.0, 0.5), (1.0, -0.42)] } else { &[(-1.0, 0.06), (1.0, 0.06)] };
    for (fi, f) in pl.fronds.iter().enumerate() {
        // (the far crown: every other frond, none of the dead)
        if every > 1 && (f.dead || fi % every != 0) { continue; }
        let cell: &Cell = if f.dead { &cells.twigs[1] } else { &cells.twigs[0] };
        let pts = f.rachis(k);
        let cols: &[f32] = if mid { &[0.0, 0.5, 1.0] } else { &[0.0, 1.0] };
        for &(sig, vee) in ranks {
            let row0 = m.pos.len() as u32;
            for (j, &(p, t)) in pts.iter().enumerate() {
                let s = j as f32 / k as f32;
                let face = f.side.cross(t).norm();
                let face = if face.y < 0.0 { -face } else { face };
                let out = (f.side * (sig * vee.cos()) + face * vee.sin()).norm();
                let hang = if f.dead { 0.05 } else if royal { 0.35 + 0.35 * s } else { 0.62 + 0.7 * s };
                let nrm = {
                    let n = face * vee.cos() - f.side * (sig * vee.sin());
                    let n = if n.y < 0.0 { -n } else { n };
                    (n + UP * 0.35).norm()
                };
                let ex = shade.exposure(p, 0.07);
                for &c in cols {
                    let w = f.width * c;
                    let q = p + out * w - UP * (f.width * hang * c * c);
                    m.pos.push(q);
                    m.nrm.push(nrm);
                    m.uv.push([cell.u0 + (0.5 + sig * 0.5 * c) * cell.du, cell.v0 + s * cell.dv]);
                    m.card.push(p);
                    m.rank.push(0.0);
                    m.a.push([ex, f.var, f.limb as f32]);
                }
            }
            let nc = cols.len() as u32;
            for j in 0..k as u32 {
                for c in 0..nc - 1 {
                    let a = row0 + j * nc + c;
                    let b = a + nc;
                    m.idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]);
                }
            }
        }
        m.cards += 1;
    }
}

/** the crownshaft as a short tube (royal), in the crown's mesh: the leaf shader's smooth green */
fn crownshaft(pl: &Palm, cells: &SpeciesCells, sides: usize, rings: usize, m: &mut Mesh) {
    let Some((foot, len, r)) = pl.shaft else { return };
    let cell = &cells.twigs[1];
    let base = m.pos.len() as u32;
    for i in 0..=rings {
        let t = i as f32 / rings as f32;
        let rr = r * (1.0 + 0.1 * (PI * t).sin()) * (1.0 - 0.15 * t * t);
        for k in 0..=sides {
            let a = k as f32 / sides as f32 * TAU;
            let o = v3(a.cos(), 0.0, a.sin());
            m.pos.push(foot + UP * (len * t) + o * rr);
            m.nrm.push(o);
            m.uv.push([cell.u0 + (0.1 + 0.8 * k as f32 / sides as f32) * cell.du, cell.v0 + (0.1 + 0.8 * t) * cell.dv]);
            m.card.push(foot + UP * (len * t));
            m.rank.push(-1.0 / 32767.0);
            m.a.push([1.0, 0.5, 0.0]);
        }
    }
    let w = sides as u32 + 1;
    for i in 0..rings as u32 {
        for k in 0..sides as u32 {
            let a = base + i * w + k;
            m.idx.extend_from_slice(&[a, a + w, a + 1, a + 1, a + w, a + w + 1]);
        }
    }
}

/** the coconuts: small rounded bodies the nut cell's skin is laid on */
fn nuts(pl: &Palm, cells: &SpeciesCells, m: &mut Mesh) {
    let cell = &cells.clump;
    let (lon, lat) = (6usize, 4usize);
    for &(c, r) in &pl.nuts {
        let base = m.pos.len() as u32;
        for i in 0..=lat {
            let th = i as f32 / lat as f32 * PI;
            for k in 0..=lon {
                let ph = k as f32 / lon as f32 * TAU;
                let o = v3(th.sin() * ph.cos(), th.cos() * 1.15, th.sin() * ph.sin());
                m.pos.push(c + o * r);
                m.nrm.push(o.norm());
                // (the skin laid on from the side: the round patch's middle)
                m.uv.push([cell.u0 + (0.5 + 0.3 * th.sin() * ph.cos()) * cell.du, cell.v0 + (0.5 + 0.3 * th.cos()) * cell.dv]);
                m.card.push(c);
                m.rank.push(-1.0 / 32767.0);
                m.a.push([0.6, 0.5, crate::mesh::KIND_FRUIT as f32]);
            }
        }
        let w = lon as u32 + 1;
        for i in 0..lat as u32 {
            for k in 0..lon as u32 {
                let a = base + i * w + k;
                m.idx.extend_from_slice(&[a, a + w, a + 1, a + 1, a + w, a + w + 1]);
            }
        }
    }
}

/** a palm's crown at its three levels (near, middle, far), and the points the stem's shading is taken from */
pub fn crowns(pl: &Palm, sp: &Species, cells: &SpeciesCells) -> (Mesh, Mesh, Mesh, Shade) {
    let tips: Vec<V3> = pl.fronds.iter().flat_map(|f| f.rachis(6).into_iter().map(|(p, _)| p)).collect();
    let shade = Shade::new(&tips);
    let mut near = Mesh::default();
    fronds(pl, sp, cells, 10, true, 1, &shade, &mut near);
    crownshaft(pl, cells, 12, 4, &mut near);
    nuts(pl, cells, &mut near);
    let mut mid = Mesh::default();
    fronds(pl, sp, cells, 5, false, 1, &shade, &mut mid);
    crownshaft(pl, cells, 7, 2, &mut mid);
    let mut far = Mesh::default();
    fronds(pl, sp, cells, 3, false, 2, &shade, &mut far);
    crownshaft(pl, cells, 5, 1, &mut far);
    (near, mid, far, shade)
}
