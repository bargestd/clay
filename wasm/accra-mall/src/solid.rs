//! The whole mall for the game's physics, once (tools/mall/col.mjs writes it down): the floors one walks on, and what stops one. Three's axes, nine numbers a
//! triangle, metres from the site's anchor, heights over its datum.
use super::{cinema, Mall, Mesh, P};
use wasm_bindgen::prelude::*;

/// how high a wall stands for the physics, what is in the shops, a rail
const WALL: f32 = 4.3; const THING: f32 = 1.5; const RAIL: f32 = 1.15; /** the lift's shaft over the upper floor */ const SHAFT: f32 = 2.9;

/// what stops one, two triangles a length of it; `bare`: without what stands in the shops
pub(crate) fn walls(m: &Mall, bare: bool) -> Vec<f32> {
    let mut o = Vec::new();
    let mut stand = |s: &[f32; 4], a: f32, b: f32, h: f32| { let q: [P; 4] = [[s[0], s[1], a - 0.15], [s[2], s[3], b - 0.15], [s[2], s[3], b + h], [s[0], s[1], a + h]]; for i in [0, 1, 2, 0, 2, 3] { let p = q[i]; o.extend([p[0], p[2], -p[1]]); } };
    for (i, s) in m.solids.iter().enumerate().take(if bare { m.shell_solids[0] } else { usize::MAX }) { stand(s, m.floor(s[0], s[1]), m.floor(s[2], s[3]), if i < m.shell_solids[0] { WALL } else { THING }); }
    for (i, s) in m.upper.solids.iter().enumerate().take(if bare { m.shell_solids[1] } else { usize::MAX }) { let z = |x: f32, y: f32| m.level(x, y, cinema::UP); if i < m.upper.rails { stand(s, z(s[0], s[1]), z(s[2], s[3]), if cinema::of_shaft(s) { SHAFT } else { RAIL }) } else if i < m.shell_solids[1] { stand(s, cinema::UP, cinema::UP, 7.5) } else { stand(s, z(s[0], s[1]), z(s[2], s[3]), THING) } }
    if bare && !m.upper.parts.is_empty() { for z in [m.floor(m.upper.shut[0], m.upper.shut[1]), cinema::UP] { stand(&m.upper.shut, z, z, 2.2); } }
    o
}
#[wasm_bindgen]
impl Mall {
    /// the floors: the walkways on their slopes, the court, every room, upstairs and the stair to it
    pub fn collide_floors(&self) -> Vec<f32> {
        let mut m = Mesh::default();
        for t in [&self.ways, &self.hall, &self.court] { for c in t.chunks_exact(6) { self.pave(&mut m, [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]]], [0; 3], 0, 0.0, false, 0); } }
        for u in self.units.iter().filter(|u| !u.up) { for t in u.tris.chunks_exact(6) { m.tri([t[0], t[1], u.z], [t[2], t[3], u.z], [t[4], t[5], u.z], [0; 3], 0); } }
        let mut o: Vec<f32> = m.idx.iter().flat_map(|&i| m.pos[3 * i as usize..3 * i as usize + 3].to_vec()).collect();
        if !self.upper.parts.is_empty() { o.extend(cinema::floors(self.upper.foot)); }
        o
    }
    /// the walls, the fittings and the rails, but not the doors (`leaf_line`), nor the lift's (`lift_movers`)
    pub fn collide_walls(&self) -> Vec<f32> { walls(self, false) }
    /// the line a door's leaf bars now, and its foot: x, y, x, y, z
    pub fn leaf_line(&self, i: usize) -> Vec<f32> { let l = &self.leaves[i]; let mut v = l.line().to_vec(); v.push(l.o[2]); v }
}
