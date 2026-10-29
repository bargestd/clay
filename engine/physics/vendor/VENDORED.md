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

To update Rapier: copy the new version over this directory, re-apply the four changes (search the old copy for
`engine/physics patch`), run `cargo run --release --offline --example vsign` (all of the speed at once),
`--example impact` (the bounce table) and `--example push quick` (the human stands).
