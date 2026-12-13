//! From a DNA's parameters to target weights, and from weights to positions.
//!
//! **Macros** (sex, age, muscle, weight, height, the proportions balance, breast size and firmness) are multilinear:
//! a macro target's weight is the product of its factors' weights. Per axis:
//! - gender: female 1 - s, male s;
//! - muscle, weight, cup, firmness (min, average, max): below 0.5, min 1 - 2x and average 2x; above, average 2 - 2x
//!   and max 2x - 1;
//! - proportions (uncommon, ideal) and height (min, max): no middle target, so 0.5 is neutral and each side fades in;
//! - age: a point u on the path baby (0), child (1), young (2), old (3), linear between neighbours; u < 0 runs past
//!   baby for a newborn. u comes from the age in years through the calibration's anchors (tools/human/calibrate_age.py),
//!   separately per gender, so a male target follows the male growth curve.
//!
//! **Stature** is set, not left to the shapes: crown-to-sole and crown-to-menton are linear in the weights (fixed
//! landmark vertices), so the bake measures the macro body's stature S0, picks the height targets' weight so the
//! unscaled stature is S0 · (1 + sd · z) (z the DNA's height as a z-score), then scales the whole body about the floor
//! by median(age, sex) / S0. A tall person gets the height targets' longer legs, and every age gets its median size.
//!
//! **Identity** (the body's proportion and regional controls, the face's presets and blends) is stored age-invariant
//! (PROMPT.md §3) and scaled here with the person: body controls by the macro body's stature over the base's, face
//! controls by its head height over the base's, so a face keeps its shape at any age, smaller in a smaller head.
//!
//! Weights are computed without touching geometry, so the affected set of a control (ADR-0001) is the same function
//! at two values. Every sum runs in a fixed order (targets by global id, vertices by index); no fused multiply-add.

use crate::dna::Params;
use crate::pack::{Axis, ControlKind, Group, Pack, AXES, NO_FACTOR};
use crate::schema::FACE_REGIONS;

/// MakeHuman's age shapes' weights at u (tools/human/calibrate_age.py's age_weights)
pub fn age_weights(u: f32) -> [f32; 4] {
    if u <= 1.0 {
        [1.0 - u, u, 0.0, 0.0]
    } else if u <= 2.0 {
        [0.0, 2.0 - u, u - 1.0, 0.0]
    } else {
        [0.0, 0.0, 3.0 - u, u - 2.0]
    }
}

/// min, average, max
pub fn three(x: f32) -> [f32; 3] {
    let x = x.clamp(0.0, 1.0);
    if x < 0.5 {
        [1.0 - 2.0 * x, 2.0 * x, 0.0]
    } else {
        [0.0, 2.0 - 2.0 * x, 2.0 * x - 1.0]
    }
}

/// min, average, max past the ends: below 0 and above 1 the nearest pair's line carried on (x clamped to -0.5..1.5)
pub fn three_past(x: f32) -> [f32; 3] {
    let x = x.clamp(-0.5, 1.5);
    if x < 0.5 {
        [1.0 - 2.0 * x, 2.0 * x, 0.0]
    } else {
        [0.0, 2.0 - 2.0 * x, 2.0 * x - 1.0]
    }
}

/// the low and the high side, neutral at 0.5
pub fn two(x: f32) -> [f32; 2] {
    let x = x.clamp(0.0, 1.0);
    if x < 0.5 {
        [1.0 - 2.0 * x, 0.0]
    } else {
        [0.0, 2.0 * x - 1.0]
    }
}

/// u and median stature (m) at an age, linear between the anchors, held at the ends
pub fn at_age(anchors: &[crate::pack::Anchor], years: f32) -> (f32, f32) {
    let first = anchors[0];
    if years <= first.years {
        return (first.u, first.stature_m);
    }
    for w in anchors.windows(2) {
        let (a, b) = (w[0], w[1]);
        if years <= b.years {
            let t = (years - a.years) / (b.years - a.years);
            return (a.u + (b.u - a.u) * t, a.stature_m + (b.stature_m - a.stature_m) * t);
        }
    }
    let last = anchors[anchors.len() - 1];
    (last.u, last.stature_m)
}

/// names in the DNA's records that are macro axes, not targets
pub const BALANCE: &str = "proportions/balance";
pub const BREAST_SIZE: &str = "breast/size";
pub const BREAST_FIRMNESS: &str = "breast/firmness";
/// the cup's and the firmness's own ranges: past MakeHuman's largest cup to 1.6, and below its least firm to -1.5 (a
/// longer, lower bust), each the targets' shape carried on beyond its last target (further, the underside folds)
pub const CUP_RANGE: (f32, f32) = (-1.0, 1.6);
pub const FIRMNESS_RANGE: (f32, f32) = (-1.5, 1.0);
/// the controls that run past 1: the targets' shape carried on, for the fuller busts and seats the editor offers and
/// the lips' marked cupid's bow (LIP_REACH); every other control keeps to -1..1 (one-sided ones to 0..1)
pub const EXTENDED: &[(&str, f32, f32)] =
    &[("breast/breast-volume-vert", -1.0, 2.0), ("buttocks/buttocks-volume", -1.0, 2.0), ("mouth/mouth-cupidsbow", -1.0, 2.0)];
