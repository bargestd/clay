//! What stands in a substation's yard, each thing made once: transformers (the two big ones' bodies from Kobina's kit, through his
//! remesher: tools/grid), breakers, disconnectors, current transformers, arresters, bus supports, cabinets, poles. Its frame: y up,
//! the three phases along x, its first side (0) at +z and its second (1) at -z; metres. Real sizes: docs/research/power-grid.
use crate::mesh::{mat::*, *};

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u32)]
pub enum Gear { TxFins, TxFans, TxSmall, Breaker161, Breaker33, Isolator161, Isolator33, Ct161, Ct33, Arrester161, Arrester33, Bus161, Bus33, Cabinet, HPole, Sealing, Flood, Gantry161, Gantry33, Building, FireWall, Trench, Gatehouse, Bund, Lamp, FireWallLow }
pub const GEARS: u32 = 26;
impl Gear {
    pub fn of(k: u32) -> Gear { use Gear::*; [TxFins, TxFans, TxSmall, Breaker161, Breaker33, Isolator161, Isolator33, Ct161, Ct33, Arrester161, Arrester33, Bus161, Bus33, Cabinet, HPole, Sealing, Flood, Gantry161, Gantry33, Building, FireWall, Trench, Gatehouse, Bund, Lamp, FireWallLow][k.min(GEARS - 1) as usize] }
    fn big(self) -> bool { use Gear::*; matches!(self, Breaker161 | Isolator161 | Ct161 | Arrester161 | Bus161 | Gantry161) }
    /// seen from far off (the rest is gone where the towers' middle level ends)
    pub fn tall(self) -> bool { use Gear::*; matches!(self, TxFins | TxFans | TxSmall | Building | FireWall | FireWallLow | Gatehouse | Gantry33) }
}
/// how far apart the phases are (m)
pub const P161: f32 = 4.0;
pub const P33: f32 = 1.35;
pub fn phase(g: Gear) -> f32 { match g { Gear::TxFins => 2.01, Gear::TxFans => 2.66, Gear::Gantry161 => 3.6, Gear::TxSmall => 0.82, Gear::HPole => 1.1, Gear::Sealing => 0.9, Gear::Gantry33 => 1.6, _ if g.big() => P161, _ => P33 } }
pub const BUS161: f32 = 7.4;
pub const BUS33: f32 = 5.0;

/// where phase `p` (0 to 2) is joined to on a side; None: nothing is
pub fn joint(g: Gear, side: u32, p: usize) -> Option<P> {
    use Gear::*;
    let (k, s) = (phase(g) * (p as f32 - 1.0), if side == 0 { 1.0 } else { -1.0 });
    Some(match g {
        TxFins => [k - 2.04, if side == 0 { 7.95 } else { 6.75 }, 1.04 * s],
        TxFans => [k - 0.58, if side == 0 { 8.5 } else { 7.3 }, 1.02 * s],
        TxSmall => [if side == 0 { k } else { k * 0.6 }, if side == 0 { 4.42 } else { 4.05 }, 0.42 * s],
        Breaker161 => [k, 6.72, 0.9 * s],
        Breaker33 => [k, if side == 0 { 4.3 } else { 3.55 }, 0.16 * s],
        Isolator161 => [k, 5.28, 1.05 * s],
        Isolator33 => [k, 3.76, 0.52 * s],
        Ct161 => [k, 5.52, 0.42 * s],
        Ct33 => [k, 3.86, 0.24 * s],
        Arrester161 => [k, 4.95, 0.0],
        Arrester33 => [k, 3.52, 0.0],
        HPole => [k, 8.0, 0.0],
        Sealing => [k, 3.95, 0.0],
        Gantry161 => [k, 12.0, 0.0],
        Bus161 => [k, BUS161, 0.0],
        Bus33 => [k, BUS33, 0.0],
        Gantry33 => [k, 7.05, 0.0],
        _ => return None,
    })
}

