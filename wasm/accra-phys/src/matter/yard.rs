//! The physics playground's door (playground/physics.html, src/workers/matter.worker.ts): one world, some ground, a tank of
//! water, and the materials engine with nothing of the game round it. The game will hold a `Matter` of its own the same way.
//!
//! The page asks in numbers and reads what it draws out of this memory: where each thing is (`poses`), the thing last made
//! again (`mesh_*`), the soft things' points, and what happened (`events`). One call a frame to step, one a changed thing.
use super::coach::{self, Coach, Coat};
use super::kinds::*;
use super::mesh::{self, Mesh};
use super::table::*;
use super::*;
use wasm_bindgen::prelude::*;

/// a thing's record in `poses`: where, turned how, its serial (0: nobody there)
const POSE: usize = 8;

#[wasm_bindgen]
pub struct Yard {
    pub(crate) ph: Phys,
    pub(crate) m: Matter,
    /// the things that are drawn from models of their own (own.rs)
    pub(crate) own: own::Own,
    ground: Vec<(u8, [f32; 4], f32)>,
    poses: Vec<f32>,
    mesh: Mesh,
    soft: Vec<f32>,
    soft_idx: Vec<u32>,
    due: f32,
    out: Vec<f32>,
    made: (usize, u32),
    /// the vehicle whose model was bent last, and whether one was this step
    bent: (usize, bool),
    /// the vehicles' models by kind, and the one last bent
    coaches: Vec<(u16, Coach)>,
    coat: Coat,
    /// how many lamps and windows each slot's vehicle has lost, and whose they were
    lost: Vec<(u32, u32)>,
}

fn v(x: f32, y: f32, z: f32) -> Vector { Vector::new(x, y, z) }

#[wasm_bindgen]
impl Yard {
    #[wasm_bindgen(constructor)]
    pub fn new(loose: usize, pieces: usize, voices: usize, scrapes: usize, soft: usize) -> Yard {
        Yard { own: own::Own::default(), ph: Phys::new(), m: Matter::new(Caps { loose, pieces, voices, scrapes, soft }), ground: vec![], poses: vec![0.0; SLOTS * POSE], mesh: Mesh::default(), soft: Vec::with_capacity(4096), soft_idx: Vec::with_capacity(4096), due: 0.0, out: Vec::with_capacity(256), made: (0, 0), bent: (usize::MAX, false), coaches: vec![], coat: Coat::default(), lost: vec![(0, 0); SLOTS] }
    }
    pub fn caps(&mut self, loose: usize, pieces: usize, voices: usize, scrapes: usize, soft: usize) { self.m.caps = Caps { loose, pieces, voices, scrapes, soft }; }

    // ---- the ground, the walls that stay, the tank
    pub fn floor(&mut self, mat: usize, x0: f32, z0: f32, x1: f32, z1: f32, y: f32) {
        self.fixed(mat, (x0 + x1) * 0.5, y - 0.5, (z0 + z1) * 0.5, (x1 - x0) * 0.5, 0.5, (z1 - z0) * 0.5, G_GROUND);
        self.ground.push((mat as u8, [x0, z0, x1, z1], y));
    }
    #[allow(clippy::too_many_arguments)]
    pub fn wall(&mut self, mat: usize, x: f32, y: f32, z: f32, hx: f32, hy: f32, hz: f32) { self.fixed(mat, x, y, z, hx, hy, hz, G_GROUND); }
    #[allow(clippy::too_many_arguments)]
    fn fixed(&mut self, mat: usize, x: f32, y: f32, z: f32, hx: f32, hy: f32, hz: f32, g: u32) {
        let c = ColliderBuilder::cuboid(hx, hy, hz).translation(v(x, y, z)).friction(0.6).collision_groups(groups(g, G_ALL)).user_data(mat_bits(mat));
        self.ph.w.insert_collider(c, None);
    }
    pub fn tank(&mut self, x0: f32, y0: f32, z0: f32, x1: f32, y1: f32, z1: f32) { self.m.tank = Some(Tank { min: v(x0, y0, z0), max: v(x1, y1, z1) }); }
    pub fn ground_at(&self, x: f32, z: f32) -> i32 { self.ground.iter().rev().find(|g| x >= g.1[0] && x <= g.1[2] && z >= g.1[1] && z <= g.1[3]).map_or(-1, |g| g.0 as i32) }
    pub fn rain(&mut self, how: f32, felt: f32) { self.m.rain = how; self.m.rain_felt = felt; }
    pub fn dry_up(&mut self) { self.m.dry_up(); }

