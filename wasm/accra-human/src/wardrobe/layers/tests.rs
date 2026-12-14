//! E1–E3 on hm08 and garments made from it: two sheets of the skin offset (a cloth's inner and outer side), one
//! garment over another.

use super::*;
use crate::wardrobe::body::tests::read;
use crate::wardrobe::body::region_index;
use crate::wardrobe::fit::{self, Bound, Garment, Scratch};
use crate::wardrobe::format;
use crate::wardrobe::geom::frame::vertex_frames;
use crate::wardrobe::geom::tests::hm08;

struct World {
    body: Vec<f32>,
    tris: Vec<[u32; 3]>,
    cage: Cage,
    topo: CageTopo,
    skin: Surface,
}

fn world() -> World {
    let (body, tris) = hm08();
    let cage = Cage::read(&read("cage.bin")).unwrap();
    let topo = CageTopo::of(&cage);
    let skin = Surface::new(&body, &tris, &cage);
    World { body, tris, cage, topo, skin }
}

fn region_of(w: &World, v: usize) -> u8 {
    w.cage.region[w.cage.map_tri[v] as usize]
}

/// the skin's triangles whose corners `keep` takes, offset along the normals by `off` and again by `off + thick`: a
/// cloth's two sides as one garment
fn sheets(w: &World, keep: impl Fn(usize) -> bool, off: f32, thick: f32) -> (Vec<f32>, Vec<[u32; 3]>) {
    let mut frames = Vec::new();
    vertex_frames(&w.body, &w.tris, &mut frames);
    let (mut pos, mut tris) = (Vec::new(), Vec::new());
    for d in [off, off + thick] {
        let mut map = vec![u32::MAX; w.body.len() / 3];
        for t in &w.tris {
            if !t.iter().all(|&v| keep(v as usize)) {
                continue;
            }
            let mut nt = [0u32; 3];
            for k in 0..3 {
                let v = t[k] as usize;
                if map[v] == u32::MAX {
                    map[v] = (pos.len() / 3) as u32;
                    pos.extend_from_slice(&mad(get(&w.body, v), frames[v].n, d));
                }
                nt[k] = map[v];
            }
            tris.push(nt);
        }
    }
    (pos, tris)
}

/// a garment of `sheets`, bound on hm08
fn garment(w: &World, keep: impl Fn(usize) -> bool, binds: &[&str], off: f32, thick: f32, template: &str) -> (Garment, Bound) {
    let (pos, tris) = sheets(w, keep, off, thick);
    let reg = format::registry();
    let binds: Vec<String> = binds.iter().map(|s| s.to_string()).collect();
    let g = Garment::new(&pos, tris, vec![0; pos.len() / 3], &[], &[], *reg.template(template).unwrap(), &binds, reg.fit.clone()).unwrap();
    let (b, _) = fit::bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    (g, b)
}

/// a top's torso: down to a hem 0.95 m up (hm08's crotch is at 0.8 m, where two sheets offset into the crease cross)
fn torso(w: &World) -> impl Fn(usize) -> bool + '_ {
    let r = region_index("torso").unwrap();
    move |v| region_of(w, v) == r && get(&w.body, v)[1] > 0.95
}

/// a fit on hm08 itself, raised by `lift` (none: plain)
fn fitted(w: &World, g: &Garment, b: &Bound, lift: &[f32]) -> Vec<f32> {
    let (mut out, mut sc) = (Vec::new(), Scratch::default());
    if lift.is_empty() {
        fit::fit(g, b, &w.cage, &w.topo, &w.body, Some(&w.skin), &mut out, &mut sc);
    } else {
        fit::fit_raised(g, b, &w.cage, &w.topo, &w.body, lift, Some(&w.skin), None, &mut out, &mut sc);
    }
    out
}

/// the share of `above`'s measured vertices inside `below` (bound as `bb`), and how many were measured
fn inside(w: &World, below: &[f32], below_tris: &[[u32; 3]], bb: &Bound, above: &[f32], b: &Bound) -> (f32, usize) {
    let bvh = Bvh::new(below, below_tris);
    let c = clearance(&w.skin, &bvh, &region_masks(below_tris, &bb.region), above, &b.region);
    let measured: Vec<f32> = c.into_iter().filter(|x| !x.is_nan()).collect();
    (measured.iter().filter(|&&x| x < 0.0).count() as f32 / measured.len().max(1) as f32, measured.len())
}

