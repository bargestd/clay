# Vendored crates

## rapier3d 0.36.1

Copied from crates.io (`~/.cargo/registry/src/*/rapier3d-0.36.1`) on 27 Oct 2026. Apache-2.0, by Dimforge
(https://github.com/dimforge/rapier). Used through `[patch.crates-io]` in `../crate/Cargo.toml`, so only the engine's
crate builds against it (the game's `wasm/accra-phys` still uses the registry copy). Every change is marked
`engine/physics patch` in the source; a diff against the registry copy shows them all.

Why: Rapier solved an impulse joint's motor rows in a group of their own, ahead of the joint's lock rows, so its
Gram-Schmidt never made them orthogonal to the locks. A motor row then only "felt" a limb's inertia about the limb's
own centre, not about the joint (about 60 times too little for a thigh), and every muscle answered with a lag of about
7.5 steps (`crate/examples/vsign.rs`: 0.72 of the asked speed after 9 steps; with the patch, all of it at once). That
is why the creature could not stand.

The changes:

1. `src/dynamics/solver/joint_constraint/joint_velocity_constraint.rs`, the scalar row builder: the motor rows come
   after the lock and limit rows, in the same group, so the Gram-Schmidt makes each motor row orthogonal to the locks.
   A motor now turns its body about the joint, with the locks' reaction.
2. `src/dynamics/joint/impulse_joint/impulse_joint_set.rs`: `ImpulseJointSet::motors_mut(handle)`, the motors alone,
   changed without the joint assembly being rebuilt (as `get_mut` has it).
   `src/dynamics/solver/joint_constraint/joint_constraint_builder.rs`: a recycled builder takes the motors whole (targets,
   gains, caps), not only their impulses.
3. `src/dynamics/solver/staged_island_solver/joints.rs`: the serial (scalar) joints solved in the order they were
   made rather than the colouring's. `solve.rs` and `integration_parameters.rs`: `joint_sweep_back`, a second sweep back
   through them each pass (off by default: measured, it did not pay for itself).
4. `Cargo.toml` and `src/counters/timer.rs`: the `profiler` feature times with `std::time` instead of the `web-time`
   crate (not in the offline registry). For native checks only (`cargo build --features profile`).
5. **Articulations** (27 Oct, `docs/plan.md` D13): a tree of impulse joints flagged with one id is solved as one body.
   - `src/dynamics/solver/articulation.rs` (new): Featherstone's articulated-body method in impulse form. Each substep
     (`substep`) it factors the tree at the substep's poses; each solver pass (`project`) it finds every part's
     velocity at once, holding each joint's anchors and locked angular axes (with a position correction,
     `articulation_erp`) and turning each motorised axis at its target speed unless that needs more than the motor's
     cap, when the motor is let go at its cap (an active set, `articulation_rounds` rounds at most). A capped motor's
     impulse is bounded over a whole substep (`acc`), not each pass, so extra passes do not make it stronger. Its
     impulses are written back into the joints after the solve (`writeback`), as a motor row's would be.
   - `src/dynamics/joint/generic_joint.rs`: `GenericJoint::articulation` (the id; 0 none) and the builder's
     `.articulation(id)`; a flagged joint never goes into the wide SIMD rows.
   - `src/dynamics/solver/contact_constraint/contact_constraints_set.rs`: a flagged joint gives no lock or motor rows,
     only its limit rows (and coupled limits).
   - `src/dynamics/solver/staged_island_solver/{mod,init,worker,solve}.rs`: the island's articulations built each step,
     each in its root part's solve group; factored at each substep and solved whole at the start of each pass, by
     worker 0 while the others wait at the barrier; motor impulses written back at the end.
   - `src/dynamics/integration_parameters.rs`: `articulation_erp` (0.2) and `articulation_rounds` (3).
     `src/dynamics/rigid_body.rs`: `set_articulation_rounds` on the root part, a creature's own cap on rounds (0: the
     world's).
   - `src/lib.rs`: `articulation_stats()`, the solves, rounds, motors let go and held again, and unsettled solves since
     the last call (for the checks).
   - 29 Oct: only joints between two *dynamic* bodies make a tree (`build`). A kinematic body has a solver slot too, and
     a tree of kinematic parts was solved whole, its velocities written over the kinematic ones, so a creature made
     kinematic never moved (`crate/examples/kin.rs`: two jointed kinematic bodies, flagged or not, follow their
     targets).
6. **Per-body stabilisation** (27 Oct): `RigidBody::set_skip_stabilization`; a solve group skips the stabilisation
   passes only when every body in it asked to (`island_manager/substep_groups.rs` key bit 15,
   `staged_island_solver/init.rs` and `worker.rs` the group's own count, `pipeline/physics_pipeline/solve.rs` gives
   such a body a group of its own). A creature's parts ask to: the whole-body solve holds them.
7. `src/dynamics/solver/staged_island_solver/solve.rs`: a joint's rows load their two bodies' velocities once, solve
   every row against them and store once (the same arithmetic, fewer loads and stores). And `joint_sweep_back` from 3.

To update Rapier: copy the new version over this directory, re-apply the changes (search the old copy for
`engine/physics patch`), run `cargo run --release --offline --example vsign` (all of the speed at once),
`--example impact` (the bounce table), `--example art` (the whole-body solve's known answers: no relative spin, no
anchor gap, the capped bend the same at one and three passes), `--example kin` (kinematic bodies, jointed or not, go
where they are sent, and one turned dynamic keeps its speed and takes a push) and `--example suite short` (every
behaviour, and what each state costs).
