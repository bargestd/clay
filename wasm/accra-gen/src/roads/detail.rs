//! What stands along a street (src/gen/roads.ts buildRoadDetail, which says what is laid where; Rust since 20 Dec 2026,
//! bit for bit): the faces of raised surfaces, the kerbs with their inlets, the open and covered drains, guardrails,
//! median barriers and slabs over drains. Each call adds to the meshes held here until the caller takes them (RoadKernel
//! `made`), so a chunk's kerbs and drains cross once.
use super::conc::Conc;
use super::drops::Drops;
use super::line::{at, hash32, length, rand01, walk, Step};
use super::mesh::Batch;
use super::poly::{hi, lo};
use super::surf::ROAD_Y;
use accra_ground::drape::On;

// the road shader's layers (src/gen/roadKinds.ts L)
const CONCRETE: u8 = 3;
const CONCRETE_OLD: u8 = 4;
const LATERITE: u8 = 6;
const CONCRETE_CLEAN: u8 = 8;
const KERB: u8 = 10;
pub const SIDEWALK_UP: f64 = 0.13;
const KERB_H: f64 = 0.15;
const KERB_W: f64 = 0.18;
/// a dropped kerb's upstand over the road where it is flush (m)
const FLUSH: f64 = 0.012;
/// a kerb inlet's opening (m): its width along the kerb and its height over the road (the kerb's top 5 cm over it, a
/// lintel)
const INLET_W: f64 = 0.75;
const INLET_H: f64 = 0.1;

type Rgb = [u8; 3];
type Section = [(f64, f64)];
/// a kerbstone's section: metres back from the road face, metres above the road surface. Half-battered, then the others a
/// road's kerbs can be set to (src/roads/sides.ts CURB_STYLES: bullnose, square, splayed), as src/roads/cityMesh.ts
/// curbSection has them on the drawn roads
const BATTERED: [(f64, f64); 7] = [(0.0, -0.02), (0.004, 0.072), (0.02, 0.122), (0.036, 0.143), (0.058, KERB_H), (KERB_W, KERB_H), (KERB_W, -0.1)];
#[allow(clippy::excessive_precision)]
const BULLNOSE: [(f64, f64); 8] = [(0.0, -0.02), (0.0, 0.09999999999999999), (0.0038060233744356617, 0.11913417161825449), (0.014644660940672627, 0.13535533905932737), (0.030865828381745515, 0.14619397662556433),
    (0.05, KERB_H), (KERB_W, KERB_H), (KERB_W, -0.1)];
const SQUARE: [(f64, f64); 5] = [(0.0, -0.02), (0.0, KERB_H - 0.012), (0.012, KERB_H), (KERB_W, KERB_H), (KERB_W, -0.1)];
const SPLAYED: [(f64, f64); 5] = [(0.0, -0.02), (0.012, 0.025), (0.13, KERB_H), (KERB_W, KERB_H), (KERB_W, -0.1)];

/// how far back from the road the kerb's face is at height `z` over it
fn kerb_face(z: f64) -> f64 {
    for w in BATTERED.windows(2) {
        let ((o0, z0), (o1, z1)) = (w[0], w[1]);
        if z <= z1 { return if z1 > z0 { o0 + (o1 - o0) * hi(0.0, (z - z0) / (z1 - z0)) } else { o0 }; }
    }
    BATTERED[BATTERED.len() - 2].0
}

/// a covered drain's top, drawn by its own shader (CoverMesh, src/render/drainCover.ts)
#[derive(Default)]
pub struct Cover { pub base: u32, pub nv: u32, pub p: Vec<f32>, pub uv: Vec<f32>, pub par: Vec<u8>, pub idx: Vec<u32>, pub bb: [f64; 6] }
impl Cover {
    fn begin(&mut self, base: u32) {
        self.base = base;
        self.nv = 0;
        self.p.clear();
        self.uv.clear();
        self.par.clear();
        self.idx.clear();
        self.bb = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    }
    fn v(&mut self, x: f64, y: f64, h: f64, u: f64, o: f64, par: [u8; 4]) -> u32 {
        let q = [x, h, -y];
        self.p.extend_from_slice(&[q[0] as f32, q[1] as f32, q[2] as f32]);
        self.uv.extend_from_slice(&[u as f32, o as f32]);
        self.par.extend_from_slice(&par);
        for k in 0..3 {
            if q[k] < self.bb[k] { self.bb[k] = q[k]; }
            if q[k] > self.bb[k + 3] { self.bb[k + 3] = q[k]; }
        }
        self.nv += 1;
        self.base + self.nv - 1
    }
}

#[derive(Default)]
pub struct Detail {
    pub s: Batch,
    /// the openings, for the stencil mask
    pub mask: Batch,
    /// the concrete library's (`lib`: where it is on; else that concrete is the road shader's, in `s`)
    pub conc: Conc,
    pub lib: bool,
    /// covered drains' tops for their own shader (`traced`; else painted on `s`)
    pub cover: Cover,
    pub traced: bool,
    /// kerbstones with the road's wear (else plain runs)
    pub wear: bool,
    /// the open drains as collision (`pits`): their openings (a count, then that many x, y), and nine numbers a triangle of
    /// what is inside them
    pub pits: bool,
    pub open: Vec<f64>,
    pub tris: Vec<f64>,
    ts: Vec<f64>,
}

impl Detail {
    pub fn begin(&mut self, s: u32, mask: u32, conc: u32, cover: u32) {
        self.s.begin(s);
        self.mask.begin(mask);
        self.conc.begin(conc);
        self.cover.begin(cover);
        self.open.clear();
        self.tris.clear();
    }
    /// a vertex and a quad of a drain's or a footway's concrete
    fn cv(&mut self, x: f64, y: f64, h: f64, layer: u8, col: Rgb) -> u32 { if self.lib { self.conc.v(x, y, h, col) } else { self.s.v(x, y, h, layer, col) } }
    fn cq(&mut self, a: u32, b: u32, c: u32, d: u32) { if self.lib { self.conc.quad(a, b, c, d) } else { self.s.quad(a, b, c, d) } }