#[test]
fn the_heights_read_both_sides_of_the_cloth() {
    let w = world();
    let (g, b) = garment(&w, torso(&w), &["torso"], 0.006, 0.003, "regular");
    let at = body_cage(&w.cage, &w.topo, &w.body);
    let h = heights(&b.binding, &w.topo, &at, &fitted(&w, &g, &b, &[]), &[]);
    assert_eq!(h.covered, cover(&b.binding, &w.topo, w.cage.vertices()));
    // every covered cage vertex is the torso's or next to it, and the head's are not covered
    let torso_r = region_index("torso").unwrap();
    let (mut n, mut near) = (0, 0);
    for x in 0..w.cage.vertices() {
        if !h.covered[x] {
            continue;
        }
        n += 1;
        assert!(h.inner[x] <= h.outer[x]);
        // the cage vertex's own skin is where the cloth's height is measured from, give or take its curvature
        if region_of(&w, w.cage.vertex[x] as usize) == torso_r && (h.inner[x] - 0.006).abs() < 0.006 && (h.outer[x] - 0.009).abs() < 0.006 {
            near += 1;
        }
    }
    assert!(n > 100 && near as f32 > 0.8 * n as f32, "{near} of {n}");
    let scalp = region_index("scalp").unwrap();
    assert!((0..w.cage.vertices()).all(|x| region_of(&w, w.cage.vertex[x] as usize) != scalp || !h.covered[x]));
}

/// the stack after `g` (bound as `b`) is put on at `pos`
fn worn(w: &World, b: &Bound, pos: &[f32]) -> Field {
    let at = body_cage(&w.cage, &w.topo, &w.body);
    let mut f = Field::new(&w.cage, &w.topo, &at, &w.body);
    f.add(&b.binding, &w.topo, &at, pos, &[]);
    f
}

/// E2 as fit_over does it: the needs over `below`, the cage lifted by them, the fit on it, the push-out
fn fit_over(w: &World, g: &Garment, b: &Bound, below: &Field) -> (Vec<f32>, Vec<f32>, PushStats) {
    let at = body_cage(&w.cage, &w.topo, &w.body);
    let plain = fitted(w, g, b, &[]);
    let need = needs(below, &b.binding, &w.topo, &at, &plain, g.template.epsilon, &[], None, &[]);
    let l = cage_lift(&b.binding, &w.topo, w.cage.vertices(), &need, 2);
    let mut out = if l.iter().any(|&x| x > 0.0) { fitted(w, g, b, &l) } else { plain };
    let st = push_out(below, &b.binding, &w.topo, &at, &mut out, &g.adj, PUSH_GAP, &[], &[]);
    (out, l, st)
}

#[test]
fn a_garment_made_inside_the_one_under_it_is_raised_clear_of_it() {
    let w = world();
    let (shirt, sb) = garment(&w, torso(&w), &["torso"], 0.005, 0.0025, "regular");
    // a jumper modelled on the bare body, 4 mm off it: inside the shirt
    let (jumper, jb) = garment(&w, torso(&w), &["torso"], 0.004, 0.003, "regular");
    let s = fitted(&w, &shirt, &sb, &[]);
    let below = worn(&w, &sb, &s);
    let (before, n) = inside(&w, &s, &shirt.tris, &sb, &fitted(&w, &jumper, &jb, &[]), &jb);
    assert!(before > 0.5 && n > 1000, "{before} of {n}");
    let (over, l, st) = fit_over(&w, &jumper, &jb, &below);
    let (after, n) = inside(&w, &s, &shirt.tris, &sb, &over, &jb);
    assert!(after < 0.005 && n > 1000, "{after} of {n}");
    // it rose by about what was needed: the shirt's 7.5 mm and its own ε, less its own 4 mm (the middle of the cage
    // vertices it lifted; more where the torso curves in, and at its borders)
    let mut up: Vec<f32> = l.iter().copied().filter(|&x| x > 0.0).collect();
    up.sort_by(f32::total_cmp);
    let (mid, most) = (up[up.len() / 2], up[up.len() - 1]);
    assert!((0.007..0.011).contains(&mid) && most < 0.02, "{mid} {most}");
    assert!(st.most < 0.004, "{st:?}");
}