/// the lips' settings (DNA face.lips, dna.rs LIP_FIELDS' order) and the face controls each drives: MakeHuman's lip
/// targets, the jaw's prognathism for the bite (its target moves the lower lip, the chin and the jaw ±7 mm), the
/// philtrum's volume for its groove (Kobina, 21 Nov 2026: "philtrum has no depth setting"; its +1 sets the midline back
/// 2.5 mm between the columns, its -1 fills it 2.3 mm) and the cupid's bow (its +1 lifts the peaks 3 mm and dips the
/// middle 1 mm; the face's sculpt could not: its landmarks reach the identity's broad shapes only)
pub const LIP_CONTROLS: [&str; 7] = [
    "mouth/mouth-upperlip-volume",
    "mouth/mouth-upperlip-height",
    "mouth/mouth-lowerlip-volume",
    "mouth/mouth-lowerlip-height",
    "chin/chin-prognathism",
    "mouth/mouth-philtrum-volume",
    "mouth/mouth-cupidsbow",
];
/// where each lip setting's 0 sits on its control: a normal bite (Kobina, 20 Nov 2026: "the lower lip is bigger than
/// the upper one (an underbite) ... let's make the default a normal bite"). hm08's own lips are the lower the fuller
/// and as far out as the upper; here the upper lip is a little fuller and stands ahead of the lower, which sits just
/// behind it, the jaw a millimetre back, and the philtrum grooved a millimetre between its columns (hm08's is all but
/// flat; Kobina, 21 Nov 2026). Every face starts from it; the DNA's -1..1 runs from it to each end of the
/// control (`about_normal`), so the whole of each target stays in reach
pub const NORMAL_BITE: [f32; 7] = [0.3, 0.0, -0.45, -0.1, -0.15, 0.4, 0.0];
/// how far each lip setting's ends reach on its control (-1 and 1): the whole target, but the cupid's bow to twice
/// its target (Kobina, 21 Nov 2026: "cupid's bow max value is small so it shows no real peak; max val should be 2x"),
/// the target's shape carried on (EXTENDED)
pub const LIP_REACH: [(f32, f32); 7] = [(-1.0, 1.0), (-1.0, 1.0), (-1.0, 1.0), (-1.0, 1.0), (-1.0, 1.0), (-1.0, 1.0), (-1.0, 2.0)];

/// a lip setting (-1..1, 0 the normal bite) on its control: from `base` to the reach's low end below 0, to its high
/// end above
pub fn about_normal(base: f32, (lo, hi): (f32, f32), x: f32) -> f32 {
    let x = x.clamp(-1.0, 1.0);
    if x >= 0.0 {
        base + x * (hi - base)
    } else {
        base + x * (base - lo)
    }
}

