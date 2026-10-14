# Bits, packing and tables

Rust, for wasm. Each of these replaces a branch, a division, a hash-map lookup or a byte of storage with something a
single instruction does. Use one where it removes real work; the optimiser already does the trivial ones, so measure
before trading clarity for a trick.

Contents: packed state words, bitsets, grid cells and Morton codes, power-of-two sizes, handles, staggered updates,
angles as integers, lookup tables, fixed-size caches, the shared hash, sort keys, quantised vertex data.

## Packed state words

Several small fields in one `u32` per entity: one array to read, one cache line for sixteen entities.

```rust
// bits: kind 0-4 | lod 5-7 | lane 8-11 | flags 12-19 | cell 20-31
const LOD_SHIFT: u32 = 5;
const LOD_MASK: u32 = 0b111;
const F_VISIBLE: u32 = 1 << 12;
const F_BRAKING: u32 = 1 << 13;

#[inline] fn lod(s: u32) -> u32 { (s >> LOD_SHIFT) & LOD_MASK }
#[inline] fn with_lod(s: u32, l: u32) -> u32 { (s & !(LOD_MASK << LOD_SHIFT)) | (l << LOD_SHIFT) }

// test several flags at once
if state[i] & (F_VISIBLE | F_BRAKING) == F_VISIBLE { /* visible and not braking */ }
```

Write the layout in one comment above the constants; nothing else documents it.

## Bitsets

One bit per entity or chunk for "visible", "dirty", "loaded". Sixty-four tests per word, and iterating only the set
bits costs nothing for the empty ones.

```rust
pub struct BitSet { words: Vec<u64> }

impl BitSet {
    pub fn with_len(n: usize) -> Self { Self { words: vec![0; (n + 63) >> 6] } }
    #[inline] pub fn set(&mut self, i: u32)   { self.words[(i >> 6) as usize] |= 1u64 << (i & 63); }
    #[inline] pub fn clear(&mut self, i: u32) { self.words[(i >> 6) as usize] &= !(1u64 << (i & 63)); }
    #[inline] pub fn get(&self, i: u32) -> bool { (self.words[(i >> 6) as usize] >> (i & 63)) & 1 != 0 }
    pub fn clear_all(&mut self) { self.words.fill(0); }
    pub fn count(&self) -> u32 { self.words.iter().map(|w| w.count_ones()).sum() }

    /// calls `f` for each set bit, lowest first
    pub fn for_each(&self, mut f: impl FnMut(u32)) {
        for (k, &word) in self.words.iter().enumerate() {
            let mut w = word;
            while w != 0 {
                f(((k as u32) << 6) + w.trailing_zeros());
                w &= w - 1;                     // clear the lowest set bit
            }
        }
    }
}
```

Set operations are word-wise: `visible & !was_visible` is "became visible this frame", which is the list of things
to fade in, for the cost of one AND per 64 entities.

## Grid cells and Morton codes

A uniform grid answers "what is near here" in constant time. The cell of a point is a multiply, a floor and a mask:

```rust
const CELL: f32 = 32.0;                    // metres
const INV_CELL: f32 = 1.0 / CELL;          // multiply instead of divide
const GRID_BITS: u32 = 10;                 // 1024 x 1024 cells
const GRID_MASK: i32 = (1 << GRID_BITS) - 1;

#[inline]
fn cell_of(x: f32, y: f32) -> u32 {
    let cx = (x * INV_CELL).floor() as i32 & GRID_MASK;     // the mask wraps instead of branching on the bounds
    let cy = (y * INV_CELL).floor() as i32 & GRID_MASK;
    ((cy as u32) << GRID_BITS) | cx as u32
}
```

Build the grid with a counting sort into two flat arrays (a start offset per cell, entity indices in cell order):
count per cell, prefix-sum the counts, place. No `Vec` per cell, no allocation after the first build, and the
entities of a cell sit together in memory.

