//! The regional jet on the stands (docs/research/airport): its shell is a model from outside (tools/airport/planehull.py), all else is made here once and packed
//! (examples/planepack.rs): the cabin, the seats, the flight deck, the stairs in the door, the gear and the fans, and the light every corner of the inside stands in.
//! Metres: x to its left, y aft from its nose, z up from the ground it stands on. The rows, the galleys and the doors are as the maker's data sheet has them.
pub mod cabin;
pub mod deck;
pub mod gear;
pub mod light;
pub mod seat;
pub mod surf;

/// the cabin's floor
pub const FLOOR: f32 = 2.32;
/// the middles of its windows, the same on both sides, and how high; half a pane wide and tall
pub const WINDOWS: [f32; 24] = [5.769, 6.446, 7.158, 7.905, 8.738, 9.589, 10.388, 11.221, 12.054, 12.870, 13.704, 14.502, 15.180, 15.978, 17.228, 18.287, 19.121, 19.989, 20.770, 21.603, 22.454, 23.235, 23.982, 24.694];
/// (the shell's right side has its row 9 cm higher than its left, as its maker drew it)
pub const WINDOW_Z: [f32; 2] = [3.222, 3.313];
pub const PANE: [f32; 2] = [0.135, 0.190];
/// the doorways (left at the front, and the one for service across from it): from, to, sill, head
pub const DOOR: [f32; 4] = [4.265, 5.307, 2.300, 4.090];
pub const SERVICE: [f32; 4] = [4.214, 5.281, 2.300, 3.832];
/// the flight deck's panes: in front by x and z, at the side by y and z
pub const FRONT_PANE: [[f32; 2]; 4] = [[0.035, 3.17], [0.80, 3.17], [0.59, 3.66], [0.035, 3.65]];
pub const SIDE_PANE: [[f32; 2]; 4] = [[1.99, 3.17], [3.265, 3.17], [3.285, 3.667], [2.55, 3.667]];

/// half the shell's width at a height, where it is the same all along (y 4 to 24)
pub fn hull(z: f32) -> f32 {
    // (the shell's own outline between 1.6 and 4.4 m up, each 0.1 m, the least along the cabin: tools/airport/planepoke.py holds the inside against it)
    const X: [f32; 29] = [0.729, 0.853, 0.946, 1.039, 1.124, 1.181, 1.222, 1.252, 1.283, 1.314, 1.346, 1.352, 1.352, 1.353, 1.353, 1.350, 1.320, 1.290, 1.259, 1.229, 1.177, 1.110, 1.043, 0.976, 0.864, 0.736, 0.608, 0.340, 0.0];
    let t = ((z - 1.6) * 10.0).clamp(0.0, 27.999); let i = t as usize; X[i] + (X[i + 1] - X[i]) * (t - i as f32) - 0.002
}
/// and the lining's
pub fn lining(z: f32) -> f32 { let t = (z - 2.84) / 1.42; 1.272 * (1.0 - t * t).max(0.0).sqrt() }
/// how high the lining is at x
pub fn over(x: f32) -> f32 { (2.84 + 1.42 * (1.0 - (x / 1.272) * (x / 1.272)).max(0.0).sqrt()).min(cabin::TOP) }

fn within(q: &[[f32; 2]; 4], a: f32, b: f32) -> bool { (0..4).all(|i| { let (p, n) = (q[i], q[(i + 1) % 4]); (n[0] - p[0]) * (b - p[1]) - (n[1] - p[1]) * (a - p[0]) >= 0.0 }) }
/// light goes through the shell here (x, y, z on it): a window, the flight deck's glass, the open door
pub fn open(p: [f32; 3], door: bool) -> bool {
    let (x, y, z) = (p[0], p[1], p[2]);
    if y < 3.5 { return within(&FRONT_PANE, x.abs(), z) && y < 2.7 || within(&SIDE_PANE, y, z) && x.abs() > 0.6; }
    if door && x > 0.6 && y > DOOR[0] && y < DOOR[1] && z > DOOR[2] && z < DOOR[3] { return true; }
    x.abs() > 1.0 && (z - WINDOW_Z[(x < 0.0) as usize]).abs() < PANE[1] && WINDOWS.iter().any(|w| (y - w).abs() < PANE[0])
}
/// where the seats' backs stand, each side; the two gaps are at the exits over the wing
pub fn rows(left: bool) -> Vec<f32> {
    let mut o: Vec<f32> = (0..if left { 14 } else { 13 }).rev().map(|k| 16.87 - 0.762 * k as f32).collect();
    o.extend([17.91]);
    o.extend((0..7).map(|k| 18.95 + 0.762 * k as f32));
    o
}
/// the middle of a pair of seats from the plane's
pub const PAIR: f32 = 0.722;