/// the face's shapes (DNA face.shape, dna.rs SHAPE_FIELDS' order): per field, the face controls it drives and their
/// gains below 0 and above (Kobina, 21 Nov 2026). Measured on hm08 (tools/human targets, at 1):
/// - the nose's top width: MakeHuman's width at the root (2.3 mm a side at the nasion) and half its width halfway down
///   (2.9 mm), so it narrows to the base as Clay's does (headMorph.ts: its top width tapers to the wings);
/// - the hump: MakeHuman's hump (4.4 mm out halfway down the bridge) also drops the whole nose 3.7 mm; 0.9 of the nose
///   raised (4.1 mm) takes the drop back out, so it is a hump as Clay's is. Its dip (-1) is 1.7 mm in;
/// - the forehead's width: its temples (6.5 mm out a side at 1, 8.1 mm in at -1);
/// - the forehead's height: MakeHuman's forehead raised from the brows (the crown 38 mm up at 1, 22 mm down at -1), to
///   about 17 mm at either end;
/// - the face's fat: MakeHuman's head fat (the jaw's corners 14 mm out and down, the lower face fuller; at -1 the cheeks
///   7 mm in);
/// - the cheeks' fat: their volume (9.5 mm out and forward at the cheek's fullest at 1, 6.9 mm in at -1), between the
///   cheekbone and the jaw
pub const SHAPE_CONTROLS: [&[(&str, f32, f32)]; 6] = [
    &[("nose/nose-width1", 1.0, 1.0), ("nose/nose-width2", 0.5, 0.5)],
    &[("nose/nose-hump", 1.0, 1.0), ("nose/nose-trans-up", 0.0, 0.9)],
    &[("forehead/forehead-temple", 1.0, 1.0)],
    &[("forehead/forehead-scale-vert", 0.75, 0.45)],
    &[("head/head-fat", 1.0, 1.0)],
    &[("cheek/cheek-volume", 1.0, 1.0)],
];
/// an eye's own settings (DNA face.eyeShape.l / .r, dna.rs EYE_FIELDS) on MakeHuman's eye targets, that side's alone
/// (Kobina, 24 Nov 2026: the eye's row moved the ears, the neck and the shoulders through the sculpt's solve; the eye's
/// targets move nothing past the eye's own region, measured on hm08): the lids parted at the middle (eye-height2: the
/// upper lid 2.6 mm up and the lower 1.7 mm down at 1, the corners still), the upper lid's fold (eye-eyefold-up; -1
/// hoods the lid 1.5 mm) and the inner corner's (eye-epicanthus). The eye raised and moved out are in millimetres:
/// each the target's weight that moves the eye's four landmarks that far (eye-trans-up: 5.9 mm up a unit, 2.8 down;
/// eye-trans-out: 4.5 mm out, 3.3 in), carried to twice the target where a range goes past it. The height, width,
/// tilt and depth are face.rs `shape_eyes`'s warp, after the parts' fit
pub const EYE_CONTROLS: [(usize, &str); 3] = [(0, "eyes/eye-height2"), (7, "eyes/eye-eyefold-up"), (8, "eyes/eye-epicanthus")];
/// an eye's fields in millimetres, their target and the axis they move the landmarks along (y up, x out)
pub const EYE_MM: [(usize, &str, usize); 2] = [(3, "eyes/eye-trans-up", 1), (4, "eyes/eye-trans-out", 0)];
/// an eye's landmarks (face.json), the side's suffix after
pub const EYE_LANDMARKS: [&str; 4] = ["eye-inner-", "eye-outer-", "lid-upper-", "lid-lower-"];
/// an eye's height and width at -1 and 1 (scales about its eyeball)
pub const EYE_HEIGHT: (f32, f32) = (0.7, 1.35);
pub const EYE_WIDTH: (f32, f32) = (0.75, 1.25);
/// an ear's own settings (DNA face.earShape.l / .r, dna.rs EAR_FIELDS) on MakeHuman's ear targets, that side's alone,
/// and the sign each takes (the turn's +1 is the top back: the target's -1). The ear's flare (ear-wing) out 5 mm at 1
/// over the whole ear; its upper outwardness is the same target weighted up the ear (`EAR_TOP`), the lobe still
pub const EAR_CONTROLS: [(usize, &str, f32); 6] = [
    (0, "ears/ear-scale", 1.0),
    (1, "ears/ear-wing", 1.0),
    (3, "ears/ear-trans-up", 1.0),
    (4, "ears/ear-trans-forward", 1.0),
    (5, "ears/ear-rot", -1.0),
    (6, "ears/ear-lobe", 1.0),
];
/// the ear's upper outwardness: its field, its target, and the landmarks its weight runs between (0 at the lobe, 1 at
/// the top, smoothly)
pub const EAR_TOP: (usize, &str, &str, &str) = (2, "ears/ear-wing", "ear-lobe-l", "ear-top-l");

/// one side's target of a two-sided face control, at `x` (to `reach` of the target either way); `side` 0 the left
fn add_side(pack: &Pack, name: &str, side: usize, x: f32, reach: f32, k: f32, w: &mut [f32]) {
    let Some(c) = pack.control(name).filter(|&c| pack.controls[c].group == Group::Face) else { return };
    let ctl = &pack.controls[c];
    let x = x.clamp(if ctl.one_sided { 0.0 } else { -reach }, reach);
    let (list, a) = if x < 0.0 { (&ctl.neg, -x) } else { (&ctl.pos, x) };
    if a == 0.0 {
        return;
    }
    if let Some(&t) = list.get(side) {
        w[t as usize] += a * k;
    }
}

/// one side's target of a two-sided face control, by the sign of `x`: (the target, how far it moves the side's eye
/// landmarks along `axis` a unit, m), or None
fn side_target(pack: &Pack, name: &str, side: usize, x: f32, axis: usize) -> Option<(usize, f32)> {
    let c = pack.control(name).filter(|&c| pack.controls[c].group == Group::Face)?;
    let ctl = &pack.controls[c];
    let t = *(if x < 0.0 { &ctl.neg } else { &ctl.pos }).get(side)? as usize;
    let face = pack.face.as_ref()?;
    let tg = pack.target(t);
    let (mut sum, mut n) = (0.0f32, 0);
    for l in EYE_LANDMARKS {
        let id = format!("{l}{}", crate::dna::SIDES[side]);
        if let Some(v) = face.landmark(&id).map(|i| face.landmarks[i].vertex as usize) {
            if let Some(r) = tg.find(v) {
                sum += tg.delta(r)[axis].abs();
            }
            n += 1;
        }
    }
    (n > 0 && sum > 0.0).then(|| (t, sum / n as f32))
}

/// how much of body.bodyFat (-1..1 about its middle) the face's fat and the cheeks' take (Kobina, 21 Nov 2026: "body fat
/// settings don't affect the face"): a fuller body, a fuller face, the face's own fat setting over it
pub const BODY_FAT_FACE: f32 = 0.6;
pub const BODY_FAT_CHEEKS: f32 = 0.45;

