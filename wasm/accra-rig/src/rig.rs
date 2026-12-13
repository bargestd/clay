//! One person's rig (src/human/rig/controller.ts HumanRig): its clip layers, the cross-fade of a clip replaced, the
//! look, the grip, the heel, the IK goals, the face's expression and visemes, stepped by `update` as HumanRig.update
//! steps them, and blendPose.
use crate::clips::{leg_length, ClipSet, Held, Player, FPS};
use crate::ik::{clamp_pose, euler_q, q_euler, slerp, with_heel, Heel, Limits, Solver, LIMBS, LIMITED};
use crate::jsmath::{max, min};
use crate::look::{dir_to, LookAt};
use crate::m3::*;
use crate::pose::*;

/// the most face channels a face holds at once
pub const FMAX: usize = 128;

/// a face's weights by channel, in insertion order (expressions.ts Weights)
#[derive(Clone, Copy)]
pub struct Face {
    pub ch: [u16; FMAX],
    pub val: [f64; FMAX],
    pub n: usize,
}
impl Face {
    pub const NONE: Face = Face { ch: [0; FMAX], val: [0.0; FMAX], n: 0 };
    #[inline]
    pub fn get(&self, c: u16) -> Option<f64> {
        (0..self.n).find(|&i| self.ch[i] == c).map(|i| self.val[i])
    }
    #[inline]
    pub fn set(&mut self, c: u16, v: f64) {
        if let Some(i) = (0..self.n).find(|&i| self.ch[i] == c) {
            self.val[i] = v;
        } else if self.n < FMAX {
            self.ch[self.n] = c;
            self.val[self.n] = v;
            self.n += 1;
        }
    }
    /// expressions.ts mix(a, b): b added into a, each clamped to 0..1
    pub fn mix(&self, b: &Face) -> Face {
        let mut out = *self;
        for i in 0..b.n {
            let c = b.ch[i];
            out.set(c, max(0.0, min(1.0, out.get(c).unwrap_or(0.0) + 1.0 * b.val[i])));
        }
        out
    }
    /// controller.ts lerpW
    pub fn lerp(&self, b: &Face, t: f64) -> Face {
        let mut out = Face::NONE;
        for i in 0..self.n {
            let c = self.ch[i];
            out.set(c, self.val[i] * (1.0 - t) + b.get(c).unwrap_or(0.0) * t);
        }
        for i in 0..b.n {
            let c = b.ch[i];
            if self.get(c).is_none() {
                out.set(c, 0.0 * (1.0 - t) + b.val[i] * t);
            }
        }
        out
    }
}

/// what every person shares: the controls, the clips, the visemes' weights, the controls the step writes
pub struct Shared {
    pub ctl: Controls,
    pub clips: Option<ClipSet>,
    pub visemes: Vec<Vec<(u16, f64)>>,
    /// control ids: headNod, headTurn, fingersCurlL, thumbCurlL, fingersCurlR, thumbCurlR
    pub special: [usize; 6],
    /// the clips' rig's leg (legLength(clips.rest))
    pub clip_leg: f64,
}

#[derive(Clone, Copy)]
pub struct Layer {
    pub clip: usize,
    pub t: f64,
    pub speed: f64,
    pub w: f64,
    pub blend: f64,
    pub foot_lock: bool,
    pub out: Option<(f64, f64)>,
}
struct Fading {
    pose: Pose,
    w: f64,
    dur: f64,
}
#[derive(Clone, Copy)]
pub struct Goal {
    pub limb: u8,
    pub at: V3,
    pub pole: Option<V3>,
    pub weight: f64,
}
#[derive(Clone, Copy)]
pub struct VKey {
    /// the viseme's id (Shared.visemes; −1 an unknown one: no weights)
    pub vis: i32,
    pub at: f64,
    /// `dur ?? 0.12`, `strength ?? 1`
    pub dur: f64,
    pub strength: f64,
}

pub struct Person {
    pub body: Body,
    pub limits: Option<Box<Limits>>,
    pub player: bool,
    pub ratio: f64,
    pub held: Held,
    pub cache: TurnCache,
    pub fingers: FingerCache,
    pub layers: Vec<Option<Layer>>,
    pub base: Pose,
    fading: Option<Box<Fading>>,
    pub ik: Vec<Goal>,
    pub look_at: Option<V3>,
    pub looker: LookAt,
    pub look_used: bool,
    pub grip: [Option<(f64, f64)>; 2],
    pub heel: Option<Heel>,
    /// the heel the street's own matrices are made with (spawn.ts: withHeel(out.pose, this.heel) after the step)
    pub street_heel: Option<Heel>,
    pub expr: Face,
    pub visemes: Option<(Vec<VKey>, f64)>,
    pub info: bool,
    pub now: f64,
    pub root: V3,
    pub last_pose: Pose,
    pub last_face: Face,
}

