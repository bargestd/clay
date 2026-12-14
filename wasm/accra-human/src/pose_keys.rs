//! The correctives' keys for a kernel elsewhere (Adam at scale, plan item 5: the WebGPU kernel, 14 Dec 2026). A child of
//! pose.rs (its `Poser`'s fields), kept in a file of its own so the poser's own code is not touched.
//!
//! `make_shapes` does two things per key: it poses the full rig at the key (the street bones from the key's bone down
//! turned by the key's turn, the hips where they stand) and then skins every vertex twice (linear and dual-quaternion
//! blending) and keeps the difference carried back to the rest. The first is a few hundred quaternion steps; the second
//! is 34 keys × every vertex × 8 bones, and is what a GPU can do. `make_keys` is the first alone, by the same lines as
//! `make_shapes` (the key loop's head, copied, not called: make_shapes is left as it is); `key_inputs` hands the kernel
//! each key's bones as matrices and dual quaternions; `set_shapes` takes the shapes back.
//!
//! The dual quaternions are made here, once a bone a key, by `matq` and `qmul` as `dqs` makes them, so the kernel's
//! only maths is the blending, the difference and the inverse (`inv3`'s), each a vertex.

use super::{qaxis, qmul, scale4, Poser, Quat, Shape, QI};
use crate::rig::STREET;

impl Poser {
    /// each key's full skin matrices (`key_g`, `key_t`), as `make_shapes` makes them, with no skinning; the poser left
    /// in its street rest after, as `make_shapes` leaves it. The shapes are not made: `set_shapes` gives them
    pub fn make_keys(&mut self) {
        let hips = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        self.key_g.clear();
        self.key_t.clear();
        let (fingers, extra) = (self.fingers.take(), self.extra.take());
        for k in 0..self.keys.len() {
            let key = self.keys[k].clone();
            self.st = vec![QI; STREET];
            let q = qaxis(key.axis, key.angle);
            let street_parent = [-1i32, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
            for s in 0..STREET {
                let mut a = s as i32;
                while a >= 0 && a != key.bone as i32 {
                    a = street_parent[a as usize];
                }
                if a >= 0 {
                    self.st[s] = q;
                }
            }
            self.solve(&hips);
            self.key_g.push(self.g.clone());
            self.key_t.push(self.t.clone());
        }
        self.shapes = Vec::new();
        self.st = vec![QI; STREET];
        self.solve(&hips);
        self.fingers = fingers;
        self.extra = extra;
    }

    /// the kernel's inputs for the keys made: 20 floats a bone a key (the matrix's 9 by rows, its translation's 3, the
    /// dual quaternion's real part x y z w and dual part x y z w, as `dqs` makes them), keys in order, bones in
    /// rig.json's order; and each key's strength
    pub fn key_inputs(&self) -> (Vec<f32>, Vec<f32>) {
        let nb = self.g.len();
        let mut out = Vec::with_capacity(20 * nb * self.key_g.len());
        for (g, t) in self.key_g.iter().zip(&self.key_t) {
            for b in 0..nb {
                let r: Quat = super::matq(&g[b]);
                let d = scale4(qmul([t[b][0], t[b][1], t[b][2], 0.0], r), 0.5);
                out.extend_from_slice(&g[b]);
                out.extend_from_slice(&t[b]);
                out.extend_from_slice(&r);
                out.extend_from_slice(&d);
            }
        }
        (out, self.keys.iter().map(|k| k.strength).collect())
    }

    /// the skin the keys blend: 8 bones and 8 weights a vertex, a vertex with fewer padded with its first bone at no
    /// weight (a weight of 0 adds nothing to either blend, and its first bone keeps `dqs`'s sign reference)
    pub fn key_skin(&self) -> (Vec<u32>, Vec<f32>) {
        let inf = &self.inf;
        let n = inf.offsets.len().saturating_sub(1);
        let (mut bone, mut w) = (vec![0u32; 8 * n], vec![0.0f32; 8 * n]);
        for v in 0..n {
            let (a, b) = (inf.offsets[v] as usize, inf.offsets[v + 1] as usize);
            let first = if a < b { inf.bone[a] as u32 } else { 0 };
            for j in 0..8 {
                let i = a + j;
                if i < b {
                    bone[8 * v + j] = inf.bone[i] as u32;
                    w[8 * v + j] = inf.w[i];
                } else {
                    bone[8 * v + j] = first;
                }
            }
        }
        (bone, w)
    }

    /// shapes made elsewhere for the keys made (`count` entries: each a key, a vertex and its offset), in any order:
    /// each key's sorted by vertex, as `make_shapes` lists them. Err if an entry names a key or vertex out of range
    pub fn set_shapes(&mut self, key: &[u32], vertex: &[u32], d: &[f32], vertices: usize) -> Result<usize, String> {
        let nk = self.keys.len();
        let mut shapes: Vec<Vec<(u32, [f32; 3])>> = vec![Vec::new(); nk];
        for i in 0..key.len() {
            let (k, v) = (key[i] as usize, vertex[i]);
            if k >= nk || v as usize >= vertices {
                return Err(format!("a shape's entry out of range: key {k} of {nk}, vertex {v} of {vertices}"));
            }
            shapes[k].push((v, [d[3 * i], d[3 * i + 1], d[3 * i + 2]]));
        }
        let mut total = 0;
        self.shapes = shapes
            .into_iter()
            .map(|mut s| {
                s.sort_unstable_by_key(|e| e.0);
                total += s.len();
                Shape { idx: s.iter().map(|e| e.0).collect(), d: s.iter().map(|e| e.1).collect() }
            })
            .collect();
        Ok(total)
    }
}