    // ---- things
    /// `own`: what this one has of its own, f::N numbers a part (NaN: as its kind), or nothing
    pub fn place(&mut self, id: u32, kind: u16, x: f32, y: f32, z: f32, turn: f32, own: &[f32]) {
        let own = own.chunks_exact(f::N).map(|c| std::array::from_fn(|k| c[k])).collect();
        self.m.place(&mut self.ph, id, Placed { kind, at: Pose::from_parts(v(x, y, z), Rotation::from_rotation_y(turn)), own, touched: false });
    }
    pub fn unplace(&mut self, id: u32) { self.m.unplace(&mut self.ph, id); }
    pub fn restore(&mut self, id: u32) { self.m.restore(&mut self.ph, id); }
    /// the player has gone `near` m from everything there: what was broken comes back; how many did
    pub fn away(&mut self, x: f32, z: f32, near: f32) -> u32 { self.m.away(&mut self.ph, x, z, near) }
    /// what lies about that nobody placed: gone
    pub fn sweep(&mut self) {
        for k in 0..SLOTS { if self.m.things[k].as_ref().is_some_and(|t| t.root == NONE || t.age > 1) { self.m.remove(&mut self.ph, k); } }
        self.m.dry_up();
    }
    /// a material's field changed (NaN: as it was made), or a kind's part's; the things of it are made again by the page
    pub fn set_mat(&mut self, m: usize, k: usize, x: f32) { self.m.book.mats[m][k] = x; self.m.materials(); }
    pub fn set_kind(&mut self, kind: usize, part: usize, k: usize, x: f32) { self.m.book.kinds[kind][part][k] = x; }

