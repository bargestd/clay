//! The SIMD proof's own read of the poser (Adam at scale, plan item 4, 14 Dec 2026; feature `simdproof`, the proof's
//! builds only, never one anything loads): the corrective shapes the last prepare_pose made, so the proof
//! (tools/human/scale/simdproof.mjs) compares them bit for bit with the SIMD paths off and on. A child of api.rs.

use super::Human;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
impl Human {
    /// every shape's count, then its indices, then its offsets' bits, in order
    pub fn shapes_bits(&self) -> Vec<u32> {
        let mut out = Vec::new();
        if let Some(p) = &self.poser {
            for s in &p.shapes {
                out.push(s.idx.len() as u32);
                out.extend_from_slice(&s.idx);
                for d in &s.d {
                    out.extend(d.iter().map(|x| x.to_bits()));
                }
            }
        }
        out
    }
}
