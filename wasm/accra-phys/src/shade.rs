// The ground a shadow falls on, for each thing the page draws of the game's own (src/game/shade.ts): the page lays a
// thing's shape flat along the sun's rays, and it has to know what on. The street's things stand on the ground, upright,
// so their record's height is enough; the game's jump, fall, roll over and lie on slopes, so the ground is looked for
// under each and along the way its shadow goes: a ray down under it (anything that stands still: ground, roofs, walls),
// then, with a sun low enough to throw it anywhere, two more half way out and at the end (ground alone, so a shadow is
// not laid up a wall and over its top).
//
// Cost: one to three short rays a thing a step, at most VEH_CAP + CHR_CAP + SHADE_LOADS things; none with the page not
// asking (IN_SHADE 0: Quality.gameShadows off).
use crate::layout::*;
use crate::vehicle::ROLE_BOAT;
use crate::world::{groups, Phys, G_ALL, G_BUILDING, G_GROUND, G_PROP, G_VEHICLE};
use rapier3d::prelude::*;

/// a shadow is cut off at about four times the height, as the street's are (src/npc/materials.ts FLATTEN)
const LOW_SUN: f32 = 0.24;
/// how far under a thing the ground is looked for (m), and from how far over its foot
const DEEP: f32 = 60.0;
const OVER: f32 = 0.8;
/// the longest way out the ground is followed (m)
const FAR: f32 = 16.0;

/// what the page asks for: 0 nothing, 1 what is under each thing, 2 along its shadow too; and the way to the sun
#[derive(Clone, Copy)]
pub struct Ask {
    pub mode: u32,
    pub sun: Vector,
}

/// The ground under a thing at `at` (its foot), `tall` and `wide` (its half length): SHADE_REC numbers. The height under
/// it, half way out along its shadow and at the end; the ground's slope across and along the shadow; the shadow's way
/// (x, z, unit); how far the end is; 1 where there is ground at all (less: how much of
/// a shadow there is; under 0: the patch alone).
pub fn shade(ph: &Phys, ask: Ask, at: Vector, tall: f32, wide: f32, out: &mut [f32]) {
    out[..SHADE_REC].fill(0.0);
    let still = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
    let top = at.y + OVER;
    let Some((_, hit)) = ph.w.cast_ray_and_get_normal(&Ray::new(Vector::new(at.x, top, at.z), -Vector::Y), DEEP, true, still) else { return };
    let h0 = top - hit.time_of_impact;
    // away from the sun, and how far out a metre of height goes
    let flat = (ask.sun.x * ask.sun.x + ask.sun.z * ask.sun.z).sqrt();
    let (dx, dz) = if flat > 1e-4 { (-ask.sun.x / flat, -ask.sun.z / flat) } else { (1.0, 0.0) };
    let reach = flat / ask.sun.y.max(LOW_SUN);
    // (the slopes from the ground's own face: a wall's side, or a face turned down, is no slope)
    let n = if hit.normal.y > 0.5 { hit.normal } else { Vector::Y };
    let (along, across) = (-(n.x * dx + n.z * dz) / n.y, -(-n.x * dz + n.z * dx) / n.y);
    let far = (((at.y - h0).max(0.0) + tall) * reach + wide).clamp(1.0, FAR);
    let (mut h1, mut h2) = (h0 + along * far * 0.5, h0 + along * far);
    if ask.mode > 1 {
        let ground = QueryFilter::default().groups(groups(G_ALL, G_GROUND)).exclude_sensors();
        let find = |d: f32, was: f32| {
            // (as steep as a hill goes, not up on to a deck over it nor down off the one it is on)
            let room = 0.4 + 0.4 * d;
            let from = Vector::new(at.x + dx * d, h0 + room, at.z + dz * d);
            ph.w.cast_ray(&Ray::new(from, -Vector::Y), 2.0 * room, true, ground).map(|(_, t)| from.y - t).unwrap_or(was)
        };
        h1 = find(far * 0.5, h1);
        h2 = find(far, h2);
    }
    out[..SHADE_REC].copy_from_slice(&[h0, h1, h2, across, dx, dz, far, along, 1.0]);
}