#[inline]
fn smooth(x: f64) -> f64 {
    let t = max(0.0, min(1.0, x));
    t * t * (3.0 - 2.0 * t)
}

impl Person {
    pub fn new(sh: &Shared, rest: &[f64], limits: Option<Limits>, info: bool) -> Person {
        let mut p = Person {
            body: Body::new(rest),
            limits: None,
            player: false,
            ratio: 1.0,
            held: Held::new(),
            cache: TurnCache::new(),
            fingers: FingerCache::new(),
            layers: Vec::with_capacity(4),
            base: Pose::REST,
            fading: None,
            ik: Vec::with_capacity(4),
            look_at: None,
            looker: LookAt::new(),
            look_used: false,
            grip: [None, None],
            heel: None,
            street_heel: None,
            expr: Face::NONE,
            visemes: None,
            info,
            now: 0.0,
            root: [0.0; 3],
            last_pose: Pose::REST,
            last_face: Face::NONE,
        };
        p.set_body(sh, rest, limits);
        p
    }
    /// HumanRig.setBody: a new body or limits (its clip player made again: its held ankles dropped)
    pub fn set_body(&mut self, sh: &Shared, rest: &[f64], limits: Option<Limits>) {
        self.body = Body::new(rest);
        self.cache = TurnCache::new();
        self.fingers = FingerCache::new();
        self.held.clear();
        self.looker.reach = match &limits {
            Some(l) => match (l[HEAD], l[3]) {
                (Some(h), Some(n)) => [h.y[1] + n.y[1], -(h.x[0] + n.x[0]), h.x[1] + n.x[1]],
                _ => [80.0, 60.0, 50.0],
            },
            None => [80.0, 60.0, 50.0],
        };
        self.limits = limits.map(Box::new);
        self.player = sh.clips.is_some();
        if self.player {
            self.ratio = leg_length(&self.body.h0) / sh.clip_leg;
        }
    }

