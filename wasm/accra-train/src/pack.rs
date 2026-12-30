//! Unit 002's models as they ship (tools/train/bake.mjs: this crate's own, through Kobina's remesher), read back. A pack: how many models, then for each its corners, its
//! triangles, where it starts and how long a step is each way; its places (three u16), normals (three i8), paints (four u8), triangles (u16, or u32 past 65,535
//! corners), each run ending on a multiple of four; then how many plain runs of bytes, and each one's length and bytes.
pub struct Part { pub p: Vec<f32>, pub n: Vec<i8>, pub a: Vec<u8>, pub i: Vec<u32> }
pub fn read(b: &[u8]) -> Option<(Vec<Part>, Vec<Vec<u8>>)> {
    let mut at = 0usize;
    let mut take = |n: usize| -> Option<&[u8]> { let s = b.get(at..at + n)?; at += n.div_ceil(4) * 4; Some(s) };
    let u = |s: &[u8]| u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as usize; let f = |s: &[u8]| f32::from_le_bytes([s[0], s[1], s[2], s[3]]);
    let count = u(take(4)?); let mut parts = Vec::with_capacity(count.min(64));
    for _ in 0..count {
        let h = take(32)?; let (nv, ni) = (u(h), u(&h[4..])); let g: Vec<f32> = h[8..].chunks_exact(4).map(f).collect();
        let p = take(nv * 6)?.chunks_exact(2).enumerate().map(|(k, s)| g[k % 3] + g[3 + k % 3] * u16::from_le_bytes([s[0], s[1]]) as f32).collect();
        let n = take(nv * 3)?.chunks_exact(3).flat_map(|n| [n[0] as i8, n[1] as i8, n[2] as i8, 0]).collect(); let a = take(nv * 4)?.to_vec();
        let i: Vec<u32> = if nv < 65_536 { take(ni * 2)?.chunks_exact(2).map(|s| u16::from_le_bytes([s[0], s[1]]) as u32).collect() } else { take(ni * 4)?.chunks_exact(4).map(|s| u(s) as u32).collect() };
        if i.iter().any(|v| *v as usize >= nv) { return None; } parts.push(Part { p, n, a, i });
    }
    let count = u(take(4)?); let mut plain = Vec::with_capacity(count.min(16)); for _ in 0..count { let n = u(take(4)?); plain.push(take(n)?.to_vec()); }
    Some((parts, plain))
}
#[cfg(test)]
mod tests {
    #[test]
    fn read() {
        let mut b: Vec<u8> = vec![]; let w = |b: &mut Vec<u8>, v: u32| b.extend(v.to_le_bytes()); w(&mut b, 1); w(&mut b, 3); w(&mut b, 3); for v in [1.0f32, 2.0, 3.0, 0.5, 0.5, 0.5] { b.extend(v.to_le_bytes()); }
        for v in [0u16, 0, 0, 2, 0, 0, 0, 4, 0] { b.extend(v.to_le_bytes()); } b.extend([0, 0]); b.extend([0, 127, 0, 0, 127, 0, 0, 129, 0, 0, 0, 0]); b.extend([7u8, 0, 1, 2, 7, 0, 1, 2, 7, 0, 1, 2]); for v in [0u16, 1, 2, 0] { b.extend(v.to_le_bytes()); } w(&mut b, 1); w(&mut b, 2); b.extend([5, 6, 0, 0]);
        let (p, q) = super::read(&b).unwrap(); assert_eq!(p[0].p, [1.0, 2.0, 3.0, 2.0, 2.0, 3.0, 1.0, 4.0, 3.0]); assert_eq!((p[0].n[1], p[0].n[5], p[0].n[9]), (127, 127, -127)); assert_eq!((&p[0].i[..], &q[0][..]), (&[0u32, 1, 2][..], &[5u8, 6][..]));
        for n in 0..b.len() - 4 { let _ = super::read(&b[..n]); }
    }
}
