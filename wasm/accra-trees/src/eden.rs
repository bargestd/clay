//! Eden Tree's trees for the game (Kobina, 11 Dec 2026: "convert the game's species" to the trees of the plant
//! playground). A species with a preset (tools/veg/plants/presets/accra_<species>_large.json, flattened as plants.ts
//! flat() does) is grown here by ez.rs and written in the game's own forms, so the game's shaders, wind, seasons,
//! impostors and levels take it as they took the old generator's:
//!   the crowns: a card a twig, not a leaf (a leaf a card was 2,160 to 10,500 cards a tree against the old ~300): its
//!     cell the playground's photo leaf laid out along a stem as ez.rs lays a twig's leaves (tools/veg/gametwigs.py,
//!     coded for the leaf shader), the card spanning the twig and facing out of the crown, bent out round it and
//!     ranked for thinning; near two crossed; mid and far one card on every third and every eighth of them, as the
//!     playground's LOD mid and far;
//!   the bark: whole tubes at the same three levels (the game's bark shader has no half tube), the foot and roots
//!     with them, each vertex on its limb (ez SkBranch limb) and with its tube's tiles round for the anti-tiling.
//! The tree is scaled to the slot's height in metres (species.rs), so the stands, collisions and impostors keep their
//! measures.
use crate::ez::{self, Opts, Q};
use crate::grow::Lobe;
use crate::math::{smoothstep, v3, Rng, V3, UP};
use crate::mesh::{canopy_cards, fruits, put_card, rank_and_order, Card, Mesh, Shade, KIND_TWIG};
use crate::paint::SpeciesCells;
use crate::species::Species;

pub struct Baked {
    pub near: Mesh, pub mid: Mesh, pub far: Mesh,
    pub tn: Mesh, pub tm: Mesh, pub tf: Mesh,
    /// the highest limb number used (the game sways limbs 1 to 31 apart)
    pub limbs: u8,
    /// metres: the tree's top, the clear trunk under the first branch
    pub height: f32, pub trunk_h: f32,
    /// the preset's own height (its units), and the scale to metres
    pub eden_h: f32, pub scale: f32,
}

fn p3(a: [f64; 3], k: f32) -> V3 { v3(a[0] as f32 * k, a[1] as f32 * k, a[2] as f32 * k) }

/// a crown: one card a twig (its leaves drawn on it, tools/veg/gametwigs.py), two crossed where `double`; where the
/// tree has more twigs than `most`, every nth twig, its card larger by the root of n so the crown keeps its fill
/// `top`: the canopy's top over the twigs (mesh.rs canopy_cards), in squares this wide
fn crown(sk: &ez::Skeleton, k: f32, share: f32, cells: &SpeciesCells, lobe: &Lobe, shade: &Shade, rng: &mut Rng, double: bool, most: usize, top: f32) -> (Mesh, Vec<Card>, usize) {
    let has: std::collections::HashSet<u32> = sk.leaves.iter().map(|l| l.twig).collect();
    // (a kind whose twig picture is mostly bare stem, small leaves along a long twig: the pine, its needles 9% of the
    // square and its stem 92% of the card. A card a twig is a thin line with a few tufts, and the tree read bare in the
    // game against the playground's full cone (11 Dec 2026). Its twigs wear the clump picture instead, a sprig of its
    // own leaves, up to four along each, as wide as its leaves reach both sides of the twig)
    let along = share > 0.8;
    let leaf = if sk.leaves.is_empty() { 0.1 } else { sk.leaves.iter().map(|l| l.size as f32).sum::<f32>() / sk.leaves.len() as f32 * k };
    let mut twigs: Vec<usize> = (0..sk.branches.len()).filter(|i| has.contains(&(*i as u32))).collect();
    twigs.sort_unstable();
    let every = twigs.len().div_ceil(most.max(1)).max(1);
    let grow = (every as f32).sqrt();
    let mut m = Mesh::default();
    let (mut info, mut ranges, mut cards) = (Vec::new(), Vec::new(), Vec::new());
    let mut used = 0;
    for &ti in twigs.iter().step_by(every) {
        used += 1;
        let b = &sk.branches[ti];
        let foot = p3(b.sections[0].origin, k);
        let tip = p3(b.sections.last().unwrap().origin, k);
        let s = (tip - foot).norm();
        let h = ((tip - foot).len() / share.max(0.1)) * grow;
        let centre = foot + s * (h * 0.5);
        let out = (centre - lobe.c).divv(lobe.r).norm();
        let pref = (out + UP * 0.6).norm();
        let mut t = s.cross(pref);
        if t.len() < 0.1 { t = s.perp(); }
        let t = t.norm().rot(s, rng.range(-0.5, 0.5));
        let ex = shade.exposure(centre, 0.07);
        let which = rng.below(2);
        let (mirror, var) = (rng.f() < 0.5, rng.f());
        let limb = b.limb.min(31);
        let kind = limb | (KIND_TWIG + ((which as u8) << 5));
        let turns: &[f32] = if double { &[0.0, std::f32::consts::FRAC_PI_2] } else { &[0.0] };
        if along {
            let len = (tip - foot).len();
            let c = leaf * 3.0 * grow;
            let n = ((len / (c * 0.6)).round() as usize).clamp(1, 4);
            for j in 0..n {
                let at = foot + s * (len * (j as f32 + 0.5) / n as f32);
                let ex = shade.exposure(at, 0.07);
                let tj = t.rot(s, rng.range(-0.6, 0.6));
                for &a in turns {
                    let (tri, r) = put_card(&mut m, &cells.clump, at, tj.rot(s, a), s, c, c, rng.f() < 0.5, true, lobe, 0.6, ex, rng.f(), limb);
                    info.push((tri, ex));
                    ranges.push(r);
                }
                cards.push(Card { centre: at, ex, limb });
            }
            continue;
        }
        for &a in turns {
            let tt = t.rot(s, a);
            let (tri, r) = put_card(&mut m, &cells.twigs[which], foot, tt, s, h, h, mirror, false, lobe, 0.6, ex, var, kind);
            info.push((tri, ex));
            ranges.push(r);
        }
        cards.push(Card { centre, ex, limb });
    }
    canopy_cards(&mut m, &mut info, &mut ranges, &cards, lobe, &cells.clump, top, rng);
    m.rank = vec![0.0; m.pos.len()];
    rank_and_order(&mut m, &info, &ranges);
    (m, cards, used)
}