    /// the side faces of a raised surface (surf.rs `faces`' strips), from under the ground to its top
    pub fn faces(&mut self, a: &[f64]) {
        let side = if self.lib { [214, 212, 206] } else { [214, 210, 202] };
        let mut k = 0;
        while k < a.len() {
            let (m, left) = (a[k] as usize, a[k + 1] > 0.0);
            k += 2;
            let mut prev = None;
            for q in a[k..k + 4 * m].chunks_exact(4) {
                self.conc.floor = q[2];
                let (b, t) = (self.cv(q[0], q[1], q[2] - 0.05, CONCRETE, side), self.cv(q[0], q[1], q[3], CONCRETE, side));
                // outward = to the right of the edge when the surface is on its left
                if let Some((pb, pt)) = prev { if left { self.cq(pb, b, t, pt) } else { self.cq(b, pb, pt, t) } }
                prev = Some((b, t));
            }
            k += 4 * m;
        }
    }

    // ---------------------------------------------------------------------------------------------- kerbs
    /// A kerb along `p`, the carriageway on its left, bare or painted in 1 m blocks of `paint` and black, its section
    /// `style`. `along0`: where on its whole line the run starts, so a kerb built in parts, one a block, keeps its stones'
    /// and its paint's rhythm; `caps`: its ends that are the kerb's own, 1 the first and 2 the last, not a cut at the
    /// block's edge; `inlets`: metres along it
    #[allow(clippy::too_many_arguments)]
    pub fn kerb(&mut self, on: &On, drop: Option<&Drops>, p: &[f64], paint: Option<Rgb>, along0: f64, caps: u32, style: u32, inlets: &[f64]) {
        if inlets.is_empty() { self.kerb_run(on, drop, p, paint, along0, caps, style); return; }
        let (total, hw) = (length(p), INLET_W / 2.0);
        let mut at0: Vec<f64> = inlets.iter().copied().filter(|&d| d >= hw && d <= total - hw).collect();
        accra_ground::small::sort_f64(&mut at0);
        let (mut from, mut cap, mut run) = (0.0, caps & 1, Vec::new());
        // (laid in pieces between them, each inlet's gap its own)
        for d in at0 {
            if d - hw < from { continue; }
            if d - hw - from > 0.05 { slice(p, from, d - hw, &mut run); self.kerb_run(on, drop, &run, paint, along0 + from, cap, style); }
            self.inlet(on, p, d - hw, d + hw, paint, along0);
            from = d + hw;
            cap = 0;
        }
        if total - from > 0.05 { slice(p, from, total, &mut run); self.kerb_run(on, drop, &run, paint, along0 + from, cap | (caps & 2), style); }
    }
    #[allow(clippy::too_many_arguments)]
    fn kerb_run(&mut self, on: &On, drop: Option<&Drops>, p: &[f64], paint: Option<Rgb>, along0: f64, caps: u32, style: u32) {
        // (a point wherever it passes a dropped kerb's breaks, so its tapers run between them)
        let dense;
        let p = match drop.and_then(|d| densify(d, p)) { Some(q) => { dense = q; &dense[..] } None => p };
        if self.wear {
            let sec: &Section = match style { 1 => &BULLNOSE, 2 => &SQUARE, 3 => &SPLAYED, _ => &BATTERED };
            self.stones(on, drop, p, paint.unwrap_or([0; 3]), along0, caps, sec);
        } else if let Some(c) = paint {
            let total = length(p);
            let (mut d, mut i, mut run) = (0.0, along0.floor(), Vec::new());
            while d < total {
                let e = lo(total, i + 1.0 - along0);
                slice(p, d, e, &mut run);
                self.plain(on, drop, &run, if i % 2.0 != 0.0 { [42; 3] } else { c });
                d = e;
                i += 1.0;
            }
        } else { self.plain(on, drop, p, [196, 194, 188]); }
    }
    /// road face, top, back
    fn plain(&mut self, on: &On, drop: Option<&Drops>, p: &[f64], col: Rgb) {
        let Detail { s, ts, .. } = self;
        let mut prev: Option<[u32; 4]> = None;
        walk(on, p, 0.0, ts, |Step { x, y, nx, ny, h, .. }| {
            let (rx, ry) = (x - nx * KERB_W, y - ny * KERB_W);
            let (hr, f) = (on.h(rx, ry), drop.map_or(0.0, |d| d.kerb(x, y)));
            let top = KERB_H * (1.0 - f) + FLUSH * f;
            let c = [s.v(x, y, h + ROAD_Y - 0.02, CONCRETE_CLEAN, col), s.v(x, y, h + ROAD_Y + top, CONCRETE_CLEAN, col),
                s.v(rx, ry, hr + ROAD_Y + top, CONCRETE_CLEAN, col), s.v(rx, ry, hr - 0.05, CONCRETE_CLEAN, col)];
            if let Some(q) = prev { for k in 0..3 { s.quad(q[k], q[k + 1], c[k + 1], c[k]); } }
            prev = Some(c);
        });
    }
    /// With road wear: precast kerbstones in one run, with their coordinates (metres along, across from the road face, above
    /// the road) for the shader, which draws the 915 mm units, their joints, chips and grime, and the paint block by block.
    /// The colour is the paint (black = bare concrete)
    #[allow(clippy::too_many_arguments)]
    fn stones(&mut self, on: &On, drop: Option<&Drops>, p: &[f64], paint: Rgb, along0: f64, caps: u32, sec: &Section) {
        let Detail { s, ts, .. } = self;
        let n = sec.len() as u32;
        // (a section's corners follow one another: its first says where it is)
        let (mut first, mut prev) = (None, None);
        walk(on, p, along0, ts, |Step { x, y, nx, ny, along, h }| {
            let (hr, f) = (on.h(x - nx * KERB_W, y - ny * KERB_W), drop.map_or(0.0, |d| d.kerb(x, y)));
            let c = s.base + s.nv;
            for &(o, z) in sec {
                // (at a dropped kerb its section comes down to a flush upstand: its shader coordinates stay the stone's)
                s.vr(x - nx * o, y - ny * o, h + (hr - h) * (o / KERB_W) + ROAD_Y + if z > 0.0 { z * (1.0 - f) + lo(z, FLUSH) * f } else { z }, KERB, paint, [along, o, z, 0.0]);
            }
            match prev { Some(q) => for j in 0..n - 1 { s.quad(q + j, q + j + 1, c + j + 1, c + j); }, None => first = Some(c) }
            prev = Some(c);
        });
        let (Some(a), Some(b)) = (first, prev) else { return };
        if a == b { return; }
        for (r, bit) in [(a, 1), (b, 2)] {
            if caps & bit != 0 { for j in 1..n - 1 { s.tri(r, r + j, r + j + 1); s.tri(r, r + j + 1, r + j); } }
        }
    }
    /// A kerb inlet (Kobina, 10 Dec 2026: "some have drain holes for water to flow down into away from the roads at
    /// selected points"): the kerb cut along `p` from `d0` to `d1`, a lintel over the gap (the kerb's own section above the
    /// opening, its back carried down into the ground so the kerb reads whole from behind), and a box through the kerb
    /// under it: a floor from the road's level sloping down to the back, its sides (the kerb's section where it was cut),
    /// and a dark back as the pit beyond. Real faces, so it has depth from every side
    fn inlet(&mut self, on: &On, p: &[f64], d0: f64, d1: f64, paint: Option<Rgb>, along0: f64) {
        let mut run = Vec::new();
        slice(p, d0, d1, &mut run);
        if run.len() < 4 { return; }
        let (zo, fo) = (INLET_H, kerb_face(INLET_H));
        let Detail { s, mask, ts, wear, .. } = self;
        // (the lintel: the kerb's section above the opening, its face met at the opening's top, closed under by its soffit;
        // its back down to the kerb's foot, then back up to the soffit along itself, an edge of no width)
        let mut prof = Vec::new();
        if *wear {
            prof.push((fo, zo));
            prof.extend(BATTERED.iter().copied().filter(|q| q.1 > zo));
            prof.pop();
        } else { prof.extend_from_slice(&[(0.0, zo), (0.0, KERB_H)]); }
        prof.extend_from_slice(&[(KERB_W, KERB_H), (KERB_W, -0.1), (KERB_W, zo)]);
        let n = prof.len() as u32;
        let mut prev = None;
        walk(on, &run, along0 + d0, ts, |Step { x, y, nx, ny, along, h }| {
            let hr = on.h(x - nx * KERB_W, y - ny * KERB_W);
            let c = s.base + s.nv;
            for &(o, z) in &prof {
                let (px, py, pz) = (x - nx * o, y - ny * o, h + (hr - h) * (o / KERB_W) + ROAD_Y + z);
                if *wear { s.vr(px, py, pz, KERB, paint.unwrap_or([0; 3]), [along, o, z, 0.0]); } else { s.v(px, py, pz, CONCRETE_CLEAN, paint.unwrap_or([196, 194, 188])); }
            }
            if let Some(q) = prev {
                for j in 0..n - 1 { s.quad(q + j, q + j + 1, c + j + 1, c + j); }
                s.quad(q + n - 1, q, c, c + n - 1);
            }
            prev = Some(c);
        });
        // (the box under it: corners at the gap's two ends, from the kerb's face to just inside its back)
        let (Some(a), Some(b)) = (at(p, hi(1e-6, d0)), at(p, lo(length(p) - 1e-6, d1))) else { return };
        let c = |q: &[f64; 4], o: f64, z: f64| { let (x, y) = (q[0] - q[2] * o, q[1] - q[3] * o); [x, y, on.h(x, y) + ROAD_Y + z] };
        // (its floor's front a few millimetres over the road, so no edge of the ground shows between them)
        let (ux, uy, bk, fl, fb) = (b[0] - a[0], b[1] - a[1], KERB_W - 0.005, 0.003, -0.07);
        let f0 = kerb_face(fl);
        facing(s, [c(&a, f0, fl), c(&b, f0, fl), c(&b, bk, fb), c(&a, bk, fb)], CONCRETE_OLD, [70, 66, 60], [0.0, 0.0, 1.0]);
        facing(s, [c(&a, bk, fb - 0.02), c(&b, bk, fb - 0.02), c(&b, bk, zo), c(&a, bk, zo)], CONCRETE_OLD, [16, 15, 14], [(a[2] + b[2]) / 2.0, (a[3] + b[3]) / 2.0, 0.0]);
        let mut end = vec![(f0, fl)];
        end.extend(BATTERED.iter().copied().filter(|q| q.1 > fl && q.1 < zo));
        end.extend_from_slice(&[(fo, zo), (bk, zo), (bk, fb)]);
        // (a convex outline in the plane at one end, as a fan facing back into the box)
        for (q, fx, fy) in [(&a, ux, uy), (&b, -ux, -uy)] {
            let n = end.len();
            let id = s.base + s.nv;
            for &(o, z) in &end { let v = c(q, o, z); s.v(v[0], v[1], v[2], CONCRETE_OLD, [52, 49, 45]); }
            let [q0, q1, q2] = [end[0], end[n - 2], end[n - 1]].map(|(o, z)| c(q, o, z));
            let (ax, ay, az, bx, by, bz) = (q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2], q2[0] - q0[0], q2[1] - q0[1], q2[2] - q0[2]);
            let front = (ay * bz - az * by) * fx + (az * bx - ax * bz) * fy >= 0.0;
            for j in 1..n as u32 - 1 { if front { s.tri(id, id + j, id + j + 1) } else { s.tri(id, id + j + 1, id + j) } }
        }
        // (the opening's mask, in the kerb's face, both ways: the ground under the kerb stands higher than the box's floor
        // and is cut where it is seen through the opening, as over the open drains; under the lintel nothing else sees it)
        let m = [c(&a, f0, fl - 0.01), c(&b, f0, fl - 0.01), c(&b, fo, zo), c(&a, fo, zo)].map(|q| mask.v(q[0], q[1], q[2], 0, [255; 3]));
        mask.quad(m[0], m[1], m[2], m[3]);
        mask.quad(m[0], m[3], m[2], m[1]);
    }

    // ---------------------------------------------------------------------------------------------- drains
    /// Open U-channel (or a V-shaped earth ditch): inner walls, floor, lips, end caps, and the opening for the stencil mask.
    /// `caps`: which ends are capped, 1 the first and 2 the last (both: a whole drain; a drain built in parts, one a chunk,
    /// is capped at its own ends only). `bare`: the channel under a covered drain's slabs, walls and floor only (no lips,
    /// opening or collision: the slabs are over it).
    ///
    /// Nothing may show the ground through it from any side (Kobina, 10 Dec 2026, shots of the ground seen through a
    /// drain's top at a grazing look): the opening's mask lies between the ground and the walls' tops (3 cm over the
    /// ground, 3 cm under the tops) and reaches the walls. The terrain is cut wherever the mask is seen, and a mask above
    /// the ground was seen shifted from it at a slant: the ground left hanging over the near side of the channel, cut away
    /// past the far wall. Below the tops, the far wall hides whatever its mask cuts behind it, and the near wall's lip
    /// hides the ground it leaves; a lip's outer edge has a face down into the ground (a look under it went through the
    /// drain), and a capped end has a lip and a face of its own. A ditch has no walls above the ground: its mask lies at
    /// its edges.
    pub fn channel(&mut self, on: &On, p: &[f64], hw: f64, ditch: bool, caps: u32, bare: bool) {
        let mut ts = std::mem::take(&mut self.ts);
        let depth = if ditch { 0.35 } else { 0.6 };
        let lib = self.lib && !ditch;
        let wall: Rgb = if ditch { [175, 128, 98] } else if lib { [214, 212, 206] } else { [190, 186, 178] };
        let floor: Rgb = if ditch { [128, 86, 60] } else if lib { [150, 145, 136] } else { [100, 95, 86] };
        const FASCIA: f64 = 0.08;
        const LIP: f64 = 0.12;
        let pits = self.pits && !bare;
        // the last section: its vertices, its mask's, and as collision its left top, right top, middle and floor
        let mut prev: Option<[u32; 10]> = None;
        let mut prev_m = [0u32; 2];
        let mut prev_p: Option<[[f64; 3]; 4]> = None;
        let mut last = [0.0; 4];
        walk(on, p, 0.0, &mut ts, |Step { x, y, nx, ny, h, .. }| {
            let (lx, ly, rx, ry) = (x + nx * hw, y + ny * hw, x - nx * hw, y - ny * hw);
            // each lip sits on its own ground (drains cross slopes); the floor follows the centreline
            // ditches have no lip: their edges sit a centimetre under the ground, which closes over them at the cut line
            let lift = if ditch { -0.01 } else { 0.03 };
            let (gl, gr) = (on.h(lx, ly), on.h(rx, ry));
            let (hl, hr) = (gl + lift, gr + lift);
            let bot = lo(lo(hl, hr), h + 0.03) - depth;
            if lib { self.conc.floor = bot; }
            let mut c = [0u32; 10];
            if ditch {
                c[0] = self.s.v(lx, ly, hl, LATERITE, wall);
                c[1] = self.s.v(x, y, bot, LATERITE, floor);
                c[2] = self.s.v(rx, ry, hr, LATERITE, wall);
            } else {
                for (k, (x, y, z, col)) in [(lx, ly, hl + 0.03, wall), (lx, ly, bot, wall), (lx, ly, bot, floor), (rx, ry, bot, floor), (rx, ry, bot, wall), (rx, ry, hr + 0.03, wall)].into_iter().enumerate() {
                    c[k] = self.cv(x, y, z, CONCRETE, col);
                }
                if !bare {
                    let (ax, ay, bx, by) = (lx + nx * LIP, ly + ny * LIP, rx - nx * LIP, ry - ny * LIP);
                    let (ga, gb) = (on.h(ax, ay), on.h(bx, by));
                    for (k, (x, y, z)) in [(ax, ay, ga + 0.06), (bx, by, gb + 0.06), (ax, ay, ga - FASCIA), (bx, by, gb - FASCIA)].into_iter().enumerate() { c[6 + k] = self.cv(x, y, z, CONCRETE, wall); }
                }
            }
            // the opening's mask: wall to wall, 3 cm over the ground (a ditch's at its edges)
            let m = if bare { [0; 2] } else { [self.mask.v(lx, ly, if ditch { hl } else { gl + 0.03 }, 0, [255; 3]), self.mask.v(rx, ry, if ditch { hr } else { gr + 0.03 }, 0, [255; 3])] };
            if let Some(q) = prev {
                if ditch {
                    self.s.quad(q[0], q[1], c[1], c[0]);
                    self.s.quad(q[1], q[2], c[2], c[1]);
                } else {
                    self.cq(q[0], q[1], c[1], c[0]);       // left inner wall, faces the channel
                    self.cq(q[2], q[3], c[3], c[2]);       // floor
                    self.cq(q[4], q[5], c[5], c[4]);       // right inner wall
                    if !bare {
                        self.cq(q[6], q[0], c[0], c[6]);   // left lip
                        self.cq(q[5], q[7], c[7], c[5]);   // right lip
                        self.cq(q[6], c[6], c[8], q[8]);   // the left lip's outer face, down into the ground
                        self.cq(q[9], c[9], c[7], q[7]);   // the right lip's
                    }
                }
                if !bare { let q = prev_m; self.mask.quad(q[0], q[1], m[1], m[0]); self.mask.quad(q[0], m[0], m[1], q[1]); }
            } else if caps & 1 != 0 {
                if ditch { self.s.tri(c[2], c[1], c[0]); }       // start cap, faces along the ditch
                else {
                    self.cq(c[1], c[0], c[5], c[4]);              // start cap, faces along the channel
                    if !bare { self.end_lip(on, [x, y, nx, ny], hw, &c, -1.0, wall); }
                }
            }
            last = [x, y, nx, ny];
            prev = Some(c);
            prev_m = m;
            if pits {
                // (the walls' tops at the ground: the lip drawn on them is left out, a rim a walker would stub a toe on)
                let top = if ditch { 0.0 } else { -0.03 };
                let q = [[lx, ly, hl + top], [rx, ry, hr + top], if ditch { [x, y, bot] } else { [lx, ly, bot] }, if ditch { [x, y, bot] } else { [rx, ry, bot] }];
                let [lt, rt, lb, rb] = q;
                if let Some([plt, prt, plb, prb]) = prev_p {
                    self.open.extend_from_slice(&[4.0, plt[0], plt[1], lx, ly, rx, ry, prt[0], prt[1]]);
                    quad3(&mut self.tris, plt, plb, lb, lt);
                    if !ditch { quad3(&mut self.tris, plb, prb, rb, lb); }
                    quad3(&mut self.tris, prb, prt, rt, rb);
                } else if !ditch && caps & 1 != 0 { quad3(&mut self.tris, lt, lb, rb, rt); }
                prev_p = Some(q);
            }
        });
        if let (Some(e), true) = (prev, caps & 2 != 0) {
            if ditch { self.s.tri(e[0], e[1], e[2]); }            // end cap
            else {
                self.cq(e[4], e[5], e[0], e[1]);
                if !bare { self.end_lip(on, last, hw, &e, 1.0, wall); }
            }
        }
        if let (Some([lt, rt, lb, rb]), false, true) = (prev_p, ditch, caps & 2 != 0) { quad3(&mut self.tris, lt, lb, rb, rt); }
        self.ts = ts;
    }
    /// an end's lip, out `dir` (-1 back from the first section, 1 on from the last) along the drain, its top and the faces
    /// down into the ground under its three outer edges
    fn end_lip(&mut self, on: &On, [x, y, nx, ny]: [f64; 4], hw: f64, c: &[u32; 10], dir: f64, wall: Rgb) {
        const LIP: f64 = 0.12;
        let (dx, dy) = (ny * dir, -nx * dir);
        let (lx, ly, rx, ry) = (x + nx * (hw + LIP), y + ny * (hw + LIP), x - nx * (hw + LIP), y - ny * (hw + LIP));
        let (ex, ey, fx, fy) = (lx + dx * LIP, ly + dy * LIP, rx + dx * LIP, ry + dy * LIP);
        let (he, hf) = (on.h(ex, ey), on.h(fx, fy));
        let (e6, e7) = (self.cv(ex, ey, he + 0.06, CONCRETE, wall), self.cv(fx, fy, hf + 0.06, CONCRETE, wall));
        let (e6b, e7b) = (self.cv(ex, ey, he - 0.08, CONCRETE, wall), self.cv(fx, fy, hf - 0.08, CONCRETE, wall));
        if dir < 0.0 {
            self.cq(e7, c[7], c[6], e6);          // top
            self.cq(e6b, e7b, e7, e6);            // its end
            self.cq(e6, c[6], c[8], e6b);         // its left side, on from the left lip's
            self.cq(e7b, c[9], c[7], e7);         // its right side
        } else {
            self.cq(c[7], e7, e6, c[6]);
            self.cq(e7b, e6b, e6, e7);
            self.cq(c[6], e6, e6b, c[8]);
            self.cq(c[9], e7b, e7, c[7]);
        }
    }

    /// A covered drain: its top one sheet over the channel a run at a time, its edges down into the ground, its slabs' ends
    /// where one is missing (about one in twenty-five of the slab sections': the open channel under it, as an open drain).
    /// Its slabs are whole, each `ls` long (0.5 to 0.75 m, the drain's own), counted from its start; sections and missing
    /// slabs are whole slabs, so a drain built in parts lays them alike in every chunk. The slabs' joints, their slots, the
    /// cast cover's brushing and saw cuts are the shader's (High and Ultra, src/render/drainCover.ts: traced into, so they
    /// have depth at any angle), or painted (Low and Medium: the joints and slots dark on the road shader's concrete).
    /// `from`, `to`: the slabs whose start is that far along (m) are this chunk's, of a drain built in parts (`last`: its
    /// part is the drain's last); `cover`: the editor's per stretch of `p` (COVER + 1; 0 or none: the drain's mix); `ends`:
    /// the drain stops at `from` (1) or at `to` (2), its slabs within them and capped there, as at its own ends: a railway
    /// crossing's culvert
    #[allow(clippy::too_many_arguments)]
    pub fn covered(&mut self, on: &On, p: &[f64], hw: f64, k: u32, from: f64, to: f64, last: bool, cover: &[u8], ends: u32) {
        let total = length(p);
        if total < 0.3 { return; }
        let h = hash32(k.wrapping_mul(7919).wrapping_add(17));
        let n = hi(1.0, crate::walls::jround(total / (0.5 + rand01(h, 7) * 0.25)));
        let (ns, ls) = (n as i64, total / n);
        let d = Slabs { on, p, hw, k, ls, total, w: hw + COVER_OVER, edge: if self.lib { [214, 212, 206] } else { [196, 192, 184] } };
        // the stretches' ends along the drain (the editor's kinds are per stretch of its line)
        let mut seg = Vec::new();
        if cover.iter().any(|&v| v > 0) {
            let mut acc = 0.0;
            for i in 1..p.len() / 2 { acc += crate::walls::hyp(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]); seg.push(acc); }
        }
        // the drain's own mix: runs of 6 to 36 slabs (laid between its walls) and casts of 5 to 22, about a third of it
        // cast, which first by its number
        let mut mix = Vec::with_capacity(ns as usize);
        let (mut run, mut kind) = (0, if rand01(h, 9) < 0.35 { CAST } else { INSET });
        while (mix.len() as i64) < ns {
            let r = rand01(h, 40 + run);
            let n = if kind == CAST { 5 + (r * 18.0) as usize } else { 6 + (r * 31.0) as usize };
            mix.resize((mix.len() + n).min(ns as usize), kind);
            kind = if kind == CAST { INSET } else { CAST };
            run += 1;
        }
        let kind_of = |i: i64| {
            if !seg.is_empty() {
                let m = (i as f64 + 0.5) * ls;
                let mut g = 0;
                while g < seg.len() - 1 && seg[g] < m { g += 1; }
                if let Some(&c) = cover.get(g) { if c > 0 { return c - 1; } }
            }
            mix[i as usize]
        };
        let missing = |i: i64| kind_of(i) != CAST && rand01(hash32(k.wrapping_mul(7919).wrapping_add(i as u32)), 1) < 0.04;
        let i0 = hi(0.0, (from / ls - 1e-6).ceil()) as i64;
        let i1 = if last { ns } else { lo(n, if ends & 2 != 0 { (to / ls + 1e-6).floor() } else { (to / ls - 1e-6).ceil() }) as i64 };
        if i1 <= i0 { return; }
        let start_end = |q: i64| q == 0 || (ends & 1 != 0 && q == i0);
        let end_end = |q: i64| q == ns || (ends & 2 != 0 && q == i1);
        // the runs of this chunk's slabs: a sheet over each run of one kind, the open channel where slabs are missing
        let (mut a, mut run) = (i0, Vec::new());
        while a < i1 {
            let (gone, kind) = (missing(a), kind_of(a));
            let mut b = a + 1;
            while b < i1 && missing(b) == gone && (gone || kind_of(b) == kind) { b += 1; }
            if gone {
                // the channel under the missing slabs open, and on under the slabs either side a little, closed there
                let (d0, d1, under) = (a as f64 * ls, b as f64 * ls, 0.35);
                slice(p, d0, d1, &mut run);
                self.channel(on, &run, hw, false, start_end(a) as u32 | (end_end(b) as u32) << 1, false);
                if !start_end(a) { slice(p, hi(0.0, d0 - under), d0, &mut run); self.channel(on, &run, hw, false, 1, true); }
                if !end_end(b) { slice(p, d1, lo(total, d1 + under), &mut run); self.channel(on, &run, hw, false, 2, true); }
            } else {
                self.sheet(&d, a, b, kind);
                if start_end(a) || missing(a - 1) { self.end_face(&d, a, -1, !start_end(a)); }
                if end_end(b) || missing(b) { self.end_face(&d, b, 1, !end_end(b)); }
            }
            a = b;
        }
    }
    /// a slab run's end across the drain at slab `i` (its start, `dir` -1, or end, 1), down to the channel under it
    /// (`deep`: a missing slab beside it) or into the ground (the drain's own end)
    fn end_face(&mut self, d: &Slabs, i: i64, dir: i32, deep: bool) {
        let Some([x, y, nx, ny]) = at(d.p, lo(d.total - 1e-6, hi(1e-6, i as f64 * d.ls))) else { return };
        let (lx, ly, rx, ry) = (x + nx * d.w, y + ny * d.w, x - nx * d.w, y - ny * d.w);
        let (hl, hr) = (d.on.h(lx, ly), d.on.h(rx, ry));
        self.conc.floor = lo(hl, hr) - 0.6;
        let mut v = |x, y, z| self.cv(x, y, z, CONCRETE, d.edge);
        let (a, b) = (v(lx, ly, hl + COVER_UP), v(rx, ry, hr + COVER_UP));
        let (a2, b2) = (v(lx, ly, if deep { hl + COVER_UP - COVER_THICK } else { hl - 0.08 }), v(rx, ry, if deep { hr + COVER_UP - COVER_THICK } else { hr - 0.08 }));
        // (faces back along the drain at a run's start, on along it at its end)
        if dir < 0 { self.cq(a2, b2, b, a) } else { self.cq(b2, a2, a, b) }
    }
    /// the sheet over slabs ia .. ib (one kind), its edges into the ground
    fn sheet(&mut self, d: &Slabs, ia: i64, ib: i64, kind: u8) {
        let mut run = Vec::new();
        slice(d.p, ia as f64 * d.ls, ib as f64 * d.ls, &mut run);
        if run.len() < 4 { return; }
        let par = [kind, crate::walls::jround(d.ls * 100.0) as i64 as u8, d.k as u8, lo(255.0, crate::walls::jround(d.hw * 100.0)) as u8];
        let (w, mut ts) = (d.w, std::mem::take(&mut self.ts));
        let mut prev: Option<[u32; 6]> = None;
        walk(d.on, &run, 0.0, &mut ts, |Step { x, y, nx, ny, along, .. }| {
            let (lx, ly, rx, ry) = (x + nx * w, y + ny * w, x - nx * w, y - ny * w);
            let (hl, hr, u) = (d.on.h(lx, ly), d.on.h(rx, ry), ia as f64 + along / d.ls);
            self.conc.floor = lo(hl, hr) - 0.6;
            let (tl, tr) = if self.traced { (self.cover.v(lx, ly, hl + COVER_UP, u, w, par), self.cover.v(rx, ry, hr + COVER_UP, u, -w, par)) }
                else { (self.s.v(lx, ly, hl + COVER_UP, CONCRETE, d.edge), self.s.v(rx, ry, hr + COVER_UP, CONCRETE, d.edge)) };
            let mut v = |x, y, z| self.cv(x, y, z, CONCRETE, d.edge);
            let c = [tl, tr, v(lx, ly, hl + COVER_UP), v(rx, ry, hr + COVER_UP), v(lx, ly, hl - 0.08), v(rx, ry, hr - 0.08)];
            if let Some(q) = prev {
                // the top
                if self.traced { self.cover.idx.extend_from_slice(&[q[1], c[1], c[0], q[1], c[0], q[0]]); } else { self.s.quad(q[1], c[1], c[0], q[0]); }
                self.cq(q[2], c[2], c[4], q[4]);           // its left edge, down into the ground
                self.cq(q[5], c[5], c[3], q[3]);           // its right edge
            }
            prev = Some(c);
        });
        self.ts = ts;
        if !self.traced { self.paint(d, ia, ib, kind); }
    }
    /// Low and Medium: the joints and slots, and the cast cover's saw cuts, painted dark on the sheet a few millimetres over
    /// it
    fn paint(&mut self, d: &Slabs, ia: i64, ib: i64, kind: u8) {
        let (ls, hw, w) = (d.ls, d.hw, d.w);
        let s = &mut self.s;
        let mut mark = |m: f64, o0: f64, o1: f64, a0: f64, a1: f64| {
            let Some([x, y, nx, ny]) = at(d.p, lo(d.total - 1e-6, hi(1e-6, m))) else { return };
            let (tx, ty) = (ny, -nx);
            let (hl, hr) = (d.on.h(x + nx * w, y + ny * w), d.on.h(x - nx * w, y - ny * w));
            let z = |o: f64| hr + (hl - hr) * (o + w) / (2.0 * w) + COVER_UP + 0.006;
            let q = [(o1, a0), (o1, a1), (o0, a1), (o0, a0)].map(|(o, a)| s.v(x + nx * o + tx * a, y + ny * o + ty * a, z(o), CONCRETE, [40, 38, 35]));
            // (counter-clockwise from over it, as the sheet's top: along, then to its left)
            s.quad(q[3], q[2], q[1], q[0]);
        };
        if kind == CAST {
            let every = hi(3.0, crate::walls::jround(3.0 / ls)) as i64;
            for i in ia + 1..ib { if i % every == 0 { mark(i as f64 * ls, -w, w, -0.004, 0.004); } }
            return;
        }
        if kind == INSET {
            // (between the walls: the gap to each wall's top along each slab, the joints across it, a slot over each joint)
            let (e, sv) = (hw + 0.03, (hw + 0.02) * 0.58);
            for i in ia..ib {
                let m = (i as f64 + 0.5) * ls;
                mark(m, e, e + 0.01, -ls / 2.0, ls / 2.0);
                mark(m, -e - 0.01, -e, -ls / 2.0, ls / 2.0);
                if i > ia { mark(i as f64 * ls, -e, e, -0.004, 0.004); mark(i as f64 * ls, -sv, sv, -0.02, 0.02); }
            }
            return;
        }
        for i in ia..ib {
            if i > ia { mark(i as f64 * ls, -w, w, -0.009, 0.009); }
            let m = (i as f64 + 0.5) * ls;
            mark(m, hw * 0.4, hw * 0.4 + 0.12, -0.02, 0.02);
            mark(m, -hw * 0.4 - 0.12, -hw * 0.4, -0.02, 0.02);
        }
    }

    // ---------------------------------------------------------------------------------------------- barriers, slabs
    /// steel W-beam guardrail: posts every 2 m and a two-sided rail band 0.5-0.8 m up
    pub fn guardrail(&mut self, on: &On, p: &[f64]) {
        let Detail { s, ts, .. } = self;
        let (total, r) = (length(p), 0.06);
        let mut d = 0.5;
        while d < total {
            let Some([x, y, nx, ny]) = at(p, d) else { break };
            let (tx, ty, h) = (ny, -nx, on.h(x, y));
            let c = [(-r, -r), (r, -r), (r, r), (-r, r)].map(|(a, b)| (x + nx * a + tx * b, y + ny * a + ty * b));
            let bot = c.map(|(x, y)| s.v(x, y, h - 0.1, CONCRETE_CLEAN, [120, 124, 128]));
            let top = c.map(|(x, y)| s.v(x, y, h + 0.78, CONCRETE_CLEAN, [120, 124, 128]));
            for k in 0..4 { let f = (k + 1) % 4; s.quad(bot[f], bot[k], top[k], top[f]); }
            d += 2.0;
        }
        let mut prev: Option<[u32; 5]> = None;
        walk(on, p, 0.0, ts, |Step { x, y, nx, ny, h, .. }| {
            // the beam sits on the road side of the posts
            let (x, y) = (x + nx * 0.1, y + ny * 0.1);
            let c = [(0.0, 0.5), (0.0, 0.62), (0.06, 0.66), (0.0, 0.7), (0.0, 0.82)].map(|(o, z)| if o > 0.0 { s.v(x + nx * o, y + ny * o, h + z, CONCRETE_CLEAN, [170, 176, 182]) } else { s.v(x, y, h + z, CONCRETE_CLEAN, [170, 176, 182]) });
            if let Some(q) = prev { for k in 0..4 { s.quad(q[k], c[k], c[k + 1], q[k + 1]); s.quad(q[k], q[k + 1], c[k + 1], c[k]); } }
            prev = Some(c);
        });
    }
    /// concrete median barrier (New Jersey profile): 0.6 m base, 0.2 m top, 0.8 m tall
    pub fn barrier(&mut self, on: &On, p: &[f64]) {
        const PROF: [(f64, f64); 8] = [(-0.3, -0.05), (-0.28, 0.08), (-0.13, 0.28), (-0.1, 0.8), (0.1, 0.8), (0.13, 0.28), (0.28, 0.08), (0.3, -0.05)];
        let Detail { s, ts, .. } = self;
        let mut prev: Option<[u32; 8]> = None;
        walk(on, p, 0.0, ts, |Step { x, y, nx, ny, h, .. }| {
            let c = PROF.map(|(o, z)| s.v(x + nx * o, y + ny * o, h + z, CONCRETE_CLEAN, [214, 212, 206]));
            if let Some(q) = prev { for k in 0..7 { s.quad(q[k], q[k + 1], c[k + 1], c[k]); } }
            prev = Some(c);
        });
    }
    /// a slab over an open drain at a compound's gate
    pub fn slab(&mut self, on: &On, p: &[f64], hw: f64) {
        let Detail { s, ts, .. } = self;
        let mut prev: Option<[u32; 2]> = None;
        walk(on, p, 0.0, ts, |Step { x, y, nx, ny, h, .. }| {
            let t = h + 0.1;
            let c = [s.v(x + nx * hw, y + ny * hw, t, CONCRETE_OLD, [178, 174, 166]), s.v(x - nx * hw, y - ny * hw, t, CONCRETE_OLD, [178, 174, 166])];
            if let Some(q) = prev { s.quad(q[0], q[1], c[1], c[0]); }
            prev = Some(c);
        });
    }
}

