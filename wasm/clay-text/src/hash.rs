//! The sums of a text, as RFC 1321, FIPS 180-4 and FIPS 202 have them: to compare a text by, not to keep a secret with.
fn padded(b: &[u8], block: usize, big: bool) -> Vec<u8> {
    let (mut v, room) = (b.to_vec(), block / 8);
    v.push(0x80);
    while v.len() % block != block - room { v.push(0) }
    let bits = b.len() as u64 * 8;
    if room == 16 { v.extend([0; 8]) }
    v.extend(if big { bits.to_be_bytes() } else { bits.to_le_bytes() });
    v
}
pub fn md5(b: &[u8]) -> Vec<u8> {
    const S: [[u32; 4]; 4] = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
    let mut h = [0x67452301u32, 0xefcdab89, 0x98badcfe, 0x10325476];
    for c in padded(b, 64, false).chunks(64) {
        let m: Vec<u32> = c.chunks(4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]])).collect();
        let [mut a, mut b, mut c, mut d] = h;
        for i in 0..64 {
            let (f, g) = match i / 16 { 0 => ((b & c) | (!b & d), i), 1 => ((d & b) | (!d & c), (5 * i + 1) % 16), 2 => (b ^ c ^ d, (3 * i + 5) % 16), _ => (c ^ (b | !d), 7 * i % 16) };
            let k = (((i + 1) as f64).sin().abs() * 4294967296.0) as u32;
            let t = a.wrapping_add(f).wrapping_add(k).wrapping_add(m[g]).rotate_left(S[i / 16][i % 4]);
            (a, d, c, b) = (d, c, b, b.wrapping_add(t));
        }
        for (x, y) in h.iter_mut().zip([a, b, c, d]) { *x = x.wrapping_add(y) }
    }
    h.iter().flat_map(|x| x.to_le_bytes()).collect()
}
pub fn sha1(b: &[u8]) -> Vec<u8> {
    let mut h = [0x67452301u32, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for c in padded(b, 64, true).chunks(64) {
        let mut w: Vec<u32> = c.chunks(4).map(|x| u32::from_be_bytes([x[0], x[1], x[2], x[3]])).collect();
        for i in 16..80 { w.push((w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1)) }
        let [mut a, mut b, mut c, mut d, mut e] = h;
        for (i, x) in w.iter().enumerate() {
            let (f, k) = match i / 20 { 0 => ((b & c) | (!b & d), 0x5a827999), 1 => (b ^ c ^ d, 0x6ed9eba1), 2 => ((b & c) | (b & d) | (c & d), 0x8f1bbcdc), _ => (b ^ c ^ d, 0xca62c1d6u32) };
            let t = a.rotate_left(5).wrapping_add(f).wrapping_add(e).wrapping_add(k).wrapping_add(*x);
            (e, d, c, b, a) = (d, c, b.rotate_left(30), a, t);
        }
        for (x, y) in h.iter_mut().zip([a, b, c, d, e]) { *x = x.wrapping_add(y) }
    }
    h.iter().flat_map(|x| x.to_be_bytes()).collect()
}
/// the first bits after the point of the root of each prime, worked out in whole numbers (`third`: the cube root)
fn roots(n: usize, third: bool) -> Vec<u64> {
    (2u128..).filter(|p| (2..*p).take_while(|d| d * d <= *p).all(|d| p % d != 0)).take(n).map(|p| {
        // (the greatest r with r^2 <= p * 2^128, or r^3 <= p * 2^192, a bit at a time)
        let mut r = 0u128;
        for i in (0..68).rev() { let t = r | 1 << i; if if third { cube_fits(t, p) } else { square_fits(t, p) } { r = t } }
        r as u64
    }).collect()
}
/// a * b in limbs of 32 bits, the least first
fn times(a: &[u64], b: &[u64]) -> Vec<u64> {
    let mut o = vec![0u64; a.len() + b.len()];
    for (i, x) in a.iter().enumerate() { let mut up = 0; for (j, y) in b.iter().enumerate() { let t = o[i + j] + x * y + up; o[i + j] = t & 0xffff_ffff; up = t >> 32 } o[i + b.len()] += up }
    o
}
fn limbs(x: u128) -> Vec<u64> { (0..4).map(|i| (x >> (32 * i)) as u64 & 0xffff_ffff).collect() }
/// v <= p * 2^(32 * at)
fn under(v: &[u64], p: u128, at: usize) -> bool {
    let high: u128 = v[at..].iter().rev().take_while(|_| true).fold(0u128, |a, x| if a >> 90 != 0 { u128::MAX >> 1 } else { a << 32 | *x as u128 });
    high < p || (high == p && v[..at].iter().all(|x| *x == 0))
}
fn square_fits(r: u128, p: u128) -> bool { under(&times(&limbs(r), &limbs(r)), p, 4) }
fn cube_fits(r: u128, p: u128) -> bool { under(&times(&times(&limbs(r), &limbs(r)), &limbs(r)), p, 6) }
pub fn sha256(b: &[u8]) -> Vec<u8> {
    let (k, mut h): (Vec<u32>, Vec<u32>) = (roots(64, true).iter().map(|x| (x >> 32) as u32).collect(), roots(8, false).iter().map(|x| (x >> 32) as u32).collect());
    for c in padded(b, 64, true).chunks(64) {
        let mut w: Vec<u32> = c.chunks(4).map(|x| u32::from_be_bytes([x[0], x[1], x[2], x[3]])).collect();
        for i in 16..64 {
            let (a, b) = (w[i - 15], w[i - 2]);
            w.push(w[i - 16].wrapping_add(a.rotate_right(7) ^ a.rotate_right(18) ^ a >> 3).wrapping_add(w[i - 7]).wrapping_add(b.rotate_right(17) ^ b.rotate_right(19) ^ b >> 10));
        }
        let mut s = h.clone();
        for i in 0..64 {
            let (a, e) = (s[0], s[4]);
            let t = s[7].wrapping_add(e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25)).wrapping_add((e & s[5]) ^ (!e & s[6])).wrapping_add(k[i]).wrapping_add(w[i]);
            let u = (a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22)).wrapping_add((a & s[1]) ^ (a & s[2]) ^ (s[1] & s[2]));
            s.rotate_right(1); s[4] = s[4].wrapping_add(t); s[0] = t.wrapping_add(u);
        }
        for (x, y) in h.iter_mut().zip(s) { *x = x.wrapping_add(y) }
    }
    h.iter().flat_map(|x| x.to_be_bytes()).collect()
}
pub fn sha512(b: &[u8]) -> Vec<u8> {
    let (k, mut h) = (roots(80, true), roots(8, false));
    for c in padded(b, 128, true).chunks(128) {
        let mut w: Vec<u64> = c.chunks(8).map(|x| x.iter().fold(0, |a, b| a << 8 | *b as u64)).collect();
        for i in 16..80 {
            let (a, b) = (w[i - 15], w[i - 2]);
            w.push(w[i - 16].wrapping_add(a.rotate_right(1) ^ a.rotate_right(8) ^ a >> 7).wrapping_add(w[i - 7]).wrapping_add(b.rotate_right(19) ^ b.rotate_right(61) ^ b >> 6));
        }
        let mut s = h.clone();
        for i in 0..80 {
            let (a, e) = (s[0], s[4]);
            let t = s[7].wrapping_add(e.rotate_right(14) ^ e.rotate_right(18) ^ e.rotate_right(41)).wrapping_add((e & s[5]) ^ (!e & s[6])).wrapping_add(k[i]).wrapping_add(w[i]);
            let u = (a.rotate_right(28) ^ a.rotate_right(34) ^ a.rotate_right(39)).wrapping_add((a & s[1]) ^ (a & s[2]) ^ (s[1] & s[2]));
            s.rotate_right(1); s[4] = s[4].wrapping_add(t); s[0] = t.wrapping_add(u);
        }
        for (x, y) in h.iter_mut().zip(s) { *x = x.wrapping_add(y) }
    }
    h.iter().flat_map(|x| x.to_be_bytes()).collect()
}
/// SHA-3 of `out` bytes
pub fn sha3(b: &[u8], out: usize) -> Vec<u8> {
    let rate = 200 - 2 * out;
    let (mut s, mut v) = ([0u64; 25], b.to_vec());
    v.push(6);
    while v.len() % rate != 0 { v.push(0) }
    *v.last_mut().unwrap() |= 0x80;
    for c in v.chunks(rate) {
        for (i, x) in c.chunks(8).enumerate() { s[i] ^= x.iter().rev().fold(0, |a, b| a << 8 | *b as u64) }
        let mut l = 1u8;
        for _ in 0..24 {
            let p: [u64; 5] = std::array::from_fn(|x| (0..5).fold(0, |a, y| a ^ s[x + 5 * y]));
            for i in 0..25 { s[i] ^= p[(i % 5 + 4) % 5] ^ p[(i % 5 + 1) % 5].rotate_left(1) }
            let (mut x, mut y, mut t) = (1, 0, s[1]);
            for i in 0..24u32 { (x, y) = (y, (2 * x + 3 * y) % 5); let at = x + 5 * y; (s[at], t) = (t.rotate_left((i + 1) * (i + 2) / 2 % 64), s[at]) }
            for y in 0..5 { let r: [u64; 5] = std::array::from_fn(|x| s[x + 5 * y]); for x in 0..5 { s[x + 5 * y] = r[x] ^ (!r[(x + 1) % 5] & r[(x + 2) % 5]) } }
            for j in 0..7 { if l & 1 == 1 { s[0] ^= 1 << ((1u32 << j) - 1) } l = l << 1 ^ if l >> 7 == 1 { 0x71 } else { 0 } }
        }
    }
    s.iter().flat_map(|x| x.to_le_bytes()).take(out).collect()
}