    fn player<'a>(&'a mut self, sh: &'a Shared) -> Player<'a, 'a> {
        Player {
            set: sh.clips.as_ref().unwrap(),
            solver: Solver { ctl: &sh.ctl, body: &self.body, cache: &mut self.cache },
            ratio: self.ratio,
            limits: self.limits.as_deref(),
            held: &mut self.held,
        }
    }
    fn layer_pose(&mut self, sh: &Shared, l: &Layer) -> Pose {
        if !self.player {
            return self.base;
        }
        self.player(sh).sample(l.clip, l.t, l.foot_lock)
    }

    /// anim.play: a clip on a layer, faded in over `blend_in` s; one replacing another cross-fades from its pose
    pub fn play(&mut self, sh: &Shared, clip: usize, k: usize, speed: f64, blend_in: f64, foot_lock: bool) {
        let was = self.layers.get(k).copied().flatten();
        if self.layers.len() <= k {
            self.layers.resize(k + 1, None);
        }
        self.layers[k] = Some(Layer { clip, t: 0.0, speed, w: if was.is_some() { 0.0 } else if blend_in > 0.0 { 0.0 } else { 1.0 }, blend: blend_in, foot_lock, out: None });
        if let Some(was) = was {
            let pose = self.layer_pose(sh, &was);
            self.fading = Some(Box::new(Fading { pose, w: 1.0, dur: blend_in }));
        }
    }
    pub fn stop(&mut self, layer: usize, blend_out: f64) {
        if let Some(Some(l)) = self.layers.get_mut(layer) {
            l.out = Some((l.w, max(1e-3, blend_out)));
        }
    }
    /// pose.setIK: a goal set (kept where it was among the goals) or taken away
    pub fn set_ik(&mut self, limb: u8, g: Option<Goal>) {
        let i = self.ik.iter().position(|x| x.limb == limb);
        match (g, i) {
            (None, Some(i)) => {
                self.ik.remove(i);
            }
            (Some(g), Some(i)) => self.ik[i] = g,
            (Some(g), None) => self.ik.push(g),
            (None, None) => {}
        }
    }

    /// HumanRig.update: a step of `dt` s. `street`: its street matrices made into `street_out`; `heeled`: the street's
    /// own matrices, of the pose in `street_heel`, into `heeled_out`. Answers whether the step was a whole one (the
    /// face and the pose are new)
    pub fn update(&mut self, sh: &Shared, dt: f64, root_only: bool, street: bool, heeled: bool, street_out: &mut [f32], heeled_out: &mut [f32]) -> bool {
        self.now += dt;
        if root_only && !self.look_used && self.look_at.is_none() {
            for k in 0..self.layers.len() {
                let Some(mut l) = self.layers[k] else { continue };
                l.t += dt * l.speed;
                if let Some((from, dur)) = l.out {
                    l.w -= (dt / dur) * from;
                    if l.w <= 0.0 {
                        self.layers[k] = None;
                        continue;
                    }
                } else {
                    l.w = min(1.0, l.w + (if l.blend > 0.0 { dt / l.blend } else { 1.0 }));
                }
                self.layers[k] = Some(l);
                if k == 0 && self.player {
                    self.root = sh.clips.as_ref().unwrap().root_at(l.clip, l.t * FPS, self.ratio);
                }
            }
            if let Some(f) = self.fading.as_mut() {
                f.w -= dt / max(1e-3, f.dur);
                if f.w <= 0.0 {
                    self.fading = None;
                }
            }
            if self.info {
                if let Some((ks, t0)) = &self.visemes {
                    if let Some(last) = ks.last() {
                        if self.now - t0 >= last.at + last.dur {
                            self.visemes = None;
                        }
                    }
                }
            }
            return false;
        }
        // the layers, base first, each over what is under it by its weight
        let mut pose = self.base;
        for k in 0..self.layers.len() {
            let Some(mut l) = self.layers[k] else { continue };
            l.t += dt * l.speed;
            if let Some((from, dur)) = l.out {
                l.w -= (dt / dur) * from;
                if l.w <= 0.0 {
                    self.layers[k] = None;
                    continue;
                }
            } else {
                l.w = min(1.0, l.w + (if l.blend > 0.0 { dt / l.blend } else { 1.0 }));
            }
            self.layers[k] = Some(l);
            let lp = self.layer_pose(sh, &l);
            if k == 0 && self.player {
                self.root = sh.clips.as_ref().unwrap().root_at(l.clip, l.t * FPS, self.ratio);
            }
            pose = blend_pose(&sh.ctl, &pose, &lp, l.w);
        }
        if let Some(f) = self.fading.as_mut() {
            f.w -= dt / max(1e-3, f.dur);
            if f.w <= 0.0 {
                self.fading = None;
            } else {
                pose = blend_pose(&sh.ctl, &pose, &f.pose, f.w);
            }
        }
        // the look: the head's controls added, the eyes' weights for the face
        let mut look_w = Face::NONE;
        if self.look_at.is_some() {
            self.look_used = true;
        }
        if self.look_used {
            let mut m = [0.0f32; NB * 12];
            pose_matrices(&sh.ctl, &self.body, &pose, &mut self.cache, &mut m);
            let head = moved(&m, HEAD, &self.body.h0[HEAD]);
            let eyes = [head[0], head[1] + 0.07, head[2] + 0.08];
            let o = CHEST * 12;
            let fwd = [m[o + 2] as f64, m[o + 6] as f64, m[o + 10] as f64];
            let up = [m[o + 1] as f64, m[o + 5] as f64, m[o + 9] as f64];
            let root = self.root;
            let want = self.look_at.map(|a| dir_to(&eyes, &[a[0] - root[0], a[1] - root[1], a[2] - root[2]], &fwd, &up));
            let lo = self.looker.step(self.now, dt, want);
            let [nod, turn] = [sh.special[0], sh.special[1]];
            let n0 = pose.v_get(nod).unwrap_or(0.0) + lo.nod;
            let t0 = pose.v_get(turn).unwrap_or(0.0) + lo.turn;
            pose.v_set(nod, n0);
            pose.v_set(turn, t0);
            for i in 0..lo.n {
                look_w.set(lo.w[i].0, lo.w[i].1);
            }
        }
        // a hand's grip round what it holds, over the clips' hands
        if let Some((f, t)) = self.grip[0] {
            pose.v_set(sh.special[2], f);
            pose.v_set(sh.special[3], t);
        }
        if let Some((f, t)) = self.grip[1] {
            pose.v_set(sh.special[4], f);
            pose.v_set(sh.special[5], t);
        }
        // the shoes' stance, then the IK goals over it all (full.ts solvePose)
        if let Some(h) = &self.heel {
            with_heel(&mut pose, h);
        }
        {
            let limits = self.limits.as_deref();
            if let Some(l) = limits {
                clamp_pose(&sh.ctl, &mut pose, l, &LIMITED, &self.body.h0);
            }
            let root = self.root;
            let mut solver = Solver { ctl: &sh.ctl, body: &self.body, cache: &mut self.cache };
            for g in &self.ik {
                let at = [g.at[0] - root[0], g.at[1] - root[1], g.at[2] - root[2]];
                solver.solve_limb(&mut pose, &LIMBS[g.limb as usize], &at, g.pole.as_ref(), g.weight, limits);
            }
        }
        if street {
            street_matrices(&sh.ctl, &self.body, &pose, &mut self.cache, &mut self.fingers, street_out);
        }
        if heeled {
            let mut hp = pose;
            if let Some(h) = &self.street_heel {
                with_heel(&mut hp, h);
            }
            street_matrices(&sh.ctl, &self.body, &hp, &mut self.cache, &mut self.fingers, heeled_out);
        }
        // the face: the expression, the visemes now, the look's eyes and blink
        let mut face = self.expr.mix(&look_w);
        if self.info {
            if let Some((ks, t0)) = &self.visemes {
                let t = self.now - t0;
                let mut i = ks.len() as isize - 1;
                while i >= 0 && ks[i as usize].at > t {
                    i -= 1;
                }
                if i >= 0 {
                    let a = ks[i as usize];
                    let b = ks.get(i as usize + 1).copied();
                    let u = match b {
                        Some(b) => min(1.0, max(0.0, (t - a.at) / max(1e-3, b.at - a.at))),
                        None => min(1.0, (t - a.at) / a.dur),
                    };
                    let wa = viseme_weights(sh, a.vis, a.strength);
                    let wv = match b {
                        Some(b) => wa.lerp(&viseme_weights(sh, b.vis, b.strength), smooth((u - 0.4) / 0.6)),
                        None => wa.lerp(&Face::NONE, smooth((u - 0.5) / 0.5)),
                    };
                    face = face.mix(&wv);
                    if b.is_none() && u >= 1.0 {
                        self.visemes = None;
                    }
                }
            }
        }
        self.last_pose = pose;
        self.last_face = face;
        true
    }
}

