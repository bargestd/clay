use rapier3d::prelude::*;
static mut W: Option<PhysicsWorld> = None;
fn pin_corners(b: SoftBodyBuilder, n: usize) -> SoftBodyBuilder { b.pinned_particles([0u32, (n-1) as u32, (n*(n-1)) as u32, (n*n-1) as u32]) }
#[no_mangle] pub extern "C" fn make(kind: u32, n: u32, count: u32) {
    let mut w = PhysicsWorld::new();
    w.integration_parameters.dt = 1.0/120.0;
    w.insert(RigidBodyBuilder::fixed(), ColliderBuilder::cuboid(50.0,0.5,50.0).translation(Vector::new(0.0,-0.5,0.0)));
    let n=n as usize;
    for i in 0..count { let x=i as f32*3.0;
        match kind {
            0 => { w.insert(RigidBodyBuilder::dynamic().translation(Vector::new(x*0.5,1.0,0.0)), ColliderBuilder::cuboid(0.3,0.3,0.3)); }
            1 => { let s=2.0f32; w.insert_soft_body(pin_corners(SoftBodyBuilder::cloth(Vector::new(x,2.0,0.0),Vector::new(s/(n-1) as f32,0.0,0.0),Vector::new(0.0,0.0,s/(n-1) as f32),n,n),n));
                   w.insert(RigidBodyBuilder::dynamic().translation(Vector::new(x+1.0,2.6,1.0)), ColliderBuilder::ball(0.25)); }
            2 => { w.insert_soft_body(SoftBodyBuilder::sphere(Vector::new(x,1.0,0.0),0.35,n)); }
            _ => { w.insert_soft_body(SoftBodyBuilder::cuboid(Vector::new(x,1.0,0.0),Vector::new(0.9,0.12,0.45),n,3,n)); }
        } }
    unsafe{ W=Some(w); }
}
#[allow(static_mut_refs)]
#[no_mangle] pub extern "C" fn step(k: u32) { unsafe{ let w=W.as_mut().unwrap(); for _ in 0..k { w.step(); } } }
#[allow(static_mut_refs)]
#[no_mangle] pub extern "C" fn particles() -> u32 { unsafe{ W.as_ref().unwrap().soft_bodies.iter().map(|(_,b)| b.particles().len() as u32).sum() } }
#[allow(static_mut_refs)]
#[no_mangle] pub extern "C" fn low() -> f32 { unsafe{ let mut m=9e9f32; for (_,b) in W.as_ref().unwrap().soft_bodies.iter(){ for p in b.particles(){ m=m.min(p.position().y)} } m } }