/// The player stood on a vehicle (a boat's deck, a car's roof): the soft patch under him lies on that, and the shape, which would reach out over
/// its side, is not drawn: the last number under 0.
fn deck(ph: &Phys, at: Vector, out: &mut [f32]) {
    let on = QueryFilter::default().groups(groups(G_ALL, G_VEHICLE)).exclude_sensors();
    let top = at.y + OVER;
    let Some((_, hit)) = ph.w.cast_ray_and_get_normal(&Ray::new(Vector::new(at.x, top, at.z), -Vector::Y), OVER + 1.5, true, on) else { return };
    let h = top - hit.time_of_impact;
    if out[8] > 0.0 && h < out[0] + 0.02 || hit.normal.y < 0.5 { return; }
    out[..3].fill(h);
    (out[3], out[7], out[8]) = (0.0, 0.0, -1.0);
}

/// the ground under every thing the snapshot `o` has: its vehicles, its people, then the head loads lying loose
pub fn write(ph: &Phys, ask: Ask, sizes: &[f32], o: &mut [f32]) {
    if ask.mode == 0 {
        o[SHADE_OFF..SHADE_OFF + SHADE_REC * SHADE_CAP].fill(0.0);
        return;
    }
    let (o, s) = o.split_at_mut(SHADE_OFF);
    let place = |r: usize| Vector::new(o[r], o[r + 1], o[r + 2]);
    let mut aboard = None;
    for k in 0..(o[S_NVEH] as usize).min(VEH_CAP) {
        let r = VEH_OFF + k * VEH_REC;
        // (its model's length and height: lib.rs MODEL_REC)
        let m = o[r + 7] as usize * crate::MODEL_REC;
        let (len, tall) = if m + 3 < sizes.len() { (sizes[m + 1], sizes[m + 3]) } else { (4.5, 1.5) };
        shade(ph, ask, place(r), tall, len * 0.5, &mut s[k * SHADE_REC..]);
        if o[r + 21] as u32 == ROLE_BOAT {
            // (a craft: on the sand alone, gone as the water comes to stand between her and it. Afloat, the sea has her shadow)
            let at = k * SHADE_REC;
            let deep = o[r + 1] + o[r + BT_LEVEL] - s[at];
            if o[r + BT_LEVEL] > -5.0 { s[at + 8] *= 1.0 - ((deep - 0.05) / 0.4).clamp(0.0, 1.0); }
            if o[r + 8] as u32 & 4 != 0 { aboard = Some(s[at + 8]); }
        }
    }
    for k in 0..(o[S_NCHR] as usize).min(CHR_CAP) {
        let (r, at) = (CHR_OFF + k * CHR_REC, (VEH_CAP + k) * SHADE_REC);
        shade(ph, ask, place(r), 1.8, 0.3, &mut s[at..]);
        if o[r + 8] != o[S_PLAYER] { continue; }
        match aboard {
            // (at a craft's helm: his goes with hers)
            Some(on) => s[at + 8] *= on,
            None if o[r + 6] != 3.0 => deck(ph, place(r), &mut s[at..at + SHADE_REC]),
            None => {}
        }
    }
    let mut n = 0;
    for k in 0..(o[S_NBOX] as usize).min(BOX_CAP) {
        let r = BOX_OFF + k * BOX_REC;
        if o[r + 7] as u16 == crate::props::KIND_LOAD && n < SHADE_LOADS {
            shade(ph, ask, place(r), 0.3, 0.3, &mut s[(VEH_CAP + CHR_CAP + n) * SHADE_REC..]);
            n += 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// flat ground with a pavement 15 cm over it from x = 2 on, and a hill of one in five past z = 50
    fn city() -> Phys {
        let mut ph = Phys::new();
        let on = groups(G_GROUND, G_ALL);
        ph.w.insert_collider(ColliderBuilder::cuboid(100.0, 0.5, 40.0).translation(Vector::new(0.0, -0.5, 0.0)).collision_groups(on), None);
        ph.w.insert_collider(ColliderBuilder::cuboid(5.0, 0.5, 40.0).translation(Vector::new(7.0, -0.35, 0.0)).collision_groups(on), None);
        let a = 0.2f32.atan();
        ph.w.insert_collider(ColliderBuilder::cuboid(100.0, 0.5, 60.0).rotation(Vector::new(-a, 0.0, 0.0))
            .translation(Vector::new(0.0, -0.5 * a.cos(), 100.0)).collision_groups(on), None);
        ph.w.insert_collider(ColliderBuilder::cuboid(1.0, 2.0, 1.0).translation(Vector::new(-6.0, 2.0, 0.0)).collision_groups(groups(G_BUILDING, G_ALL)), None);
        ph.w.step();
        ph
    }
    fn ask(x: f32, y: f32, z: f32) -> Ask {
        Ask { mode: 2, sun: Vector::new(x, y, z).normalize() }
    }

    #[test]
    fn flat_ground_is_flat_and_the_shadow_goes_away_from_the_sun() {
        let (ph, mut o) = (city(), [0.0; SHADE_REC]);
        shade(&ph, ask(1.0, 1.0, 0.0), Vector::new(-20.0, 0.0, 0.0), 1.8, 0.3, &mut o);
        assert!(o[..4].iter().all(|h| h.abs() < 1e-3), "{o:?}");
        assert!((o[4] + 1.0).abs() < 1e-4 && o[5].abs() < 1e-4 && o[8] == 1.0, "{o:?}");
        assert!((o[6] - 2.1).abs() < 0.01, "a sun at 45 degrees throws a man his own height: {o:?}");
    }

    #[test]
    fn in_the_air_the_ground_is_still_under_him() {
        let (ph, mut o) = (city(), [0.0; SHADE_REC]);
        shade(&ph, ask(1.0, 1.0, 0.0), Vector::new(-20.0, 5.0, 0.0), 1.8, 0.3, &mut o);
        assert!(o[0].abs() < 1e-3 && (o[6] - 7.1).abs() < 0.01, "{o:?}");
    }

    #[test]
    fn a_kerb_and_a_hill_are_followed_and_a_wall_is_not_climbed() {
        let (ph, mut o) = (city(), [0.0; SHADE_REC]);
        // (the sun behind him, the pavement in front)
        shade(&ph, ask(-1.0, 1.0, 0.0), Vector::new(1.0, 0.0, 0.0), 1.8, 0.3, &mut o);
        assert!(o[0].abs() < 1e-3 && (o[2] - 0.15).abs() < 1e-3, "{o:?}");
        // (a wall in his shadow's way: the ground goes on)
        shade(&ph, ask(1.0, 1.0, 0.0), Vector::new(-4.0, 0.0, 0.0), 1.8, 0.3, &mut o);
        assert!(o[..3].iter().all(|h| h.abs() < 1e-3), "{o:?}");
        // (up the hill)
        shade(&ph, ask(0.0, 1.0, -1.0), Vector::new(-20.0, 2.0, 110.0), 1.8, 0.3, &mut o);
        assert!((o[7] - 0.2).abs() < 0.01 && ((o[2] - o[0]) / o[6] - 0.2).abs() < 0.01 && o[3].abs() < 1e-3, "{o:?}");
        // (across it)
        shade(&ph, ask(-1.0, 1.0, 0.0), Vector::new(-20.0, 2.0, 110.0), 1.8, 0.3, &mut o);
        assert!(o[7].abs() < 1e-3 && (o[3].abs() - 0.2).abs() < 0.01 && (o[2] - o[0]).abs() < 1e-2, "{o:?}");
    }

    #[test]
    fn over_nothing_there_is_no_shadow() {
        let (ph, mut o) = (city(), [1.0; SHADE_REC]);
        shade(&ph, ask(1.0, 1.0, 0.0), Vector::new(500.0, 0.0, 0.0), 1.8, 0.3, &mut o);
        assert_eq!(o, [0.0; SHADE_REC]);
    }
}