/// the controls body.bodyFat moves (a placeholder until the body space, Phase 4b)
pub const FAT_CONTROLS: [&str; 4] = ["armslegs/lowerarm-fat", "armslegs/lowerleg-fat", "armslegs/upperarm-fat", "armslegs/upperleg-fat"];

/// how far along the weight axis a full body.definition leans the body: from the average weight to the least (ADR-0044)
pub const LEAN: f32 = 0.5;
/// the ages (years) over which body.definition comes in: none on a child (the editor's shader has the same: stage.ts)
pub const DEFINITION_AGE: (f32, f32) = (12.0, 18.0);
/// what a full lean takes off the muscles, put back by their own controls, so the waist and the belly lean and the arms,
/// the shoulders, the chest and the thighs keep their size: least squares over the pack's macro targets, about the
/// middle of a man's and a woman's at an average and at a full muscle (docs/adam/adr/0044)
pub const LEAN_KEEPS: [(&str, f32); 7] = [
    ("armslegs/upperarm-muscle", 0.65),
    ("armslegs/upperarm-shoulder-muscle", 0.85),
    ("armslegs/lowerarm-muscle", 0.45),
    ("armslegs/upperleg-muscle", 0.8),
    ("armslegs/lowerleg-muscle", 0.2),
    ("torso/torso-muscle-pectoral", 0.7),
    ("torso/torso-muscle-dorsi", 0.3),
];

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Weights {
    /// one weight per target, by global id
    pub w: Vec<f32>,
    /// the uniform scale about the floor, after all deltas
    pub scale: f32,
    /// the age (years) and sex (0..1) asked for: the eyeballs' growth after the parts' fit (face.rs grow_eyes)
    pub age: f32,
    pub sex: f32,
    /// the macro body's stature (crown to sole, linear) before height and scale, and the stature asked for (m)
    pub shape_stature: f32,
    pub stature: f32,
    /// identity scales: body controls, face controls
    pub k_body: f32,
    pub k_face: f32,
    /// record keys and preset ids the pack doesn't know (reported, otherwise ignored)
    pub unknown: Vec<String>,
    /// the face's identity coefficients as baked (blend, sculpt and the guard; ADR-0009), whitened
    pub identity: Vec<f32>,
    /// the sculpt solve's worst miss on a sculpted landmark (m, at the base head's size)
    pub sculpt_miss: f32,
    /// what the sculpt moved each landmark (3 each, m, at the base head's size): the editor's unsculpted positions
    pub sculpt_move: Vec<f32>,
    /// the identity-safety guard: the nearest source, before and after (identity.rs)
    pub guard: crate::identity::Guard,
    /// targets weighted up the ear (morph's `EAR_TOP`): (target, weight)
    pub ramped: Vec<(u32, f32)>,
    /// each eye's warp about its eyeball (face.rs shape_eyes), the left then the right: its height and width (scales),
    /// its tilt (radians, clockwise as the face is looked at) and its depth (m, forward, as baked)
    pub eye_warp: [[f32; 4]; 2],
    /// what morph takes off each ear and the skin round it (face.rs EAR_BAND), by target: (target, [the left ear's
    /// weight, the right's]), the sculpt's change less the part solved from that ear's own landmarks
    pub sculpt_w: Vec<(u32, [f32; 2])>,
}

/// a macro target's weight from the axis weights; None for a height target (solved after)
fn product(f: &[u8; AXES], axis: &[[f32; 4]; AXES], age: &[[f32; 4]; 2]) -> f32 {
    let mut w = 1.0f32;
    for a in 0..AXES {
        let v = f[a];
        if v == NO_FACTOR || a == Axis::Height as usize {
            continue;
        }
        w *= if a == Axis::Age as usize {
            let g = f[Axis::Gender as usize];
            if g == NO_FACTOR {
                // no target lacks a gender today; the mean of both curves keeps this total if one ever does
                0.5 * (age[0][v as usize] + age[1][v as usize])
            } else {
                age[g as usize][v as usize]
            }
        } else {
            axis[a][v as usize]
        };
    }
    w
}

fn record(list: &[(String, f32)], name: &str) -> Option<f32> {
    list.binary_search_by(|(k, _)| k.as_str().cmp(name)).ok().map(|i| list[i].1)
}

/// add a control at value x (−1..1; one-sided controls ignore x < 0) times k
fn add_control(pack: &Pack, c: usize, x: f32, k: f32, w: &mut [f32]) {
    let ctl = &pack.controls[c];
    if ctl.linear {
        let x = x.clamp(ctl.lo, ctl.hi);
        if x != 0.0 {
            w[ctl.pos[0] as usize] += x * k;
        }
        return;
    }
    let (lo, hi) = EXTENDED.iter().find(|e| ctl.name == e.0).map(|e| (e.1, e.2)).unwrap_or((-1.0, 1.0));
    let x = x.clamp(if ctl.one_sided { 0.0 } else { lo }, hi);
    let (list, a) = if x < 0.0 { (&ctl.neg, -x) } else { (&ctl.pos, x) };
    if a == 0.0 {
        return;
    }
    for &t in list {
        w[t as usize] += a * k;
    }
}

