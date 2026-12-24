//! The street's clips' footfalls (table.rs, baked from the people's pack by examples/bake.rs): a walker whose clip, phase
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
    /// the clip's place in the pack, to know it by
    pub row: u32,
    pub len: u32,
    pub falls: &'static [Fall],
}

impl Clip {
    /// both feet stand all through it (played round and round): somebody who waits, talks, sits
    pub fn stands(&self) -> bool {
        !self.falls.is_empty() && self.falls.iter().all(|f| f.to - f.from >= self.len as f32 * 0.85)
    }
}

/// The clip that begins at `row` and is `len` frames long; none: a clip the table was not baked from.
pub fn find(row: f32, len: f32) -> Option<&'static Clip> {
    CLIPS.iter().find(|c| c.row as f32 == row && c.len as f32 == len)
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
        let Ok(s) = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/people.json")) else { return };
        let j: serde_json::Value = serde_json::from_str(&s).unwrap();
        for (k, c) in j["clips"].as_array().unwrap().iter().enumerate() {
            let t = &CLIPS[k];
            // (standing clips stand, walks do not)
            assert_eq!(t.stands(), matches!(k, 8..=17 | 36 | 37), "{}", c["name"]);
            assert_eq!((c["row"].as_u64().unwrap() as u32, c["len"].as_u64().unwrap() as u32), (t.row, t.len), "{}: bake the table again (examples/bake.rs)", c["name"]);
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
