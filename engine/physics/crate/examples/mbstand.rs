// Prototype: the human body plan as one Rapier multibody (reduced coordinates: the joints exact, every contact and
// every muscle feeling the whole articulated body), its muscles explicit torques on the links (a spring-damper to the
// standing pose, gravity opposed, joint limits as stiff springs past their ends), standing as a statue. Compare with
// the maximal-coordinate creature (examples/trace.rs hold).
//   cargo run --release --offline --example mbstand [-- secs=6] [-- push=60]
use engine_physics::body;
use engine_physics::creature::human::*;
use engine_physics::creature::plan::Role;
use engine_physics::creature::pose::{local, motor_angles, MAX_PARTS};
use engine_physics::material;
use engine_physics::world::*;
use rapier3d::prelude::*;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let secs: f32 = args.iter().find_map(|a| a.strip_prefix("secs=")).and_then(|v| v.parse().ok()).unwrap_or(6.0);
    let push: f32 = args.iter().find_map(|a| a.strip_prefix("push=")).and_then(|v| v.parse().ok()).unwrap_or(0.0);
    let every: u32 = args.iter().find_map(|a| a.strip_prefix("every=")).and_then(|v| v.parse().ok()).unwrap_or(60);
    let nolim = args.iter().any(|a| a == "nolim");
    let limp = args.iter().any(|a| a == "limp");
    let w_stiff: f32 = args.iter().find_map(|a| a.strip_prefix("w=")).and_then(|v| v.parse().ok()).unwrap_or(13.0);
    let mut world = World::new(1024);
    body::ground(&mut world, 100.0, material::CONCRETE);
    let plan = human(HumanSpec::default());
    let n = plan.parts.len();
    let mut bodies = Vec::new();
    for (i, part) in plan.parts.iter().enumerate() {
        let rb = RigidBodyBuilder::dynamic().translation(part.joint).build();
        let bh = world.w.bodies.insert(rb);
        let id = world.add_item(bh, K_PART, part.material, part.prims.clone()).unwrap();
        for p in &part.prims {
            let c = finish(collider_for(p), part.material, udata(id, O_CREATURE, 0, i as u8, part.class), G_CREATURE, G_ALL).active_hooks(ActiveHooks::FILTER_CONTACT_PAIRS);
            world.w.colliders.insert_with_parent(c.build(), bh, &mut world.w.bodies);
        }
        body::set_mass_and_events(&mut world, bh, part.mass);
        bodies.push(bh);
    }
    for i in 1..n {
        let d = &plan.parts[i];
        let p = d.parent as usize;
        let anchor1 = d.joint - plan.parts[p].joint;
        let joint: GenericJoint = if d.locked[1] && d.locked[2] {
            RevoluteJointBuilder::new(Vector::X).local_anchor1(anchor1).local_anchor2(Vector::ZERO).limits(d.limits[0]).contacts_enabled(false).build().into()
        } else {
            SphericalJointBuilder::new().local_anchor1(anchor1).local_anchor2(Vector::ZERO).contacts_enabled(false).build().into()
        };
        world.w.multibody_joints.insert(bodies[p], bodies[i], joint, true).expect("joint");
    }
    let sub = plan.subtrees();
    let g = 9.81;
    let dt = DT;
    let pose = engine_physics::creature::nerves::behave::stance_pose(&plan);
    let mut t = 0.0;
    let steps = (secs * 120.0) as u32;
    let t0 = std::time::Instant::now();
    for k in 0..steps {
        // ---- read the body
        let mut st = [(Vector::ZERO, Rotation::IDENTITY, Vector::ZERO, Vector::ZERO, 0.0f32, 0.0f32, Vector::ZERO); MAX_PARTS];
        let mut mass = 0.0;
        let mut com = Vector::ZERO;
        for i in 0..n {
            let b = &world.w.bodies[bodies[i]];
            let pi = b.mass_properties().local_mprops.principal_inertia();
            st[i] = (b.translation(), *b.rotation(), b.center_of_mass(), b.angvel(), b.mass(), (pi.x + pi.y + pi.z) / 3.0, b.linvel());
            mass += b.mass();
            com += b.center_of_mass() * b.mass();
        }
        com /= mass;
        // feet on the ground: both carry the body (the statue)
        let feet = [FOOT_L, FOOT_R];
        let stance_mask = sub[THIGH_L] | sub[THIGH_R];
        let p_mid = (st[THIGH_L].0 + st[THIGH_R].0) * 0.5;
        let (mut w_up, mut m_up) = (0.0, Vector::ZERO);
        for i in 0..n {
            if stance_mask & (1 << i) == 0 {
                w_up += st[i].4 * g;
                m_up += (st[i].2 - p_mid).cross(Vector::new(0.0, -st[i].4 * g, 0.0));
            }
        }
        if push > 0.0 && k == 240 {
            world.w.bodies[bodies[CHEST]].apply_impulse_at_point(Vector::new(0.0, 0.0, push), st[CHEST].2, true);
        }
        for i in 0..n {
            world.w.bodies[bodies[i]].reset_forces(true);
        }
        for i in 1..n {
            let d = &plan.parts[i];
            let p = d.parent as usize;
            let pj = st[i].0;
            let (mut ic, mut ir) = (0.0f32, 0.0f32);
            for kk in 0..n {
                let ik = st[kk].5 + st[kk].4 * (st[kk].2 - pj).length_squared();
                if sub[i] & (1 << kk) != 0 { ic += ik } else { ir += ik }
            }
            let in_stance = stance_mask & (1 << i) != 0;
            let i_eff = if in_stance { ir } else { ic };
            let kk = i_eff * w_stiff * w_stiff;
            let cc = 2.0 * i_eff * w_stiff;
            let q_now = local(st[p].1, st[i].1);
            let q_t = pose[i];
            let mut dq = q_now.inverse() * q_t;
            if dq.w < 0.0 { dq = -dq; }
            let err = q_now * dq.to_scaled_axis();
            let w_rel = st[p].1.inverse() * (st[i].3 - st[p].3);
            // gravity: a standing leg holds its share and its segments above; anything else the limb hanging from it
            let mut tau_g = Vector::ZERO;
            let held_is_child;
            if in_stance {
                let leg = if [THIGH_L, SHIN_L, FOOT_L].contains(&i) { 0 } else { 1 };
                let hip = [THIGH_L, THIGH_R][leg];
                tau_g = m_up * 0.5;
                if i != hip {
                    tau_g += (st[hip].0 - pj).cross(Vector::new(0.0, -w_up * 0.5, 0.0));
                    let own = sub[hip] & !sub[i];
                    for kk in 0..n {
                        if own & (1 << kk) != 0 {
                            tau_g += (st[kk].2 - pj).cross(Vector::new(0.0, -st[kk].4 * g, 0.0));
                        }
                    }
                }
                held_is_child = false;
            } else {
                for kk in 0..n {
                    if sub[i] & (1 << kk) != 0 {
                        tau_g += (st[kk].2 - pj).cross(Vector::new(0.0, -st[kk].4 * g, 0.0));
                    }
                }
                held_is_child = true;
            }
            let tau_local = st[p].1.inverse() * tau_g;
            let mut out = Vector::ZERO;
            let ang = motor_angles(q_now);
            for a in 0..3 {
                if d.locked[a] { continue; }
                let against = -tau_local[a] * if held_is_child { 1.0 } else { -1.0 };
                let mut tq = against + kk * err[a] - cc * w_rel[a];
                // the joint's ends: a stiff spring past them
                let (lo, hi) = (d.limits[a][0], d.limits[a][1]);
                let k_lim = i_eff * 60.0 * 60.0;
                if !nolim && ang[a] < lo { tq += k_lim * (lo - ang[a]) - 2.0 * i_eff * 60.0 * w_rel[a].min(0.0); }
                if !nolim && ang[a] > hi { tq += k_lim * (hi - ang[a]) - 2.0 * i_eff * 60.0 * w_rel[a].max(0.0); }
                let cap_hi = d.strength[a][1];
                let cap_lo = -d.strength[a][0];
                tq = tq.clamp(cap_lo, cap_hi);
                if feet.contains(&i) {
                    let load = mass * g * 0.5;
                    let (lo_c, hi_c) = match a { 0 => (-load * plan.foot_len * plan.ankle_along, load * plan.foot_len * (1.0 - plan.ankle_along)), 2 => (-load * plan.foot_width * 0.5, load * plan.foot_width * 0.5), _ => (-1e9, 1e9) };
                    tq = tq.clamp(lo_c, hi_c);
                }
                out[a] = tq;
            }
            let tw = if limp { Vector::ZERO } else { st[p].1 * out };
            world.w.bodies[bodies[i]].add_torque(tw, true);
            world.w.bodies[bodies[p]].add_torque(-tw, true);
            let _ = Role::Foot;
        }
        world.step_physics();
        t += dt;
        if k % every == 0 {
            let pel = &world.w.bodies[bodies[PELVIS]];
            let f = pel.rotation() * Vector::Z;
            println!("t {:.2} com ({:+.3} {:.3} {:+.3}) pelvis y {:.3} pitch {:+.1} | knee {:+.1} hip {:+.1} ank {:+.1} lumbar {:+.1} deg",
                t, com.x, com.y, com.z, pel.translation().y, f.y.asin().to_degrees(),
                motor_angles(local(st[THIGH_L].1, st[SHIN_L].1))[0].to_degrees(),
                motor_angles(local(st[PELVIS].1, st[THIGH_L].1))[0].to_degrees(),
                motor_angles(local(st[SHIN_L].1, st[FOOT_L].1))[0].to_degrees(),
                motor_angles(local(st[PELVIS].1, st[ABDOMEN].1))[0].to_degrees());
        }
    }
    println!("{:.3} ms a step", t0.elapsed().as_secs_f64() * 1000.0 / steps as f64);
}
