//! What WebGL's numbers mean, said wgpu's way.
use wgpu::{TextureFormat as T, VertexFormat as V, *};
/** the format, and how many bytes one texel of what was read back is turned into (0: laid down packed, or a depth) */
pub fn format(f: u64) -> Option<T> { use AstcBlock::*; use AstcChannel::*; Some(match f {
    33321 => T::R8Unorm, 33323 => T::Rg8Unorm, 32856 | 6408 | 32849 | 6407 => T::Rgba8Unorm, 35907 | 35905 => T::Rgba8UnormSrgb, 33325 => T::R16Float, 33326 => T::R32Float, 33327 => T::Rg16Float, 33328 => T::Rg32Float, 34842 | 34843 => T::Rgba16Float, 34836 | 34837 => T::Rgba32Float,
    33330 => T::R8Uint, 33332 => T::R16Uint, 33334 => T::R32Uint, 33336 => T::Rg8Uint, 33338 => T::Rg16Uint, 33340 => T::Rg32Uint, 36220 => T::Rgba8Uint, 36214 => T::Rgba16Uint, 36208 => T::Rgba32Uint,
    33189 | 33190 | 6402 | 36012 => T::Depth32Float, 35056 | 34041 => T::Depth24PlusStencil8, 37492 => T::Etc2Rgb8Unorm, 37493 => T::Etc2Rgb8UnormSrgb, 37496 => T::Etc2Rgba8Unorm, 37497 => T::Etc2Rgba8UnormSrgb, 37488 => T::EacR11Unorm, 37490 => T::EacRg11Unorm,
    37808 => T::Astc { block: B4x4, channel: Unorm }, 37840 => T::Astc { block: B4x4, channel: UnormSrgb }, _ => return None }) }
pub fn half(x: f32) -> u16 { let b = x.to_bits(); let s = (b >> 16 & 0x8000) as u16; let e = (b >> 23 & 255) as i32; let m = b & 0x7fffff; if e == 255 { return s | 0x7c00 | if m != 0 { 0x200 } else { 0 }; } let e = e - 112; if e >= 31 { return s | 0x7c00; }
    if e <= 0 { if e < -10 { return s; } let m = m | 0x800000; let k = 14 - e; let r = (m >> k) as u16; return s | (r + (m >> (k - 1) & 1) as u16); } let r = s | (e as u16) << 10 | (m >> 13) as u16; r + (m >> 12 & 1) as u16 }
/** what was read back (bytes, 32-bit floats or whole numbers, `ch` to a texel) as the format has it */
pub fn texels(f: T, read: &str, ch: usize, d: &[u8]) -> Vec<u8> {
    let words = || d.chunks_exact(4).map(|c| [c[0], c[1], c[2], c[3]]); let _ = ch;
    match (f, read) { (T::R16Float | T::Rg16Float | T::Rgba16Float, "f32") => words().flat_map(|c| half(f32::from_le_bytes(c)).to_le_bytes()).collect(), (T::R8Uint | T::Rg8Uint | T::Rgba8Uint, "u32") => words().map(|c| c[0]).collect(), (T::R16Uint | T::Rg16Uint | T::Rgba16Uint, "u32") => words().flat_map(|c| [c[0], c[1]]).collect(), _ => d.to_vec() }
}
pub fn compare(f: u64) -> CompareFunction { use CompareFunction::*; match f { 512 => Never, 513 => Less, 514 => Equal, 515 => LessEqual, 516 => Greater, 517 => NotEqual, 518 => GreaterEqual, _ => Always } }
pub fn stencil(o: u64) -> StencilOperation { use StencilOperation::*; match o { 0 => Zero, 7681 => Replace, 7682 => IncrementClamp, 7683 => DecrementClamp, 5386 => Invert, 34055 => IncrementWrap, 34056 => DecrementWrap, _ => Keep } }
pub fn factor(f: u64) -> BlendFactor { use BlendFactor::*; match f { 0 => Zero, 1 => One, 768 => Src, 769 => OneMinusSrc, 770 => SrcAlpha, 771 => OneMinusSrcAlpha, 772 => DstAlpha, 773 => OneMinusDstAlpha, 774 => Dst, 775 => OneMinusDst, 776 => SrcAlphaSaturated, 32769 | 32771 => Constant, _ => OneMinusConstant } }
pub fn operation(o: u64) -> BlendOperation { use BlendOperation::*; match o { 32778 => Subtract, 32779 => ReverseSubtract, 32775 => Min, 32776 => Max, _ => Add } }
pub fn wrap(w: u64) -> AddressMode { match w { 10497 => AddressMode::Repeat, 33648 => AddressMode::MirrorRepeat, _ => AddressMode::ClampToEdge } }
/** one number of it: bytes, is it signed, is it a float */
pub fn number(t: u64) -> (usize, bool, bool) { match t { 5120 => (1, true, false), 5121 => (1, false, false), 5122 => (2, true, false), 5123 => (2, false, false), 5124 => (4, true, false), 5125 => (4, false, false), 5131 => (2, true, true), _ => (4, true, true) } }
pub fn vertex(t: u64, n: usize, norm: bool) -> V { let (a, b, c, d) = match (t, norm) {
    (5120, true) => (V::Snorm8, V::Snorm8x2, V::Snorm8x4, V::Snorm8x4), (5120, _) => (V::Sint8, V::Sint8x2, V::Sint8x4, V::Sint8x4), (5121, true) => (V::Unorm8, V::Unorm8x2, V::Unorm8x4, V::Unorm8x4), (5121, _) => (V::Uint8, V::Uint8x2, V::Uint8x4, V::Uint8x4),
    (5122, true) => (V::Snorm16, V::Snorm16x2, V::Snorm16x4, V::Snorm16x4), (5122, _) => (V::Sint16, V::Sint16x2, V::Sint16x4, V::Sint16x4), (5123, true) => (V::Unorm16, V::Unorm16x2, V::Unorm16x4, V::Unorm16x4), (5123, _) => (V::Uint16, V::Uint16x2, V::Uint16x4, V::Uint16x4),
    (5124, _) => (V::Sint32, V::Sint32x2, V::Sint32x3, V::Sint32x4), (5125, _) => (V::Uint32, V::Uint32x2, V::Uint32x3, V::Uint32x4), (5131, _) => (V::Float16, V::Float16x2, V::Float16x4, V::Float16x4), _ => (V::Float32, V::Float32x2, V::Float32x3, V::Float32x4) }; [a, b, c, d][n - 1] }