#[test]
fn a_garment_already_clear_of_the_one_under_it_barely_moves() {
    let w = world();
    let (shirt, sb) = garment(&w, torso(&w), &["torso"], 0.005, 0.0025, "regular");
    let (coat, cb) = garment(&w, torso(&w), &["torso"], 0.03, 0.004, "regular");
    let below = worn(&w, &sb, &fitted(&w, &shirt, &sb, &[]));
    let plain = fitted(&w, &coat, &cb, &[]);
    let (over, l, st) = fit_over(&w, &coat, &cb, &below);
    // only at the torso's border, where a cage triangle spans two regions and the cloth's edge is read against cells
    // round it: a few millimetres, and nowhere else
    assert!(l.iter().all(|&x| x < 0.005), "{}", l.iter().fold(0.0f32, |m, &x| m.max(x)));
    assert!(l.iter().filter(|&&x| x > 0.0).count() < w.cage.vertices() / 10);
    assert!(st.most < 0.005, "{st:?}");
    let moved = plain.iter().zip(&over).fold(0.0f32, |m, (a, b)| m.max((a - b).abs()));
    assert!(moved < 0.005, "{moved}");
}

#[test]
fn the_lift_spreads_but_never_falls_below_the_need() {
    let w = world();
    let cv = w.cage.vertices();
    let mut need = vec![0.0; cv];
    need[100] = 0.02;
    let l = spread(&need, &w.topo.adj, 3);
    assert!((l[100] - 0.02).abs() < 1e-6);
    let nb = w.topo.adj.neighbours(100);
    assert!(nb.iter().all(|&y| l[y as usize] > 0.0 && l[y as usize] < l[100]));
    assert!(l.iter().all(|&x| (0.0..=0.02 + 1e-6).contains(&x)));
    // nothing needed, nothing lifted
    assert!(spread(&vec![0.0; cv], &w.topo.adj, 3).iter().all(|&x| x == 0.0));
}

#[test]
fn the_push_out_clears_what_the_lift_left_and_spares_what_is_hidden() {
    let w = world();
    let (shirt, sb) = garment(&w, torso(&w), &["torso"], 0.005, 0.0025, "regular");
    let (jumper, jb) = garment(&w, torso(&w), &["torso"], 0.004, 0.003, "regular");
    let s = fitted(&w, &shirt, &sb, &[]);
    let below = worn(&w, &sb, &s);
    let mut p = fitted(&w, &jumper, &jb, &[]);
    // the lower half of the jumper hidden (a tucked top's): it stays where it is
    let skip: Vec<bool> = (0..jumper.vertices()).map(|v| get(&jumper.rest, v)[1] < 1.15).collect();
    let before = p.clone();
    let st = push_out(&below, &jb.binding, &w.topo, &body_cage(&w.cage, &w.topo, &w.body), &mut p, &jumper.adj, PUSH_GAP, &skip, &[]);
    assert!(st.pushed > 500, "{st:?}");
    assert!((0..jumper.vertices()).all(|v| !skip[v] || get(&p, v) == get(&before, v)));
    let c = clearance(&w.skin, &Bvh::new(&s, &shirt.tris), &region_masks(&shirt.tris, &sb.region), &p, &jb.region);
    let shown: Vec<f32> = (0..jumper.vertices()).filter(|&v| !skip[v] && !c[v].is_nan()).map(|v| c[v]).collect();
    // by the measure's own lines (the skin's normals, not the planes'), within §14's 0.5 %
    let bad = shown.iter().filter(|&&x| x < 0.0).count();
    assert!(shown.len() > 500 && (bad as f32) < 0.005 * shown.len() as f32, "{bad} of {}", shown.len());
}

#[test]
fn a_tucked_top_is_hidden_inside_the_bottom_and_nowhere_above_it() {
    let w = world();
    let t = region_index("torso").unwrap();
    let waist = 1.0;
    let (top, tb) = garment(&w, |v| region_of(&w, v) == t && get(&w.body, v)[1] > 0.85, &["torso"], 0.005, 0.0025, "regular");
    // the bottom's body hide mask: the skin below its waistband, less a 1.5 cm margin (Phase F's)
    let covered: Vec<bool> = (0..w.body.len() / 3).map(|v| get(&w.body, v)[1] < waist - 0.015).collect();
    let m = tucked(&top.rest, &top.tris, &tb.region, &w.skin, &w.tris, &crate::wardrobe::hide::pack(&covered));
    let hidden: Vec<usize> = (0..top.tris.len()).filter(|&i| m[i / 32] >> (i % 32) & 1 == 1).collect();
    assert!(hidden.len() > 100, "{}", hidden.len());
    // all below the waistband, past its margin (give or take a skin triangle and the cloth's slant)
    let highest = hidden.iter().flat_map(|&i| top.tris[i]).map(|v| get(&top.rest, v as usize)[1]).fold(f32::MIN, f32::max);
    assert!(highest < waist, "{highest}");
    // and most of what is well under the waist is hidden
    let low = |i: usize| top.tris[i].iter().all(|&v| get(&top.rest, v as usize)[1] < waist - 0.04);
    let (n, h) = ((0..top.tris.len()).filter(|&i| low(i)).count(), hidden.iter().filter(|&&i| low(i)).count());
    assert!(h as f32 > 0.9 * n as f32, "{h} of {n}");
    // what it hides is left off the stack, and only that
    let skip = hidden_vertices(&top.tris, &m, top.vertices());
    assert!(skip.iter().any(|&x| x) && (0..top.vertices()).all(|v| !skip[v] || get(&top.rest, v)[1] < waist));
    assert!(hidden_vertices(&top.tris, &[], top.vertices()).is_empty());
}

