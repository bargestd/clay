//! The fuel stations as High and Ultra draw them: the faces of wasm/accra-fuel as the authored buildings' records
//! (src/gen/hero/out.ts): the large parts, the small ones, the glass, a list each that src/gen/fuel/faces.ts hands on whole.
use accra_fuel::frame::{normal, Out, Paint, Pane, FULL, P3};
use accra_ground::GroundTerrain;
use wasm_bindgen::prelude::*;

/// the numbers a list is told by: where its a, b, c, d, uv, colour, surface and frame lie, how many faces, how many of them
/// triangles, where its bounds lie
const SPAN: usize = 11;
#[derive(Default)]
struct List { p: [Vec<f32>; 4], uv: Vec<f32>, col: Vec<u8>, ext: Vec<u8>, ext2: Vec<u8>, tris: u32, b: [f32; 6] }
impl List {
    fn clear(&mut self) { for v in &mut self.p { v.clear(); } self.uv.clear(); self.col.clear(); self.ext.clear(); self.ext2.clear(); self.tris = 0; self.b = [f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN]; }
    fn put(&mut self, c: [[f32; 3]; 4], uv: [f64; 4], col: [u8; 4], ext: [u8; 4], ext2: [u8; 4]) {
        for (v, q) in self.p.iter_mut().zip(c) { v.extend(q); for k in 0..3 { self.b[k] = self.b[k].min(q[k]); self.b[k + 3] = self.b[k + 3].max(q[k]); } }
        self.uv.extend(uv.map(|v| v as f32)); self.col.extend(col); self.ext.extend(ext); self.ext2.extend(ext2);
    }
    fn span(&self, to: &mut [u32]) {
        for (t, v) in to.iter_mut().zip([self.p[0].as_ptr(), self.p[1].as_ptr(), self.p[2].as_ptr(), self.p[3].as_ptr(), self.uv.as_ptr()]) { *t = v as u32; }
        for (t, v) in to[5..].iter_mut().zip([&self.col, &self.ext, &self.ext2]) { *t = v.as_ptr() as u32; }
        to[8] = (self.col.len() / 4) as u32; to[9] = self.tris; to[10] = self.b.as_ptr() as u32;
    }
}
/// one a worker
#[wasm_bindgen]
pub struct StationFaces { l: [List; 3], o: [f64; 2], near: bool, paint: Option<Paint>, out: [u32; 3 * SPAN] }
#[wasm_bindgen]
impl StationFaces {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> StationFaces { StationFaces { l: Default::default(), o: [0.0; 2], near: false, paint: None, out: [0; 3 * SPAN] } }
    /// The stations of `rows` (src/fuel/row.ts) about the chunk's middle: three lists' spans, the large parts, the small, the glass
    pub fn lay(&mut self, g: &GroundTerrain, rows: &[f64], x: f64, y: f64) -> *const u32 {
        for l in &mut self.l { l.clear(); }
        self.o = [x, y];
        g.with(|t| accra_fuel::lay(&accra_fuel::station::read(rows), &|x, y| t.height_at(x, y), self));
        let (l, out) = (&self.l, &mut self.out);
        for (k, l) in l.iter().enumerate() { l.span(&mut out[k * SPAN..]); }
        out.as_ptr()
    }
}
/// numbers a thing of `station_things`: the core's store of copies' own nine (wasm/accra-core copies.rs HEAD), then its colour
pub const THING: usize = 12;
/// the kind of a record that is a light (wasm/accra-lights street.rs canopy_lamps)
const FLOOD: f64 = 48.0; const RACKS: f64 = 50.0; const GLASS: f64 = 60.0;
/// What stands on these stations' forecourts, on the same ground as their islands, for src/fuel/forecourt.ts: the pumps (kind: the company, and 16 more for their pictures),
/// the small things (32 and accra-fuel station.rs `Thing`), the air and water's board (40). The older the station, the duller its things.
/// Last, the light of the canopies' lamps (48: `FLOOD`), which is no model: x, up, -y, how far it reaches (m), its candela
#[wasm_bindgen]
pub fn station_things(g: &GroundTerrain, rows: &[f64]) -> Vec<f32> {
    use accra_fuel::station::{rand01, read, Thing};
    let (mut out, mut lamps) = (Vec::new(), Vec::new());
    g.with(|t| for s in read(rows) { for (k, p) in s.places().into_iter().enumerate() {
        let (up, (sn, cs)) = (t.height_at(p.from[0], p.from[1]) + p.on, p.h.to_radians().sin_cos());
        let w = (s.wear * (0.6 + 0.6 * rand01(s.seed, 900 + k as u32))).min(1.0); let c = [1.0 - 0.24 * w, 1.0 - 0.28 * w, 1.0 - 0.36 * w];
        let mut put = |kind: usize| out.extend([p.x, up, -p.y, cs, -sn, 1.0, 1.0, 1.0, kind as f64, c[0], c[1], c[2]].map(|v| v as f32));
        match p.what { Thing::Pump => { put(s.c); put(16 + s.c); } Thing::Air => { put(32 + Thing::Air as usize); put(40); } w => put(32 + w as usize) }
    } });
    // the shops one walks into: their racks (50: `RACKS`, and the design), the panes of their front (60), their lamps
    g.with(|t| for s in read(rows) { let Some(k) = s.shop.filter(|k| k.kind == accra_fuel::station::Kind::Open) else { continue };
        let (f, z) = accra_fuel::shop_at(&k, &|x, y| t.height_at(x, y)); let z = z + accra_fuel::shop::FLOOR; let room = accra_fuel::inside::room(&s, &k);
        for r in &room.racks { let p = f.at(r.u, r.v); let w = match r.way { 1 => f.u, -1 => [-f.u[0], -f.u[1]], 2 => f.v, _ => [-f.v[0], -f.v[1]] }; out.extend([p[0], z, -p[1], w[1], -w[0], 1.0, 1.0, 1.0, RACKS + r.design as f64, r.design as f64, 0.0, 0.0].map(|v| v as f32)); }
        for q in accra_fuel::inside::panes(&k, accra_fuel::shop::GLASS) { if q[1] < 0.05 { continue; } let p = f.at(q[0], k.d / 2.0 - 0.07); out.extend([p[0], z + q[2], -p[1], f.v[1], -f.v[0], q[1], q[3] - q[2], 1.0, GLASS, 0.0, 0.0, 0.0].map(|v| v as f32)); }
        for l in &room.lamps { let p = f.at(l[0], l[1]); lamps.extend([p[0], z + accra_fuel::shop::CEILING - 0.05, -p[1], 7.5, 300.0, 1.5, 4400.0, 0.0, FLOOD, 0.0, 0.0, 0.0].map(|v| v as f32)); }
    });
    g.with(|t| for s in read(rows) { let z = t.height_at(s.x, s.y); for p in s.floods() { out.extend([p[0], z + p[2], -p[1], 15.0, 2700.0, 3.0, 5200.0, 0.0, FLOOD, 0.0, 0.0, 0.0].map(|v| v as f32)); } });
    out.extend(lamps);
    out
}
impl StationFaces {
    /// three.js's axes from the chunk's middle
    fn at(&self, p: P3) -> [f32; 3] { [(p[0] - self.o[0]) as f32, p[2] as f32, (self.o[1] - p[1]) as f32] }
}
impl Out for StationFaces {
    const LEVEL: u8 = FULL;
    fn begin(&mut self) { self.near = false; }
    fn paint(&mut self, p: Paint) { self.paint = Some(p); }
    fn near(&mut self, on: bool) { self.near = on; }
    fn face(&mut self, c: &[P3], uv: [f64; 4]) {
        let Some(p) = self.paint else { return };
        if normal(c).iter().map(|v| v * v).sum::<f64>() < 1e-16 { return; }
        let rgb = [(p.rgb >> 16) as u8, (p.rgb >> 8) as u8, p.rgb as u8];
        if let [a, b, e, d] = *c { let q = [self.at(a), self.at(b), self.at(e), self.at(d)]; self.l[self.near as usize].put(q, uv, [rgb[0], rgb[1], rgb[2], p.fin], p.e, [0; 4]); return; }
        for k in 1..c.len() - 1 {
            let (a, b, e) = (self.at(c[0]), self.at(c[k]), self.at(c[k + 1]));
            let l = &mut self.l[self.near as usize];
            l.put([a, b, e, e], [0.0; 4], [rgb[0], rgb[1], rgb[2], p.fin | 128], p.e, [0; 4]);
            l.tris += 1;
        }
    }
    fn pane(&mut self, c: &[P3; 4], uv: [f64; 4], p: Pane) { let q = c.map(|v| self.at(v)); self.l[2].put(q, uv, p.c, p.room, p.bar); }
}
