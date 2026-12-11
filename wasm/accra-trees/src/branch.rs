//! Branching by levels, as EZ-Tree grows its trees (MIT, src/lib/tree.js #growBranch and generateChildBranches,
//! studied at dcf309b; Kobina, 11 Dec 2026: "did you learn the branching and forking used in ez tree? cos your branches
//! look funny"). Written again here in Rust, its method kept:
//!
//! - a branch is a run of equal sections; its radius tapers along it by its level's taper;
//! - each section turns a little at random (the level's gnarl, more on thin wood: times max(1, 1/sqrt(r))), twists
//!   about its own axis, and turns towards a growth force (up, or down for a drooping species) by an angle that grows
//!   as the wood thins (strength / r), never past the force's own direction;
//! - children leave a branch spread evenly along it from the level's start (stratified, jittered within each slot)
//!   and round it (stratified slots of 2 pi / n, shuffled so height and side are not tied), at the level's angle from
//!   their parent, their radius a share of the parent's there;
//! - a broadleaf's branch goes on from its end as the next level (its terminal shoot); a leader's (casuarina's) ends
//!   in a point, its side branches shorter the higher they start.
//!
//! What is ours: every species' levels are worked out from its architecture and its crown (species.rs), and a child is
//! cut to the crown's ellipsoid where its line would leave it (with some slack, so the edge is ragged, not clipped), so
//! each tree keeps the size and outline the game places it by. Then the limb ids (wind, breaking) as before.
use crate::grow::{Lobe, Node, Tree};
use crate::math::{v3, Rng, V3, UP};
use crate::species::{Arch, Species};
use std::f32::consts::{PI, TAU};

/** one level's numbers (EZ-Tree's options.branch.*[level]) */
#[derive(Clone, Copy, Debug)]
pub struct Level {
    /** metres; a leader's side branch is this times (1 - where it starts) */
    pub length: f32,
    /** a child's radius as a share of its parent's where it leaves (level 0: metres) */
    pub radius: f32,
    pub sections: usize,
    /** the radius at the end as a share lost: 1 - taper of the start's */
    pub taper: f32,
    pub gnarl: f32,
    /** radians a section turns about its own axis */
    pub twist: f32,
    /** how many children it has, where along it they start (0..1), at what angle from it */
    pub children: usize,
    pub start: f32,
    pub angle: f32,
    /** radians a section turns towards the force, on wood as thick as the trunk (thinner turns more) */
    pub force: f32,
}

pub struct Plan {
    pub levels: Vec<Level>,
    /** the force's way (up, or down for hanging shoots) */
    pub force_dir: V3,
    /** no terminal shoot: the leader ends in a point (casuarina) */
    pub leader: bool,
}