#[test]
fn the_cages_hold_the_garment_between_them() {
    let w = world();
    let (g, b) = garment(&w, torso(&w), &["torso"], 0.006, 0.003, "regular");
    let at = body_cage(&w.cage, &w.topo, &w.body);
    let h = heights(&b.binding, &w.topo, &at, &fitted(&w, &g, &b, &[]), &[]);
    let (inner, outer) = cages(&at, &w.topo, &h, 0.005);
    let nrm = cage_normals(&at.pos, &w.topo.tris);
    for (x, n) in nrm.iter().enumerate() {
        let (p, i, o) = (get(&at.pos, x), get(&inner, x), get(&outer, x));
        if h.covered[x] {
            assert!(dot(sub(o, i), *n) >= 0.005 - 1e-6);
        } else {
            assert_eq!((i, o), (p, p));
        }
    }
}

/// 29 Nov 2026 (the police uniform's untucked shirts): a top whose hem hangs down over the thighs, which a top doesn't
/// bind, is anchored on the hip's triangles past their edge. Over trousers its hem is neither lifted by what the field
/// holds at the hip nor swung on the lifted triangles' frames: it hangs where the fit alone puts it, moved with them
#[test]
fn a_hem_hanging_over_regions_it_does_not_bind_hangs_where_it_fits() {
    let w = world();
    let (torso_r, l, r) = (region_index("torso").unwrap(), region_index("thigh.L").unwrap(), region_index("thigh.R").unwrap());
    // a long top: the torso from the waist up and the thighs' outer half down to 0.66 m, 2 cm off the skin
    let long = |v: usize| {
        let p = get(&w.body, v);
        let g = region_of(&w, v);
        (g == torso_r && p[1] > 0.95) || ((g == l || g == r) && p[1] > 0.66 && p[0].abs() > 0.09)
    };
    let top_binds = ["neck", "torso", "upperArm.L", "upperArm.R"];
    let (top, tb) = garment(&w, long, &top_binds, 0.02, 0.003, "regular");
    // trousers under it, 6 mm off the skin from below the waist
    let low = |v: usize| {
        let g = region_of(&w, v);
        (g == torso_r || g == l || g == r) && get(&w.body, v)[1] < 1.05
    };
    let (trousers, sb) = garment(&w, low, &["torso", "thigh.L", "thigh.R"], 0.006, 0.003, "regular");
    let below = worn(&w, &sb, &fitted(&w, &trousers, &sb, &[]));
    let at = body_cage(&w.cage, &w.topo, &w.body);
    let plain = fitted(&w, &top, &tb, &[]);
    let hang = hanging(&tb.binding, &w.topo, &at, &plain, &w.skin, top.regions);
    // the hang is the thighs' cloth alone (none of a torso-only top's)
    let on_thigh = |p: V3| w.skin.sdf.signed(p, HANG_REACH).is_some_and(|(_, q)| [l, r].contains(&w.skin.region[q.tri as usize]));
    let hung = (0..plain.len() / 3).filter(|&v| hang[v] > 0.0).count();
    assert!(hung > 50, "{hung}");
    let off: Vec<String> = (0..plain.len() / 3).filter(|&v| hang[v] > 0.0 && !on_thigh(get(&plain, v))).map(|v| { let p = get(&plain, v); format!("{:?}@{:.2},{:.2},{:.2} w{:.2}", w.skin.sdf.signed(p, HANG_REACH).map(|(_, q)| crate::wardrobe::body::REGIONS[w.skin.region[q.tri as usize] as usize]), p[0], p[1], p[2], hang[v]) }).collect();
    assert!(off.is_empty(), "{hung} hung, {} not over the thighs: {}", off.len(), off.iter().take(8).cloned().collect::<Vec<_>>().join(" "));
    let (shirt, shb) = garment(&w, torso(&w), &top_binds, 0.02, 0.003, "regular");
    assert!(hanging(&shb.binding, &w.topo, &at, &fitted(&w, &shirt, &shb, &[]), &w.skin, shirt.regions).is_empty());
    // the binding's own (the refit's, at rest on the authoring body): the long top's hem, none of the shirt's nor of
    // the trousers' (they bind the thighs); and on the authoring body the refit's carry of it changes nothing
    assert!(tb.hang.iter().filter(|&&x| x > 0.0).count() > 50);
    assert!(shb.hang.is_empty() && sb.hang.is_empty());
    let unhung = Bound { hang: Vec::new(), ..tb.clone() };
    let d = plain.iter().zip(&fitted(&w, &top, &unhung, &[])).fold(0.0f32, |m, (a, b)| m.max((a - b).abs()));
    assert!(d < 1e-5, "the carry moved the top on its own body by {d} m");
    // fit_over's steps: the hang left by the needs, held after the raised fit, left by the push-out
    let need = needs(&below, &tb.binding, &w.topo, &at, &plain, top.template.epsilon, &[], None, &hang);
    let lift = cage_lift(&tb.binding, &w.topo, w.cage.vertices(), &need, 2);
    let mut out = if lift.iter().any(|&x| x > 0.0) { fitted(&w, &top, &tb, &lift) } else { plain.clone() };
    hold_hanging(&tb.binding, &w.topo, &at, &lift, &hang, &plain, &mut out);
    push_out(&below, &tb.binding, &w.topo, &at, &mut out, &top.adj, PUSH_GAP, &[], &hang);
    let most = lift.iter().fold(0.0f32, |m, &x| m.max(x));
    for v in (0..plain.len() / 3).filter(|&v| hang[v] >= 1.0) {
        let moved = len(sub(get(&out, v), get(&plain, v)));
        assert!(moved <= most + 0.002, "a hung vertex moved {moved} m, the lift {most} m");
    }
}