impl Model {
    /// a box at every level
    fn block(&mut self, c: P, h: P, m: u8) { let a = |v: &mut Mesh| v.bx(c, [h[0], 0.0, 0.0], [0.0, h[1], 0.0], [0.0, 0.0, h[2]], m, 0); a(&mut self.near); a(&mut self.mid); }
    /// a box near only
    fn bit(&mut self, c: P, h: P, m: u8) { self.near.bx(c, [h[0], 0.0, 0.0], [0.0, h[1], 0.0], [0.0, 0.0, h[2]], m, 0); }
    /// a round bar with ends
    fn cyl(&mut self, a: P, b: P, r: f32, n: usize, m: u8) {
        let l = len(sub(b, a));
        self.near.lathe(a, sub(b, a), &[(0.0, 0.0), (0.0, r), (0.0, r), (l, r), (l, r), (l, 0.0)], n, m, 0);
        if r > 0.15 { self.mid.lathe(a, sub(b, a), &[(0.0, 0.0), (0.0, r), (0.0, r), (l, r), (l, r), (l, 0.0)], 8, m, 0); } else { self.mstrips.push(Strip { a, b, r, mat: m, fl: 0 }); }
    }
    /// a shedded insulator from `a` along `d`: its length, its core's and sheds' radii; metal caps at both ends; how far it reaches
    fn sheds(&mut self, a: P, d: P, l: f32, core: f32, r: f32, m: u8) -> P {
        let d = norm(d);
        let cap = (l * 0.05).clamp(0.03, 0.09);
        let (at, inner) = (add(a, mul(d, cap)), l - cap * 2.0);
        let pitch = (r * 0.62).max(0.055) * if coarse() { 2.0 } else { 1.0 };
        let n = (inner / pitch).round().max(2.0) as usize;
        let p = inner / n as f32;
        // (a shed: its sloping top and flat underside, a small one between two large, as outdoor porcelain is)
        let mut rings = Vec::with_capacity(n * 3 + 1);
        for k in 0..n { let (y, e) = (k as f32 * p, if k % 2 == 0 || coarse() { r } else { core + (r - core) * 0.68 }); rings.extend([(y, core), (y + p * 0.42, e)]); }
        rings.push((inner, core));
        self.near.lathe(at, d, &rings, if r > 0.15 { 14 } else { 11 }, m, 0);
        for o in [0.0, l - cap] { self.near.lathe(add(a, mul(d, o)), d, &[(0.0, 0.0), (0.0, core * 1.3), (0.0, core * 1.3), (cap, core * 1.3), (cap, core * 1.3), (cap, 0.0)], 10, ALU, 0); }
        self.mstrips.push(Strip { a, b: add(a, mul(d, l)), r: core + (r - core) * 0.62, mat: m, fl: 0 });
        add(a, mul(d, l))
    }
    /// a steel table: two legs of paired channels tied by plates, on concrete plinths, long beams over them along x
    fn table(&mut self, half: f32, legs: f32, y: f32, deep: f32) {
        for s in [1.0f32, -1.0] {
            let x = s * legs;
            self.near.stub(x, 0.0, -0.5, 0.22, deep + 0.2, deep + 0.16, CONCRETE);
            self.mid.stub(x, 0.0, -0.5, 0.22, deep + 0.2, deep + 0.16, CONCRETE);
            self.solids.push(([x, y / 2.0, 0.0], [deep, y / 2.0, deep]));
            self.bit([x, 0.235, 0.0], [deep + 0.07, 0.015, deep + 0.07], STEEL);
            for (sx, sz) in [(1.0f32, 1.0f32), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] {
                self.angle([x + sx * deep, 0.24, sz * deep], [x + sx * deep, y, sz * deep], [-sx, 0.0, 0.0], [0.0, 0.0, -sz], 0.075, 0.008);
            }
            let n = ((y - 0.3) / (deep * 2.4)).round().max(2.0) as usize;
            for k in 0..n {
                let (a, b) = (0.3 + (y - 0.4) * k as f32 / n as f32, 0.3 + (y - 0.4) * (k + 1) as f32 / n as f32);
                let z = if k % 2 == 0 { 1.0 } else { -1.0 };
                for f in [1.0f32, -1.0] {
                    self.angle([x - deep * z, a, f * deep], [x + deep * z, b, f * deep], [0.0, 1.0, 0.0], [0.0, 0.0, -f], 0.045, 0.006);
                    self.angle([x + f * deep, a, -deep * z], [x + f * deep, b, deep * z], [0.0, 1.0, 0.0], [-f, 0.0, 0.0], 0.045, 0.006);
                }
            }
        }
        for z in [deep, -deep] { for (dy, h) in [(0.0, 0.007), (0.13, 0.007)] { self.bit([0.0, y + dy, z], [half, h, 0.04], STEEL); } self.bit([0.0, y + 0.065, z], [half, 0.065, 0.005], STEEL); self.mstrips.push(Strip { a: [-half, y + 0.065, z], b: [half, y + 0.065, z], r: 0.065, mat: STEEL, fl: 0 }); }
    }
    /// a cross plate for a post on the table
    fn seat(&mut self, x: f32, y: f32, hx: f32, hz: f32) { self.bit([x, y, 0.0], [hx, 0.02, hz], STEEL); }
    fn cabinet(&mut self, c: P, h: P) {
        self.block(c, h, PAINT);
        self.bit([c[0], c[1] + h[1] + 0.02, c[2]], [h[0] + 0.05, 0.02, h[2] + 0.06], PAINT);
        // (a door's edges, its handle, its warning sign)
        for s in [1.0f32, -1.0] { self.bit([c[0] + s * h[0] * 0.92, c[1], c[2] + h[2] + 0.006], [0.008, h[1] * 0.94, 0.006], RUBBER); }
        self.bit([c[0] + h[0] * 0.7, c[1], c[2] + h[2] + 0.03], [0.012, 0.09, 0.02], RUBBER);
        let (w, y) = (h[0].min(0.16), c[1] + h[1] * 0.45);
        self.near.quad_uv([[c[0] - w, y - w, c[2] + h[2] + 0.014], [c[0] + w, y - w, c[2] + h[2] + 0.014], [c[0] + w, y + w, c[2] + h[2] + 0.014], [c[0] - w, y + w, c[2] + h[2] + 0.014]], [0.0, 0.0, 1.0], [[0.0, 1.0], [1.0, 1.0], [1.0, 0.0], [0.0, 0.0]], SIGN, 0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_device_is_made_and_within_its_budget() {
        let b = std::fs::read("../../public/grid/gear.bin").map(|b| bodies(&b)).unwrap_or_default();
        for g in 0..GEARS {
            let g = Gear::of(g);
            let m = match g { Gear::Building => building(14.0, 9.0), Gear::Trench => trench(30.0), Gear::Gatehouse => gatehouse(), Gear::Gantry161 => continue, g => make(g, &b) };
            println!("{g:?}: near {} tris {} corners, {} strips; middle {} tris {} strips; far {}", m.near.i.len() / 3, m.near.v.len(), m.nstrips.len(), m.mid.i.len() / 3, m.mstrips.len(), m.far.len());
            assert!(m.near.v.len() < 65536 && !m.near.i.is_empty() && m.near.i.iter().all(|i| (*i as usize) < m.near.v.len()));
            assert!(m.near.v.iter().chain(&m.mid.v).all(|v| v.p.iter().chain(&v.n).all(|x| x.is_finite()) && (len(v.n) - 1.0).abs() < 0.01), "{g:?}");
            // (what is joined to it is where its metal ends)
            for s in 0..2 { for p in 0..3 { if let Some(j) = joint(g, s, p) { let d = m.near.v.iter().map(|v| len(sub(v.p, j))).fold(f32::MAX, f32::min); assert!(d < 0.35, "{g:?} side {s} phase {p}: {d} m off"); } } }
        }
    }
}

/// a body out of the kit's file (tools/grid/pack.mjs): near and middle
#[derive(Clone, Default)]
pub struct Body { pub near: (Vec<Vert>, Vec<u32>), pub cut: (Vec<Vert>, Vec<u32>), pub mid: (Vec<Vert>, Vec<u32>) }

pub fn make(g: Gear, bodies: &[Body]) -> Model {
    use Gear::*;
    let mut m = Model::default();
    let f = |i: usize| phase(g) * (i as f32 - 1.0);
    match g {
        TxFins | TxFans => {
            if let Some(b) = bodies.get(g as usize) {
                let n = if coarse() { &b.cut } else { &b.near };
                m.near = Mesh { v: n.0.clone(), i: n.1.clone() };
                m.mid = Mesh { v: b.mid.0.clone(), i: b.mid.1.clone() };
            }
            m.solids.push(([-0.6, 2.9, 0.0], [5.1, 2.9, 4.0]));
            // (the kit's own bushings were the first thing the remesher lost: these are real sizes, 170 and 36 kV)
            for p in 0..3 { for s in [0u32, 1] {
                let j = joint(g, s, p).unwrap();
                let foot = if g == TxFins { 5.94 } else { 6.49 };
                let (h, core, r) = if s == 0 { (j[1] - foot - 0.22, 0.10, 0.19) } else { (j[1] - foot - 0.14, 0.055, 0.11) };
                m.cyl([j[0], foot - 0.25, j[2]], [j[0], foot, j[2]], r * 1.05, 12, PAINT);
                let t = m.sheds([j[0], foot, j[2]], [0.0, 1.0, 0.0], h, core, r, PORCELAIN);
                m.cyl(t, [j[0], j[1], j[2]], 0.03, 8, ALU);
            } }
            // (the turrets left over: the neutrals', short)
            let spare: &[f32] = if g == TxFins { &[1.97] } else { &[-1.91, 0.75] };
            for x in spare { for z in [1.03f32, -1.03] { let y = if g == TxFins { 5.94 } else { 6.49 }; let t = m.sheds([*x, y, z], [0.0, 1.0, 0.0], 0.55, 0.05, 0.1, PORCELAIN); m.cyl(t, add(t, [0.0, 0.12, 0.0]), 0.02, 6, 11); } }
            if g == TxFans {
                // (its middle level, in plain shapes: the body, its slabs, a bank of fans a side, the conservator)
                let b = &mut m.mid;
                let bx = |b: &mut Mesh, c: P, h: P, t: u8| b.bx(c, [h[0], 0.0, 0.0], [0.0, h[1], 0.0], [0.0, 0.0, h[2]], t, 0);
                bx(b, [-0.8, 3.1, 0.0], [4.1, 2.25, 2.1], PAINT);
                for s in [1.0f32, -1.0] { for k in 0..7 { bx(b, [-4.2 + 1.13 * k as f32, 3.1, s * 2.95], [0.53, 1.85, 0.68], PAINT); for y in [1.95f32, 3.1, 4.25] { b.lathe([-4.2 + 1.13 * k as f32, y, s * 3.64], [0.0, 0.0, s], &[(0.0, 0.42), (0.04, 0.42), (0.04, 0.42), (0.04, 0.0)], 8, 12, 0); } } }
                for s in [1.0f32, -1.0] { for x in [-3.24f32, -1.91, -0.58, 0.75, 2.08] { b.lathe([x, 5.3, s * 1.02], [0.0, 1.0, 0.0], &[(0.0, 0.3), (1.0, 0.3), (1.15, 0.0)], 8, PAINT, 0); } }
                b.lathe([4.75, 6.95, -2.45], [0.0, 0.0, 1.0], &[(0.0, 0.0), (0.0, 0.64), (0.0, 0.64), (4.9, 0.64), (4.9, 0.64), (4.9, 0.0)], 12, PAINT, 0);
            }
            m.far.push(Fat { a: [-5.0, 2.7, 0.0], b: [4.0, 2.7, 0.0], ra: 2.7, rb: 2.7, dens: 0.95, mat: PAINT });
        }
        TxSmall => {
            // 33/11 kV, 20 MVA: as Tabora's (docs/research/power-grid)
            for x in [-1.3f32, 1.3] { m.block([x, 0.35, 0.0], [0.16, 0.12, 1.25], STEEL); m.block([x, 0.0, 0.0], [0.4, 0.23, 1.5], CONCRETE); }
            m.block([0.0, 1.85, 0.0], [1.95, 1.38, 0.85], PAINT);
            m.block([0.0, 3.27, 0.0], [2.07, 0.045, 0.97], PAINT);
            m.solids.push(([0.0, 1.7, 0.0], [2.3, 1.7, 1.75]));
            for k in 0..7 { let x = -1.68 + k as f32 * 0.56; for z in [0.9f32, -0.9] { m.bit([x, 1.85, z], [0.035, 1.34, 0.055], PAINT); } }
            for k in 0..24 { let x = -1.95 + k as f32 * 3.9 / 23.0; for z in [0.93f32, -0.93] { m.near.lathe([x, 3.3, z], [0.0, 1.0, 0.0], &[(0.0, 0.022), (0.03, 0.022), (0.03, 0.0)], 6, STEEL, 0); } }
            // the radiators: two banks a side, pressed plates between a header above and one below
            for s in [1.0f32, -1.0] { for b in [-0.98f32, 0.98] {
                for y in [2.95f32, 0.95] { m.cyl([b - 0.72, y, s * 1.35], [b + 0.72, y, s * 1.35], 0.065, 8, PAINT); m.cyl([b, y, s * 0.85], [b, y, s * 1.35], 0.06, 8, PAINT); }
                for k in 0..13 { let x = b - 0.69 + k as f32 * 0.115; m.bit([x, 1.95, s * 1.36], [0.012, 1.02, 0.235], PAINT); for z in [-0.12f32, 0.12] { m.bit([x, 1.95, s * 1.36 + z], [0.024, 0.98, 0.028], PAINT); } }
                m.mid.bx([b, 1.95, s * 1.36], [0.71, 0.0, 0.0], [0.0, 1.02, 0.0], [0.0, 0.0, 0.24], PAINT, 0);
                // (two fans under each bank's face)
                for y in [1.45f32, 2.45] {
                    let c = [b, y, s * 1.64];
                    m.near.lathe(c, [0.0, 0.0, s], &[(0.0, 0.33), (0.0, 0.36), (0.0, 0.36), (0.13, 0.36), (0.13, 0.36), (0.13, 0.33), (0.13, 0.33), (0.0, 0.33)], 18, STEEL, 0);
                    for r in [0.12f32, 0.22, 0.32] { m.near.lathe(add(c, [0.0, 0.0, s * 0.12]), [0.0, 0.0, s], &[(0.0, r - 0.006), (0.012, r), (0.0, r + 0.006)], 16, STEEL, 0); }
                    for a in 0..5 { let (sn, cs) = (a as f32 * 1.2566).sin_cos(); m.near.bx(add(c, [cs * 0.17, sn * 0.17, s * 0.06]), [cs * 0.13, sn * 0.13, 0.0], [-sn * 0.06, cs * 0.06, s * 0.03], [0.0, 0.0, 0.004], RUBBER, 0); }
                    m.cyl(c, add(c, [0.0, 0.0, s * 0.1]), 0.055, 8, STEEL);
                }
            } }
            // the conservator over one end, its pipe with the relay in it, its gauge, the breather
            m.cyl([2.5, 4.35, -1.15], [2.5, 4.35, 1.15], 0.42, 18, 14);
            for z in [-0.75f32, 0.75] { m.bit([2.42, 3.62, z], [0.05, 0.36, 0.05], PAINT); m.near.bx([2.1, 3.45, z], [0.42, 0.18, 0.0], [-0.02, 0.05, 0.0], [0.0, 0.0, 0.04], PAINT, 0); }
            m.near.lathe([2.5, 4.35, 1.15], [0.0, 0.0, 1.0], &[(0.0, 0.0), (0.0, 0.16), (0.03, 0.16), (0.03, 0.13), (0.03, 0.13), (0.03, 0.0)], 14, 12, 0);
            m.cyl([2.35, 3.95, 0.25], [1.75, 3.4, 0.25], 0.045, 8, PAINT); m.bit([2.05, 3.68, 0.25], [0.12, 0.09, 0.08], STEEL);
            m.cyl([2.62, 3.95, 0.95], [2.62, 1.75, 0.95], 0.022, 6, STEEL); m.cyl([2.62, 1.75, 0.95], [2.62, 1.4, 0.95], 0.075, 10, 12);
            m.far.push(Fat { a: [-2.0, 1.9, 0.0], b: [2.4, 1.9, 0.0], ra: 1.9, rb: 1.9, dens: 0.95, mat: PAINT });
            m.cabinet([2.2, 1.35, -0.45], [0.24, 0.62, 0.36]);
            m.cabinet([-2.22, 1.75, 0.1], [0.27, 0.95, 0.5]);
            for y in [2.55f32, 3.35] { m.cyl([-1.5, y, 0.72], [-0.3, y, 0.72], 0.02, 6, STEEL); }
            for p in 0..3 { for s in [0u32, 1] {
                let j = joint(g, s, p).unwrap();
                m.cyl([j[0], 3.3, j[2]], [j[0], 3.52, j[2]], if s == 0 { 0.12 } else { 0.085 }, 10, PAINT);
                let t = m.sheds([j[0], 3.52, j[2]], [0.0, 1.0, 0.0], j[1] - 3.6, if s == 0 { 0.05 } else { 0.04 }, if s == 0 { 0.105 } else { 0.08 }, PORCELAIN);
                m.cyl(t, j, 0.018, 6, 11);
            } }
        }
        Breaker161 => {
            // live tank: a column on its own leg, the interrupter across its top
            for p in 0..3 {
                let x = f(p);
                m.near.stub(x, 0.0, -0.5, 0.25, 0.5, 0.45, CONCRETE); m.mid.stub(x, 0.0, -0.5, 0.25, 0.5, 0.45, CONCRETE);
                m.solids.push(([x, 1.3, 0.0], [0.3, 1.3, 0.3]));
                for (sx, sz) in [(1.0f32, 1.0f32), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] { m.angle([x + sx * 0.28, 0.25, sz * 0.28], [x + sx * 0.22, 2.5, sz * 0.22], [-sx, 0.0, 0.0], [0.0, 0.0, -sz], 0.08, 0.009); }
                for s in [1.0f32, -1.0] { m.angle([x - 0.28 * s, 0.4, 0.27 * s], [x + 0.23 * s, 2.3, 0.23 * s], [0.0, 1.0, 0.0], [0.0, 0.0, -s], 0.05, 0.006); m.angle([x + 0.27 * s, 0.4, 0.28 * s], [x + 0.23 * s, 2.3, -0.23 * s], [0.0, 1.0, 0.0], [-s, 0.0, 0.0], 0.05, 0.006); }
                m.block([x, 2.62, 0.0], [0.3, 0.12, 0.3], STEEL);
                let t = m.sheds([x, 2.74, 0.0], [0.0, 1.0, 0.0], 1.75, 0.1, 0.19, PORCELAIN);
                m.sheds(t, [0.0, 1.0, 0.0], 1.75, 0.1, 0.19, PORCELAIN);
                m.block([x, 6.4, 0.0], [0.17, 0.16, 0.2], ALU);
                for s in [1.0f32, -1.0] { let e = m.sheds([x, 6.42, s * 0.18], [0.0, 0.42, s], 0.78, 0.12, 0.2, PORCELAIN); m.cyl(e, joint(g, if s > 0.0 { 0 } else { 1 }, p).unwrap(), 0.035, 6, ALU); }
            }
            m.cyl([-P161, 2.35, 0.36], [P161, 2.35, 0.36], 0.035, 8, STEEL);
            m.cabinet([-P161 + 0.95, 1.25, 0.1], [0.4, 0.75, 0.32]);
        }
        Breaker33 => {
            // dead tank outdoor breaker: a box on four legs, two rows of bushings leaning out
            for (sx, sz) in [(1.0f32, 1.0f32), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] {
                m.near.stub(sx * 1.45, sz * 0.4, -0.5, 0.2, 0.22, 0.2, CONCRETE);
                m.angle([sx * 1.45, 0.2, sz * 0.4], [sx * 1.45, 2.1, sz * 0.4], [-sx, 0.0, 0.0], [0.0, 0.0, -sz], 0.09, 0.009);
            }
            for s in [1.0f32, -1.0] { for (a, b) in [([-1.45, 0.35], [1.45, 2.0]), ([1.45, 0.35], [-1.45, 2.0])] { m.angle([a[0], a[1], s * 0.4], [b[0], b[1], s * 0.4], [0.0, 1.0, 0.0], [0.0, 0.0, -s], 0.05, 0.006); } }
            m.solids.push(([0.0, 1.3, 0.0], [1.7, 1.3, 0.55]));
            m.block([0.0, 2.42, 0.0], [1.8, 0.34, 0.42], PAINT); m.bit([0.0, 2.78, 0.0], [1.86, 0.02, 0.48], PAINT);
            for p in 0..3 { for s in [0u32, 1] {
                let j = joint(g, s, p).unwrap(); let z = if s == 0 { 0.2 } else { -0.2 };
                let a = [j[0], 2.8, z]; let d = sub(j, a); let l = len(d);
                let t = m.sheds(a, d, l - 0.1, 0.055, 0.115, PORCELAIN); m.cyl(t, j, 0.02, 6, ALU);
            } }
            m.cabinet([0.0, 1.55, 0.36], [0.42, 0.5, 0.22]);
        }
        Isolator161 | Isolator33 => {
            let big = g == Isolator161;
            let (ty, h, core, r, gap) = if big { (3.35, 1.5, 0.075, 0.145, 1.05) } else { (2.95, 0.5, 0.05, 0.1, 0.52) };
            m.table(phase(g) + if big { 0.5 } else { 0.35 }, phase(g) * 0.72, ty, if big { 0.3 } else { 0.22 });
            for p in 0..3 {
                let x = f(p);
                for (dy, hh) in [(0.15, 0.006), (0.25, 0.006)] { m.bit([x, ty + dy, 0.0], [0.07, hh, gap + 0.16], STEEL); }
                m.bit([x, ty + 0.2, 0.0], [0.006, 0.05, gap + 0.16], STEEL); m.mstrips.push(Strip { a: [x, ty + 0.2, -gap - 0.16], b: [x, ty + 0.2, gap + 0.16], r: 0.06, mat: STEEL, fl: 0 });
                for s in [1.0f32, -1.0] {
                    m.near.lathe([x, ty + 0.25, s * gap], [0.0, 1.0, 0.0], &[(0.0, 0.07), (0.05, 0.12), (0.1, 0.12), (0.14, 0.08)], 10, STEEL, 0);
                    let t = m.sheds([x, ty + 0.36, s * gap], [0.0, 1.0, 0.0], h, core, r, PORCELAIN);
                    m.block(add(t, [0.0, 0.035, 0.0]), [0.05, 0.035, 0.09], ALU);
                    // (its blade: two flat bars to the middle, the jaws there)
                    for q in [-0.022f32, 0.022] { m.bit([x + q, t[1] + 0.055, s * gap * 0.5], [0.006, 0.028, gap * 0.5], ALU); }
                    m.mstrips.push(Strip { a: [x, t[1] + 0.05, s * gap], b: [x, t[1] + 0.05, 0.0], r: 0.028, mat: ALU, fl: 0 });
                }
                m.bit([x, ty + 0.36 + h + 0.055, 0.0], [0.05, 0.05, 0.07], ALU);
            }
            for s in [1.0f32, -1.0] { m.cyl([-phase(g), ty + 0.32, s * (gap - 0.17)], [phase(g), ty + 0.32, s * (gap - 0.17)], 0.018, 6, STEEL); }
            // the rod down to its handle
            let x = -phase(g) * 0.72;
            m.cyl([x, ty + 0.3, 0.42], [x, 1.15, 0.42], 0.02, 6, STEEL); m.cabinet([x, 1.0, 0.42], [0.16, 0.24, 0.13]);
        }
        Ct161 | Ct33 | Arrester161 | Arrester33 => {
            let (ct, big) = (matches!(g, Ct161 | Ct33), g.big());
            let ty = if big { 2.75 } else { 2.65 };
            m.table(phase(g) + if big { 0.45 } else { 0.35 }, phase(g) * 0.72, ty, if big { 0.28 } else { 0.22 });
            for p in 0..3 {
                let x = f(p);
                m.seat(x, ty + 0.15, 0.2, 0.28);
                if ct {
                    let (h, w) = if big { (1.6, 0.24) } else { (0.52, 0.17) };
                    m.block([x, ty + 0.17 + w, 0.0], [w, w, w], PAINT);
                    let t = m.sheds([x, ty + 0.17 + w * 2.0, 0.0], [0.0, 1.0, 0.0], h, if big { 0.1 } else { 0.06 }, if big { 0.19 } else { 0.115 }, PORCELAIN);
                    let (c, l) = (joint(g, 0, p).unwrap(), if big { 0.42 } else { 0.24 });
                    m.near.lathe(add(t, [0.0, -0.02, 0.0]), [0.0, 1.0, 0.0], &[(0.0, 0.0), (0.0, w * 0.75), (w * 0.3, w * 0.98), (w * 1.5, w * 0.98), (w * 2.0, w * 0.7), (w * 2.1, 0.0)], 14, PAINT, 0);
                    m.mid.lathe(t, [0.0, 1.0, 0.0], &[(0.0, w * 0.8), (w * 1.8, w * 0.8), (w * 2.0, 0.0)], 8, PAINT, 0);
                    m.cyl([x, c[1], -l], [x, c[1], l], 0.03, 8, ALU);
                } else {
                    let (h, r) = if big { (1.85, 0.15) } else { (0.62, 0.1) };
                    m.near.lathe([x, ty + 0.17, 0.0], [0.0, 1.0, 0.0], &[(0.0, 0.12), (0.06, 0.12), (0.1, 0.07)], 10, STEEL, 0);
                    let t = m.sheds([x, ty + 0.26, 0.0], [0.0, 1.0, 0.0], h, r * 0.55, r, 4);
                    if big { m.near.lathe(add(t, [0.0, -0.12, 0.0]), [0.0, 1.0, 0.0], &[(-0.03, 0.30), (0.0, 0.33), (0.03, 0.30), (0.0, 0.27), (-0.03, 0.30)], 20, ALU, 0); for a in 0..3 { let (sn, cs) = (a as f32 * 2.094).sin_cos(); m.nstrips.push(Strip { a: t, b: add(t, [cs * 0.3, -0.12, sn * 0.3]), r: 0.012, mat: ALU, fl: 0 }); } }
                    m.cyl(t, joint(g, 0, p).unwrap(), 0.022, 6, ALU);
                    // (its counter, and the earth lead to it)
                    m.cyl([x + 0.1, ty + 0.2, 0.12], [x + 0.1, 1.8, 0.24], 0.01, 5, 11); m.bit([x + 0.1, 1.7, 0.24], [0.06, 0.09, 0.05], PAINT);
                }
            }
        }
        Bus161 | Bus33 => {
            // the busbars' stand: a post for each tube on a steel table
            let big = g == Bus161;
            let (l, r) = if big { (1.5, 0.15) } else { (0.52, 0.1) };
            let ty = joint(g, 0, 0).unwrap()[1] - l - 0.27;
            m.table(phase(g) + 0.4, phase(g) * 0.75, ty, if big { 0.3 } else { 0.22 });
            for p in 0..3 { let x = f(p); m.seat(x, ty + 0.15, 0.16, 0.26); let t = m.sheds([x, ty + 0.17, 0.0], [0.0, 1.0, 0.0], l, r * 0.55, r, PORCELAIN); m.bit(add(t, [0.0, 0.04, 0.0]), [0.05, 0.04, 0.08], ALU); }
        }
        FireWallLow => {
            // (Tabora's, between its two transformers: 9 m by 6, plain cream render)
            m.block([0.0, 2.75, 0.0], [4.4, 3.2, 0.13], 18);
            for x in [-4.3f32, 4.3] { m.block([x, 2.75, 0.0], [0.19, 3.22, 0.2], 18); }
            // (its middle pier close up only: 6 cm proud, further off its lit side is a dashed line)
            m.near.bx([0.0, 2.75, 0.0], [0.19, 0.0, 0.0], [0.0, 3.22, 0.0], [0.0, 0.0, 0.2], 18, 0);
            m.block([0.0, 6.01, 0.0], [4.6, 0.06, 0.24], CONCRETE);
            m.solids.push(([0.0, 3.0, 0.0], [4.5, 3.0, 0.2]));
            m.far.push(Fat { a: [-4.4, 3.0, 0.0], b: [4.4, 3.0, 0.0], ra: 3.0, rb: 3.0, dens: 0.5, mat: 18 });
        }
        Bund => {
            // the pit an oil leak runs into: a low kerb of blockwork about a transformer
            for s in [1.0f32, -1.0] { m.block([0.0, 0.1, s * 3.1], [3.8, 0.4, 0.1], CONCRETE); m.block([s * 3.7, 0.1, 0.0], [0.1, 0.4, 3.0], CONCRETE); m.solids.push(([0.0, 0.25, s * 3.1], [3.8, 0.25, 0.1])); m.solids.push(([s * 3.7, 0.25, 0.0], [0.1, 0.25, 3.0])); }
        }
        Lamp => {
            // a yard lamp: a tapered pole, two arms, two flat LED heads
            m.near.stub(0.0, 0.0, -0.4, 0.12, 0.24, 0.22, CONCRETE);
            m.near.lathe([0.0, 0.1, 0.0], [0.0, 1.0, 0.0], &[(0.0, 0.085), (7.9, 0.042), (7.9, 0.0)], 10, STEEL, 0); m.mstrips.push(Strip { a: [0.0, 0.0, 0.0], b: [0.0, 8.0, 0.0], r: 0.06, mat: STEEL, fl: 0 });
            m.solids.push(([0.0, 4.0, 0.0], [0.1, 4.0, 0.1]));
            for s in [1.0f32, -1.0] {
                m.cyl([0.0, 7.75, 0.0], [s * 0.85, 8.05, 0.0], 0.025, 6, STEEL);
                m.near.bx([s * 1.12, 8.09, 0.0], [0.3, 0.09, 0.0], [-0.01, 0.035, 0.0], [0.0, 0.0, 0.13], STEEL, 0);
                m.near.bx([s * 1.13, 8.05, 0.0], [0.24, 0.072, 0.0], [-0.001, 0.004, 0.0], [0.0, 0.0, 0.1], 17, 0);
                m.mid.bx([s * 1.12, 8.09, 0.0], [0.3, 0.09, 0.0], [-0.01, 0.035, 0.0], [0.0, 0.0, 0.13], STEEL, 0);
            }
        }
        FireWall => {
            m.block([0.0, 3.4, 0.0], [5.2, 3.9, 0.14], 18);
            for k in 0..4 { m.block([-5.2 + k as f32 * 3.467, 3.4, 0.0], [0.2, 3.95, 0.2], 18); }
            m.block([0.0, 7.36, 0.0], [5.45, 0.07, 0.24], CONCRETE);
            m.solids.push(([0.0, 3.6, 0.0], [5.4, 3.7, 0.2]));
            m.far.push(Fat { a: [-5.2, 3.65, 0.0], b: [5.2, 3.65, 0.0], ra: 3.65, rb: 3.65, dens: 0.5, mat: 18 });
        }
        Cabinet => { m.block([0.0, 0.06, 0.0], [0.75, 0.14, 0.42], CONCRETE); m.cabinet([-0.33, 1.1, 0.0], [0.32, 0.88, 0.28]); m.cabinet([0.33, 1.1, 0.0], [0.32, 0.88, 0.28]); m.solids.push(([0.0, 1.0, 0.0], [0.7, 1.0, 0.35])); }
        HPole => {
            for s in [1.0f32, -1.0] { m.near.lathe([s * 1.15, -0.5, 0.0], [0.0, 1.0, 0.0], &[(0.0, 0.17), (9.4, 0.115), (9.4, 0.115), (9.43, 0.0)], 12, 15, 0); m.mstrips.push(Strip { a: [s * 1.15, 0.0, 0.0], b: [s * 1.15, 8.9, 0.0], r: 0.14, mat: 15, fl: 0 }); m.solids.push(([s * 1.15, 4.0, 0.0], [0.17, 4.0, 0.17])); }
            for z in [0.16f32, -0.16] { m.angle([-1.9, 7.35, z], [1.9, 7.35, z], [0.0, 1.0, 0.0], [0.0, 0.0, -z], 0.09, 0.009); m.angle([-1.6, 5.4, z], [1.6, 5.4, z], [0.0, 1.0, 0.0], [0.0, 0.0, -z], 0.075, 0.008); }
            for s in [1.0f32, -1.0] { m.angle([s * 1.1, 5.5, 0.1], [-s * 1.1, 7.3, 0.1], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], 0.05, 0.006); }
            for p in 0..3 { let x = f(p); let t = m.sheds([x, 7.42, 0.0], [0.0, 1.0, 0.0], 0.52, 0.05, 0.11, PORCELAIN); m.cyl(t, [x, 8.0, 0.0], 0.02, 6, ALU); let b = m.sheds([x, 5.48, 0.3], [0.0, 1.0, 0.0], 0.5, 0.05, 0.1, PORCELAIN); m.cyl(b, [x, 6.1, 0.3], 0.018, 6, 11); m.rod([x, 6.1, 0.3], [x, 7.95, 0.02], 0.008, ALU, true); }
        }
        Sealing => {
            m.table(1.3, 0.85, 2.7, 0.2);
            for p in 0..3 {
                let x = f(p);
                m.seat(x, 2.85, 0.14, 0.24);
                // (the cable out of the ground, its sheath to the gland, its shedded end)
                m.cyl([x, -0.4, 0.3], [x, 2.2, 0.3], 0.042, 8, RUBBER); m.cyl([x, 2.2, 0.3], [x, 2.88, 0.0], 0.042, 8, RUBBER);
                let t = m.sheds([x, 2.88, 0.0], [0.0, 1.0, 0.0], 0.98, 0.045, 0.105, 7 + 9); m.cyl(t, joint(g, 0, p).unwrap(), 0.02, 6, 11);
            }
        }
        Flood => {
            m.near.stub(0.0, 0.0, -0.5, 0.25, 0.32, 0.3, CONCRETE);
            m.near.lathe([0.0, 0.25, 0.0], [0.0, 1.0, 0.0], &[(0.0, 0.11), (8.75, 0.045), (8.75, 0.0)], 10, STEEL, 0); m.mstrips.push(Strip { a: [0.0, 0.2, 0.0], b: [0.0, 9.0, 0.0], r: 0.075, mat: STEEL, fl: 0 });
            m.solids.push(([0.0, 4.0, 0.0], [0.12, 4.0, 0.12]));
            m.bit([0.0, 8.95, 0.0], [0.55, 0.03, 0.03], STEEL);
            for s in [1.0f32, -1.0] { m.near.bx([s * 0.36, 8.98, 0.22], [0.2, 0.0, 0.0], [0.0, 0.025, 0.012], [0.0, -0.07, 0.15], RUBBER, 0); m.near.bx([s * 0.36, 8.95, 0.205], [0.17, 0.0, 0.0], [0.0, 0.004, 0.002], [0.0, -0.06, 0.13], 17, 0); }
        }
        Gantry33 => {
            for s in [1.0f32, -1.0] {
                m.near.stub(s * 3.0, 0.0, -0.5, 0.25, 0.42, 0.38, CONCRETE); m.mid.stub(s * 3.0, 0.0, -0.5, 0.25, 0.42, 0.38, CONCRETE);
                m.solids.push(([s * 3.0, 4.0, 0.0], [0.3, 4.0, 0.3]));
                for (sx, sz) in [(1.0f32, 1.0f32), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] { m.angle([s * 3.0 + sx * 0.28, 0.25, sz * 0.28], [s * 3.0 + sx * 0.2, 8.4, sz * 0.2], [-sx, 0.0, 0.0], [0.0, 0.0, -sz], 0.075, 0.008); }
                for k in 0..12 { let (a, b) = (0.35 + k as f32 * 0.66, 0.35 + (k + 1) as f32 * 0.66); let w = |y: f32| 0.28 - 0.08 * (y - 0.25) / 8.15; let z = if k % 2 == 0 { 1.0 } else { -1.0 };
                    for q in [1.0f32, -1.0] { m.angle([s * 3.0 - z * w(a), a, q * w(a)], [s * 3.0 + z * w(b), b, q * w(b)], [0.0, 1.0, 0.0], [0.0, 0.0, -q], 0.045, 0.006); m.angle([s * 3.0 + q * w(a), a, -z * w(a)], [s * 3.0 + q * w(b), b, z * w(b)], [0.0, 1.0, 0.0], [-q, 0.0, 0.0], 0.045, 0.006); } }
            }
            for (y, z) in [(7.75f32, 0.2f32), (7.75, -0.2), (8.2, 0.2), (8.2, -0.2)] { m.angle([-3.2, y, z], [3.2, y, z], [0.0, if y < 8.0 { 1.0 } else { -1.0 }, 0.0], [0.0, 0.0, -z], 0.07, 0.007); }
            for k in 0..12 { let x = -3.0 + k as f32 * 0.5; let (a, b) = if k % 2 == 0 { (7.75, 8.2) } else { (8.2, 7.75) }; for z in [0.2f32, -0.2] { m.angle([x, a, z], [x + 0.5, b, z], [1.0, 0.0, 0.0], [0.0, 0.0, -z], 0.04, 0.005); } }
            for p in 0..3 { m.sheds([f(p), 7.72, 0.0], [0.0, -1.0, 0.0], 0.62, 0.035, 0.12, PORCELAIN); }
            for s in [1.0f32, -1.0] { m.far.push(Fat { a: [s * 3.0, 0.0, 0.0], b: [s * 3.0, 8.4, 0.0], ra: 0.28, rb: 0.2, dens: 0.4, mat: STEEL }); }
        }
        _ => {}
    }
    // (a transformer takes its yard's paint)
    if matches!(g, TxFins | TxFans | TxSmall) { for v in m.near.v.iter_mut().chain(&mut m.mid.v) { if v.mat == PAINT { v.fl = F_STEEL; } } }
    m
}

/// the control building: `w` along x, `d` deep, its door to +z; rendered walls on a plinth, louvred windows, a hipped roof in ribbed
/// sheet (Tabora No. 2's is red), a gutter board
pub fn building(w: f32, d: f32) -> Model { house(w, d, 3.6, 0.7, 0.42, true) }
/// the gatehouse, as Tabora's: 3.6 m square, a steep little roof with wide eaves
pub fn gatehouse() -> Model { house(3.6, 3.6, 2.75, 0.75, 0.55, false) }
fn house(w: f32, d: f32, h: f32, eave: f32, steep: f32, porch: bool) -> Model {
    let mut m = Model::default();
    let (x, z) = (w / 2.0, d / 2.0);
    m.block([0.0, h / 2.0, 0.0], [x, h / 2.0, z], 18);
    m.block([0.0, 0.0, 0.0], [x + 0.06, 0.45, z + 0.06], CONCRETE);
    m.solids.push(([0.0, h / 2.0, 0.0], [x, h / 2.0, z]));
    let n = |l: f32| ((l - 1.0) / 3.2).floor().max(1.0) as usize;
    // (`out` the way the wall looks, `along` it)
    let mut side = |half: f32, out: P, along: P, door: bool| {
        let c = n(half * 2.0);
        for k in 0..c {
            let u = (k as f32 - (c as f32 - 1.0) / 2.0) * (half * 2.0 - 1.4) / c as f32;
            let at = |y: f32, o: f32, a: f32| add(add(mul(out, o), mul(along, u + a)), [0.0, y, 0.0]);
            let wall = if out[0].abs() > 0.5 { x } else { z };
            if door && k == c / 2 {
                m.near.bx(at(1.5, wall + 0.02, 0.0), mul(along, 0.75), [0.0, 1.05, 0.0], mul(out, 0.03), 21, 0);
                m.near.bx(at(1.5, wall + 0.052, 0.0), mul(along, 0.01), [0.0, 1.03, 0.0], mul(out, 0.004), RUBBER, 0);
                if !porch { continue; }
                m.near.bx(at(2.68, wall + 0.45, 0.0), mul(along, 1.1), [0.0, 0.05, 0.0], mul(out, 0.45), CONCRETE, 0);
                for q in 0..2 { m.near.bx(at(0.11 + q as f32 * 0.17, wall + 0.75 - q as f32 * 0.32, 0.0), mul(along, 1.0), [0.0, 0.1, 0.0], mul(out, 0.32), CONCRETE, 0); }
                continue;
            }
            m.near.bx(at(2.0, wall + 0.012, 0.0), mul(along, 0.62), [0.0, 0.58, 0.0], mul(out, 0.012), 20, 0);
            m.mid.bx(at(2.0, wall + 0.012, 0.0), mul(along, 0.62), [0.0, 0.58, 0.0], mul(out, 0.012), 20, 0);
            for q in 0..9 { m.near.bx(at(1.5 + q as f32 * 0.125, wall + 0.04, 0.0), mul(along, 0.6), add([0.0, 0.045, 0.0], mul(out, -0.02)), mul(out, 0.004), 12, 0); }
            for s in [1.0f32, -1.0] { m.near.bx(at(2.0, wall + 0.04, s * 0.64), mul(along, 0.03), [0.0, 0.64, 0.0], mul(out, 0.04), ALU, 0); m.near.bx(at(2.0 + s * 0.61, wall + 0.04, 0.0), mul(along, 0.67), [0.0, 0.03, 0.0], mul(out, 0.04), ALU, 0); }
            m.near.bx(at(1.33, wall + 0.07, 0.0), mul(along, 0.78), [0.0, 0.05, 0.0], mul(out, 0.1), CONCRETE, 0);
        }
    };
    side(x, [0.0, 0.0, 1.0], [1.0, 0.0, 0.0], true);
    side(x, [0.0, 0.0, -1.0], [-1.0, 0.0, 0.0], false);
    side(z, [1.0, 0.0, 0.0], [0.0, 0.0, -1.0], false);
    side(z, [-1.0, 0.0, 0.0], [0.0, 0.0, 1.0], false);
    // the roof: its eaves out past the walls, its ridge along the longer side
    let (ex, ez) = (x + eave, z + eave);
    let rise = ex.min(ez) * steep;
    let (rx, rz) = if ex > ez { (ex - ez, 0.0) } else { (0.0, ez - ex) };
    let (y0, y1) = (h - 0.05, h - 0.05 + rise);
    let c = [[ex, y0, ez], [ex, y0, -ez], [-ex, y0, -ez], [-ex, y0, ez]];
    let r = [[rx, y1, rz], [rx, y1, -rz], [-rx, y1, -rz], [-rx, y1, rz]];
    for k in 0..4 {
        let j = (k + 1) % 4;
        let q = [c[k], c[j], r[j], r[k]];
        let nn = norm(cross(sub(q[1], q[0]), sub(r[j], q[0])));
        for v in [&mut m.near, &mut m.mid] { v.quad_uv(q, nn, [[0.0; 2]; 4], 19, 0); }
        // (the sheet's ribs, each up its own slope to the hip or the ridge)
        let (e, l) = (norm(sub(q[1], q[0])), len(sub(q[1], q[0])));
        let up = cross(nn, e);
        let slope = len(sub(r[k], c[k])).powi(2);
        let t0 = dot(sub(r[k], c[k]), e);
        let hgt = (slope - t0 * t0).max(0.0).sqrt();
        let count = (l / 0.5) as usize;
        for i in 1..count {
            let a = i as f32 * l / count as f32;
            let run = hgt * (a / t0.max(1e-3)).min((l - a) / t0.max(1e-3)).min(1.0) - 0.14;
            if run < 0.1 { continue; }
            m.near.bx(add(add(q[0], mul(e, a)), add(mul(up, run / 2.0), mul(nn, 0.012))), mul(e, 0.055), mul(up, run / 2.0), mul(nn, 0.016), 19, 0);
        }
        // (the hip's cap; the board under the eave)
        m.near.bx(add(mix(c[k], r[k], 0.5), [0.0, 0.05, 0.0]), mul(sub(r[k], c[k]), 0.5), mul(norm(cross([0.0, 1.0, 0.0], sub(r[k], c[k]))), 0.1), [0.0, 0.02, 0.0], 19, 0);
        let mid = mix(c[k], c[j], 0.5);
        for v in [&mut m.near, &mut m.mid] { v.bx(add(mid, [0.0, -0.1, 0.0]), mul(e, l / 2.0), [0.0, 0.1, 0.0], mul(cross(e, [0.0, 1.0, 0.0]), 0.02), 21, 0); }
    }
    for v in [&mut m.near, &mut m.mid] { v.quad_uv([c[3], c[2], c[1], c[0]], [0.0, -1.0, 0.0], [[0.0; 2]; 4], 18, 0); }
    m.far.push(Fat { a: [-x, h * 0.5, 0.0], b: [x, h * 0.5, 0.0], ra: h * 0.5, rb: h * 0.5, dens: 1.0, mat: 18 });
    m.far.push(Fat { a: [-ex, h + rise * 0.4, 0.0], b: [ex, h + rise * 0.4, 0.0], ra: rise * 0.5, rb: rise * 0.5, dens: 1.0, mat: 19 });
    m
}
/// a cable trench's covers, `l` long along x: concrete slabs 60 cm by 90, one now and then sitting a little proud
pub fn trench(l: f32) -> Model {
    let mut m = Model::default();
    let n = (l / 0.6).round().max(1.0) as usize;
    let w = l / n as f32;
    for k in 0..n {
        let j = ((k * 7919 + 13) % 17) as f32 / 17.0;
        m.near.bx([-l / 2.0 + (k as f32 + 0.5) * w, -0.18 + 0.012 * j, 0.0], [w * 0.5 - 0.008, 0.0, 0.0], [0.0, 0.25, 0.0], [0.0, 0.0, 0.45], CONCRETE, 0);
    }
    m.mid.bx([0.0, -0.18, 0.0], [l / 2.0, 0.0, 0.0], [0.0, 0.25, 0.0], [0.0, 0.0, 0.45], CONCRETE, 0);
    m
}
/// the kit's file (tools/grid/pack.mjs): the two big transformers' bodies
pub fn bodies(b: &[u8]) -> Vec<Body> {
    let u = |o: usize| u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) as usize;
    let mut out = Vec::new();
    if b.len() < 4 || &b[..4] != b"ACG2" { return out; }
    let mut o = 4;
    while o + 36 <= b.len() {
        let mut lv = || {
            let (nv, ni, q) = (u(o), u(o + 4), f32::from_bits(u(o + 8) as u32));
            o += 12;
            let v = (0..nv).map(|k| { let c = &b[o + k * 10..o + k * 10 + 10]; let i = |d: usize| i16::from_le_bytes([c[d * 2], c[d * 2 + 1]]) as f32 * q; let n = |d: usize| c[6 + d] as i8 as f32;
                Vert { p: [i(0), i(1), i(2)], n: norm([n(0), n(1), n(2)]), uv: [0.0; 2], mat: c[9], fl: 0 } }).collect();
            o += (nv * 10).next_multiple_of(4);
            let i = (0..ni).map(|k| u16::from_le_bytes([b[o + k * 2], b[o + k * 2 + 1]]) as u32).collect();
            o += (ni * 2).next_multiple_of(4);
            (v, i)
        };
        let (near, cut, mid) = (lv(), lv(), lv());
        out.push(Body { near, cut, mid });
    }
    out
}