    // ---- what is done to them
    /// thrown from a place at a speed (m/s along each axis), cleared after `life` s; its slot, -1 when there is no room
    #[allow(clippy::too_many_arguments)]
    pub fn throw(&mut self, kind: u16, x: f32, y: f32, z: f32, vx: f32, vy: f32, vz: f32, kg: f32, life: f32) -> i32 {
        let turn = Rotation::from_rotation_y((-vz).atan2(vx));
        // (a kind's parts stand on its foot: a weight to strike with is given by its middle's height)
        let up = if (RAM..SAMPLE).contains(&kind) { RAMS[(kind - RAM) as usize].up } else { def(kind).first().map_or(0.0, |d| d.at[1]) };
        self.m.throw(&mut self.ph, kind, Pose::from_parts(v(x, y - up, z), turn), v(vx, vy, vz), kg, if life > 0.0 { life } else { f32::INFINITY }).map_or(-1, |s| s as i32)
    }
    /// a placed thing taken up and let go from `h` m over where it stood, turned a little; false for what is fixed
    pub fn lift(&mut self, id: u32, h: f32) -> bool {
        let Some(s) = self.m.restore(&mut self.ph, id) else { return false };
        let t = self.m.things[s].as_ref().unwrap();
        // (a cloth or a sack is made again up there)
        if t.soft.is_some() {
            let Some(p) = self.m.placed[id as usize].clone() else { return false };
            let mut up = p.clone();
            up.at.translation.y += h;
            self.m.place(&mut self.ph, id, up);
            self.m.placed[id as usize] = Some(Placed { touched: true, ..p });
            return true;
        }
        let Some(b) = self.ph.w.bodies.get_mut(t.body).filter(|b| b.is_dynamic()) else { return false };
        let p = *b.position();
        b.set_position(Pose::from_parts(p.translation + v(0.0, h, 0.0), Rotation::from_rotation_x(0.07) * Rotation::from_rotation_z(0.11) * p.rotation), true);
        true
    }
    /// the slot a placed thing is in, -1 when it is broken up
    pub fn slot(&self, id: u32) -> i32 { self.m.slot_of(id).map_or(-1, |s| s as i32) }
    pub fn grab(&mut self, slot: usize, x: f32, y: f32, z: f32, force: f32) -> bool { self.m.grab(&mut self.ph, slot, v(x, y, z), force) }
    pub fn drag(&mut self, x: f32, y: f32, z: f32) { self.m.drag(v(x, y, z)); }
    pub fn let_go(&mut self) { self.m.drop_it(&mut self.ph); }
    pub fn foot(&mut self, x: f32, y: f32, z: f32, run: bool) { let g = self.ground_at(x, z); if g >= 0 { self.m.foot(self.ph.time, v(x, y, z), g as usize, run); } }
    /// the nearest thing along a line: slot, serial, thing, part, how far, and the way its face looks; empty for none
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> Vec<f32> {
        let ray = Ray::new(v(x, y, z), v(dx, dy, dz));
        let w = &self.ph.w;
        let q = w.broad_phase.as_query_pipeline(w.narrow_phase.query_dispatcher(), &w.bodies, &w.colliders, QueryFilter::default());
        let Some((h, hit)) = q.cast_ray_and_get_normal(&ray, 200.0, true) else { return vec![] };
        let u = w.colliders[h].user_data;
        let (mut slot, mut nth, mut root, mut serial) = (-1.0, -1.0, -1.0, 0.0);
        if u & MINE != 0 {
            let k = u as u32 as usize;
            if let Some(t) = &self.m.things[k / PARTS] { slot = (k / PARTS) as f32; serial = t.serial as f32; nth = t.parts.get(k % PARTS).map_or(-1.0, |p| p.nth as f32); if t.root != NONE { root = t.root as f32; } }
        }
        vec![slot, serial, root, nth, hit.time_of_impact, hit.normal.x, hit.normal.y, hit.normal.z, ((u >> MAT_AT) & 0xff) as f32]
    }

