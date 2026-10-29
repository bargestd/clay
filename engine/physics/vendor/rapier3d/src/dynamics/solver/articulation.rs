//! engine/physics patch (VENDORED.md): articulations. A tree of impulse joints flagged with the same
//! [`GenericJoint::articulation`](crate::dynamics::GenericJoint) id is solved as one body: in each solver pass, every
//! part's velocity at once by Featherstone's articulated-body method in impulse form (two sweeps over the tree), each
//! joint's anchors and locked angular axes held exactly (with a position correction), each motorized angular axis turned
//! at its motor's target speed unless that takes more than the motor's force, when it is let go at that force (an
//! active set, a few rounds at most). The flagged joints give the ordinary solver no lock or motor rows; their limit
//! rows, contacts and every other joint stay rows, solved between the articulations' passes.
//!
//! Why: the projected Gauss-Seidel sweeps carry a motor's impulse one joint a sweep, so a body of seventeen parts needed
//! six substeps of seven sweeps for its motors to answer a shove; the whole-body solve is exact and costs about one
//! sweep.
//!
//! Conventions: spatial vectors are (angular, linear) about a reference point `origin` (the root part's centre of
//! mass at the substep), motion as (spin, velocity of the point at the origin), impulses as (moment about the origin,
//! linear impulse). A motor's angular axis is its joint's first frame's (as Rapier's rows have it), and it targets the
//! second body's spin less the first's along it; its written-back impulse gives the first body `+r` and the second
//! `-r` about that axis, as a motor row's does.

use crate::alloc_prelude::*;
use crate::dynamics::solver::solver_body::SolverBodies;
use crate::dynamics::{GenericJoint, JointAxesMask, JointGraphEdge, JointIndex, RigidBodyHandle, RigidBodySet};
use crate::math::{Real, Vector};
use glamx::{Mat3, Quat};

/// (checks) whole-body solves made and rounds they took, since the last `take_stats`
static SOLVES: core::sync::atomic::AtomicU64 = core::sync::atomic::AtomicU64::new(0);
static ROUNDS: core::sync::atomic::AtomicU64 = core::sync::atomic::AtomicU64::new(0);
/// (checks) motors let go at their caps, and motors held again, in rounds after the first
pub static LET_GO: core::sync::atomic::AtomicU64 = core::sync::atomic::AtomicU64::new(0);
pub static HELD: core::sync::atomic::AtomicU64 = core::sync::atomic::AtomicU64::new(0);
/// (checks) solves that ran out of rounds with motors still changing
pub static UNSETTLED: core::sync::atomic::AtomicU64 = core::sync::atomic::AtomicU64::new(0);

/// (checks) the whole-body solves made and the rounds they took since the last call
pub fn take_stats() -> (u64, u64) {
    use core::sync::atomic::Ordering::Relaxed;
    (SOLVES.swap(0, Relaxed), ROUNDS.swap(0, Relaxed))
}

/// the angular axes, by index
const ANG: [JointAxesMask; 3] = [JointAxesMask::ANG_X, JointAxesMask::ANG_Y, JointAxesMask::ANG_Z];

#[derive(Clone, Copy, Default, Debug)]
struct V6 {
    w: Vector,
    v: Vector,
}

impl V6 {
    const ZERO: V6 = V6 { w: Vector::ZERO, v: Vector::ZERO };
    #[inline]
    fn dot(self, o: V6) -> Real {
        self.w.dot(o.w) + self.v.dot(o.v)
    }
    #[inline]
    fn add(self, o: V6) -> V6 {
        V6 { w: self.w + o.w, v: self.v + o.v }
    }
    #[inline]
    fn scale(self, k: Real) -> V6 {
        V6 { w: self.w * k, v: self.v * k }
    }
}

/// a symmetric spatial matrix [[a, b], [bᵀ, c]]
#[derive(Clone, Copy, Debug)]
struct M6 {
    a: Mat3,
    b: Mat3,
    c: Mat3,
}

impl M6 {
    const ZERO: M6 = M6 { a: Mat3::ZERO, b: Mat3::ZERO, c: Mat3::ZERO };

