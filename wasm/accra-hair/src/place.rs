//! src/human/hair/place.ts placeHair (and basePlaces) with what grow.ts's placeNow does round it (each root's render
//! vertex in its w, the sets' spheres as bound, the cards' sphere as three computes it), bit for bit: the hair worker's
//! placing of a crowd's person, on the style it grew last, onto what it was given last (render positions, clothes, a
//! hat). What it keeps between placings is the TypeScript's PlaceMemo and its kept style: the warp and the anchors'
//! places it was made through, the vertices the roots stand on and their turns, each set's RootKeep.
use crate::hat::Hat;
use crate::js::{max, min, now};
use crate::shell::{rest_box, rest_cards, Garment, RestScratch, Shell};
use crate::skin::Bound;
use crate::turns::{bound_vertices, head_scale, place_bound, vertex_turns, RootKeep};
use crate::warp::{warp_cards, Warp};

/// what every placing reads (place.ts PlaceCtx), made once a worker
pub struct Ctx {
    pub s: f64,
    pub f: [f64; 3],
    pub base_pos: Vec<f32>,
    pub render_of: Vec<u32>,
    pub anchor_ids: Vec<u32>,
    pub anchor_src: Vec<f32>,
    pub anchor_head: usize,
    pub base_tri: Vec<u32>,
    pub vt_at: Vec<u32>,
    pub vt_tri: Vec<u32>,
}

/// a kept set (grow.ts Placing.kept.sets) and its last placing
pub struct Set {
    /// 0 the head's, 1 the face's, 2 the body's
    pub kind: u8,
    pub count: usize,
    pub bind: Bound,
    pub rnd: Vec<f32>,
    pub keep: Option<RootKeep>,
    pub root: Vec<f32>,
    pub rot: Vec<f32>,
    pub sphere: Option<[f64; 4]>,
}
/// the kept cards (as grown, his head space) and their last placing
pub struct Cards {
    pub pos: Vec<f32>,
    pub nrm: Vec<i8>,
    pub tan: Vec<i8>,
    pub rest: Option<(Vec<u32>, Bound)>,
    pub out_pos: Vec<f32>,
    pub out_nrm: Vec<i8>,
    pub out_tan: Vec<i8>,
}

/// place.ts SET_REACH (m): how far each set's strands reach past their roots
const REACH: [f64; 3] = [0.75, 0.3, 0.08];

/// the results' slots (`res`): bScale; rest (has, rested, clothesMs, clothesTris); hat (has, hidden, inside, pressed);
/// the cards' sphere (x, y, z, r); each set's sphere (has, x, y, z, r) from SET0
pub const R_BSCALE: usize = 0;
pub const R_REST: usize = 1;
pub const R_HAT: usize = 5;
pub const R_CARDS: usize = 9;
pub const R_SET0: usize = 13;
/// (the phases' ms, for the bench: the base and the turns, the sets, the warp made, the cards warped, the rest, the
/// hat, the spheres)
pub const R_MS: usize = 24;
pub const RES: usize = 32;

#[derive(Default)]
pub struct Placing {
    /// PlaceMemo: the warp last made (the context it was made for, the anchors' places it was made through), the
    /// vertices the roots stand on (None: to find again), their turns
    warp: Option<(usize, Vec<f32>, Warp)>,
    turn_verts: Option<Vec<u32>>,
    turns: Vec<f32>,
    /// the style kept (None: nothing grown yet)
    pub kept: bool,
    pub sets: Vec<Set>,
    pub cards: Option<Cards>,
    /// what it is placed on
    pub pos: Option<Vec<f32>>,
    pub garments: Vec<Garment>,
    pub hat: Option<Hat>,
    /// scratch
    cpos: Vec<f32>,
    dst: Vec<f32>,
    sa: Vec<f64>,
    sb: Vec<f64>,
    rest_sc: RestScratch,
    pub res: Vec<f64>,
}

#[inline(always)]
fn rd(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}

