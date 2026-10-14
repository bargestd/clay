# GLSL that stays cheap

WebGL2 means GLSL ES 3.00: integers, bitwise operators, `texelFetch`, `flat` varyings and `textureLod` are all
available, and three.js compiles everything as `#version 300 es`. Shaders here are three's standard materials
extended through `onBeforeCompile`, plus `ShaderMaterial`s for the sky, terrain and effects.

Contents: where a value is computed, texture reads, branches and early exit, arithmetic, procedural detail, integers
and packed data, precision, alpha and depth, keeping variants down, a review list.

## Where a value is computed

Every value has a cheapest place. Move each one as far up as its look allows:

| Rate | Runs | Put here |
|---|---|---|
| constant in the source | never | sizes, colours, falloff exponents that are tuned and fixed |
| uniform | once a frame on the CPU | sun direction, time, camera origin, fade radius, anything per frame |
| per instance (`flat`) | once per instance | tint, variant, wear amount, texture-array layer, light phase |
| per vertex | once per vertex | fog factor, distance fades, world-space axes, tangent frames, ambient terms |
| per pixel | once per covered pixel, per pass | only what needs pixel frequency: texture detail, specular, sharp edges |

- Linear and slowly varying quantities interpolate correctly from the vertices: a distance fade, a height-fog
  factor, the direction along a road. Compute them in the vertex shader and pass a varying.
- Anything computed from uniforms only (a rotated sun vector, a colour from the time of day) is computed in
  JavaScript once and uploaded, not derived again in every pixel.
- Per-instance values use `flat` varyings: no interpolation set-up, and integers arrive exact.
- When a per-pixel value is a function of one or two inputs with a small range, it can be a lookup texture built at
  load: one fetch instead of the function.

## Texture reads

Texture fetches dominate most fragment shaders here.

- Count them. Write the number of fetches per pixel next to the shader's entry in its file's header comment when it
  is more than a handful, and question each one.
- Pack channels: albedo in one array, normal in another, occlusion, roughness and metalness together in a third
  (`ground_orm.ktx2` does this). Masks that travel together share one texture.
- Skip fetches whose weight is zero. A height-blended splat that reads four layers and multiplies three by zero
  paid for four. Guard with the weight: `if (w > 0.001) c += w * texture(...)`. The water's layers, ripples, foam
  and caustics are not fetched beyond the distance where each fades out.
- Anisotropy is a multiplier on fetch cost: 4x looked the same as 16x here and saved 0.7 ms. Set it per texture by
  need, not globally to the maximum.
- Data textures (tables, per-cell values) use `texelFetch` with integer coordinates: no filtering, no mip
  selection, no derivative.
- A fetch inside a loop or after a non-uniform branch needs explicit derivatives or `textureLod`, or the mip level
  is undefined at the branch edge and shows as a seam.
- Mipmaps always, for anything that minifies. Without them a distant surface reads scattered texels and thrashes
  the texture cache: slower and noisier at once.

## Branches and early exit

- A branch on a uniform or a per-draw value is free in practice: every pixel takes the same side.
- A branch that varies per pixel but is coherent over large areas (land or water, inside or outside a radius) still
  pays off when one side is expensive: use a real `if`. `mix(a, b, step(...))` computes both sides always, so keep
  it for cheap sides.
- **Exit first.** Decide at the top of `main` whether this pixel is the effect's at all, and leave if not, before
  any fetch or loop. Take any screen-space derivative the rest of the shader needs before that exit.
- Loops have constant bounds and break early: a march stops when its ray leaves the volume or its transmittance
  drops under a threshold.
- `discard` belongs in alpha-tested draws only (see below).

## Arithmetic

- `pow(x, 2.0)` is `x * x`; `pow(x, 5.0)` (Fresnel) is `x2 = x * x; x2 * x2 * x`. Keep `pow` for exponents that are
  not small integers.
- Compare squared lengths; `inversesqrt` when a reciprocal length is needed; normalise once and reuse.
- `sin` and `cos` of the same angle together are better replaced by a rotation already known (a direction vector in
  an attribute or uniform).
- Do not normalise what is already unit length to within what the eye can see (an interpolated normal on a flat
  wall), and do normalise what is not (across a curved roof).
- Group scalar maths before vector maths: `(a * b) * v` multiplies once by a scalar; `a * (b * v)` scales the vector
  twice.
- Hoist anything invariant out of loops by hand; GLSL compilers on mobile do less of it than desktop ones.

## Procedural detail

Detail drawn by the shader (road wear, markings, mullions, window grids, cracks) is cheap in memory and can be very
expensive per pixel.

- **Noise from a texture.** A small tiling noise texture, sampled at two or three scales, replaces `fract(sin())`
  hashes and fbm loops. It is faster, and it does not band or differ between GPU vendors the way `sin`-based hashes
  do.