pub fn weights(pack: &Pack, p: &Params) -> Weights {
    let n_t = pack.targets.len();
    let mut out = Weights { w: vec![0.0; n_t], ..Default::default() };
    let cal = &pack.calib;
    let s = p.sex.clamp(0.0, 1.0);
    out.age = p.age;
    out.sex = s;

    // ---- axis weights
    let mut axis = [[0.0f32; 4]; AXES];
    axis[Axis::Gender as usize][..2].copy_from_slice(&[1.0 - s, s]);
    axis[Axis::Muscle as usize][..3].copy_from_slice(&three(p.muscle));
    // definition leans the body along the weight axis; LEAN_KEEPS below puts the muscles' size back (ADR-0044)
    let lean = (LEAN * p.definition.clamp(0.0, 1.0) * ((p.age - DEFINITION_AGE.0) / (DEFINITION_AGE.1 - DEFINITION_AGE.0)).clamp(0.0, 1.0)).min(p.weight.clamp(0.0, 1.0));
    axis[Axis::Weight as usize][..3].copy_from_slice(&three(p.weight - lean));
    let bal = record(&p.proportions, BALANCE).unwrap_or(0.0);
    axis[Axis::Proportions as usize][..2].copy_from_slice(&two((bal + 1.0) / 2.0));
    let cup = record(&p.regional, BREAST_SIZE).unwrap_or(0.0).clamp(CUP_RANGE.0, CUP_RANGE.1);
    let firm = record(&p.regional, BREAST_FIRMNESS).unwrap_or(0.0).clamp(FIRMNESS_RANGE.0, FIRMNESS_RANGE.1);
    axis[Axis::Cup as usize][..3].copy_from_slice(&three_past((cup + 1.0) / 2.0));
    axis[Axis::Firmness as usize][..3].copy_from_slice(&three_past((firm + 1.0) / 2.0));
    let mut age = [[0.0f32; 4]; 2];
    let mut median = [0.0f32; 2];
    for g in 0..2 {
        let (u, st) = at_age(&cal.anchors[g], p.age);
        age[g] = age_weights(u.max(cal.u_min));
        median[g] = st;
    }

    // ---- macros but height, then the stature they make
    let base_y = |v: usize| pack.base.pos[3 * v + 1];
    let mut stature = base_y(cal.crown) - base_y(cal.sole);
    let mut head = base_y(cal.crown) - base_y(cal.menton);
    for (t, m) in pack.targets.iter().enumerate() {
        if !m.is_macro() || m.factor(Axis::Height) != NO_FACTOR {
            continue;
        }
        let w = product(&m.factors, &axis, &age);
        out.w[t] = w;
        stature += w * (m.dy_crown - m.dy_sole);
        head += w * (m.dy_crown - m.dy_menton);
    }
    let s0 = stature;

    // ---- height: the z-score's share of the stature, carried by the height targets of one side
    let z = ((p.height.clamp(0.0, 1.0) - 0.5) * 2.0 * cal.height_sds).clamp(-cal.height_sds, cal.height_sds);
    if z != 0.0 {
        let side = if z > 0.0 { 1u8 } else { 0u8 };
        let mut ds = 0.0f32;
        for m in pack.targets.iter() {
            if m.factor(Axis::Height) == side {
                ds += product(&m.factors, &axis, &age) * (m.dy_crown - m.dy_sole);
            }
        }
        let want = s0 * cal.stature_sd * z;
        if ds.abs() > 1e-6 {
            let h = (want / ds).clamp(0.0, 1.0);
            for (t, m) in pack.targets.iter().enumerate() {
                if m.factor(Axis::Height) == side {
                    out.w[t] = product(&m.factors, &axis, &age) * h;
                }
            }
        }
    }

    // ---- scale and identity
    let med = median[0] * (1.0 - s) + median[1] * s;
    out.shape_stature = s0;
    out.stature = med * (1.0 + cal.stature_sd * z);
    out.scale = if s0 > 1e-3 { med / s0 } else { 1.0 };
    out.k_body = s0 / pack.base_stature;
    out.k_face = head / pack.base_head;

    // ---- body controls
    let fat = 2.0 * (p.body_fat.clamp(0.0, 1.0) - 0.5);
    let mut fat_done = [false; 4];
    for (rec, group) in [(&p.proportions, Group::Proportions), (&p.regional, Group::Regional)] {
        for (name, x) in rec.iter() {
            if name == BALANCE || name == BREAST_SIZE || name == BREAST_FIRMNESS {
                continue;
            }
            match pack.control(name).filter(|&c| pack.controls[c].group == group) {
                Some(c) => {
                    let mut x = *x;
                    if let Some(i) = FAT_CONTROLS.iter().position(|f| f == name) {
                        x += fat;
                        fat_done[i] = true;
                    }
                    add_control(pack, c, x, out.k_body, &mut out.w);
                }
                // an old name that drove several axes at once drives each of them (ADR-0009)
                None => match pack.alias(name).filter(|ids| ids.iter().all(|&c| pack.controls[c as usize].group == group)) {
                    Some(ids) => {
                        for &c in ids {
                            add_control(pack, c as usize, *x, out.k_body, &mut out.w);
                        }
                    }
                    None => out.unknown.push(name.clone()),
                },
            }
        }
    }
    if fat != 0.0 {
        for (i, name) in FAT_CONTROLS.iter().enumerate() {
            if !fat_done[i] {
                if let Some(c) = pack.control(name) {
                    add_control(pack, c, fat, out.k_body, &mut out.w);
                }
            }
        }
    }

    if lean > 0.0 {
        for (name, x) in LEAN_KEEPS {
            if let Some(c) = pack.control(name) {
                add_control(pack, c, x * lean / LEAN, out.k_body, &mut out.w);
            }
        }
    }

    // ---- face: the global blend, then each region's blend over its own controls; then the identity block: the
    // sculpt's change and the safety guard (ADR-0009)
    let mut face = face_values(pack, p, &mut out.unknown);
    // the lips: the normal bite and the DNA's own, over the presets' (a pack without a lip target skips it)
    for (i, name) in LIP_CONTROLS.iter().enumerate() {
        if let Some(c) = pack.control(name).filter(|&c| pack.controls[c].group == Group::Face) {
            face[c] += about_normal(NORMAL_BITE[i], LIP_REACH[i], p.lips[i]);
        }
    }
    // the face's shapes, the body's fat in its own and the cheeks' (a pack without a control skips it)
    let mut shape = p.shape;
    shape[4] = (shape[4] + BODY_FAT_FACE * fat).clamp(-1.0, 1.0);
    shape[5] = (shape[5] + BODY_FAT_CHEEKS * fat).clamp(-1.0, 1.0);
    for (i, list) in SHAPE_CONTROLS.iter().enumerate() {
        let x = shape[i].clamp(-1.0, 1.0);
        if x == 0.0 {
            continue;
        }
        for &(name, lo, hi) in list.iter() {
            if let Some(c) = pack.control(name).filter(|&c| pack.controls[c].group == Group::Face) {
                face[c] += x * if x < 0.0 { lo } else { hi };
            }
        }
    }
    // each eye's and each ear's own (that side's targets alone)
    for side in 0..2 {
        let e = &p.eye[side];
        for &(f, name) in EYE_CONTROLS.iter() {
            add_side(pack, name, side, e[f], 1.0, out.k_face, &mut out.w);
        }
        for &(f, name, axis) in EYE_MM.iter() {
            let mm = e[f];
            if mm == 0.0 {
                continue;
            }
            if let Some((t, per)) = side_target(pack, name, side, mm, axis) {
                out.w[t] += (mm.abs() * 0.001 / per).min(2.0) * out.k_face;
            }
        }
        let lerp = |(lo, hi): (f32, f32), x: f32| { let x = x.clamp(-1.0, 1.0); if x < 0.0 { 1.0 + (1.0 - lo) * x } else { 1.0 + (hi - 1.0) * x } };
        out.eye_warp[side] = [lerp(EYE_HEIGHT, e[1]), lerp(EYE_WIDTH, e[2]), e[6].clamp(-105.0, 105.0).to_radians(), e[5].clamp(-3.0, 3.0) * 0.001 * out.k_face * out.scale];
        let a = &p.ear[side];
        for &(f, name, sign) in EAR_CONTROLS.iter() {
            add_side(pack, name, side, sign * a[f], 1.0, out.k_face, &mut out.w);
        }
        let top = a[EAR_TOP.0].clamp(-1.0, 1.0);
        if top != 0.0 {
            if let Some(c) = pack.control(EAR_TOP.1).filter(|&c| pack.controls[c].group == Group::Face) {
                let ctl = &pack.controls[c];
                if let Some(&t) = (if top < 0.0 { &ctl.neg } else { &ctl.pos }).get(side) {
                    out.ramped.push((t, top.abs() * out.k_face));
                }
            }
        }
    }
    let k = pack.identity.len();
    let mut c: Vec<f32> = pack.identity.iter().map(|&i| face[i as usize]).collect();
    match &pack.face {
        Some(f) if !p.sculpt.is_empty() => {
            let (dc, miss, ears) = f.solve_sculpt(&p.sculpt, k, &mut out.unknown);
            for (x, d) in c.iter_mut().zip(&dc) {
                *x += d;
            }
            out.sculpt_miss = miss;
            // (a landmark on an ear or the skin round it moves as morph leaves it: by its ear's own part there)
            out.sculpt_move = (0..f.landmarks.len())
                .flat_map(|i| {
                    let v = f.landmarks[i].vertex as usize;
                    let m = f.ear_mask.get(v).copied().unwrap_or(0.0);
                    let all = f.landmark_move(i, &dc);
                    if m == 0.0 {
                        return all;
                    }
                    let own = f.landmark_move(i, &ears[if pack.base.pos[3 * v] > 0.0 { 0 } else { 1 }]);
                    [0, 1, 2].map(|a| all[a] + m * (own[a] - all[a]))
                })
                .collect();
            let mut sw = [vec![0.0f32; out.w.len()], vec![0.0f32; out.w.len()]];
            for (side, w) in sw.iter_mut().enumerate() {
                for (j, &i) in pack.identity.iter().enumerate() {
                    let d = dc[j] - ears[side][j];
                    if d != 0.0 {
                        add_control(pack, i as usize, d, out.k_face, w);
                    }
                }
            }
            out.sculpt_w = (0..out.w.len()).filter(|&t| sw[0][t] != 0.0 || sw[1][t] != 0.0).map(|t| (t as u32, [sw[0][t], sw[1][t]])).collect();
        }
        None if !p.sculpt.is_empty() => out.unknown.extend(p.sculpt.iter().map(|(id, _)| format!("face.sculpt:{id}"))),
        _ => {}
    }
    if k > 0 {
        out.guard = crate::identity::guard(&mut c, sources(k));
    }
    for (&i, &x) in pack.identity.iter().zip(&c) {
        face[i as usize] = x;
    }
    out.identity = c;
    for (c, x) in face.iter().enumerate() {
        if *x != 0.0 {
            add_control(pack, c, *x, out.k_face, &mut out.w);
        }
    }
    out
}