/// a covered drain's sections (src/gen/roads.ts COVER: 0 precast slabs over its walls' tops): cast over and brushed, or
/// slabs laid between its walls
const CAST: u8 = 1;
const INSET: u8 = 2;
/// how far a covered drain's top stands over the ground at its edges (m: a centimetre under a raised sidewalk's top, so one
/// beside a sidewalk reads level with it and no step of the sidewalk's side shows over it), how thick its slabs are, how far
/// past the channel's walls it reaches each side (the open channel's lips reach as far, so the two meet edge to edge)
const COVER_UP: f64 = SIDEWALK_UP - 0.01;
const COVER_THICK: f64 = 0.12;
const COVER_OVER: f64 = 0.12;
/// a covered drain as its parts are laid: its line and length, half its channel, its number, a slab's length, half its top
struct Slabs<'a> { on: &'a On<'a>, p: &'a [f64], hw: f64, k: u32, ls: f64, total: f64, w: f64, edge: Rgb }

fn quad3(t: &mut Vec<f64>, a: [f64; 3], b: [f64; 3], c: [f64; 3], d: [f64; 3]) { for q in [a, b, c, a, c, d] { t.extend_from_slice(&q); } }

/// a quad of map points, wound to face `f` (the solid material draws front faces only)
pub fn facing(s: &mut Batch, p: [[f64; 3]; 4], layer: u8, col: Rgb, f: [f64; 3]) {
    let (a, b, d) = (p[0], p[1], p[3]);
    let (ux, uy, uz, vx, vy, vz) = (b[0] - a[0], b[1] - a[1], b[2] - a[2], d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    let front = (uy * vz - uz * vy) * f[0] + (uz * vx - ux * vz) * f[1] + (ux * vy - uy * vx) * f[2] >= 0.0;
    let i = p.map(|q| s.v(q[0], q[1], q[2], layer, col));
    if front { s.quad(i[0], i[1], i[2], i[3]) } else { s.quad(i[0], i[3], i[2], i[1]) }
}

/// the part of a line between distances `a` and `b` (roads.ts slice)
pub fn slice(p: &[f64], a: f64, b: f64, out: &mut Vec<f64>) {
    out.clear();
    let mut acc = 0.0;
    for i in 1..p.len() / 2 {
        let (x0, y0, x1, y1) = (p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1]);
        let l = crate::walls::hyp(x1 - x0, y1 - y0);
        let (s0, s1) = (acc, acc + l);
        acc = s1;
        if s1 < a || s0 > b || l == 0.0 { continue; }
        let (fa, fb) = (hi(0.0, (a - s0) / l), lo(1.0, (b - s0) / l));
        if out.is_empty() { out.extend_from_slice(&[x0 + (x1 - x0) * fa, y0 + (y1 - y0) * fa]); }
        out.extend_from_slice(&[x0 + (x1 - x0) * fb, y0 + (y1 - y0) * fb]);
    }
}

