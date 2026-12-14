//! `prepare_pose` in two halves, for the correctives' skinning done elsewhere (Adam at scale, plan item 5: the WebGPU
//! kernel, 14 Dec 2026; apps/sandbox/gpukernel/keysKernel.ts, a bench: not landed in the game, the worklog says why).
//! A child of api.rs (the Human's fields), in a file of its own.
//!
//! `prepare_keys` is `prepare_pose` without the 34 keys' skinning: the full rig made on the last street bake and each
//! key's bones posed (pose_keys.rs). The kernel's inputs are then read (`keys_rest_ptr`, `keys_bones`,
//! `keys_strength`, `keys_skin`), the kernel runs, and `set_key_shapes` gives the poser its shapes: the person is
//! then exactly where `prepare_pose` leaves one, but for the shapes' own numbers. `key_shapes` reads a poser's shapes
//! out (the check: these against `prepare_pose`'s own).

use wasm_bindgen::prelude::*;

use super::Human;
use crate::bake::Baker;
use super::{num, obj};
use crate::pose::Poser;

#[wasm_bindgen]
impl Human {
    /// the full rig on the body of the last street bake, its keys posed and no shapes made yet: the vertices the
    /// shapes are over (set_key_shapes ends it)
    pub fn prepare_keys(&mut self) -> Result<u32, String> {
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let rest = self.rest.as_ref().ok_or("no street bake yet: bake_street first")?;
        let mut p = Poser::new(rig, rest, &self.joints);
        p.make_keys();
        self.poser = Some(p);
        if self.posed.is_none() {
            self.posed = Some(Baker::with_topo(&self.pack, self.baker.topo.clone()));
        }
        Ok((self.rest_pos.len() / 3) as u32)
    }

    /// the street rest the keys skin (3 floats a vertex, prepare_keys' count), read in place
    pub fn keys_rest_ptr(&self) -> *const f32 {
        self.rest_pos.as_ptr()
    }

    /// each key's bones, 20 floats a bone (pose_keys.rs key_inputs: matrix by rows, translation, dual quaternion)
    pub fn keys_bones(&self) -> Result<Vec<f32>, String> {
        Ok(self.poser.as_ref().ok_or("prepare_keys first")?.key_inputs().0)
    }

    /// each key's strength
    pub fn keys_strength(&self) -> Result<Vec<f32>, String> {
        Ok(self.poser.as_ref().ok_or("prepare_keys first")?.key_inputs().1)
    }

    /// the full rig's bones a key has: the bones' count in keys_bones
    pub fn keys_bone_count(&self) -> Result<u32, String> {
        Ok(self.poser.as_ref().ok_or("prepare_keys first")?.g.len() as u32)
    }

    /// the skin the keys blend, 8 a vertex: the bones (u32) then the weights, in one array of 16 a vertex (the bones'
    /// numbers as floats are exact), the same for every person of a pack
    pub fn keys_skin(&self) -> Result<Vec<u32>, String> {
        let (bone, w) = self.poser.as_ref().ok_or("prepare_keys first")?.key_skin();
        let n = bone.len() / 8;
        let mut out = vec![0u32; 16 * n];
        for v in 0..n {
            out[16 * v..16 * v + 8].copy_from_slice(&bone[8 * v..8 * v + 8]);
            for j in 0..8 {
                out[16 * v + 8 + j] = w[8 * v + j].to_bits();
            }
        }
        Ok(out)
    }

    /// the shapes made for the keys, as the kernel wrote them: 5 words an entry (its key, its vertex, its offset's
    /// three floats' bits), in any order; the answer as prepare_pose's ({keys, moved})
    pub fn set_key_shapes(&mut self, raw: &[u32]) -> Result<String, String> {
        let n = self.rest_pos.len() / 3;
        if raw.len() % 5 != 0 {
            return Err(format!("set_key_shapes: {} words, not 5 an entry", raw.len()));
        }
        let m = raw.len() / 5;
        let (mut key, mut vertex, mut d) = (Vec::with_capacity(m), Vec::with_capacity(m), Vec::with_capacity(3 * m));
        for e in raw.chunks_exact(5) {
            key.push(e[0]);
            vertex.push(e[1]);
            d.extend_from_slice(&[f32::from_bits(e[2]), f32::from_bits(e[3]), f32::from_bits(e[4])]);
        }
        let p = self.poser.as_mut().ok_or("prepare_keys first")?;
        let moved = p.set_shapes(&key, &vertex, &d, n)?;
        Ok(obj(vec![("keys", num(p.keys.len() as f64)), ("moved", num(moved as f64))]).to_string())
    }

    /// the poser's shapes, flattened: for each entry its key, its vertex (both as floats, exact under 2^24) and its
    /// offset, 5 floats an entry, keys in order and each key's vertices rising
    pub fn key_shapes(&self) -> Result<Vec<f32>, String> {
        let p = self.poser.as_ref().ok_or("no poser")?;
        let mut out = Vec::new();
        for (k, s) in p.shapes.iter().enumerate() {
            for (i, &v) in s.idx.iter().enumerate() {
                out.extend_from_slice(&[k as f32, v as f32, s.d[i][0], s.d[i][1], s.d[i][2]]);
            }
        }
        Ok(out)
    }
}