A Morton code interleaves the bits of x and y, so cells near each other in space are near each other in the order.
Sort entities or chunks by it when the set changes and neighbouring ones share cache lines:

```rust
#[inline]
fn part1by1(mut x: u32) -> u32 {           // spread the low 16 bits onto the even bit positions
    x &= 0x0000_ffff;
    x = (x | (x << 8)) & 0x00ff_00ff;
    x = (x | (x << 4)) & 0x0f0f_0f0f;
    x = (x | (x << 2)) & 0x3333_3333;
    x = (x | (x << 1)) & 0x5555_5555;
    x
}
#[inline] pub fn morton2(x: u32, y: u32) -> u32 { part1by1(x) | (part1by1(y) << 1) }
```

## Power-of-two sizes

Make every table, ring and grid a power of two, and remainder and division become a mask and a shift.

```rust
const CAP: usize = 1 << 10;
const MASK: usize = CAP - 1;
buf[head & MASK] = v; head = head.wrapping_add(1);          // ring buffer: no branch, no remainder

let chunk = (x_dm >> 12, y_dm >> 12);                       // divide by 4096 on integers
```

To map a hash onto a size that is not a power of two, multiply and shift instead of taking a remainder:
`((hash as u64 * n as u64) >> 32) as u32`.

## Handles

A reference to something that can be removed: its slot index and the slot's generation in one `u32`. A stale handle
fails one compare instead of reading whatever reused the slot.

```rust
#[derive(Copy, Clone, PartialEq, Eq)]
pub struct Handle(u32);                    // index 0-23 | generation 24-31

impl Handle {
    #[inline] fn new(index: u32, generation: u8) -> Self { Handle((generation as u32) << 24 | index) }
    #[inline] fn index(self) -> usize { (self.0 & 0x00ff_ffff) as usize }
    #[inline] fn generation(self) -> u8 { (self.0 >> 24) as u8 }
}
// valid when generations[h.index()] == h.generation(); bump the slot's generation on removal
```

## Staggered updates

Expensive per-entity decisions do not run every frame. Each frame takes every eighth entity, a different eighth each
time, by stride:

```rust
let phase = (frame & 7) as usize;
for i in (phase..n).step_by(8) { think(i); }               // each entity thinks once in 8 frames
```

Give near entities a shorter period than far ones by keeping them in separate ranges of the arrays (sorted by tier
when tiers change), each with its own stride.

## Angles as integers

A heading stored as `u16`, where 65,536 is a full turn, wraps by itself on overflow, needs no normalising, and
indexes a table directly:

```rust
let heading: u16 = heading.wrapping_add(turn);              // 350 degrees + 20 degrees is 10 degrees, for free
let (s, c) = (tables.sin[(heading >> 6) as usize],          // 1024-entry table
              tables.sin[(heading.wrapping_add(16384) >> 6) as usize]);    // cos is sin a quarter turn on
```

Where the direction is used far more often than it is turned, store the unit vector `(dir_x, dir_y)` instead and
rotate it by a small precomputed sine and cosine: no table and no trigonometry in the loop at all.

## Lookup tables

`sin`, `cos`, `exp`, `powf` are library calls in wasm. Over a quantised domain, a table read replaces them.

```rust
pub struct Tables { pub sin: [f32; 1024] }

impl Tables {
    pub fn new() -> Self {                                  // built once, when the system is constructed
        let mut sin = [0.0f32; 1024];
        for (i, v) in sin.iter_mut().enumerate() { *v = (i as f32 * core::f32::consts::TAU / 1024.0).sin(); }
        Tables { sin }
    }
}
```

The same applies to any curve evaluated per entity: a lift curve, a speed-by-road-class table, a colour ramp, a
falloff. Sample it into 64 to 1024 entries at start, and interpolate between two entries if steps would show. Keep
tables small enough to stay in cache (a few kilobytes); a table that misses the cache is slower than the arithmetic.

## Fixed-size caches

A memo table that cannot grow: hash the key, mask to a slot, compare, overwrite on a miss. Constant time, constant
memory, and no eviction logic.