    // ---- time
    /// `dt` s go by; steps taken
    pub fn step(&mut self, dt: f32) -> u32 {
        self.bent.1 = false;
        self.due = (self.due + dt).min(DT * 8.0);
        let mut n = 0;
        while self.due >= DT * 0.999 { self.due -= DT; self.stir(DT); self.m.step(&mut self.ph); n += 1; }
        self.write();
        self.tell();
        n
    }
    fn write(&mut self) {
        for k in 0..SLOTS {
            let o = k * POSE;
            let Some(t) = &self.m.things[k] else { self.poses[o + 7] = 0.0; continue };
            let Some(b) = self.ph.w.bodies.get(t.body) else { continue };
            // (drawn where it is by now, between two steps)
            let ahead = if b.is_dynamic() && !b.is_sleeping() { b.linvel() * self.due } else { Vector::ZERO };
            let (p, q) = (b.translation() + ahead, b.rotation());
            self.poses[o..o + POSE].copy_from_slice(&[p.x, p.y, p.z, q.x, q.y, q.z, q.w, t.serial as f32]);
        }
        // the soft things' points: slot, material, colour, points, triangles, then each point; their triangles beside them
        self.soft.clear();
        self.soft_idx.clear();
        for (k, t) in self.m.things.iter().enumerate() {
            let Some(t) = t else { continue };
            let Some(s) = t.soft else { continue };
            let Some(p) = t.parts.iter().find(|p| matches!(p.form, Form::Of(Shape::Cloth(..) | Shape::Soft(..)))) else { continue };
            let hue = if p.hue != 0 { p.hue } else { MATS[p.mat as usize].hue };
            let head = self.soft.len();
            self.soft.extend_from_slice(&[k as f32, p.mat as f32, hue as f32, 0.0, 0.0, 0.0, t.serial as f32]);
            // (torn, it is several sheets: one after the other in the one mesh)
            for s in super::sheets(&self.ph, s) {
                let Some(b) = self.ph.w.soft_bodies.get(s) else { continue };
                let from = self.soft.len();
                let base = ((from - head - 7) / 6) as u32;
                for (o, x) in [b.num_particles() as f32, b.boundary().len() as f32, 1.0 + b.topology_version() as f32].into_iter().enumerate() { self.soft[head + 3 + o] += x; }
                // (each point with the way its skin faces there)
                for q in b.particle_positions() { self.soft.extend_from_slice(&[q.x, q.y, q.z, 0.0, 0.0, 0.0]); }
                for f in b.boundary() {
                    self.soft_idx.extend(f.iter().map(|i| i + base));
                    let at = |i: u32, s: &[f32]| { let o = from + i as usize * 6; Vector::new(s[o], s[o + 1], s[o + 2]) };
                    let (a, b, c) = (at(f[0], &self.soft), at(f[1], &self.soft), at(f[2], &self.soft));
                    let n = (b - a).cross(c - a);
                    for i in f { let o = from + *i as usize * 6 + 3; self.soft[o] += n.x; self.soft[o + 1] += n.y; self.soft[o + 2] += n.z; }
                }
            }
        }
    }
    pub fn poses_ptr(&self) -> *const f32 { self.poses.as_ptr() }
    pub fn poses_len(&self) -> usize { self.poses.len() }
    pub fn soft_ptr(&self) -> *const f32 { self.soft.as_ptr() }
    pub fn soft_len(&self) -> usize { self.soft.len() }
    pub fn soft_idx_ptr(&self) -> *const u32 { self.soft_idx.as_ptr() }
    pub fn soft_idx_len(&self) -> usize { self.soft_idx.len() }
    pub fn events_ptr(&self) -> *const f32 { self.m.ev.as_ptr() }
    pub fn events_len(&self) -> usize { self.m.ev.len() }
    pub fn events_clear(&mut self) { self.m.ev.clear(); }
    /// x, z, how wide, the material, for each puddle
    pub fn puddles(&self) -> Vec<f32> { self.m.puddles().iter().flat_map(|p| [p.x, p.z, p.r, p.mat as f32]).collect() }

