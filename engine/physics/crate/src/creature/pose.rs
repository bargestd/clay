// Poses and the geometry the behaviours use: a pose is each joint's turn relative to its parent (the motors' targets);
// targets given in the world are turned into joint targets against the parent as it is now; and two-bone inverse
// kinematics puts a hand or a foot at a point with its elbow or knee towards a pole.
use rapier3d::prelude::*;

/// the most parts a body can have (subtree masks are u32)
pub const MAX_PARTS: usize = 24;

pub type Pose = [Rotation; MAX_PARTS];

pub const REST: Pose = [Rotation::IDENTITY; MAX_PARTS];

#[inline]
pub fn rx(a: f32) -> Rotation {
    Rotation::from_rotation_x(a)
}
#[inline]
pub fn ry(a: f32) -> Rotation {
    Rotation::from_rotation_y(a)
}
#[inline]
pub fn rz(a: f32) -> Rotation {
    Rotation::from_rotation_z(a)
}

/// the turn of a child relative to its parent, both given in the world
#[inline]
pub fn local(parent: Rotation, child: Rotation) -> Rotation {
    let mut q = parent.inverse() * child;
    if q.w < 0.0 {
        q = -q;
    }
    q
}

/// A rotation whose frame has the given x and y axes (orthonormalised: y wins, x is made perpendicular to it).
pub fn basis(x: Vector, y: Vector) -> Rotation {
    let y = y.normalize_or(Vector::Y);
    let mut x = (x - y * x.dot(y)).normalize_or_zero();
    if x.length_squared() < 0.5 {
        x = y.any_orthonormal_vector();
    }
    let z = x.cross(y);
    Rotation::from_mat3(&Mat3::from_cols(x, y, z)).normalize()
}

/// A hanging bone's rotation (its rest direction is -y) pointing along `dir`, with its x axis (the axis it bends
/// about) as near `hinge` as the direction allows.
pub fn hang_along(dir: Vector, hinge: Vector) -> Rotation {
    basis(hinge, -dir)
}

/// Two-bone IK: the middle joint (elbow, knee) for a chain from `root` of lengths `l1`, `l2` reaching for `target`,
/// bent towards `pole`. The target is pulled in to 99.9 % of the reach.
pub fn two_bone(root: Vector, target: Vector, l1: f32, l2: f32, pole: Vector) -> Vector {
    let d = target - root;
    let dist = d.length().clamp(1e-4, (l1 + l2) * 0.999);
    let dir = d.normalize_or(Vector::NEG_Y);
    // the middle joint's distance along the reach, and its height off it (law of cosines)
    let a = (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist);
    let hgt = (l1 * l1 - a * a).max(0.0).sqrt();
    let side = (pole - dir * pole.dot(dir)).normalize_or(dir.any_orthonormal_vector());
    root + dir * a + side * hgt
}

/// slerp that takes the short way
#[inline]
pub fn blend(a: Rotation, b: Rotation, t: f32) -> Rotation {
    if t <= 0.0 {
        return a;
    }
    if t >= 1.0 {
        return b;
    }
    let b = if a.dot(b) < 0.0 { -b } else { b };
    a.slerp(b, t)
}

/// a rotation's components as the joint motors measure them: 2 asin of each imaginary part
#[inline]
pub fn motor_angles(q: Rotation) -> [f32; 3] {
    let q = if q.w < 0.0 { -q } else { q };
    [2.0 * q.x.clamp(-1.0, 1.0).asin(), 2.0 * q.y.clamp(-1.0, 1.0).asin(), 2.0 * q.z.clamp(-1.0, 1.0).asin()]
}

/// a rotation from motor angles (the inverse of motor_angles, for angles inside the limits)
#[inline]
pub fn from_motor_angles(a: [f32; 3]) -> Rotation {
    let (x, y, z) = ((a[0] * 0.5).sin(), (a[1] * 0.5).sin(), (a[2] * 0.5).sin());
    let w = (1.0 - x * x - y * y - z * z).max(0.0).sqrt();
    Rotation::from_xyzw(x, y, z, w).normalize()
}