/// a line with a point added wherever it crosses a drop's break line (none: as it was)
fn densify(d: &Drops, p: &[f64]) -> Option<Vec<f64>> {
    let (mut out, mut ts, mut added) = (Vec::new(), Vec::new(), false);
    let n = p.len() / 2;
    for i in 0..n {
        out.extend_from_slice(&p[2 * i..2 * i + 2]);
        if i + 1 >= n { break; }
        let (x0, y0, x1, y1) = (p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3]);
        ts.clear();
        d.breaks(x0, y0, x1, y1, &mut ts);
        accra_ground::small::sort_f64(&mut ts);
        for &t in &ts { if t > 1e-4 && t < 1.0 - 1e-4 { out.extend_from_slice(&[x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); added = true; } }
    }
    added.then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slices_join_where_they_were_cut() {
        let p = [0.0, 0.0, 3.0, 0.0, 3.0, 4.0];
        let (mut a, mut b) = (Vec::new(), Vec::new());
        slice(&p, 0.0, 5.0, &mut a);
        slice(&p, 5.0, 7.0, &mut b);
        assert_eq!(a, [0.0, 0.0, 3.0, 0.0, 3.0, 2.0]);
        assert_eq!(b, [3.0, 2.0, 3.0, 4.0]);
        assert_eq!(length(&a) + length(&b), length(&p));
    }

    #[test]
    fn the_kerbs_face_is_met_at_the_opening() {
        assert_eq!(kerb_face(0.072), 0.004);
        assert!(kerb_face(INLET_H) > 0.004 && kerb_face(INLET_H) < 0.02);
    }
}
