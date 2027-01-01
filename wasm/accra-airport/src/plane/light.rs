//! The light every corner of the inside stands in, worked out once: what its own lamps give and what the sky gives through its openings, each with what bounces about.
use super::{cabin::OURS, open};
use accra_bounce::bvh::{cross, dot, mad, sub, Scene, V};
use accra_rooms::{finish as F, Mesh};

pub struct Room { pub scene: Scene, shell: Vec<bool>, lamp: Vec<f32>, grey: Vec<f32>, /** each triangle's light given back: lamps', sky's */ back: Vec<[f32; 2]>, own: Vec<[u32; 4]>, door: bool }
fn lin(c: u8) -> f32 { let v = c as f32 / 255.0; if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) } }
/// where a mesh stands: moved by so much (our axes)
pub struct Placed<'a> { pub mesh: &'a Mesh, pub at: [f32; 3], /** which set of corners its light is read from */ pub set: u32 }

impl Room {
    /// `shell`: the outside's triangles, nine floats each (three's axes)
    pub fn new(things: &[Placed], shell: &[f32], door: bool) -> Room {
        let (mut pos, mut meta) = (Vec::new(), Vec::new());
        for t in things { let m = t.mesh; for q in m.idx.chunks_exact(3) {
            for &i in q { let i = i as usize * 3; pos.extend([m.pos[i] + t.at[0], m.pos[i + 1] + t.at[2], m.pos[i + 2] - t.at[1]]); }
            let c = &m.col[q[0] as usize * 4..]; let grey = if c[3] == OURS { 0.5 } else if c[3] == 41 || c[3] == 42 { 0.25 } else { (lin(c[0]) + lin(c[1]) + lin(c[2])) / 3.0 };
            let lamp = if c[3] == F::LAMP { 11.0 } else if c[3] == F::GLOWS { 2.6 * grey } else { 0.0 };
            meta.push((false, lamp, if lamp > 0.0 { 0.0 } else { grey.min(0.86) }, [t.set, q[0], q[1], q[2]]));
        } }
        for q in shell.chunks_exact(9) { pos.extend(q); meta.push((true, 0.0, 0.35, [u32::MAX, 0, 0, 0])); }
        // (the tree drops what has no size, so each triangle carries its number through in its colour)
        let n = meta.len(); let rgb: Vec<f32> = (0..n).flat_map(|i| [i as f32, 0.0, 0.0]).collect();
        let scene = Scene::new(&pos, &rgb, &vec![0; n]);
        Room { shell: meta.iter().map(|m| m.0).collect(), lamp: meta.iter().map(|m| m.1).collect(), grey: meta.iter().map(|m| m.2).collect(), own: meta.iter().map(|m| m.3).collect(), back: vec![[0.0; 2]; n], scene, door }
    }
    /// what comes from one way: the lamps' and the sky's
    fn look(&self, mut o: V, d: V) -> [f32; 2] {
        for _ in 0..4 {
            let Some(h) = self.scene.hit(o, d, 80.0, 0, false) else { return [0.0, if d[1] > 0.0 { 1.0 } else { 0.32 }]; };
            let i = self.scene.face[h.tri as usize].1[0] as usize; let p = mad(o, d, h.t);
            if self.shell[i] && open([p[0], -p[2], p[1]], self.door) { o = mad(p, d, 0.004); continue; }
            let front = dot(self.scene.face[h.tri as usize].0, d) < 0.0;
            // (a shell's inside is lined; the back of a sheet gives nothing)
            return if self.shell[i] { self.back[i] } else if front { [self.lamp[i] + self.back[i][0], self.back[i][1]] } else { [0.0; 2] };
        }
        [0.0; 2]
    }
    /// the light on each corner of a mesh that stands at `at`
    pub fn gather(&self, m: &Mesh, at: [f32; 3], rays: usize) -> Vec<[f32; 2]> {
        let n = m.pos.len() / 3; let mut out = vec![[0.0f32; 2]; n]; let cores = std::thread::available_parallelism().map_or(4, |c| c.get().saturating_sub(3).max(2)); let part = n.div_ceil(cores).max(1);
        std::thread::scope(|s| { for (k, o) in out.chunks_mut(part).enumerate() { s.spawn(move || for (j, v) in o.iter_mut().enumerate() {
            let i = k * part + j; let nn: V = std::array::from_fn(|a| m.nrm[i * 4 + a] as f32 / 127.0); let l = dot(nn, nn).sqrt().max(1e-6); let nn = nn.map(|x| x / l);
            let p = [m.pos[i * 3] + at[0], m.pos[i * 3 + 1] + at[2], m.pos[i * 3 + 2] - at[1]]; let p = mad(p, nn, 0.006);
            let t = if nn[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }; let u = cross(nn, t); let u = u.map(|x| x / dot(u, u).sqrt()); let w = cross(nn, u);
            let mut seed = (i as u32).wrapping_mul(2654435761) ^ 0x9e37; let mut rnd = || { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; seed as f32 / u32::MAX as f32 }; let (r0, r1) = (rnd(), rnd());
            let mut s = [0.0f32; 2];
            for q in 0..rays { let a = ((q as f32 + 0.5) / rays as f32 + r0 / rays as f32).fract(); let b = (q as f32 * 0.618034 + r1).fract() * std::f32::consts::TAU; let r = a.sqrt(); let z = (1.0 - a).max(0.0).sqrt();
                let d: V = std::array::from_fn(|k| u[k] * r * b.cos() + w[k] * r * b.sin() + nn[k] * z); let c = self.look(p, d); s[0] += c[0]; s[1] += c[1]; }
            *v = [s[0] / rays as f32, s[1] / rays as f32];
        }); } });
        out
    }
    /// what each triangle gives back, from the light found on the sets' corners
    pub fn settle(&mut self, sets: &[&Vec<[f32; 2]>]) {
        for i in 0..self.own.len() { let [s, a, b, c] = self.own[i]; if s == u32::MAX { continue; } let v = sets[s as usize]; self.back[i] = std::array::from_fn(|k| self.grey[i] * (v[a as usize][k] + v[b as usize][k] + v[c as usize][k]) / 3.0); }
    }
}
/// corners in the same place looking the same way share what they found (a wall is many flat pieces: their edges must not show), then each takes a little of the ones it is joined to
/// along its own surface (what a bounded number of rays leaves uneven is not to be seen as creases)
pub fn even(m: &Mesh, l: &mut [[f32; 2]]) {
    let way = |i: usize| -> V { let n: V = std::array::from_fn(|k| m.nrm[i * 4 + k] as f32); let d = dot(n, n).sqrt().max(1.0); n.map(|v| v / d) }; let at = |i: usize| -> V { std::array::from_fn(|k| m.pos[i * 3 + k]) };
    let mut here: std::collections::HashMap<[i32; 3], Vec<u32>> = Default::default(); let (mut of, mut ways, mut spot, mut sum) = (vec![0u32; l.len()], Vec::<V>::new(), Vec::<V>::new(), Vec::<([f32; 2], f32)>::new());
    for i in 0..l.len() { let g = here.entry(at(i).map(|v| (v * 400.0).round() as i32)).or_default(); let n = way(i);
        let k = g.iter().copied().find(|&k| dot(ways[k as usize], n) > 0.86).unwrap_or_else(|| { let k = ways.len() as u32; ways.push(n); spot.push(at(i)); sum.push(([0.0; 2], 0.0)); g.push(k); k });
        of[i] = k; let e = &mut sum[k as usize]; e.0[0] += l[i][0]; e.0[1] += l[i][1]; e.1 += 1.0; }
    let mut v: Vec<[f32; 2]> = sum.iter().map(|e| [e.0[0] / e.1, e.0[1] / e.1]).collect();
    for _ in 0..3 { let mut s: Vec<([f32; 2], f32)> = v.iter().map(|q| (*q, 1.0)).collect();
        for t in m.idx.chunks_exact(3) { for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] { let (a, b) = (of[a as usize] as usize, of[b as usize] as usize); if a == b || dot(ways[a], ways[b]) < 0.9 { continue; }
            let d = sub(spot[a], spot[b]); let w = 0.5 / (1.0 + dot(d, d) * 60.0); for k in 0..2 { s[a].0[k] += v[b][k] * w; s[b].0[k] += v[a][k] * w; } s[a].1 += w; s[b].1 += w; } }
        for (q, e) in v.iter_mut().zip(&s) { *q = [e.0[0] / e.1, e.0[1] / e.1]; } }
    for (i, q) in l.iter_mut().enumerate() { *q = v[of[i] as usize]; }
}