/// a heading (radians about y, 0 facing +z) of a rotation's forward axis
#[inline]
pub fn heading_of(q: Rotation) -> f32 {
    let f = q * Vector::Z;
    f.x.atan2(f.z)
}

/// 2D (x, z) helpers for the support polygon
#[inline]
pub fn xz(v: Vector) -> Vec2 {
    Vec2::new(v.x, v.z)
}

/// The convex hull of up to 16 points in the ground plane (gift wrapping; the count is tiny), into `out`; its count.
/// a cross product this small (m2) is collinear for the hull
const HULL_EPS: f32 = 1e-6;

/// The area centroid of a convex polygon (in order), steady whatever points lie along its edges; the corners' average
/// for fewer than three or no area
pub fn centroid(poly: &[Vec2]) -> Vec2 {
    let n = poly.len();
    if n == 0 {
        return Vec2::ZERO;
    }
    let avg = poly.iter().copied().sum::<Vec2>() / n as f32;
    if n < 3 {
        return avg;
    }
    let (mut a, mut c) = (0.0f32, Vec2::ZERO);
    for i in 0..n {
        let (p, q) = (poly[i] - avg, poly[(i + 1) % n] - avg);
        let w = p.perp_dot(q);
        a += w;
        c += (p + q) * w;
    }
    if a.abs() < 1e-8 { avg } else { avg + c / (3.0 * a) }
}

pub fn hull(points: &[Vec2], out: &mut [Vec2; 16]) -> usize {
    let n = points.len().min(16);
    if n == 0 {
        return 0;
    }
    if n < 3 {
        out[..n].copy_from_slice(&points[..n]);
        return n;
    }
    let mut start = 0;
    for i in 1..n {
        if points[i].x < points[start].x || (points[i].x == points[start].x && points[i].y < points[start].y) {
            start = i;
        }
    }
    let mut k = 0;
    let mut p = start;
    loop {
        out[k] = points[p];
        k += 1;
        let mut q = (p + 1) % n;
        for r in 0..n {
            // (within HULL_EPS of collinear counts as collinear and the farther point wins: two feet side by side make
            // a rectangle with their inner corners on its edges, and rounding used to keep or drop them step by step)
            let cross = (points[q] - points[p]).perp_dot(points[r] - points[p]);
            if cross < -HULL_EPS || (cross.abs() <= HULL_EPS && points[r].distance_squared(points[p]) > points[q].distance_squared(points[p])) {
                q = r;
            }
        }
        p = q;
        if p == start || k >= 16 {
            break;
        }
    }
    k
}

/// How far `p` is inside the convex polygon (counter-clockwise or clockwise; negative: outside by that much), and the
/// nearest point of its boundary.
pub fn inside(poly: &[Vec2], p: Vec2) -> (f32, Vec2) {
    let n = poly.len();
    if n == 0 {
        return (-1e9, p);
    }
    if n == 1 {
        return (-p.distance(poly[0]), poly[0]);
    }
    // orientation from the signed area
    let mut area = 0.0;
    for i in 0..n {
        area += poly[i].perp_dot(poly[(i + 1) % n]);
    }
    let sgn = if area >= 0.0 { 1.0 } else { -1.0 };
    let mut best = f32::MAX;
    let mut nearest = poly[0];
    let mut all_in = n >= 3;
    for i in 0..n {
        let (a, b) = (poly[i], poly[(i + 1) % n]);
        let e = b - a;
        let t = ((p - a).dot(e) / e.length_squared().max(1e-9)).clamp(0.0, 1.0);
        let c = a + e * t;
        let d = p.distance(c);
        if d < best {
            best = d;
            nearest = c;
        }
        if sgn * e.perp_dot(p - a) < 0.0 {
            all_in = false;
        }
    }
    (if all_in { best } else { -best }, nearest)
}