/** a species' levels, from its architecture and its crown */
pub fn plan(sp: &Species) -> Plan {
    let d = |a: f32| a * PI / 180.0;
    let lv = |length: f32, radius: f32, sections: usize, taper: f32, gnarl: f32, children: usize, start: f32, angle: f32, force: f32| Level {
        length, radius, sections, taper, gnarl, twist: 0.0, children, start, angle, force,
    };
    let g = sp.gnarl;
    match sp.arch {
        Arch::Fork => Plan {
            // trunk to the first fork, then its terminal goes on as one more limb among the others
            levels: vec![
                lv(sp.trunk_h * 1.15, sp.trunk_r, 6, 0.32, 0.02 * g / 0.25, sp.limbs.saturating_sub(1).max(1), 0.8, sp.limb_angle, 0.0),
                lv(sp.limb_len * 1.35, 0.78, 7, 0.55, 0.05 * g / 0.25, 5, 0.3, sp.fork_angle + d(12.0), 0.012 * sp.tropism.max(0.0) / 0.2),
                lv(sp.limb_len * 0.8, 0.62, 6, 0.6, 0.09 * g / 0.25, 5, 0.22, d(44.0), 0.01),
                lv(sp.crown_r * 0.26, 0.6, 4, 0.75, 0.12, 0, 0.0, d(46.0), 0.006),
            ],
            force_dir: UP,
            leader: false,
        },
        Arch::Umbrella => Plan {
            levels: vec![
                lv(sp.trunk_h * 1.1, sp.trunk_r, 5, 0.3, 0.02, sp.limbs.saturating_sub(1).max(1), 0.85, sp.limb_angle, 0.0),
                // the limbs arch out level: little pull up, long
                lv(sp.limb_len * 1.7, 0.8, 8, 0.55, 0.05, 6, 0.28, d(36.0), 0.0),
                lv(sp.limb_len * 0.9, 0.62, 6, 0.6, 0.08, 5, 0.2, d(48.0), 0.004),
                lv(sp.crown_r * 0.22, 0.6, 4, 0.75, 0.1, 0, 0.0, d(50.0), 0.004),
            ],
            force_dir: UP,
            leader: false,
        },
        Arch::Tiers => Plan {
            levels: vec![
                lv(sp.height * 0.95, sp.trunk_r, 12, 0.85, 0.012, sp.limbs, sp.trunk_h / sp.height, sp.limb_angle, 0.0),
                // the tiers: level, long low down, short at the top; they fork into flat sprays
                lv(sp.limb_len * 1.4, 0.55, 6, 0.6, 0.03, 5, 0.25, d(40.0), 0.0),
                lv(sp.crown_r * 0.38, 0.62, 5, 0.65, 0.06, 4, 0.2, d(55.0), 0.002),
                lv(sp.crown_r * 0.2, 0.6, 3, 0.8, 0.1, 0, 0.0, d(45.0), 0.006),
            ],
            force_dir: UP,
            leader: true,
        },
        Arch::Palm => unreachable!("a palm grows in palm.rs"),
        Arch::Leader => Plan {
            levels: vec![
                lv(sp.height * 0.97, sp.trunk_r, 14, 1.0, 0.012, sp.limbs, sp.trunk_h / sp.height, sp.limb_angle, 0.0),
                // side branches, shorter up the leader, drooping at their ends
                lv(sp.limb_len * 1.25, 0.5, 6, 0.85, 0.06, 4, 0.25, d(40.0), 0.02),
                lv(sp.crown_r * 0.3, 0.6, 4, 0.8, 0.1, 0, 0.0, d(44.0), 0.03),
            ],
            force_dir: if sp.tropism < 0.0 { -UP } else { UP },
            leader: true,
        },
    }
}

struct Sect { p: V3, dir: V3, side: V3, r: f32, node: usize }

/** `cont`: a terminal shoot, its first node the node it goes on from (`from`) */
struct Job { from: i32, p: V3, dir: V3, side: V3, length: f32, r: f32, level: usize, cont: bool }

/** turn `dir` towards `to` by at most `a` (never past it) */
fn towards(dir: V3, to: V3, a: f32) -> V3 {
    let ax = dir.cross(to);
    let s = ax.len();
    if s < 1e-6 || a <= 0.0 { return dir; }
    let full = s.atan2(dir.dot(to));
    dir.rot(ax * (1.0 / s), a.min(full))
}

/** where along `dir` from `p` the line leaves the ellipsoid (c, r), in metres (f32::MAX if it never does) */
fn exit(p: V3, dir: V3, c: V3, r: V3) -> f32 {
    let o = (p - c).divv(r);
    let dv = dir.divv(r);
    let (a, b, cc) = (dv.dot(dv), 2.0 * o.dot(dv), o.dot(o) - 1.0);
    let disc = b * b - 4.0 * a * cc;
    if disc < 0.0 { return if cc < 0.0 { f32::MAX } else { 0.0 }; }
    let t = (-b + disc.sqrt()) / (2.0 * a);
    t.max(0.0)
}