/// the stature the bake will have (crown to sole, m): linear in the weights, times the scale. Every target counts,
/// so the body and face controls that move the crown or the sole show here; `Weights::stature` is the stature the DNA
/// asks for, which the macros and the height carry before the controls (MakeHuman's order: longer legs, taller).
pub fn baked_stature(pack: &Pack, w: &Weights) -> f32 {
    let cal = &pack.calib;
    let base_y = |v: usize| pack.base.pos[3 * v + 1];
    let mut s = base_y(cal.crown) - base_y(cal.sole);
    for (t, m) in pack.targets.iter().enumerate() {
        let x = w.w[t];
        if x != 0.0 {
            s += x * (m.dy_crown - m.dy_sole);
        }
    }
    s * w.scale
}

/// the synthetic source identities (identity.rs), made once per identity size
fn sources(k: usize) -> &'static [Vec<f32>] {
    use std::sync::OnceLock;
    static S: OnceLock<(usize, Vec<Vec<f32>>)> = OnceLock::new();
    let s = S.get_or_init(|| (k, crate::identity::synthetic_sources(k)));
    if s.0 == k {
        &s.1
    } else {
        &[]
    }
}

/// one value per control (only face controls set): presets blended globally, then per region
pub fn face_values(pack: &Pack, p: &Params, unknown: &mut Vec<String>) -> Vec<f32> {
    let mut v = vec![0.0f32; pack.controls.len()];
    let blend = |list: &[(String, f32)], unknown: &mut Vec<String>| -> (Vec<f32>, f32) {
        let mut acc = vec![0.0f32; pack.controls.len()];
        let total: f32 = list.iter().map(|(_, w)| w.max(0.0)).sum();
        let norm = if total > 1.0 { 1.0 / total } else { 1.0 };
        for (id, w) in list {
            match pack.preset(id) {
                Some(i) => {
                    for &(c, x) in pack.presets[i].controls.iter().chain(&pack.presets[i].asym) {
                        acc[c as usize] += w.max(0.0) * norm * x;
                    }
                }
                None => unknown.push(id.clone()),
            }
        }
        (acc, total.min(1.0))
    };
    let (global, _) = blend(&p.preset_blend, unknown);
    v.copy_from_slice(&global);
    for (r, list) in &p.region_blends {
        let (local, share) = blend(list, unknown);
        for (c, ctl) in pack.controls.iter().enumerate() {
            if ctl.region == Some(*r as u8) {
                v[c] = v[c] * (1.0 - share) + local[c];
            }
        }
    }
    debug_assert!(p.region_blends.iter().all(|(r, _)| *r < FACE_REGIONS.len()));
    // the presets' asymmetry, scaled by the DNA's amount: symmetric at 0
    let a = p.asymmetry.clamp(0.0, 1.0);
    for (c, ctl) in pack.controls.iter().enumerate() {
        if ctl.kind == ControlKind::Asym {
            v[c] *= a;
        }
    }
    v
}