    /// the next thing that changed made into triangles, its solid parts and then its clear ones; its slot, or -1 when none did
    pub fn mesh_next(&mut self) -> i32 {
        if self.made.1 == 1 {
            let s = self.made.0;
            self.made = (s, 0);
            if let Some(t) = &self.m.things[s] { mesh::thing(&mut self.mesh, t, true, (t.car || t.parts.len() == 1 && MATS[t.parts[0].mat as usize].id == "flesh") && self.coaches.iter().any(|c| c.0 == t.kind)); if !self.mesh.idx.is_empty() { return s as i32; } }
        }
        for k in 0..SLOTS {
            let Some(t) = self.m.things[k].as_ref().filter(|t| t.dirty && !(t.age == 0 && t.kind >= own::FIRST)) else { continue };
            // (a vehicle's model is some 50,000 points: one is bent a step, in turns, and the others the step after)
            let heavy = t.car && t.bent.iter().any(|m| m.deep > 0.005);
            if heavy {
                let waits = |o: usize| o != k && self.m.things[o].as_ref().is_some_and(|t| t.dirty && t.car && t.bent.iter().any(|m| m.deep > 0.005));
                if self.bent.1 || (self.bent.0 == k && (0..SLOTS).any(waits)) { continue; }
                self.bent = (k, true);
            }
            let Some(t) = self.m.things[k].as_mut() else { continue };
            t.dirty = false;
            mesh::thing(&mut self.mesh, t, false, (t.car || t.parts.len() == 1 && MATS[t.parts[0].mat as usize].id == "flesh") && self.coaches.iter().any(|c| c.0 == t.kind));
            self.made = (k, 1);
            return k as i32;
        }
        -1
    }
    /// a vehicle kind's model, from now on drawn in place of its boxes: where, facing, colour and atlas place (5) a vertex,
    /// its part byte, the triangles and the draw group of each. What comes back is the model made finer: how many vertices
    /// and corners, the corners of each of eight groups, then where, facing, the five, and the corners
    #[allow(clippy::too_many_arguments)]
    pub fn dress(&mut self, kind: u16, pos: Vec<f32>, nrm: Vec<f32>, with: Vec<f32>, part: Vec<u8>, idx: Vec<u32>, of: Vec<u8>) -> Vec<f32> {
        let (mut pos, mut nrm, mut with, mut part, mut idx, mut of) = (pos, nrm, with, part, idx, of);
        let (lo, hi) = pos.chunks_exact(3).fold((f32::MAX, f32::MIN), |a, p| (a.0.min(p[0]), a.1.max(p[0])));
        coach::finer(&mut pos, &mut nrm, &mut with, &mut part, &mut idx, &mut of, ((hi - lo) * 0.026).max(0.07));
        let mut groups = [0f32; 8];
        for g in &of { groups[(*g as usize).min(7)] += 3.0; }
        let out: Vec<f32> = [part.len() as f32, idx.len() as f32].into_iter().chain(groups).chain(pos.iter().copied()).chain(nrm.iter().copied()).chain(with).chain(idx.iter().map(|i| *i as f32)).collect();
        self.coaches.retain(|c| c.0 != kind);
        self.coaches.push((kind, Coach::new(pos, nrm, idx, part)));
        for t in self.m.things.iter_mut().flatten().filter(|t| t.car && t.kind == kind) { t.dirty = true; }
        out
    }
    /// of the thing `mesh_next` just made: -1 no vehicle, else its kind, whether it is drawn as its model, and the bent model's
    /// vertices, where they are, face and are hurt (0 vertices: it is as it was made)
    pub fn coach(&mut self) -> Vec<i32> {
        let s = self.made.0;
        let flesh = |p: &super::Part| !p.gone && MATS[p.mat as usize].id == "flesh";
        // (who was on it, thrown off: the model's own rider)
        if let Some(t) = self.m.things[s].as_ref().filter(|t| self.made.1 == 1 && !t.car && t.parts.len() == 1 && flesh(&t.parts[0]) && self.coaches.iter().any(|c| c.0 == t.kind)) { return vec![t.kind as i32, 3, 0]; }
        let Some(t) = self.m.things[s].as_ref().filter(|t| t.car && t.shell.is_some() && self.made.1 == 1) else { return vec![-1] };
        let worn = if t.parts.iter().any(flesh) { 1 } else { 2 };
        let Some((_, c)) = self.coaches.iter().find(|c| c.0 == t.kind) else { return vec![t.kind as i32, 0, 0] };
        if !t.bent.iter().any(|m| m.deep > 0.005) { return vec![t.kind as i32, worn, 0]; }
        let n = c.bend(&t.bent, &t.shell.unwrap(), &mut self.coat);
        let had = if self.lost[s].0 == t.serial { self.lost[s].1 } else { 0 };
        self.lost[s] = (t.serial, n);
        let (kind, body) = (t.kind, t.body);
        if n > had { if let Some(b) = self.ph.w.bodies.get(body) { let p = b.center_of_mass(); self.m.sound(self.ph.time, p, SETS.iter().position(|s| s.id == "glass").unwrap_or(0), 0.5, true, 1.0); } }
        let o = &self.coat;
        vec![kind as i32, worn, (o.pos.len() / 3) as i32, o.pos.as_ptr() as usize as i32, o.nrm.as_ptr() as usize as i32, o.hurt.as_ptr() as usize as i32]
    }
    pub fn mesh_clear(&self) -> bool { self.made.1 == 0 }
    pub fn mesh_ptrs(&self) -> Vec<u32> { let m = &self.mesh; vec![m.pos.as_ptr() as usize as u32, m.nrm.as_ptr() as usize as u32, m.loc.as_ptr() as usize as u32, m.col.as_ptr() as usize as u32, m.tag.as_ptr() as usize as u32, m.idx.as_ptr() as usize as u32, (m.pos.len() / 3) as u32, m.idx.len() as u32] }

