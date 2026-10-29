use rapier3d::control::{CharacterAutostep, CharacterLength, KinematicCharacterController};
use rapier3d::prelude::*;
fn main() {
    let mut w = PhysicsWorld::new();
    w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).build());
    let ctrl = KinematicCharacterController {
        up: Vector::Y, offset: CharacterLength::Absolute(0.02), slide: true,
        autostep: Some(CharacterAutostep { max_height: CharacterLength::Absolute(0.35), min_width: CharacterLength::Absolute(0.12), include_dynamic_bodies: false }),
        max_slope_climb_angle: 50f32.to_radians(), min_slope_slide_angle: 55f32.to_radians(), snap_to_ground: Some(CharacterLength::Absolute(0.4)),
        ..KinematicCharacterController::default()
    };
    let shape = Capsule::new_y(0.6, 0.3);
    w.step();
    let mut pos = Vector::new(0.0, 0.92, 0.0);
    let mut grounded = false;
    for k in 0..240 {
        let qp = w.query_pipeline_with_filter(QueryFilter::default());
        let mv = ctrl.move_shape(1.0 / 120.0, &qp, &shape, &Pose3::from_translation(pos), Vector::new(0.0, if grounded { 0.0 } else { -1.0 / 120.0 }, 2.9 / 120.0), |_| {});
        pos += mv.translation;
        grounded = mv.grounded;
        if k % 40 == 0 { println!("{k}: moved {:?} grounded {} pos {:?}", mv.translation, mv.grounded, pos); }
    }
}