/// the bark at one of the playground's levels, as the game's tubes
fn tubes(sk: &ez::Skeleton, op: &Opts, lod: usize, k: f32, shade: &Shade) -> Mesh {
    let mut l = op.at_lod(lod);
    // (the far rung, as the old trees' far: the trunk and its thickest limbs, no lobes or roots at its foot)
    if lod == 2 { l = l.with(ez::OPT_MIN_R, 0.35 * op.get(ez::OPT_RADIUS)).with(ez::OPT_ROOTS, 0.0).with(ez::OPT_LOBE_AMP, 0.0); }
    // (the near rung without the leaf-bearing twigs, whose stems are on their cards, and at three quarters of the
    // playground's sides: with every twig a tube and every side it was 1.27 times the old trees' near bark and 0.5 to
    // 0.9 ms more where many near trees stand, 11 Dec 2026)
    if lod == 0 { l = l.with(ez::OPT_SEGMENT_FACTOR, 0.75); }
    let levels = op.get(ez::OPT_LEVELS) as usize;
    let bare;
    let sk = if lod == 0 && levels > 0 {
        bare = ez::Skeleton { leaves: Vec::new(), branches: sk.branches.iter().filter(|b| b.level < levels).map(|b| ez::SkBranch {
            sections: b.sections.clone(), segments: b.segments, base_radius: b.base_radius, level: b.level, limb: b.limb }).collect() };
        &bare
    } else { sk };
    let o = ez::bark(sk, &l);
    let mut m = Mesh::default();
    let n = o.pos.len() / 3;
    for i in 0..n {
        let p = v3(o.pos[i * 3] * k, o.pos[i * 3 + 1] * k, o.pos[i * 3 + 2] * k);
        m.pos.push(p);
        m.nrm.push(v3(o.nrm[i * 3], o.nrm[i * 3 + 1], o.nrm[i * 3 + 2]).norm());
        // (u moved up by one whole wrap, the same bark: ez.rs's u runs from -wraps/2, and the game's bark shader wraps its
        // hex cells' numbers with %, which GLSL leaves undefined for a negative number; v likewise kept above 0)
        m.uv.push([o.uv[i * 2] + o.wrap[i], o.uv[i * 2 + 1] + 1.0]);
        let ao = (0.6 + 0.4 * smoothstep(-0.3, 1.6, p.y)) * (0.55 + 0.45 * shade.exposure(p, 0.06));
        m.a.push([ao, o.limb[i] as f32, o.wrap[i]]);
        m.card.push(V3::default());
        m.rank.push(0.0);
    }
    m.idx = o.idx;
    m
}

