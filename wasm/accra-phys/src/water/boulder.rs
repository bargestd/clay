//! A boulder in the water for the tests and the shore's page: round, lumpy, its foot under the water, its top over it. The game's own rocks are its ground.
//!
//! Cost: nothing unless a test asks for one.
use crate::world::{groups, G_ALL, G_GROUND};
use crate::Game;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// how many corners round it, and from its foot to its top
const ROUND: usize = 24;
const RINGS: usize = 14;
/// how deep under the water its widest place is (m)
pub const FOOT: f32 = 1.0;

/// how far its face is from the middle of its foot, one way (`a` round, `b` up from level), against a smooth one's
pub fn lumps(lump: f32, a: f32, b: f32) -> f32 {
    1.0 + lump * b.cos() * ((a * 3.0 + b * 2.0).sin() * (b * 5.0 + a).cos())
}

/// Its corners about the middle of its foot (x, y up, z) and its faces: `half` as wide, `high` over the water (m)
pub fn shape(half: f32, high: f32, lump: f32) -> (Vec<Vector>, Vec<[u32; 3]>) {
    let tall = high + FOOT;
    let (mut v, mut f) = (Vec::with_capacity(ROUND * RINGS + 1), Vec::with_capacity(ROUND * RINGS * 2));
    for j in 0..RINGS {
        for i in 0..ROUND {
            let (a, b) = (i as f32 / ROUND as f32 * std::f32::consts::TAU, j as f32 / RINGS as f32 * std::f32::consts::FRAC_PI_2);
            let r = lumps(lump, a, b);
            v.push(Vector::new(a.cos() * b.cos() * half * r, b.sin() * tall * r, -a.sin() * b.cos() * half * r));
            let (p, q) = ((j * ROUND + i) as u32, (j * ROUND + (i + 1) % ROUND) as u32);
            if j + 1 == RINGS {
                f.push([p, q, (RINGS * ROUND) as u32]);
            } else {
                f.extend([[p, q, p + ROUND as u32], [q, q + ROUND as u32, p + ROUND as u32]]);
            }
        }
    }
    v.push(Vector::Y * tall);
    (v, f)
}

#[wasm_bindgen]
impl Game {
    /// A boulder at a city point (three.js x, z), `y` the water's level there: solid at once, in place of the last one. What to draw comes back:
    /// its corners about (x, y - FOOT, z), a face's three after one another, six numbers each: where it is, and which way its face looks there
    /// (round, not a facet at a time)
    pub fn pg_boulder(&mut self, x: f64, y: f64, z: f64, half: f32, high: f32, lump: f32) -> Vec<f32> {
        self.boulder_gone();
        let (v, f) = shape(half, high, lump);
        let mut n = vec![Vector::ZERO; v.len()];
        for [a, b, c] in &f {
            let (a, b, c) = (*a as usize, *b as usize, *c as usize);
            let face = (v[b] - v[a]).cross(v[c] - v[a]);
            for i in [a, b, c] {
                n[i] += face;
            }
        }
        let out = f.iter().flatten().flat_map(|i| [v[*i as usize], n[*i as usize].normalize_or(Vector::Y)]).flat_map(|p| p.to_array()).collect();
        let at = self.ph.to_phys(x, -z, y) - Vector::Y * FOOT;
        if let Ok(c) = ColliderBuilder::trimesh_with_flags(v, f, TriMeshFlags::FIX_INTERNAL_EDGES) {
            let b = self.ph.w.bodies.insert(RigidBodyBuilder::fixed().translation(at));
            self.ph.w.colliders.insert_with_parent(c.friction(1.0).collision_groups(groups(G_GROUND, G_ALL)), b, &mut self.ph.w.bodies);
            self.water.boulder = Some(b);
        }
        out
    }
}

impl Game {
    pub(crate) fn boulder_gone(&mut self) {
        if let Some(b) = self.water.boulder.take() {
            self.ph.w.remove_body(b);
        }
    }
}
