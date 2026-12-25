//! What of the water is heard, for the physics (accra-phys touch.rs) and the sea life (life.rs) alike.

/// how loud (0 .. 1 and over) and how big (0 .. 1 a float, 1 .. 2 a hand or a fish, 2 .. 3 a body or a hull) the splash of something is that goes into the
/// water, by its mass (kg) and how fast (m/s): each ten times the blow a fifth louder, from a hundredth of a joule (a drop: nothing) to a thousand
/// (somebody off a jetty). The physics' splashes too (accra-phys touch.rs)
pub fn splash_heard(speed: f32, mass: f32) -> (f32, f32) {
    let blow = 0.5 * mass.max(0.0) * speed * speed;
    let big = if mass < 0.3 { mass / 0.3 } else if mass < 12.0 { 1.0 + (mass / 0.3).log10() / 1.61 } else { 2.0 + ((mass / 12.0).log10() / 2.0).min(1.0) };
    (((blow + 1e-9).log10() + 2.0) / 5.0, big.clamp(0.0, 2.999))
}