- **Band-limit by `fwidth`.** A line of width `w` in a coordinate `u` is `smoothstep` over `fwidth(u)`, and fades
  out entirely when `fwidth(u)` approaches the line spacing. That is both the anti-aliasing and the level of detail:
  beyond the fade, skip the branch that draws it.
- **Detail in the surface's own coordinates.** Road wear follows each road's axis; facade rhythm follows metres
  along the wall and above the ground. The coordinates come from the vertex shader; the pixel shader only evaluates
  the pattern.
- **Octaves by distance.** Two octaves up close, one further out, none far away. The distance fade is a varying.
- **Relief from a height function** (the wear shader's level 2) is several extra evaluations per pixel: gate it by
  distance and by preset.

## Integers and packed data

GLSL ES 3.00 has `uint`, `&`, `|`, `^`, `>>`, `<<` and integer attributes, so data packed on the CPU
(`perf-rust-wasm`) unpacks for free.

```glsl
flat in uint vPacked;                      // wall class 0-7 | floors 8-13 | lit seed 14-23 | flags 24-31
uint wallClass = vPacked & 0xFFu;
uint floors    = (vPacked >> 8) & 0x3Fu;
bool corner    = (vPacked & (1u << 24)) != 0u;
```

Integer attributes need three's integer path (`BufferAttribute` with `gpuType = THREE.IntType`, read as `ivec` or
`uvec` in the shader); a normalised byte attribute read as a float is simpler when the values are just 0 to 255.

An integer hash is cheaper and more stable than a float one, and matches the CPU's `hash32` exactly, so a building's
random choices agree between generator and shader:

```glsl
uint hash32(uint x) {                      // lowbias32: the same function as src/core/hash.ts
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16; return x;
}
float rand01(uint seed, uint salt) { return float(hash32(seed ^ ((salt + 0x9e3779b9u) * 0x85ebca6bu)) >> 8) / 16777216.0; }
```

Octahedral normals, two bytes per vertex (the encoder is in `perf-rust-wasm`, `references/bit-tricks.md`):

```glsl
vec3 octDecode(vec2 e) {                   // e in [-1, 1], from a normalised signed-byte attribute
  vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  float t = max(-v.z, 0.0);
  v.xy += vec2(v.x >= 0.0 ? -t : t, v.y >= 0.0 ? -t : t);
  return normalize(v);
}
```

## Precision

- Desktop GPUs run everything at 32 bits whatever the qualifier says. Mobile GPUs run `mediump` at 16 bits, which is
  faster and breaks anything with a large range.
- World positions in metres across 40 km do not fit `mediump`, and lose millimetres even in `highp` far from the
  origin. Send positions relative to a moving origin near the camera (the road shader's `updateRoadOrigin`), and
  texture coordinates wrapped to a small range on the CPU.
- Colours, normals, masks and 0 to 1 factors are safe in `mediump`. Time needs wrapping (`mod` on the CPU) before it
  goes into a `mediump` or even `highp` float used in `sin`.
- Test on a real mobile GPU before lowering precision anywhere; banding and jitter from precision do not show on a
  Mac.

## Alpha and depth

- Opaque surfaces write depth and never `discard`, so hidden pixels are rejected before they are shaded.
- Alpha-tested surfaces (fences, foliage cards) are separate draws after the opaque ones. Keep their triangles
  tight around the visible part: every transparent texel still runs the shader up to the `discard`.
- Blended surfaces are drawn last, back to front, without depth writes, and as few and as small as possible. Layers
  of large blended quads (smoke, glass in front of glass) multiply the pixel count; this is overdraw, and it is the
  first thing to look at when a frame slows only when looking through something.
- LOD and streaming fades use the screen-door dither (`uFadeR`), not blending: the surface stays opaque, keeps its
  depth write, and FXAA smooths the pattern.
- Decals (road markings, patches) use polygon offset or the stencil, in the opaque pass, not blending over the road.

## Keeping variants down

Each distinct shader source is a compile (a stall if it happens in flight) and a program switch.

- A feature that is on or off for a whole preset is a `#define` chosen at load: at most a handful of variants per
  material, all compiled before flying. `roadMaterial.ts` does this with its wear level.
- A feature that varies per object or over time is a uniform or attribute, with the shader computing through it
  (multiply by zero, select by a flag). Slightly more work per pixel, no new program.
- Never build shader source from per-object data.
- Shared snippets live in one place and are included by string, so a fix lands in every material.

## Review list

Read a new or changed fragment shader against this before measuring it:

1. Does it leave at the top for pixels it does not affect?
2. How many texture fetches per pixel, and is each one needed at every distance?
3. Is anything per pixel that could be per vertex, per instance or a uniform?
4. Any `pow`, `sin`, `cos`, `exp`, `normalize`, `length` that can go?
5. Any loop without an early exit?
6. Any noise computed that could be sampled?
7. Does procedural detail fade before it aliases?
8. Does it work in `mediump` where it will run on phones?
9. Does it add a program variant, and is that variant compiled at load?