/// a species grown from its preset's options (ez OPT_* order) and made `height` metres tall
/// `share`: the stem's length over a twig card's height (gametwigs.py prints it)
pub fn bake(opts: &[f32], height: f32, share: f32, sp: &Species, cells: &SpeciesCells) -> Baked {
    // (whole tubes: the game's bark shader turns no half tube to the eye)
    let op = Opts::new(opts).with(ez::OPT_HALF, 0.0);
    let sk = ez::skeleton(&op);
    let eden_h = ez::bounds(&sk)[0].max(1e-3);
    let k = height / eden_h;
    // the crown's ellipsoid, from the leaves' middles
    let mids: Vec<V3> = sk.leaves.iter().map(|l| {
        let up = Q::euler(l.orient).rot([0.0, 1.0, 0.0]);
        p3(l.origin, k) + v3(up[0] as f32, up[1] as f32, up[2] as f32) * (l.size as f32 * k * 0.5)
    }).collect();
    let (mut lo, mut hi) = (v3(1e9, 1e9, 1e9), v3(-1e9, -1e9, -1e9));
    for p in &mids { lo = lo.min(*p); hi = hi.max(*p); }
    let lobe = Lobe { c: (lo + hi) * 0.5, r: ((hi - lo) * 0.5).max(v3(0.5, 0.5, 0.5)) };
    // (the shade from the twigs' middles, a point a twig as the old crowns had a point a card: its exposure counts
    // what lies between a card and the sky by that density, and a point a leaf would bury every card)
    let twig_mids: Vec<V3> = {
        let has: std::collections::HashSet<u32> = sk.leaves.iter().map(|l| l.twig).collect();
        sk.branches.iter().enumerate().filter(|(i, _)| has.contains(&(*i as u32)))
            .map(|(_, b)| (p3(b.sections[0].origin, k) + p3(b.sections.last().unwrap().origin, k)) * 0.5).collect()
    };
    let shade = Shade::new(&twig_mids);
    let mut rng = Rng::new(sp.seed * 7 + 1);
    // (near: the twigs crossed, at most 320 of them)
    let double = op.get(ez::OPT_LEAF_DOUBLE) > 0.5;
    // (the canopy's top, Kobina 11 Dec 2026: "fuller branch cover when looking from above ... and still maintain ground
    // level naturalistic look": cards lying over the crown's top, in squares a quarter of its radius near, a half mid,
    // all of it far; from the street they are edge on, above the limbs)
    let rr = lobe.r.x.max(lobe.r.z);
    let (mut near, cards, twigs) = crown(&sk, k, share, cells, &lobe, &shade, &mut rng, double, 320, rr / 4.2);
    fruits(&mut near, sp, cells, &cards, &mut rng);
    // (mid and far as the playground's LOD mid and far, Kobina 11 Dec 2026: "I want to see the tree as I see them in the
    // playground": every third and every eighth of the near's twigs, one card each, larger by the root of the stride.
    // They were the old crowns' clumps (a round picture of a dozen twigs, two crossed, one facing the sky, 18 to 27 a
    // tree mid and 6 far), which read as pale discs from the air and at a few hundred metres)
    let n = twigs;
    let (mid, _, _) = crown(&sk, k, share, cells, &lobe, &shade, &mut rng, false, (n / 3).max(12), rr / 2.0);
    let (far, _, _) = crown(&sk, k, share, cells, &lobe, &shade, &mut rng, false, (n / 8).max(6), rr / 1.2);
    let (tn, tm, tf) = (tubes(&sk, &op, 0, k, &shade), tubes(&sk, &op, 1, k, &shade), tubes(&sk, &op, 2, k, &shade));
    let limbs = sk.branches.iter().map(|b| b.limb).max().unwrap_or(0);
    // (the clear trunk: up to the lowest of the trunk's own branches)
    let trunk_h = sk.branches.iter().filter(|b| b.level == 1).map(|b| b.sections[0].origin[1] as f32 * k).fold(f32::MAX, f32::min);
    let top = near.pos.iter().chain(tn.pos.iter()).map(|p| p.y).fold(0.0, f32::max);
    Baked { near, mid, far, tn, tm, tf, limbs, height: top, trunk_h: if trunk_h < f32::MAX { trunk_h } else { height * 0.3 }, eden_h, scale: k }
}