/// place.ts rootSphere: a set's roots' sphere as placed (`br` 4 a root), and `reach` about it; None with none
fn root_sphere(br: &[f32], n: usize, reach: f64) -> Option<[f64; 4]> {
    if n == 0 {
        return None;
    }
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for r in 0..n {
        for k in 0..3 {
            let x = rd(br, 4 * r + k);
            if x < lo[k] {
                lo[k] = x;
            }
            if x > hi[k] {
                hi[k] = x;
            }
        }
    }
    let (cx, cy, cz) = ((lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, (lo[2] + hi[2]) / 2.0);
    let mut r2 = 0.0f64;
    for r in 0..n {
        let (dx, dy, dz) = (rd(br, 4 * r) - cx, rd(br, 4 * r + 1) - cy, rd(br, 4 * r + 2) - cz);
        r2 = max(r2, dx * dx + dy * dy + dz * dz);
    }
    Some([cx, cy, cz, r2.sqrt() + reach])
}

/// three's BufferGeometry.computeBoundingSphere over places (3 a vertex): the box's middle, the farthest from it
fn three_sphere(p: &[f32]) -> [f64; 4] {
    let n = p.len() / 3;
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for i in 0..n {
        for k in 0..3 {
            let x = p[i * 3 + k] as f64;
            lo[k] = min(lo[k], x);
            hi[k] = max(hi[k], x);
        }
    }
    let empty = hi[0] < lo[0] || hi[1] < lo[1] || hi[2] < lo[2];
    let c = if empty { [0.0; 3] } else { [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5] };
    let mut r2 = 0.0f64;
    for i in 0..n {
        let (dx, dy, dz) = (c[0] - p[i * 3] as f64, c[1] - p[i * 3 + 1] as f64, c[2] - p[i * 3 + 2] as f64);
        r2 = max(r2, dx * dx + dy * dy + dz * dz);
    }
    [c[0], c[1], c[2], r2.sqrt()]
}

impl Placing {
    pub fn new() -> Placing {
        Placing { res: vec![0.0; RES], ..Default::default() }
    }

    /// grow.ts keepGrown: a new style kept (its sets and cards follow); the roots' vertices to find again
    pub fn keep_begin(&mut self) {
        self.kept = true;
        self.sets.clear();
        self.cards = None;
        self.turn_verts = None;
    }

    /// the hair onto the character (place.ts placeHair, with placeNow's roots' render vertices and spheres): false
    /// where placeNow answers null (nothing grown, or no positions yet)
    pub fn place(&mut self, ctx_id: usize, c: &Ctx) -> bool {
        if !self.kept {
            return false;
        }
        let Some(pos) = self.pos.as_deref() else { return false };
        let mut tp = now();
        let mut ms = [0.0f64; 7];
        let mut lap = |i: usize, ms: &mut [f64; 7]| {
            let t = now();
            ms[i] = t - tp;
            tp = t;
        };
        let (bp, src) = (&c.base_pos[..], &c.anchor_src[..]);
        let nv = bp.len() / 3;
        // basePlaces
        let cpos = &mut self.cpos;
        cpos.clear();
        cpos.resize(nv * 3, 0.0);
        for v in 0..nv {
            match c.render_of.get(v) {
                Some(&r) => {
                    let r = r as usize * 3;
                    for k in 0..3 {
                        cpos[v * 3 + k] = rd(pos, r + k) as f32;
                    }
                }
                None => cpos[v * 3..v * 3 + 3].fill(f32::NAN),
            }
        }
        // (the anchors on the character: a vertex past the base's leaves its 0s, as `set` of an empty subarray does)
        let dst = &mut self.dst;
        dst.clear();
        dst.resize(src.len(), 0.0);
        for (i, &v) in c.anchor_ids.iter().enumerate() {
            let v = v as usize;
            if v < nv && i * 3 + 3 <= dst.len() {
                dst[i * 3..i * 3 + 3].copy_from_slice(&cpos[v * 3..v * 3 + 3]);
            }
        }
        self.res.fill(0.0);
        self.res[R_BSCALE] = head_scale(src, dst, c.anchor_head) / c.s;
        // (each root turned as the skin round it turns: its corners' turns, blended)
        let has_turns = !self.sets.is_empty();
        if has_turns {
            if self.turn_verts.is_none() {
                let binds: Vec<&Bound> = self.sets.iter().map(|s| &s.bind).collect();
                let mut tv = Vec::new();
                bound_vertices(&binds, nv, &mut tv);
                self.turn_verts = Some(tv);
            }
            if self.turns.len() != nv * 4 {
                self.turns = vec![0.0; nv * 4];
            }
            vertex_turns(&c.vt_at, &c.vt_tri, &c.base_tri, bp, cpos, self.turn_verts.as_deref().unwrap(), &mut self.turns);
        }
        lap(0, &mut ms);
        for s in self.sets.iter_mut() {
            // (placeNow: fresh arrays, each root's w its render vertex)
            s.root.clear();
            s.root.resize(s.count * 4, 0.0);
            s.rot.clear();
            s.rot.resize(s.count * 4, 0.0);
            for r in 0..s.count {
                s.root[r * 4 + 3] = match s.bind.vertex.get(r).and_then(|&v| c.render_of.get(v as usize)) {
                    Some(&x) => x as f32,
                    None => f32::NAN,
                };
            }
            place_bound(&s.bind, bp, cpos, &mut s.root, &mut s.rot, 4, if has_turns { Some(&self.turns) } else { None });
            if s.kind != 2 {
                if s.keep.is_none() {
                    s.keep = Some(RootKeep::new(&s.bind, &c.base_tri, &c.vt_at, &c.vt_tri, &s.rnd, s.kind == 1));
                }
                s.keep.as_mut().unwrap().apply(&s.bind, &c.base_tri, bp, cpos, &mut s.rot);
            }
            s.sphere = root_sphere(&s.root, s.bind.count, REACH[s.kind.min(2) as usize]);
        }
        lap(1, &mut ms);
        if let Some(cards) = self.cards.as_mut() {
            let same = matches!(&self.warp, Some((id, d, _)) if *id == ctx_id && d.len() == dst.len() && d.iter().zip(dst.iter()).all(|(a, b)| a == b));
            if !same {
                let w = Warp::new(c.s, c.f, src, dst, &mut self.sa, &mut self.sb);
                self.warp = Some((ctx_id, dst.clone(), w));
            }
            lap(2, &mut ms);
            let warp = &mut self.warp.as_mut().unwrap().2;
            let n = cards.pos.len() / 3;
            cards.out_pos.clear();
            cards.out_pos.resize(n * 3, 0.0);
            cards.out_nrm.clear();
            cards.out_nrm.resize(n * 4, 0);
            cards.out_tan.clear();
            cards.out_tan.resize(n * 4, 0);
            warp_cards(warp, &cards.pos, &cards.nrm, &cards.tan, &mut cards.out_pos, &mut cards.out_nrm, &mut cards.out_tan);
            lap(3, &mut ms);
            // (the hair on the neck, the shoulders and the back back out onto this body, and onto the clothes worn)
            let tc = now();
            let mut shell = match &cards.rest {
                Some((_, rb)) if !self.garments.is_empty() => Shell::of(&self.garments, rest_box(rb, cpos).as_ref()),
                _ => None,
            };
            let rested = match &cards.rest {
                Some((vx, rb)) => rest_cards(vx, rb, cpos, &mut cards.out_pos, shell.as_mut(), &mut self.rest_sc),
                None => 0,
            };
            self.res[R_REST] = 1.0;
            self.res[R_REST + 1] = rested as f64;
            self.res[R_REST + 2] = now() - tc;
            self.res[R_REST + 3] = shell.as_ref().map_or(0, |s| s.triangles) as f64;
            lap(4, &mut ms);
        }
        // (under a hat: the head's strands rooted in the crown, the cards in it and pressed under its rim)
        if let Some(hat) = &self.hat {
            let head = self.sets.iter_mut().find(|s| s.kind == 0).map(|s| &mut s.root[..]);
            let cards = self.cards.as_mut().map(|c| &mut c.out_pos[..]);
            let [h, i, p] = hat.over_hair(head, cards);
            self.res[R_HAT] = 1.0;
            self.res[R_HAT + 1] = h as f64;
            self.res[R_HAT + 2] = i as f64;
            self.res[R_HAT + 3] = p as f64;
            lap(5, &mut ms);
        }
        if let Some(cards) = &self.cards {
            let sp = three_sphere(&cards.out_pos);
            self.res[R_CARDS..R_CARDS + 3].copy_from_slice(&sp[..3]);
            self.res[R_CARDS + 3] = sp[3] + 0.15;
        }
        for (i, s) in self.sets.iter().enumerate().take((RES - R_SET0) / 5) {
            let o = R_SET0 + i * 5;
            if let Some(sp) = s.sphere {
                self.res[o] = 1.0;
                self.res[o + 1..o + 5].copy_from_slice(&sp);
            }
        }
        lap(6, &mut ms);
        self.res[R_MS..R_MS + 7].copy_from_slice(&ms);
        true
    }
}
