// Feet and hips of the clips of those who stand: this crate's local turns and forward kinematics.
use accra_phys::anim::{BonePose, Local};
mod pack;
fn main() {
    let p = pack::pack();
    let anim = p.anim();
    for name in ["idle", "idleShift", "idleHip", "idlePockets", "idleCrossed", "talk", "listen"] {
        let c = p.at(name);
        let len = p.len(c);
        let (mut lmin, mut lmax, mut ymax) = (f32::MAX, f32::MIN, 0.0f32);
        let (mut hmin, mut hmax) = (f32::MAX, f32::MIN);
        for fi in 0..len {
            let mut l = Local::default(); anim.sample(c, fi as f32 / len as f32, &mut l);
            let mut p = BonePose::default(); anim.fk(&l, 0, &mut p);
            for b in [13usize, 16] { lmin = lmin.min(p.pos[b].x - if b == 13 { 0.1 } else { -0.1 }); lmax = lmax.max(p.pos[b].x - if b == 13 { 0.1 } else { -0.1 }); ymax = ymax.max(p.pos[b].y); }
            hmin = hmin.min(p.pos[0].x); hmax = hmax.max(p.pos[0].x);
        }
        println!("{name:12} {len:4} frames: feet slide {:.3} m sideways, highest ankle {:.3} m, hips sway {:.3} m", lmax - lmin, ymax, hmax - hmin);
    }
}