    /// a body's spatial inertia about the origin: mass `m`, rotational inertia `ic` about its centre of mass (world
    /// axes), its centre of mass at `c` from the origin
    fn body(m: Real, ic: Mat3, c: Vector) -> M6 {
        let cc = Mat3::from_diagonal(Vector::splat(c.dot(c))) - outer(c, c);
        M6 { a: ic + cc * m, b: skew(c) * m, c: Mat3::from_diagonal(Vector::splat(m)) }
    }
    #[inline]
    fn mul(&self, x: V6) -> V6 {
        V6 { w: self.a * x.w + self.b * x.v, v: self.b.transpose() * x.w + self.c * x.v }
    }
    #[inline]
    fn add(&mut self, o: &M6) {
        self.a += o.a;
        self.b += o.b;
        self.c += o.c;
    }
    /// self -= k x yᵀ (the symmetric whole is kept when every (x, y) comes with its (y, x))
    #[inline]
    fn sub_outer(&mut self, k: Real, x: V6, y: V6) {
        self.a -= outer(x.w, y.w) * k;
        self.b -= outer(x.w, y.v) * k;
        self.c -= outer(x.v, y.v) * k;
    }
    /// x with self x = r (self symmetric positive definite), by the blocks' Schur complement
    fn solve(&self, r: V6) -> V6 {
        let ai = self.a.inverse();
        let bt = self.b.transpose();
        let s = self.c - bt * ai * self.b;
        let v = s.inverse() * (r.v - bt * (ai * r.w));
        let w = ai * (r.w - self.b * v);
        V6 { w, v }
    }
}

#[inline]
fn outer(x: Vector, y: Vector) -> Mat3 {
    Mat3::from_cols(x * y.x, x * y.y, x * y.z)
}

/// [c]×: the matrix of c × ·
#[inline]
fn skew(c: Vector) -> Mat3 {
    Mat3::from_cols(Vector::new(0.0, c.z, -c.y), Vector::new(-c.z, 0.0, c.x), Vector::new(c.y, -c.x, 0.0))
}

#[inline]
fn quat(r: crate::math::Rotation) -> Quat {
    r
}

/// One articulation: its parts in tree order (each after its parent), their joints, and the solve's buffers (sized
/// once, reused every step).
#[derive(Default)]
pub(crate) struct Articulation {
    pub id: u32,
    /// the solve group (substep group) its parts are in
    pub group: usize,
    n: usize,
    slot: Vec<u32>,
    handle: Vec<RigidBodyHandle>,
    parent: Vec<usize>,
    edge: Vec<JointIndex>,
    // ---- per step: each part's mass and rotational inertia (its own axes, about its centre of mass); each joint, its
    // frames in its bodies' centre-of-mass spaces
    mass: Vec<Real>,
    inertia: Vec<Mat3>,
    joint: Vec<GenericJoint>,
    // ---- per step (at its first substep): each part's rotational inertia in the world and mass, as the solver has them
    /// (Rapier's world inverse inertia is the step's, not refreshed each substep)
    ic: Vec<Mat3>,
    m: Vec<Real>,
    fresh: bool,
    /// the most rounds of the active set a pass, and its root body's own (0: the integration parameters')
    rounds: usize,
    own_rounds: u8,
    // ---- per substep
    origin: Vector,
    inert: Vec<M6>,
    com: Vec<Vector>,
    /// each joint's three angular axes as motions about its anchor
    cols: Vec<[V6; 3]>,
    /// each joint's linear position correction (a relative velocity) and its locked axes' angular ones (rates)
    lin_fix: Vec<Vector>,
    ang_fix: Vec<[Real; 3]>,
    /// each motor's target speed and the most impulse it gives this substep
    target: Vec<[Real; 3]>,
    cap: Vec<[Real; 3]>,
    // ---- per pass
    ia: Vec<M6>,
    pa: Vec<V6>,
    vn: Vec<V6>,
    z: Vec<V6>,
    u: Vec<[V6; 3]>,
    dinv: Vec<Mat3>,
    /// each joint's axes that move freely this round (bits), and the impulse each gives
    free: Vec<u8>,
    tau: Vec<[Real; 3]>,
    /// each motor saturated at its last solve (+1 or -1: at its cap that way; 0: not): the next solve starts from it,
    /// so most passes need one round (kept through a step's passes and substeps)
    sat: Vec<[i8; 3]>,
    /// each motor's impulse given so far this substep, over its passes (its cap bounds this sum, as a motor row's
    /// accumulated impulse is bounded, not each pass's), and what it gave in the round last solved
    acc: Vec<[Real; 3]>,
    gave: Vec<[Real; 3]>,
    /// each joint's motor impulses this substep, as Rapier's rows sign them
    pub impulse: Vec<[Real; 3]>,
}