/// Adam at scale, item 8b (14 Dec 2026): the clearance from below carries a garment made inside the one under it out
/// past every drawn vertex of it, its two sides together (the shells keep their thickness), and leaves a garment
/// already clear where it is
#[test]
fn the_clearance_from_below_clears_every_lower_vertex_and_keeps_the_cloth_whole() {
    let w = world();
    let (lg, lb) = garment(&w, torso(&w), &["torso"], 0.010, 0.002, "regular");
    let mut below = Below::default();
    below.add(&lg.rest, &lg.tris, &lb.region, &[]);
    let (ug, ub) = garment(&w, torso(&w), &["torso"], 0.006, 0.003, "regular");
    let mut pos = ug.rest.clone();
    let st = clear_below(&w.skin, &below, &mut pos, &ug.tris, &[], &ub.region, PUSH_GAP, &[]);
    assert!(st.pushed as usize > pos.len() / 3 / 2, "{st:?}");
    // nothing left for it to do
    let again = clear_below(&w.skin, &below, &mut pos.clone(), &ug.tris, &[], &ub.region, PUSH_GAP, &[]);
    assert!(again.most < 0.0005, "{again:?}");
    // the two sides (sheets' order: the inner side's vertices, then the outer's, one for one) still about 3 mm apart
    let half = pos.len() / 6;
    let apart: Vec<f32> = (0..half).map(|v| len2(sub(get(&pos, v + half), get(&pos, v))).sqrt()).collect();
    let kept = apart.iter().filter(|&&d| (d - 0.003).abs() < 0.0015).count();
    assert!(kept as f32 > 0.95 * half as f32, "{kept} of {half} sides 1.5 to 4.5 mm apart");
    // one already clear stays as it is
    let (cg, cb) = garment(&w, torso(&w), &["torso"], 0.016, 0.003, "regular");
    let mut clear = cg.rest.clone();
    let none = clear_below(&w.skin, &below, &mut clear, &cg.tris, &[], &cb.region, PUSH_GAP, &[]);
    assert_eq!(none.pushed, 0);
    assert_eq!(clear, cg.rest);
}