```rust
pub struct Cache<V: Copy + Default> { keys: Vec<u32>, vals: Vec<V>, mask: u32 }

impl<V: Copy + Default> Cache<V> {
    pub fn new(bits: u32) -> Self {
        let n = 1usize << bits;
        Self { keys: vec![u32::MAX; n], vals: vec![V::default(); n], mask: (n - 1) as u32 }   // u32::MAX: empty
    }
    #[inline]
    pub fn get_or(&mut self, key: u32, make: impl FnOnce() -> V) -> V {
        let slot = (hash32(key) & self.mask) as usize;
        if self.keys[slot] != key { self.vals[slot] = make(); self.keys[slot] = key; }
        self.vals[slot]
    }
}
```

Build the key by packing what the result depends on, quantised: `(archetype << 16) | (height_dm << 4) | variant`.

## The shared hash

Every seeded choice uses the same 32-bit hash in the pipeline (`common.py`), TypeScript (`src/core/hash.ts`) and
Rust, so a building is the same building everywhere. Keep these three bit-for-bit identical:

```rust
/// lowbias32 (C. Wellons): the same function as `hash32` in src/core/hash.ts
#[inline]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

/// a value in [0, 1) from a key and a purpose salt: the same as `rand01`
#[inline]
pub fn rand01(seed: u32, salt: u32) -> f32 {
    let h = hash32(seed ^ salt.wrapping_add(0x9e37_79b9).wrapping_mul(0x85eb_ca6b));
    (h >> 8) as f32 * (1.0 / 16_777_216.0)                 // 24 bits: exact in f32
}
```

`rand01` in TypeScript divides the full 32 bits by 2^32 in double precision. The Rust version above keeps 24 bits so
the result is exact in `f32`; where a choice must match TypeScript to the last bit (a threshold both sides test),
compare the integer hash on both sides instead of the float.

## Sort keys

To draw or process in an order, pack the order into one integer and sort integers, by radix or buckets, instead of
comparing structures:

```rust
// layer 8 bits | material 16 bits | depth 32 bits, front to back
let key = (layer as u64) << 48 | (material as u64) << 32 | depth.to_bits() as u64;   // depth >= 0: its bits sort like the float
```

Better still, do not sort every frame: keep the order and fix it up when something changes cell.

## Quantised vertex and instance data

Fewer bytes per vertex means less to generate, transfer, upload and fetch. The packs already ship footprints as
int16 decimetres; carry the idea to the GPU buffers.

| Data | Format | Bytes |
|---|---|---|
| Position, relative to the chunk origin | 3 x `i16` (a 500 m chunk at 1.5 cm steps) or `f32` where sub-centimetre matters | 6 or 12 |
| Normal | octahedral, 2 x `i8` | 2 |
| Colour, wear, masks | `u8` each | 1 each |
| UV in metres along a wall | `u16` at 1/64 m, or computed in the shader from position | 4 or 0 |
| Instance: position, yaw, scale, variant | 3 x `i16`, `u16`, `u8`, `u8` | 10 |
| Indices | `u16` when a mesh has under 65,536 vertices | 2 |

```rust
/// unit normal to two signed bytes (octahedral mapping)
#[inline]
pub fn oct_encode(n: [f32; 3]) -> [i8; 2] {
    let s = 1.0 / (n[0].abs() + n[1].abs() + n[2].abs());
    let (mut x, mut y) = (n[0] * s, n[1] * s);
    if n[2] < 0.0 {
        let (ox, oy) = (x, y);
        x = (1.0 - oy.abs()) * ox.signum();
        y = (1.0 - ox.abs()) * oy.signum();
    }
    [(x * 127.0).round() as i8, (y * 127.0).round() as i8]
}
```

The decode in GLSL is in the `perf-gpu` skill (`references/glsl.md`). Quantising is a change to what the shader
reads, so it lands with the material change and a screenshot comparison, not on its own.
