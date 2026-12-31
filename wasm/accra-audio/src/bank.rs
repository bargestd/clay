//! The sound bank (tools/sound/bank.py -> public/data/v1/sound/bank.mp3 + bank.json): every clip as 16-bit samples in
//! one array, where each clip is and, for an engine loop, the revs it was recorded at; what each vehicle kind plays and
//! what each one-shot kind draws from. The worklet decodes nothing: the page decodes the MP3 once, the worklet copies the
//! samples in a slice at a time (`bank_fill`), then the tables (`bank_tables`).

/// a clip's record from the page: start, length (samples, in the bank), 1 for a loop, the revs it was recorded at
pub const CLIP_REC: usize = 4;
pub const CLIP_CAP: usize = 192;
/// a vehicle kind's record: two idle clips, its driving clip, a high-revs clip (-1: none), pitch, level
pub const KIT_REC: usize = 6;
pub const KIT_CAP: usize = 9;
/// a one-shot kind's record: how many in each of its two sets, then the sets' clips (SET_CAP each)
pub const SET_CAP: usize = 16;
pub const SK_REC: usize = 2 + 2 * SET_CAP;
pub const SK_CAP: usize = 48;
/// what runs on (run.rs): the clip of each
pub const RUNS: usize = 8;
/// the tables' length: the clips, the kits, the one-shot kits, what runs on, then the air brakes' clip
pub const TABLE_LEN: usize = CLIP_CAP * CLIP_REC + KIT_CAP * KIT_REC + SK_CAP * SK_REC + RUNS + 1;

#[derive(Clone, Copy, Default)]
pub struct Clip {
    pub start: usize,
    pub len: usize,
    pub looped: bool,
    pub rpm: f32,
}

#[derive(Clone, Copy)]
pub struct Kit {
    pub idle: [i32; 2],
    pub drive: i32,
    pub high: i32,
    pub pitch: f32,
    pub gain: f32,
}

#[derive(Clone, Copy)]
pub struct ShotKit {
    pub n: [usize; 2],
    pub set: [[i32; SET_CAP]; 2],
}

pub struct Bank {
    pub data: Vec<i16>,
    /// the bank's sample rate against the context's: a clip played at 1 advances this many of its samples a frame
    pub step: f32,
    pub clips: [Clip; CLIP_CAP],
    pub kits: [Kit; KIT_CAP],
    pub shots: [ShotKit; SK_CAP],
    pub runs: [i32; RUNS],
    pub ready: bool,
    /// a lorry's or bus's air brakes (engine.rs)
    pub air_brake: i32,
    /// the page's tables, filled before `tables`
    pub table: [f32; TABLE_LEN],
}

impl Bank {
    pub fn new() -> Bank {
        Bank {
            data: Vec::new(),
            step: 1.0,
            clips: [Clip::default(); CLIP_CAP],
            kits: [Kit { idle: [-1, -1], drive: -1, high: -1, pitch: 1.0, gain: 1.0 }; KIT_CAP],
            shots: [ShotKit { n: [0, 0], set: [[-1; SET_CAP]; 2] }; SK_CAP],
            runs: [-1; RUNS],
            ready: false,
            air_brake: -1,
            table: [0.0; TABLE_LEN],
        }
    }

    /// room for `n` samples, recorded at `rate`, played at `out` (the context's rate)
    pub fn alloc(&mut self, n: usize, rate: f32, out: f32) {
        self.data = vec![0; n];
        self.step = rate / out;
        self.ready = false;
    }

    /// samples `at ..` of the bank, as the page decoded them
    pub fn fill(&mut self, at: usize, src: &[f32]) {
        let end = (at + src.len()).min(self.data.len());
        for (d, s) in self.data[at..end].iter_mut().zip(src) {
            *d = (s.clamp(-1.0, 1.0) * 32767.0) as i16;
        }
    }

    /// the tables in `table` are whole: the bank plays
    pub fn tables(&mut self) {
        let t = &self.table;
        let n = self.data.len();
        for k in 0..CLIP_CAP {
            let r = &t[k * CLIP_REC..(k + 1) * CLIP_REC];
            let (start, len) = (r[0].max(0.0) as usize, r[1].max(0.0) as usize);
            // (a clip that would read past the bank is left out)
            self.clips[k] = if len > 1 && start + len <= n { Clip { start, len, looped: r[2] > 0.5, rpm: r[3].max(1.0) } } else { Clip::default() };
        }
        let o = CLIP_CAP * CLIP_REC;
        for k in 0..KIT_CAP {
            let r = &t[o + k * KIT_REC..o + (k + 1) * KIT_REC];
            self.kits[k] = Kit { idle: [r[0] as i32, r[1] as i32], drive: r[2] as i32, high: r[3] as i32, pitch: r[4].max(0.1), gain: r[5] };
        }
        let o = o + KIT_CAP * KIT_REC;
        for k in 0..SK_CAP {
            let r = &t[o + k * SK_REC..o + (k + 1) * SK_REC];
            let mut s = ShotKit { n: [(r[0] as usize).min(SET_CAP), (r[1] as usize).min(SET_CAP)], set: [[-1; SET_CAP]; 2] };
            for j in 0..2 {
                for i in 0..s.n[j] {
                    s.set[j][i] = r[2 + j * SET_CAP + i] as i32;
                }
            }
            self.shots[k] = s;
        }
        let o = o + SK_CAP * SK_REC;
        self.runs = std::array::from_fn(|k| t[o + k] as i32);
        self.air_brake = t[TABLE_LEN - 1] as i32;
        self.ready = true;
    }

    /// clip `c`, if it is one
    #[inline]
    pub fn clip(&self, c: i32) -> Option<Clip> {
        if c < 0 || c as usize >= CLIP_CAP {
            return None;
        }
        let k = self.clips[c as usize];
        (k.len > 1).then_some(k)
    }

    /// one sample of clip `c` at `pos` (samples of its own, fractional): linear between two
    #[inline]
    pub fn at(&self, c: &Clip, pos: f32) -> f32 {
        let i = pos as usize;
        let f = pos - i as f32;
        let i = i.min(c.len - 1);
        let j = if i + 1 >= c.len { if c.looped { 0 } else { i } } else { i + 1 };
        let a = self.data[c.start + i] as f32;
        let b = self.data[c.start + j] as f32;
        (a + (b - a) * f) * (1.0 / 32768.0)
    }
}

impl Default for Bank {
    fn default() -> Self {
        Self::new()
    }
}
