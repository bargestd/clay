// The people's clips for the examples beside this folder, read once: the street's file, the player's own and the moves
// kit's (public/data/v1/npc: clips, clips.game, clips.kit, each a .bin and the .json that names what is in it), one after
// another, which is the order the game counts them in; and a game set up with them as the page does it
// (src/workers/game.worker.ts setAnim). In an example: `mod pack;`, then `pack::pack()`.
#![allow(dead_code)]
use accra_phys::anim::Anim;
use accra_phys::Game;
use serde_json::Value;
use std::sync::OnceLock;

pub const ROOT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
const FILES: [&str; 3] = ["clips", "clips.game", "clips.kit"];
/// the body's own moves in the order Game::set_moves takes them (game.worker.ts MOVES)
pub const MOVES: [&str; 12] = ["shoved", "getUpBack", "getUpFront", "jump", "runJump", "falling", "landing", "crawl", "scramble", "carIn", "carOut", "ladderUp"];

/// the hands' clips in the order Game::set_hand_clips takes them (game.worker.ts HAND_CLIPS)
pub const HANDS: [&str; 33] = ["fightIdle", "guard", "clubIdle", "clubGuard", "jab", "cross", "hookL", "hookR", "uppercut", "elbow", "kickFront", "kickLow", "kickHigh", "clubDown", "clubSwing", "clubBack", "pistolWhip", "block", "duck", "dodgeR", "dodgeL", "dodgeBack", "hitHead", "hitHead2", "hitBody", "aimPistol", "aimRifle", "callStand", "textStand", "textStandF", "batonUp", "batonBack", "batonDown"];

pub struct Pack {
    /// the three files as they are
    pub bins: [Vec<u8>; 3],
    /// every clip as its .json has it (name, len, stride, and what some have: from, whole, seated, hold, path, air,
    /// marks). Its place here is its index in the game
    pub clips: Vec<Value>,
}

/// the three files, read the first time they are asked for
pub fn pack() -> &'static Pack {
    static PACK: OnceLock<Pack> = OnceLock::new();
    PACK.get_or_init(|| {
        let bins = FILES.map(|f| std::fs::read(format!("{ROOT}{f}.bin")).unwrap());
        let mut clips = Vec::new();
        for (f, b) in FILES.iter().zip(&bins) {
            let j: Value = serde_json::from_str(&std::fs::read_to_string(format!("{ROOT}{f}.json")).unwrap()).unwrap();
            let list = j["clips"].as_array().unwrap();
            // (the game goes on without a file it cannot read, and a name out of step plays another clip: not here)
            let n = accra_clips::Store::read(b).unwrap_or_else(|e| panic!("{f}.bin: {e}")).clips.len();
            assert_eq!(n, list.len(), "{f}.bin and {f}.json are not of one making");
            clips.extend(list.iter().cloned());
        }
        Pack { bins, clips }
    })
}

fn num(v: &Value) -> f32 {
    v.as_f64().unwrap_or(0.0) as f32
}

impl Pack {
    /// the clip called `n`, if there is one
    pub fn find(&self, n: &str) -> Option<usize> {
        self.clips.iter().position(|c| c["name"] == n)
    }
    pub fn at(&self, n: &str) -> usize {
        self.find(n).unwrap_or_else(|| panic!("no clip called {n}"))
    }
    pub fn len(&self, clip: usize) -> usize {
        self.clips[clip]["len"].as_u64().unwrap() as usize
    }

    /// the clips as the physics has them
    pub fn anim(&self) -> Anim {
        let [street, own, kit] = &self.bins;
        Anim::new(&[street, own, kit])
    }

    /// how the clips of one pack of them (`from`: "rage", "moves", "mocap") play, 22 numbers a clip (Game::set_rage)
    pub fn records(&self, from: &str) -> Vec<f32> {
        let mut out = Vec::new();
        for (i, c) in self.clips.iter().enumerate().filter(|(_, c)| c["from"] == from) {
            let is = |k: &str| c[k].as_bool().unwrap_or(false) as u32 as f32;
            let mut r = [0.0f32; 22];
            r[..4].copy_from_slice(&[i as f32, is("whole"), is("seated"), num(&c["hold"])]);
            if let Some(p) = c["path"].as_array().filter(|p| p.len() == 18) {
                r[4..].iter_mut().zip(p).for_each(|(r, x)| *r = num(x));
            }
            out.extend(r);
        }
        out
    }

    /// where in the jump `n` the feet leave the ground and where they land (parts of it)
    pub fn air(&self, n: &str) -> [f32; 2] {
        let Some(a) = self.parts(n, "air", 2) else { return [0.25, 0.6] };
        [a[0], a[1]]
    }
    /// the frames `k` of clip `n` as parts of it, where it has `count` of them
    fn parts(&self, n: &str, k: &str, count: usize) -> Option<Vec<f32>> {
        let c = &self.clips[self.find(n)?];
        Some(c[k].as_array().filter(|a| a.len() == count)?.iter().map(|m| num(m) / num(&c["len"])).collect())
    }

    /// the clips into a game, and which of them stand and move
    pub fn set_gaits(&self, g: &mut Game) {
        let [street, own, kit] = &self.bins;
        g.set_anim(street, own, kit);
        let at = |n: &str| self.at(n) as u32;
        g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
    }

    /// A game set up with all of it, as the page's setAnim does: those, how the road rage's, the moves' and the kit's
    /// play, and the body's own moves (not what is done in the water: examples/swim.rs)
    pub fn set_all(&self, g: &mut Game) {
        self.set_gaits(g);
        g.set_rage(&self.records("rage"));
        g.set_clip_moves(&self.records("moves"));
        g.set_clip_moves(&self.records("hands"));
        g.set_clip_moves(&self.records("mocap"));
        let mut air = [self.air("jump"), self.air("runJump")].concat();
        for n in ["carIn", "carOut"] {
            air.extend(self.parts(n, "marks", 6).unwrap_or(vec![-1.0; 6]));
        }
        g.set_hand_clips(&HANDS.map(|n| self.find(n).map_or(-1, |i| i as i32)), &HANDS.map(|n| self.find(n).map_or(0.0, |i| num(&self.clips[i]["marks"][0]))));
        g.set_moves(&MOVES.map(|n| self.find(n).map_or(-1, |i| i as i32)), &air);
    }
}