/// expressions.ts visemeWeights
fn viseme_weights(sh: &Shared, vis: i32, strength: f64) -> Face {
    let mut f = Face::NONE;
    if vis >= 0 {
        for &(c, v) in &sh.visemes[vis as usize] {
            f.set(c, v * strength);
        }
    }
    f
}

/// controller.ts blendPose: each bone's whole turn slerped, the hips' move mixed, the fingers' controls mixed
pub fn blend_pose(ctl: &Controls, a: &Pose, b: &Pose, w: f64) -> Pose {
    if w >= 1.0 {
        return *b;
    }
    if w <= 0.0 {
        return *a;
    }
    let mut ta = [[0.0; 3]; NB];
    let mut tb = [[0.0; 3]; NB];
    ctl.pose_turns(a, &mut ta);
    ctl.pose_turns(b, &mut tb);
    let mut out = Pose::REST;
    for bone in 0..PROP {
        let q = slerp(&euler_q(&ta[bone]), &euler_q(&tb[bone]), w);
        let e = q_euler(&q);
        out.t_set(bone, [deg(e[0]), deg(e[1]), deg(e[2])]);
    }
    out.at = [a.at[0] + (b.at[0] - a.at[0]) * w, a.at[1] + (b.at[1] - a.at[1]) * w, a.at[2] + (b.at[2] - a.at[2]) * w];
    // (the fingers are controls, not turns: theirs mixed)
    let mix = |out: &mut Pose, k: usize| {
        let c = &ctl.list[k];
        if c.kind == CURL || c.kind == SPREAD {
            out.v_set(k, a.v_get(k).unwrap_or(0.0) * (1.0 - w) + b.v_get(k).unwrap_or(0.0) * w);
        }
    };
    for i in 0..a.v_n as usize {
        mix(&mut out, a.v_key[i] as usize);
    }
    for i in 0..b.v_n as usize {
        let k = b.v_key[i] as usize;
        if a.v_get(k).is_none() {
            mix(&mut out, k);
        }
    }
    out
}