pub fn grow(sp: &Species) -> Tree {
    let pl = plan(sp);
    let mut rng = Rng::new(sp.seed);
    let crown_c = v3(0.0, sp.crown_y, 0.0);
    let crown_r = v3(sp.crown_r, sp.crown_hh, sp.crown_r);
    let last = pl.levels.len() - 1;
    let mut nodes: Vec<Node> = Vec::with_capacity(4096);
    let lean = v3(sp.lean, 0.0, 0.0).rot(UP, rng.range(0.0, TAU));
    let mut queue = vec![Job { from: -1, p: v3(0.0, -0.3, 0.0), dir: (UP + lean).norm(), side: v3(1.0, 0.0, 0.0), length: pl.levels[0].length + 0.3, r: sp.trunk_r, level: 0, cont: false }];
    let mut qi = 0;
    while qi < queue.len() {
        let Job { from, p, dir, side, length, r, level, cont } = queue[qi];
        qi += 1;
        let l = pl.levels[level];
        let n = l.sections.max(1);
        let seg = length / n as f32;
        let (mut p, mut dir, mut side) = (p, dir, side);
        let mut secs: Vec<Sect> = Vec::with_capacity(n + 1);
        let mut prev = from;
        for i in 0..=n {
            let mut sr = r * (1.0 - l.taper * i as f32 / n as f32);
            if i == n && level == last { sr = sr.min(0.004); }
            let sr = sr.max(0.004);
            // (a child's first node is where it leaves its parent, the parent's nearest node its parent)
            let node = if i == 0 && cont { from as usize } else {
                nodes.push(Node { p, parent: prev, dir, r: sr, order: level as u8, limb: 0, scaffold: level <= 1 });
                nodes.len() - 1
            };
            prev = node as i32;
            secs.push(Sect { p, dir, side, r: sr, node });
            if i == n { break; }
            p = p + dir * seg;
            // turn at random, more on thin wood
            let gn = (1.0 / sr.max(1e-3).sqrt()).max(1.0) * l.gnarl * 0.25;
            let ax1 = side;
            let ax2 = dir.cross(side).norm();
            dir = dir.rot(ax1, rng.range(-gn, gn)).rot(ax2, rng.range(-gn, gn)).norm();
            side = side.rot(dir, l.twist);
            side = (side - dir * side.dot(dir)).norm();
            // towards the force, more as the wood thins
            if l.force > 0.0 {
                let step = l.force * (sp.trunk_r / sr).clamp(1.0, 40.0);
                dir = towards(dir, pl.force_dir, step).norm();
                side = (side - dir * side.dot(dir)).norm();
            }
            // a branch out of the crown goes no further (the trunk below the crown is not held to it)
            // (one heading in from below, as a limb does from the trunk, goes on)
            if level > 0 {
                let q = (p - crown_c).divv(crown_r);
                if q.len() > 1.08 && q.dot(dir.divv(crown_r)) > 0.0 { break; }
            }
        }
        let tail = secs.last().map(|s| (s.p, s.dir, s.side, s.r, s.node)).unwrap();
        if level < last {
            // the terminal shoot goes on (a broadleaf's), as long as the next level's branches
            // (a leader's own axis ends in a point; its branches still go on from their ends)
            if !(pl.leader && level == 0) {
                let nl = pl.levels[level + 1];
                let len = nl.length * rng.range(0.85, 1.1);
                let fit = exit(tail.0, tail.1, crown_c, crown_r * 1.05);
                if fit > 0.3 {
                    // (it goes on from the last node itself: one chain, no seam)
                    queue.push(Job { from: tail.4 as i32, p: tail.0, dir: tail.1, side: tail.2, length: len.min(fit * rng.range(0.9, 1.15)), r: tail.3, level: level + 1, cont: true });
                }
            }
            // the children, spread along and round it
            let nl = pl.levels[level + 1];
            let count = l.children;
            if count > 0 && secs.len() >= 2 {
                let off = rng.f();
                let mut slots: Vec<usize> = (0..count).collect();
                for k in (1..count).rev() { let j = rng.below(k + 1); slots.swap(k, j); }
                let step = (1.0 - l.start) / count as f32;
                for k in 0..count {
                    let t = (l.start + (k as f32 + rng.f()) * step).min(0.999);
                    let fi = t * (secs.len() - 1) as f32;
                    let si = (fi.floor() as usize).min(secs.len() - 2);
                    let a = fi - si as f32;
                    let (sa, sb) = (&secs[si], &secs[si + 1]);
                    let at = sa.p.lerp(sb.p, a);
                    let pd = sa.dir.lerp(sb.dir, a).norm();
                    let ps = (sa.side.lerp(sb.side, a) - pd * sa.side.lerp(sb.side, a).dot(pd)).norm();
                    let pr = sa.r + (sb.r - sa.r) * a;
                    let ang = TAU * (off + (slots[k] as f32 + rng.range(-0.5, 0.5)) / count as f32);
                    let out = ps.rot(pd, ang);
                    let cang = nl.angle * rng.range(0.85, 1.15);
                    let cd = (pd * cang.cos() + out * cang.sin()).norm();
                    let cs = (pd - cd * pd.dot(cd)).norm();
                    let mut len = nl.length * rng.range(0.75, 1.1);
                    if pl.leader && level == 0 { len *= (1.0 - t).max(0.15) * 1.6; }
                    // cut to the crown, with slack: the edge ragged, not clipped
                    let fit = exit(at, cd, crown_c, crown_r * 1.05);
                    if fit < 0.25 * len && level > 0 { continue; }
                    let len = len.min(fit * rng.range(0.85, 1.2));
                    let node = if a < 0.5 { sa.node } else { sb.node };
                    queue.push(Job { from: node as i32, p: at, dir: cd, side: cs, length: len, r: (pr * nl.radius).max(0.004), level: level + 1, cont: false });
                }
            }
        }
    }
    finish(nodes, sp, crown_c, crown_r)
}