impl Articulation {
    fn resize(&mut self, n: usize) {
        self.n = n;
        self.fresh = true;
        macro_rules! sized {
            ($($f:ident = $d:expr),*) => { $( self.$f.clear(); self.$f.resize(n, $d); )* };
        }
        sized!(slot = u32::MAX, handle = RigidBodyHandle::invalid(), parent = usize::MAX, edge = usize::MAX, mass = 0.0,
            inertia = Mat3::ZERO, joint = GenericJoint::default(), ic = Mat3::ZERO, m = 0.0, inert = M6::ZERO, com = Vector::ZERO,
            cols = [V6::ZERO; 3], lin_fix = Vector::ZERO, ang_fix = [0.0; 3], target = [0.0; 3], cap = [0.0; 3],
            ia = M6::ZERO, pa = V6::ZERO, vn = V6::ZERO, z = V6::ZERO, u = [V6::ZERO; 3], dinv = Mat3::IDENTITY,
            free = 0, tau = [0.0; 3], sat = [0; 3], acc = [0.0; 3], gave = [0.0; 3], impulse = [0.0; 3]);
    }

    /// Each part's pose at this substep: the spatial inertias, the joints' axes and position errors.
    fn substep(&mut self, poses: &SolverBodies, dt: Real, erp_share: Real, rounds: usize) {
        let n = self.n;
        self.rounds = if self.own_rounds > 0 { self.own_rounds as usize } else { rounds.max(1) };
        self.origin = poses.get_pose(self.slot[0]).translation;
        for i in 0..n {
            let p = poses.get_pose(self.slot[i]);
            // (the mass and inertia the rest of the solver uses for this body, so contacts and the whole-body solve
            // agree on how it answers a push)
            if self.fresh {
                let ii = p.ii;
                self.ic[i] = Mat3::from_cols(Vector::new(ii.m11, ii.m12, ii.m13), Vector::new(ii.m12, ii.m22, ii.m23), Vector::new(ii.m13, ii.m23, ii.m33)).inverse();
                self.m[i] = if p.im.x > 0.0 { 1.0 / p.im.x } else { self.mass[i] };
            }
            let c = p.translation - self.origin;
            self.com[i] = c;
            self.inert[i] = M6::body(self.m[i], self.ic[i], c);
        }
        for i in 1..n {
            let pp = poses.get_pose(self.slot[self.parent[i]]);
            let pc = poses.get_pose(self.slot[i]);
            let j = &self.joint[i];
            let f1 = pp.pose() * j.local_frame1;
            let f2 = pc.pose() * j.local_frame2;
            let x = f1.translation - self.origin;
            let axes = Mat3::from_quat(quat(f1.rotation));
            // (a share of the gap closed each substep, not Rapier's joint default of all of it: a creature's group skips
            // the stabilization passes that take a correction's velocity back out, so a full one stayed in the body as
            // motion, and a body lying on the ground, touching it everywhere, threw itself into the air)
            let erp = erp_share / dt;
            let mut q = quat(f1.rotation).inverse() * quat(f2.rotation);
            if q.w < 0.0 {
                q = -q;
            }
            let err = [q.x, q.y, q.z];
            for k in 0..3 {
                let a = axes.col(k);
                self.cols[i][k] = V6 { w: a, v: x.cross(a) };
                self.ang_fix[i][k] = if j.locked_axes.contains(ANG[k]) { -erp * 2.0 * err[k].clamp(-1.0, 1.0).asin() } else { 0.0 };
                let m = &j.motors[3 + k];
                self.target[i][k] = m.target_vel;
                self.cap[i][k] = m.max_force * dt;
                self.acc[i][k] = 0.0;
            }
            self.lin_fix[i] = (f2.translation - f1.translation) * -erp;
        }
        self.fresh = false;
    }

