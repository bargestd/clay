// Motion clips: what a body's muscles track for a move it has learnt (getting up, for now), as motion capture records
// it. One of each clip for the whole simulation (sim.rs), shared by every creature of its body plan. A frame is CLIP_HEAD
// floats (the parts touching the ground as a bitmask, the pelvis's position for the reference adult and its turn), then
// each other part's turn against its parent: engine/physics/tools/clip_bake.mjs makes them from Mixamo's.
use super::pose::{blend, Pose, MAX_PARTS};
use rapier3d::prelude::*;

/// floats a frame has before the parts' turns
pub const CLIP_HEAD: usize = 8;

/// what a clip is for (the bake's `use`)
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum ClipUse {
    GetUpBack = 0,
    GetUpFront = 1,
    GetUpProne = 2,
    Other = 255,
}

impl ClipUse {
    pub fn from_u32(v: u32) -> ClipUse {
        match v {
            0 => ClipUse::GetUpBack,
            1 => ClipUse::GetUpFront,
            2 => ClipUse::GetUpProne,
            _ => ClipUse::Other,
        }
    }
}

pub struct Clip {
    pub using: ClipUse,
    /// the body plan's part count it was made for
    pub parts: usize,
    pub fps: f32,
    pub len: usize,
    pub frames: Vec<f32>,
}

/// a clip sampled at a moment: the parts touching the ground, the pelvis's place and turn, every other part's turn
pub struct Sample {
    pub touch: u32,
    pub pos: Vector,
    pub rot: Rotation,
}

impl Clip {
    pub fn new(using: ClipUse, parts: usize, fps: f32, len: usize) -> Clip {
        let parts = parts.clamp(1, MAX_PARTS);
        Clip { using, parts, fps: fps.max(1.0), len, frames: vec![0.0; len * (CLIP_HEAD + 4 * (parts - 1))] }
    }

    #[inline]
    pub fn rec(&self) -> usize {
        CLIP_HEAD + 4 * (self.parts - 1)
    }

    /// seconds the clip lasts
    pub fn duration(&self) -> f32 {
        (self.len.max(1) - 1) as f32 / self.fps
    }

    /// The clip at `t` seconds (held at its ends), between its two nearest frames; the parts' turns into `pose`.
    pub fn sample(&self, t: f32, pose: &mut Pose) -> Sample {
        let f = (t * self.fps).clamp(0.0, (self.len.max(1) - 1) as f32);
        let a = f.floor() as usize;
        let b = (a + 1).min(self.len - 1);
        let k = f - a as f32;
        let r = self.rec();
        let (fa, fb) = (&self.frames[a * r..a * r + r], &self.frames[b * r..b * r + r]);
        let q = |o: &[f32], i: usize| Rotation::from_xyzw(o[i], o[i + 1], o[i + 2], o[i + 3]);
        for i in 1..self.parts {
            let o = CLIP_HEAD + (i - 1) * 4;
            pose[i] = blend(q(fa, o), q(fb, o), k).normalize();
        }
        Sample {
            touch: (if k < 0.5 { fa[0] } else { fb[0] }) as u32,
            pos: Vector::new(fa[1], fa[2], fa[3]).lerp(Vector::new(fb[1], fb[2], fb[3]), k),
            rot: blend(q(fa, 4), q(fb, 4), k).normalize(),
        }
    }

    /// the pelvis's place at `t` (cheaper than a whole sample)
    pub fn root_at(&self, t: f32) -> Vector {
        let f = (t * self.fps).clamp(0.0, (self.len.max(1) - 1) as f32);
        let a = f.floor() as usize;
        let b = (a + 1).min(self.len - 1);
        let k = f - a as f32;
        let r = self.rec();
        let p = |i: usize| Vector::new(self.frames[i * r + 1], self.frames[i * r + 2], self.frames[i * r + 3]);
        p(a).lerp(p(b), k)
    }
}

/// The bake's clips (engine/physics/tools/clip_bake.mjs): clips.json's text and clips.bin's bytes (float32, little
/// endian), for a host that reads the files itself (the native checks, a game hosting the crate); a page passes them
/// through `clip_add` and `clip_frames` instead. None when the text is not the bake's.
pub fn from_bake(json: &str, bin: &[u8]) -> Option<Vec<Clip>> {
    // (the bake's own small JSON: numbers and short strings, read by key)
    let field = |from: &str, key: &str| -> Option<String> {
        let i = from.find(&format!("\"{key}\":"))? + key.len() + 3;
        let rest = &from[i..];
        let end = rest.find([',', '}'])?;
        Some(rest[..end].trim().trim_matches('"').to_string())
    };
    let num = |from: &str, key: &str| field(from, key).and_then(|v| v.parse::<f32>().ok());
    let parts = num(json, "parts")? as usize;
    let rec = num(json, "rec")? as usize;
    let fps = num(json, "fps")?;
    let floats: Vec<f32> = bin.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let list = &json[json.find("\"clips\"")?..];
    let mut out = Vec::new();
    for item in list.split('{').skip(1) {
        let using = match field(item, "use").as_deref() {
            Some("back") => ClipUse::GetUpBack,
            Some("front") => ClipUse::GetUpFront,
            Some("prone") => ClipUse::GetUpProne,
            _ => ClipUse::Other,
        };
        let (row, len) = (num(item, "row")? as usize, num(item, "len")? as usize);
        let mut c = Clip::new(using, parts, fps, len);
        if c.rec() != rec || (row + len) * rec > floats.len() {
            return None;
        }
        c.frames.copy_from_slice(&floats[row * rec..(row + len) * rec]);
        out.push(c);
    }
    Some(out)
}
