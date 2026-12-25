//! The street's clips' footfalls (table.rs, baked from the people's clips by examples/bake.rs): a walker whose clip, phase
//! and place are known marks the ground where the shader draws the foot, without the simulation posing anyone.
mod table;
pub use table::CLIPS;

/// a foot comes to stand
#[derive(Clone, Copy, Debug)]
pub struct Fall {
    /// 0 left, 1 right
    pub foot: u8,
    /// the frame it comes down at and the last it stands on (past the clip's end: over its beginning)
    pub from: f32,
    pub to: f32,
    /// where the ankle stands from the body as the foot comes down (m, on the rig: x to the left, z ahead), and the way
    /// the toes point from the body's (rad)
    pub x: f32,
    pub z: f32,
    pub dir: f32,
}
pub struct Clip {
    /// how long it is, to know it by (frames)
    pub len: u32,
    pub falls: &'static [Fall],
}

impl Clip {
    /// both feet stand all through it (played round and round): somebody who waits, talks, sits
    pub fn stands(&self) -> bool {
        !self.falls.is_empty() && self.falls.iter().all(|f| f.to - f.from >= self.len as f32 * 0.85)
    }
}

/// The pack's `k`th clip, `len` frames long; none: another clip than the table was baked from.
pub fn find(k: usize, len: f32) -> Option<&'static Clip> {
    CLIPS.get(k).filter(|c| c.len as f32 == len)
}

/// Each footfall as a clip's frame goes from `a` to `b` (frames since its start, not wrapped, b > a), with how far
/// between the two it comes (0 .. 1). `once`: played through once, not round and round.
#[inline]
pub fn between(c: &Clip, a: f32, b: f32, once: bool, mut f: impl FnMut(&Fall, f32)) {
    if !(b > a) {
        return;
    }
    let len = c.len as f32;
    for s in c.falls {
        // (the first turn of the clip whose `from` is past a)
        let k = if once { 0.0 } else { ((a - s.from) / len).floor() + 1.0 };
        let at = s.from + k * len;
        if at > a && at <= b {
            f(s, (at - a) / (b - a));
        }
    }
}

/// Where a footfall's sole stands (its middle) for a body at (x, z) that faces `h`, its legs `k` of the rig's long:
/// (x, z, the way it points). `mid`: how far the sole's middle is ahead of the ankle (m).
#[inline]
pub fn place(s: &Fall, x: f64, z: f64, h: f32, k: f32, mid: f32) -> (f64, f64, f32) {
    let (sh, ch) = h.sin_cos();
    let (fx, fz) = (s.x * k, s.z * k);
    let dir = h + s.dir;
    (x + (fx * ch + fz * sh + mid * dir.sin()) as f64, z + (fz * ch - fx * sh + mid * dir.cos()) as f64, dir)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// the table is the pack's: every clip where it was, and as long (else bake it again)
    #[test]
    fn as_baked() {
        let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
        let (Ok(b), Ok(s)) = (std::fs::read(format!("{root}clips.bin")), std::fs::read_to_string(format!("{root}clips.json"))) else { return };
        let (st, j): (_, serde_json::Value) = (accra_clips::Store::read(&b).unwrap(), serde_json::from_str(&s).unwrap());
        assert_eq!(st.clips.len(), CLIPS.len(), "bake the table again (examples/bake.rs)");
        for (k, (c, t)) in st.clips.iter().zip(CLIPS).enumerate() {
            let name = &j["clips"][k]["name"];
            // (standing clips stand, walks do not, those who sit have none)
            assert_eq!(t.stands(), matches!(k, 8..=17 | 36 | 37 | 39..=41 | 78..=82), "{name}");
            assert_eq!(c.len, t.len, "{name}: bake the table again (examples/bake.rs)");
        }
    }

    /// a walk's feet take turns, half a cycle apart, a foot's width either side of the middle
    #[test]
    fn a_walk() {
        let c = &CLIPS[0];
        assert_eq!(c.falls.len(), 2);
        let mut n = 0;
        let mut last = 9;
        for k in 0..700 {
            between(c, k as f32 * 0.5, (k + 1) as f32 * 0.5, false, |s, u| {
                assert!((0.0..=1.0).contains(&u) && s.foot != last && s.x.abs() < 0.2 && (s.x > 0.0) == (s.foot == 0));
                last = s.foot;
                n += 1;
            });
        }
        assert_eq!(n, 2 * 350 / c.len as i32);
    }
}