    /// One whole-body pass over the velocities in `bodies`; `bias`: with the position corrections.
    fn project(&mut self, bodies: &mut SolverBodies, bias: bool) {
        let n = self.n;
        if n < 2 {
            return;
        }
        // each axis: locked (held at its correction), a motor (held at its target, or at its cap when it saturated
        // last time) or free
        for i in 1..n {
            let j = &self.joint[i];
            let mut free = 0u8;
            for k in 0..3 {
                let locked = j.locked_axes.contains(ANG[k]);
                let motor = j.motor_axes.contains(ANG[k]);
                self.tau[i][k] = 0.0;
                if !locked && !motor {
                    free |= 1 << k;
                } else if motor && !locked && self.sat[i][k] != 0 {
                    // (at its cap: what is left of it this substep)
                    free |= 1 << k;
                    self.tau[i][k] = self.sat[i][k] as Real * self.cap[i][k] - self.acc[i][k];
                }
            }
            self.free[i] = free;
        }
        SOLVES.fetch_add(1, core::sync::atomic::Ordering::Relaxed);
        let mut settled = false;
        for _round in 0..self.rounds {
            ROUNDS.fetch_add(1, core::sync::atomic::Ordering::Relaxed);
            // ---- inward: the articulated inertias and impulse biases (each part's own, its children's added)
            for i in 0..n {
                self.ia[i] = self.inert[i];
                let h = self.inert[i].mul(self.vn_in(bodies, i));
                self.pa[i] = h.scale(-1.0);
            }
            for i in (1..n).rev() {
                let j = &self.joint[i];
                let free = self.free[i];
                // the prescribed relative motion: locked axes at their corrections, motors at their targets, the
                // anchors' correction
                let mut z = V6::ZERO;
                for k in 0..3 {
                    if free & (1 << k) != 0 {
                        continue;
                    }
                    let rate = if j.locked_axes.contains(ANG[k]) {
                        if bias { self.ang_fix[i][k] } else { 0.0 }
                    } else {
                        self.target[i][k]
                    };
                    z = z.add(self.cols[i][k].scale(rate));
                }
                if bias {
                    z = z.add(V6 { w: Vector::ZERO, v: self.lin_fix[i] });
                }
                self.z[i] = z;
                let ia = self.ia[i];
                let pa = self.pa[i];
                let (mut ia_out, mut pa_out) = (ia, pa);
                if free != 0 {
                    // the free axes: D = Sᵀ IA S, U = IA S
                    let mut idx = [0usize; 3];
                    let mut nf = 0;
                    for k in 0..3 {
                        if free & (1 << k) != 0 {
                            idx[nf] = k;
                            nf += 1;
                        }
                    }
                    let mut d = Mat3::IDENTITY;
                    for a in 0..nf {
                        self.u[i][a] = ia.mul(self.cols[i][idx[a]]);
                    }
                    for a in 0..nf {
                        for b in 0..nf {
                            d.col_mut(b)[a] = self.cols[i][idx[a]].dot(self.u[i][b]);
                        }
                    }
                    let di = d.inverse();
                    self.dinv[i] = di;
                    let mut y = Vector::ZERO;
                    for a in 0..nf {
                        y[a] = self.tau[i][idx[a]] - self.cols[i][idx[a]].dot(pa);
                    }
                    let wv = di * y;
                    // (IA - U D⁻¹ Uᵀ as IA - W Uᵀ with W = U D⁻¹: an outer product an axis, not one a pair of axes)
                    for b in 0..nf {
                        let mut w = V6::ZERO;
                        for a in 0..nf {
                            w = w.add(self.u[i][a].scale(di.col(b)[a]));
                        }
                        ia_out.sub_outer(1.0, w, self.u[i][b]);
                        pa_out = pa_out.add(self.u[i][b].scale(wv[b]));
                    }
                }
                let p = self.parent[i];
                self.ia[p].add(&ia_out);
                let carried = ia_out.mul(z).add(pa_out);
                self.pa[p] = self.pa[p].add(carried);
            }
            // ---- outward: the root's motion, then each part's from its parent's
            let r = self.pa[0].scale(-1.0);
            self.vn[0] = self.ia[0].solve(r);
            for i in 1..n {
                let p = self.parent[i];
                let base = self.vn[p].add(self.z[i]);
                let free = self.free[i];
                if free == 0 {
                    self.vn[i] = base;
                    continue;
                }
                let mut idx = [0usize; 3];
                let mut nf = 0;
                for k in 0..3 {
                    if free & (1 << k) != 0 {
                        idx[nf] = k;
                        nf += 1;
                    }
                }
                let mut y = Vector::ZERO;
                for a in 0..nf {
                    y[a] = self.tau[i][idx[a]] - self.u[i][a].dot(base) - self.cols[i][idx[a]].dot(self.pa[i]);
                }
                let qd = self.dinv[i] * y;
                let mut v = base;
                for a in 0..nf {
                    v = v.add(self.cols[i][idx[a]].scale(qd[a]));
                }
                self.vn[i] = v;
            }
            // ---- the motors' impulses: any past its cap is let go at the cap, any at its cap whose joint now turns past
            // its target is held again, and the tree solved again
            let mut changed = false;
            for i in 1..n {
                let f = self.ia[i].mul(self.vn[i]).add(self.pa[i]);
                let rel = self.vn[i].w - self.vn[self.parent[i]].w;
                let j = &self.joint[i];
                for k in 0..3 {
                    if !j.motor_axes.contains(ANG[k]) || j.locked_axes.contains(ANG[k]) {
                        self.gave[i][k] = 0.0;
                        continue;
                    }
                    let cap = self.cap[i][k];
                    let acc = self.acc[i][k];
                    if self.free[i] & (1 << k) != 0 {
                        self.gave[i][k] = self.tau[i][k];
                        let sat = self.sat[i][k] as Real;
                        if sat != 0.0 && (self.cols[i][k].w.dot(rel) - self.target[i][k]) * sat > 0.0 {
                            self.free[i] &= !(1 << k);
                            self.sat[i][k] = 0;
                            self.tau[i][k] = 0.0;
                            changed = true;
                            HELD.fetch_add(1, core::sync::atomic::Ordering::Relaxed);
                        }
                        continue;
                    }
                    let lambda = self.cols[i][k].dot(f);
                    self.gave[i][k] = lambda;
                    let total = acc + lambda;
                    if total.abs() > cap {
                        self.free[i] |= 1 << k;
                        let sat = if total > 0.0 { 1.0 } else { -1.0 };
                        self.sat[i][k] = sat as i8;
                        self.tau[i][k] = sat * cap - acc;
                        changed = true;
                        LET_GO.fetch_add(1, core::sync::atomic::Ordering::Relaxed);
                    }
                }
            }
            if !changed {
                settled = true;
                break;
            }
        }
        if !settled {
            UNSETTLED.fetch_add(1, core::sync::atomic::Ordering::Relaxed);
        }
        // the motors' impulses: this pass's (the round last solved) added to the substep's
        for i in 1..n {
            for k in 0..3 {
                self.acc[i][k] += self.gave[i][k];
                self.impulse[i][k] = -self.acc[i][k];
            }
        }
        // the parts' new velocities
        for i in 0..n {
            let m = self.vn[i];
            let mut vel = bodies.get_vel(self.slot[i]);
            vel.angular = m.w;
            vel.linear = m.v + m.w.cross(self.com[i]);
            bodies.set_vel(self.slot[i], vel);
        }
    }