/** kids, lobes (the cards' clumping: where each limb's shoots are), limb ids */
fn finish(mut nodes: Vec<Node>, sp: &Species, crown_c: V3, crown_r: V3) -> Tree {
    let mut kids: Vec<Vec<u32>> = vec![Vec::new(); nodes.len()];
    for i in 1..nodes.len() { kids[nodes[i].parent as usize].push(i as u32); }
    // ---- limb ids: every limb off the trunk its own, then big forks while there are ids; the rest ride with theirs
    let mut main = vec![u32::MAX; nodes.len()];
    for i in 0..nodes.len() {
        if let Some(&k) = kids[i].iter().max_by(|a, b| nodes[**a as usize].r.total_cmp(&nodes[**b as usize].r)) { main[i] = k; }
    }
    let mut starts: Vec<u32> = (1..nodes.len() as u32).filter(|&c| main[nodes[c as usize].parent as usize] != c).collect();
    starts.sort_by(|a, b| nodes[*b as usize].r.total_cmp(&nodes[*a as usize].r));
    let mut chain_id = vec![u8::MAX; nodes.len()];
    let mut c = 0usize;
    loop { chain_id[c] = 0; let m = main[c]; if m == u32::MAX { break; } c = m as usize; }
    // (the trunk's chain stops at the crown: above the first fork the leader is a limb of its own)
    let mut next = 1u8;
    let mut pending = starts.clone();
    let big = sp.trunk_r * 0.28;
    while !pending.is_empty() {
        let mut left = Vec::new();
        for &s in &pending {
            let p = nodes[s as usize].parent as usize;
            let pid = chain_id[p];
            if pid == u8::MAX { left.push(s); continue; }
            let id = if (pid == 0 || nodes[s as usize].r > big) && next < 32 { next += 1; next - 1 } else { pid };
            let mut c = s as usize;
            loop { chain_id[c] = id; let m = main[c]; if m == u32::MAX { break; } c = m as usize; }
        }
        if left.len() == pending.len() { break; }
        pending = left;
    }
    for (i, n) in nodes.iter_mut().enumerate() { n.limb = if chain_id[i] == u8::MAX { 0 } else { chain_id[i] }; }
    // ---- lobes: the shoots of each limb, as an ellipsoid round them
    let mut acc: Vec<(V3, V3, V3, u32)> = vec![(V3::default(), v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9), 0); 32];
    for (i, n) in nodes.iter().enumerate() {
        if !kids[i].is_empty() || n.order < 2 { continue; }
        let a = &mut acc[n.limb as usize];
        a.0 += n.p; a.1 = a.1.min(n.p); a.2 = a.2.max(n.p); a.3 += 1;
    }
    let mut lobes: Vec<Lobe> = acc.iter().filter(|a| a.3 >= 3).map(|a| {
        let c = a.0 * (1.0 / a.3 as f32);
        let r = ((a.2 - a.1) * 0.55).max(v3(0.6, 0.5, 0.6));
        Lobe { c, r }
    }).collect();
    if lobes.is_empty() { lobes.push(Lobe { c: crown_c, r: crown_r }); }
    let limbs = next;
    Tree { nodes, kids, lobes, crown_c, crown_r, limbs }
}