/// positions for the weights: base + Σ w·Δ (targets by id, vertices by index), then the floor to y = 0 and the
/// uniform scale about it. `out` holds 3 floats per vertex. Returns the floor (the lowest y before the shift), which
/// the rig's joints take too.
pub fn morph(pack: &Pack, w: &Weights, out: &mut [f32]) -> f32 {
    out.copy_from_slice(&pack.base.pos);
    for (t, &wt) in w.w.iter().enumerate() {
        if wt == 0.0 {
            continue;
        }
        let tg = pack.target(t);
        for k in 0..tg.count {
            let v = tg.index(k);
            let d = tg.delta(k);
            out[3 * v] += wt * d[0];
            out[3 * v + 1] += wt * d[1];
            out[3 * v + 2] += wt * d[2];
        }
    }
    // targets weighted up the ear: 0 at the lobe, 1 at the top (the base's heights, so the weight is the vertex's own)
    if !w.ramped.is_empty() {
        let y = |id: &str| pack.face.as_ref().and_then(|f| f.landmark(id).map(|i| pack.base.pos[3 * f.landmarks[i].vertex as usize + 1]));
        if let (Some(lo), Some(hi)) = (y(EAR_TOP.2), y(EAR_TOP.3)) {
            for &(t, wt) in &w.ramped {
                let tg = pack.target(t as usize);
                for k in 0..tg.count {
                    let v = tg.index(k);
                    let s = ((pack.base.pos[3 * v + 1] - lo) / (hi - lo)).clamp(0.0, 1.0);
                    let r = wt * s * s * (3.0 - 2.0 * s);
                    let d = tg.delta(k);
                    out[3 * v] += r * d[0];
                    out[3 * v + 1] += r * d[1];
                    out[3 * v + 2] += r * d[2];
                }
            }
        }
    }
    // the sculpt's change taken off each ear and the skin round it, but for the ear's own part (face.rs EAR_BAND)
    if let (Some(f), false) = (&pack.face, w.sculpt_w.is_empty()) {
        for &(t, sides) in &w.sculpt_w {
            let tg = pack.target(t as usize);
            for k in 0..tg.count {
                let v = tg.index(k);
                let m = f.ear_mask.get(v).copied().unwrap_or(0.0);
                if m == 0.0 {
                    continue;
                }
                let wt = sides[if pack.base.pos[3 * v] > 0.0 { 0 } else { 1 }];
                let d = tg.delta(k);
                out[3 * v] -= m * wt * d[0];
                out[3 * v + 1] -= m * wt * d[1];
                out[3 * v + 2] -= m * wt * d[2];
            }
        }
    }
    let mut floor = f32::INFINITY;
    for v in 0..pack.base.n {
        floor = floor.min(out[3 * v + 1]);
    }
    let s = w.scale;
    for v in 0..pack.base.n {
        out[3 * v] *= s;
        out[3 * v + 1] = (out[3 * v + 1] - floor) * s;
        out[3 * v + 2] *= s;
    }
    floor
}