    /// part `i`'s motion before this pass (read again each round: the rounds start from the same velocities)
    #[inline]
    fn vn_in(&self, bodies: &SolverBodies, i: usize) -> V6 {
        let vel = bodies.get_vel(self.slot[i]);
        let w = vel.angular;
        V6 { w, v: vel.linear - w.cross(self.com[i]) }
    }
}

/// Every articulation of the island being solved, rebuilt each step from its flagged joints.
#[derive(Default)]
pub(crate) struct ArticulationSet {
    arts: Vec<Articulation>,
    len: usize,
    work: Vec<(u32, JointIndex)>,
    placed: Vec<bool>,
}

impl ArticulationSet {
    /// whether group `g` has an articulation
    pub fn in_group(&self, g: usize) -> bool {
        self.arts[..self.len].iter().any(|a| a.group == g)
    }

    /// The island's articulations from its active joints (`joint_indices`), each in the solve group of its root part.
    pub fn build(&mut self, bodies: &RigidBodySet, joints: &[JointGraphEdge], joint_indices: &[JointIndex], group_of_slot: impl Fn(u32) -> usize) {
        self.len = 0;
        self.work.clear();
        for &ji in joint_indices {
            let j = &joints[ji].weight;
            let [s1, s2] = j.solver_body_ids;
            // (both parts dynamic: a kinematic part has a solver slot too, and solved whole its velocity was written
            // over its kinematic one, so a creature made kinematic did not move)
            let dynamic = |h: RigidBodyHandle| bodies.get(h).is_some_and(|b| b.is_dynamic());
            if j.data.articulation != 0 && s1 != u32::MAX && s2 != u32::MAX && dynamic(j.body1) && dynamic(j.body2) {
                self.work.push((j.data.articulation, ji));
            }
        }
        if self.work.is_empty() {
            return;
        }
        self.work.sort_unstable();
        let mut start = 0;
        while start < self.work.len() {
            let id = self.work[start].0;
            let mut end = start;
            while end < self.work.len() && self.work[end].0 == id {
                end += 1;
            }
            let edges = &self.work[start..end];
            // the root: a parent that is nobody's child
            let child_of = |s: u32| edges.iter().any(|&(_, ji)| joints[ji].weight.solver_body_ids[1] == s);
            let root = edges.iter().map(|&(_, ji)| joints[ji].weight.solver_body_ids[0]).find(|&s| !child_of(s));
            if let Some(root) = root {
                if self.len == self.arts.len() {
                    self.arts.push(Articulation::default());
                }
                let n = edges.len() + 1;
                let art = &mut self.arts[self.len];
                art.resize(n);
                art.id = id;
                art.slot[0] = root;
                let root_handle = edges
                    .iter()
                    .find(|&&(_, ji)| joints[ji].weight.solver_body_ids[0] == root)
                    .map(|&(_, ji)| joints[ji].weight.body1)
                    .unwrap_or(RigidBodyHandle::invalid());
                art.handle[0] = root_handle;
                art.own_rounds = bodies.get(root_handle).map_or(0, |b| b.articulation_rounds());
                // tree order: each part after its parent
                self.placed.clear();
                self.placed.resize(edges.len(), false);
                let mut count = 1;
                let mut progress = true;
                while count < n && progress {
                    progress = false;
                    for (e, &(_, ji)) in edges.iter().enumerate() {
                        if self.placed[e] {
                            continue;
                        }
                        let w = &joints[ji].weight;
                        let [s1, s2] = w.solver_body_ids;
                        if let Some(p) = art.slot[..count].iter().position(|&s| s == s1) {
                            art.slot[count] = s2;
                            art.handle[count] = w.body2;
                            art.parent[count] = p;
                            art.edge[count] = ji;
                            let mut data = w.data;
                            data.transform_to_solver_body_space(&bodies[w.body1], &bodies[w.body2]);
                            art.joint[count] = data;
                            self.placed[e] = true;
                            count += 1;
                            progress = true;
                        }
                    }
                }
                if count == n {
                    for i in 0..n {
                        let mp = &bodies[art.handle[i]].mprops.local_mprops;
                        art.mass[i] = mp.mass();
                        let inv = mp.inv_principal_inertia;
                        let pr = |x: Real| if x > 0.0 { 1.0 / x } else { 1.0e6 };
                        let d = Mat3::from_diagonal(Vector::new(pr(inv.x), pr(inv.y), pr(inv.z)));
                        let f = Mat3::from_quat(quat(mp.principal_inertia_local_frame));
                        art.inertia[i] = f * d * f.transpose();
                    }
                    art.group = group_of_slot(root);
                    self.len += 1;
                }
            }
            start = end;
        }
    }

    /// The articulations of group `g` at this substep's poses.
    pub fn substep(&mut self, g: usize, poses: &SolverBodies, dt: Real, erp_share: Real, rounds: usize) {
        for a in self.arts[..self.len].iter_mut().filter(|a| a.group == g) {
            a.substep(poses, dt, erp_share, rounds);
        }
    }

    /// One whole-body pass for the articulations of group `g`.
    pub fn project(&mut self, g: usize, bodies: &mut SolverBodies, bias: bool) {
        for a in self.arts[..self.len].iter_mut().filter(|a| a.group == g) {
            a.project(bodies, bias);
        }
    }

    /// The motors' impulses (the last substep's) into their joints, where a motor row's would be.
    pub fn writeback(&self, joints: &mut [JointGraphEdge]) {
        for a in &self.arts[..self.len] {
            for i in 1..a.n {
                let data = &mut joints[a.edge[i]].weight.data;
                for k in 0..3 {
                    data.motors[3 + k].impulse = a.impulse[i][k];
                }
            }
        }
    }
}