    // ---- what is known of them
    /// a placed thing's part: its fields, where each is from (0 this one, 1 its kind, 2 as made, 3 a changed material, 4 the
    /// material, 5 its parent, 6 plain), then its weight, its volume (l), what it gives at, breaks at and is held by (J), its
    /// wear, whether it is still there, and whether it floats
    pub fn card(&mut self, id: i32, kind: u16, part: usize) -> Vec<f32> {
        self.out.clear();
        let d = def(kind);
        let Some(d) = d.get(part) else { return vec![] };
        let own = if id >= 0 { self.m.placed.get(id as usize).and_then(|p| p.as_ref()).and_then(|p| p.own.get(part)).copied() } else { None };
        let (vals, from) = self.m.book.part(kind, d, part, own.as_ref());
        self.out.extend_from_slice(&vals);
        self.out.extend(from.iter().map(|x| *x as f32));
        let p = self.m.make_part(kind, part, d, own.as_ref());
        let (g, b) = Matter::limits(&p);
        let live = if id >= 0 { self.m.slot_of(id as u32).and_then(|s| self.m.things[s].as_ref()).and_then(|t| t.parts.get(part)) } else { None };
        let aside = if p.v[f::THICK] > 0.0 && !plate(p.half) { p.outer } else { p.solid };
        self.out.extend_from_slice(&[p.kg, p.solid * 1000.0, g, if Matter::goes(&p) { b } else { f32::INFINITY }, p.v[f::HOLD_J], live.map_or(0.0, |l| l.wear), live.is_some_and(|l| !l.gone) as u8 as f32, p.kg / (aside * 1000.0).max(1e-6), p.v[f::HARD]]);
        // in words: a saloon (1,300 kg of steel) at how many km/h dents or cracks it, breaks it, knocks it off; dropped on
        // concrete from how many metres it dents or cracks, breaks
        let all: f32 = def(kind).iter().enumerate().map(|(k, d)| self.m.make_part(kind, k, d, None).kg).sum::<f32>().max(p.kg);
        let held = p.v[f::HOLD] < HOLD_LOOSE;
        let w = 1.0 / 1300.0 + if held { 0.0 } else { 1.0 / all };
        let soft = 1.15 - p.v[f::HARD];
        let (car, floor) = (soft / (soft + 0.15), soft / (soft + 1.15 - 0.86));
        let kmh = |j: f32| 3.6 * (2.0 * j.max(0.0) * w).sqrt();
        let b = if Matter::goes(&p) { b } else { f32::INFINITY };
        self.out.extend_from_slice(&[kmh(g / car), kmh(b / car), kmh(if held || p.v[f::HOLD_J] > 0.0 { p.v[f::HOLD_J] / car.max(1.0 - car).max(0.5) } else { f32::INFINITY }), g / (floor * all * 9.81), b / (floor * all * 9.81)]);
        self.out.clone()
    }
    /// a material's fields and where each is from
    pub fn mat_card(&self, m: usize) -> Vec<f32> {
        let r: Vec<(f32, u8)> = (0..MAT_F).map(|k| self.m.book.mat(m, k)).collect();
        r.iter().map(|r| r.0).chain(r.iter().map(|r| r.1 as f32)).collect()
    }
    pub fn grip(&self, a: usize, b: usize, wet: f32) -> f32 {
        let k = self.m.hook.pair[a * MATS.len() + b] as usize;
        let (x, y) = (&self.m.hook.mats[a], &self.m.hook.mats[b]);
        let (d, w) = if k > 0 { (PAIRS[k - 1].2, PAIRS[k - 1].3) } else { ((x.dry * y.dry).sqrt(), (x.wet * y.wet).sqrt()) };
        d + (w - d) * wet
    }
    /// things there, pieces, blows, breaks, pieces made, soft things live, bodies awake
    pub fn count(&self) -> Vec<u32> {
        let t = self.m.things.iter().flatten();
        let awake = self.m.things.iter().flatten().filter(|t| self.ph.w.bodies.get(t.body).is_some_and(|b| b.is_dynamic() && !b.is_sleeping())).count();
        vec![t.clone().count() as u32, t.filter(|t| t.age > 1).count() as u32, self.m.count[0], self.m.count[1], self.m.count[2], self.m.soft_live as u32, awake as u32]
    }
    /// where a slot's thing is and how fast it goes, or nothing
    pub fn state(&self, slot: usize) -> Vec<f32> {
        let Some(b) = self.m.things.get(slot).and_then(|t| t.as_ref()).and_then(|t| self.ph.w.bodies.get(t.body)) else { return vec![] };
        let (p, l) = (b.translation(), b.linvel());
        vec![p.x, p.y, p.z, l.x, l.y, l.z, b.mass()]
    }
}