/// what one parameter moves (ADR-0001): every target whose weight changes, with its weight and its rate of change per
/// unit of the parameter here, and the scale's. Exact for a control (linear); for a macro (sex, age, weight, muscle,
/// height) the rate is the slope here, and the editor re-bakes on release, as the ADR says.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Affected {
    /// (target id, weight, d weight / d parameter), by target id
    pub targets: Vec<(u32, f32, f32)>,
    pub scale: f32,
    pub d_scale: f32,
}

/// a parameter of the DNA, as the editor names it
#[derive(Clone, Debug, PartialEq)]
pub enum Param {
    Age,
    Sex,
    Height,
    Weight,
    Muscle,
    BodyFat,
    Definition,
    Proportion(String),
    Regional(String),
    /// face.presetBlend[i]'s weight
    Preset(usize),
    /// face.regionBlends[FACE_REGIONS[r]][j]'s weight
    Region(usize, usize),
}

/// the parameters with one of them moved by `d` (no clamp: the caller keeps to the range)
pub fn nudge(p: &Params, which: &Param, d: f32) -> Params {
    let mut q = p.clone();
    let set = |list: &mut Vec<(String, f32)>, name: &str| match list.binary_search_by(|(k, _)| k.as_str().cmp(name)) {
        Ok(i) => list[i].1 += d,
        Err(i) => list.insert(i, (name.to_string(), d)),
    };
    match which {
        Param::Age => q.age += d,
        Param::Sex => q.sex += d,
        Param::Height => q.height += d,
        Param::Weight => q.weight += d,
        Param::Muscle => q.muscle += d,
        Param::BodyFat => q.body_fat += d,
        Param::Definition => q.definition += d,
        Param::Proportion(n) => set(&mut q.proportions, n),
        Param::Regional(n) => set(&mut q.regional, n),
        Param::Preset(i) => {
            if let Some(x) = q.preset_blend.get_mut(*i) {
                x.1 += d
            }
        }
        Param::Region(r, j) => {
            if let Some(x) = q.region_blends.iter_mut().find(|(rr, _)| rr == r).and_then(|(_, l)| l.get_mut(*j)) {
                x.1 += d
            }
        }
    }
    q
}

/// the affected set by a central difference of the weights (step: 0.01 years for age, 0.001 otherwise); one-sided
/// near a bound so a slider at its end still reports what it moves
pub fn affected(pack: &Pack, p: &Params, which: &Param) -> Affected {
    let h = if *which == Param::Age { 0.01 } else { 0.001 };
    let w0 = weights(pack, p);
    let (lo, hi) = (weights(pack, &nudge(p, which, -h)), weights(pack, &nudge(p, which, h)));
    let mut out = Affected { scale: w0.scale, d_scale: (hi.scale - lo.scale) / (2.0 * h), targets: Vec::new() };
    for t in 0..w0.w.len() {
        let d = (hi.w[t] - lo.w[t]) / (2.0 * h);
        if d != 0.0 {
            out.targets.push((t as u32, w0.w[t], d));
        }
    }
    out
}