/// what there is to choose from, once, as JSON: materials, sound sets, things, weights to strike with
#[wasm_bindgen]
pub fn matter_lists() -> String {
    let shape = |s: &Shape| match *s { Shape::Cuboid(x, y, z) | Shape::Stone(x, y, z) | Shape::Soft(x, y, z, _) => [x, y, z], Shape::Round(a, b, h) => [a.max(b), h, a.max(b)], Shape::Ball(r) => [r; 3], Shape::Ring(a, r) => [a + r, a + r, r], Shape::Cloth(x, z, _, _) => [x, 0.01, z] };
    let part = |d: &PartDef| { let h = shape(&d.shape); let q = pose_of(d.at, d.turn).rotation; format!("{{\"name\":\"{}\",\"mat\":\"{}\",\"half\":[{},{},{}],\"at\":[{},{},{}],\"q\":[{},{},{},{}]}}", d.name, d.mat, h[0], h[1], h[2], d.at[0], d.at[1], d.at[2], q.x, q.y, q.z, q.w) };
    let parts = |k: u16| def(k).iter().map(part).collect::<Vec<_>>().join(",");
    let mats = MATS.iter().map(|m| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"parent\":\"{}\",\"group\":\"{}\",\"hue\":{},\"look\":{}}}", m.id, m.name, m.parent, m.group, m.hue, m.look)).collect::<Vec<_>>().join(",");
    let sets = SETS.iter().map(|s| format!("{{\"id\":\"{}\",\"name\":\"{}\",\"needs\":\"{}\"}}", s.id, s.name, s.needs)).collect::<Vec<_>>().join(",");
    let kinds = KINDS.iter().enumerate().map(|(k, d)| format!("{{\"n\":{k},\"id\":\"{}\",\"name\":\"{}\",\"group\":\"{}\",\"say\":\"{}\",\"parts\":[{}]}}", d.id, d.name, d.group, d.say, parts(k as u16)))
        .chain(MATS.iter().enumerate().skip(1).filter(|(_, m)| !matches!(m.group, "Ground" | "Liquids")).map(|(k, m)| format!("{{\"n\":{},\"id\":\"sample:{}\",\"name\":\"{}\",\"group\":\"Samples\",\"say\":\"A plain piece of it\",\"parts\":[{}]}}", SAMPLE as usize + k, m.id, m.name, parts(SAMPLE + k as u16)))).collect::<Vec<_>>().join(",");
    let rams = RAMS.iter().enumerate().map(|(k, r)| format!("{{\"n\":{},\"id\":\"{}\",\"name\":\"{}\",\"kg\":{},\"kmh\":{},\"up\":{},\"wheels\":{},\"hard\":{}}}", RAM as usize + k, r.id, r.name, r.kg, r.kmh, r.up, r.wheels, MATS[by_id(r.mat)].v[f::HARD].max(0.0))).collect::<Vec<_>>().join(",");
    format!("{{\"fields\":{},\"mats\":[{mats}],\"sets\":[{sets}],\"kinds\":[{kinds}],\"rams\":[{rams}],\"sound0\":{SOUND0}}}", f::N)
}
#[wasm_bindgen]
pub fn matter_memory() -> JsValue { wasm_bindgen::memory() }
#[wasm_bindgen]
pub fn matter_grain(n: usize) -> Vec<u8> { mesh::grain(n) }
