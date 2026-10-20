// Close-up surfaces for the city's shaders (Kobina, 20 Oct 2026: "plastered walls have that texture up close, concrete
// doesn't just appear like concrete but up close the texture should appear as well", "glassed reflects, and you can
// kind of see through"). Two things, both read by the procedural buildings' shader (materials.ts FACADE_GLSL):
// - the relief: a small tileable height field made once at load, stored as its slope (and height) in a two-layer
//   array, sampled with mipmaps so a pattern finer than a pixel averages to a flat surface instead of aliasing.
//   Layer 0 is a render's sand-float grain (sand grains in a trowelled skin), layer 1 concrete and sandcrete's pores
//   and aggregate. A shader bends the normal by the slope at two scales and darkens the pits a little. Layer 2 is the
//   weathering of a wall, one fetch: r streaks of mould and rain running down from where water leaves an edge (thin,
//   of random length, fading downwards), g repainted patches; tiled every 4 m along a wall and 8 m up it.
// - the city in the glass: the lighting's reflection probe (lighting/probes.ts, one capture of the city per 400 m
//   cell) handed to the buildings' glass as a texture of its own, so the walls keep the sky environment they were
//   tuned under and only the glass sees the city. Until a capture exists the glass uses a stand-in below the horizon.
import * as THREE from 'three';
import { memory, textureBytes } from '../stream/memory';

const N = 256;

/** the probe's capture for the glass (set by lighting/probes.ts after each capture): the PMREM atlas, and x its
 *  largest mip (log2 of its face), y, z its texel's width and height, w 1 once there is a capture */
export const CITY_PROBE = {
  uProbe: { value: null as THREE.Texture | null },
  uProbeInfo: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/** the probe's PMREM atlas has three's CubeUV layout: the numbers WebGLProgram's generateCubeUVSize derives from its
 *  height, as uniforms, so one program reads a capture of any size */
export function setCityProbe(tex: THREE.Texture | null): void {
  CITY_PROBE.uProbe.value = tex;
  const h = (tex?.image as { height?: number } | undefined)?.height ?? 0;
  if (!tex || !h) { CITY_PROBE.uProbeInfo.value.set(0, 0, 0, 0); return; }
  const maxMip = Math.log2(h) - 2;
  CITY_PROBE.uProbeInfo.value.set(maxMip, 1 / (3 * Math.max(2 ** maxMip, 7 * 16)), 1 / h, 1);
}

let relief: { tex: THREE.DataArrayTexture; g: THREE.Vector2 } | null = null;

/** the relief array (made on first use, then shared) and each layer's slope scale (slope per tile at full texel value) */
export function reliefTexture(): { tex: THREE.DataArrayTexture; g: THREE.Vector2 } {
  if (relief) return relief;
  const data = new Uint8Array(N * N * 4 * 3);
  const g = new THREE.Vector2();
  const h = new Float32Array(N * N), extra = new Float32Array(N * N);
  // a seeded, tileable lattice hash
  const hash = (x: number, y: number, s: number) => {
    let v = Math.imul((x & 1023) * 374761393 + (y & 1023) * 668265263 + s * 2147483647, 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 15), 0x85ebca6b);
    return ((v ^ (v >>> 13)) >>> 0) / 4294967295;
  };
  const vnoise = (fx: number, fy: number, cells: number, s: number) => {
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const w = (k: number) => ((k % cells) + cells) % cells;
    const a = hash(w(ix), w(iy), s), b = hash(w(ix + 1), w(iy), s), c = hash(w(ix), w(iy + 1), s), d = hash(w(ix + 1), w(iy + 1), s);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  let state = 0x9e3779b9;
  const rnd = () => ((state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296);
  /** a round bump (or pit, a < 0) of radius r texels at x, y, wrapped round the tile */
  const dot = (cx: number, cy: number, r: number, a: number) => {
    const R = Math.ceil(r * 1.6);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(cx) + dx, y = Math.round(cy) + dy;
      const q = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
      if (q > 2.56) continue;
      h[(((y % N) + N) % N) * N + (((x % N) + N) % N)] += a * Math.exp(-2.2 * q);
    }
  };
  for (let L = 0; L < 2; L++) {
    h.fill(0); extra.fill(0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      let s = 0;
      // the skin: a few octaves of soft noise (the trowel's waves on a render, the cement's skin on concrete)
      for (const [cells, amp] of [[4, 0.5], [8, 0.3], [16, 0.22], [32, 0.14]] as const) s += amp * vnoise(u * cells, v * cells, cells, L * 10 + cells);
      h[y * N + x] = (L === 0 ? 0.35 : 0.18) * s;
      extra[y * N + x] = vnoise(u * 6, v * 6, 6, 77 + L);      // blotches: the paint's mottling, the concrete's tone
    }
    if (L === 0) {
      // sand-float render: sand grains of 1 to 3 mm in the skin (the tile is about 0.5 m: 2 mm a texel), a few tiny voids
      for (let k = 0; k < 9000; k++) dot(rnd() * N, rnd() * N, 0.5 + rnd() * 0.9, 0.05 + rnd() * 0.08);
      for (let k = 0; k < 500; k++) dot(rnd() * N, rnd() * N, 0.7 + rnd() * 0.8, -(0.08 + rnd() * 0.08));
    } else {
      // concrete and sandcrete: pores and blowholes of 1 to 6 mm, and a gravel of aggregate standing a little proud
      for (let k = 0; k < 2600; k++) {
        const r = 0.6 + Math.pow(rnd(), 3) * 3.2, x = rnd() * N, y = rnd() * N;
        dot(x, y, r, -(0.18 + 0.12 * rnd()));
        const R = Math.ceil(r);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          extra[((((Math.round(y) + dy) % N) + N) % N) * N + ((((Math.round(x) + dx) % N) + N) % N)] = 2;      // (the pit mask, below)
        }
      }
      for (let k = 0; k < 7000; k++) dot(rnd() * N, rnd() * N, 0.8 + rnd() * 1.6, 0.03 + rnd() * 0.05);
    }
    // the slope by central differences (per tile: the tile is 1 across), its scale from the 99.5th percentile
    let lo = Infinity, hi = -Infinity;
    for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const gx = new Float32Array(N * N), gy = new Float32Array(N * N), mags: number[] = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (i: number, j: number) => h[((j + N) % N) * N + ((i + N) % N)];
      gx[y * N + x] = (at(x + 1, y) - at(x - 1, y)) * N / 2 / (hi - lo);
      gy[y * N + x] = (at(x, y + 1) - at(x, y - 1)) * N / 2 / (hi - lo);
      if ((x & 3) === 0 && (y & 3) === 0) mags.push(Math.max(Math.abs(gx[y * N + x]), Math.abs(gy[y * N + x])));
    }
    mags.sort((a, b) => a - b);
    const scale = mags[Math.floor(mags.length * 0.995)] || 1;
    if (L === 0) g.x = scale; else g.y = scale;
    const o = L * N * N * 4;
    for (let i = 0; i < N * N; i++) {
      const q = (v: number) => Math.round(Math.min(1, Math.max(-1, v / scale)) * 127.5 + 127.5);
      data[o + i * 4] = q(gx[i]);
      data[o + i * 4 + 1] = q(gy[i]);
      data[o + i * 4 + 2] = Math.round(((h[i] - lo) / (hi - lo)) * 255);
      // a: layer 0 the blotches; layer 1 the pores (1) over the blotches' tone (0 .. 0.5)
      data[o + i * 4 + 3] = Math.round((extra[i] > 1.5 ? 1 : L === 0 ? extra[i] : extra[i] * 0.5) * 255);
    }
  }
  {
    // weathering: streaks (r) and patches (g), the tile 4 m across and 8 m up (a texel 1.6 by 3.1 cm)
    const o = 2 * N * N * 4, st = new Float32Array(N * N);
    for (let k = 0; k < 260; k++) {
      const x0 = rnd() * N, y0 = rnd() * N, len = 12 + rnd() * rnd() * 110, w = 0.8 + rnd() * 2.6, a = 0.35 + 0.65 * rnd();
      for (let j = 0; j < len; j++) {
        // (v runs up the wall: a streak starts at its top, y0, and runs down; it wanders a little and thins out)
        const y = Math.floor(y0 - j), xc = x0 + Math.sin(j * 0.09 + k) * 0.8, f = a * (1 - j / len) * (j < 3 ? j / 3 : 1);
        for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) {
          const x = Math.floor(xc) + dx, q = Math.abs(x + 0.5 - xc) / w;
          if (q > 1) continue;
          const i = ((y % N) + N) % N * N + ((x % N) + N) % N;
          st[i] = Math.max(st[i], f * (1 - q * q));
        }
      }
    }
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = (i / N) | 0;
      data[o + i * 4] = Math.round(Math.min(1, st[i]) * 255);
      data[o + i * 4 + 1] = Math.round(vnoise((x / N) * 5, (y / N) * 3, 5, 91) * 255 * 0.5 + vnoise((x / N) * 10, (y / N) * 6, 10, 93) * 255 * 0.5);
      data[o + i * 4 + 2] = 128;
      data[o + i * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataArrayTexture(data, N, N, 3);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  memory.add('surfaceRelief', textureBytes(N, N) * 3);
  relief = { tex, g };
  return relief;
}

/** GLSL, after three's cube_uv_reflection_fragment: the relief's lookup, and the probe's city at a reflected direction */
export const SURFACE_GLSL = /* glsl */ `
  uniform highp sampler2DArray uRelief;
  uniform vec2 uReliefG;
  /** the relief at uv (m) of a pattern tiled every s m on layer L, its height amplitude a (m), the uv's gradients:
   *  xy the surface's slope along u and v (m a m), z the height (0 .. 1), w the layer's extra (blotches; pores) */
  vec4 reliefAt(vec2 uv, float s, float L, float a, vec2 gx, vec2 gy) {
    vec4 t = textureGrad(uRelief, vec3(uv / s, L), gx / s, gy / s);
    return vec4((t.rg * 2.0 - 1.0) * (L < 0.5 ? uReliefG.x : uReliefG.y) * a / s, t.b, t.a);
  }
  uniform sampler2D uProbe;
  uniform vec4 uProbeInfo;
  #ifdef ENVMAP_TYPE_CUBE_UV
  // three's bilinearCubeUV with the capture's sizes as uniforms (WebGLProgram derives them as defines from the scene
  // environment's size, which is not the probe's on Ultra)
  vec3 probeTap(vec3 dir, float mipInt) {
    float face = getFace(dir);
    float filterInt = max(cubeUV_minMipLevel - mipInt, 0.0);
    mipInt = max(mipInt, cubeUV_minMipLevel);
    float faceSize = exp2(mipInt);
    highp vec2 uv = getUV(dir, face) * (faceSize - 2.0) + 1.0;
    if (face > 2.0) { uv.y += faceSize; face -= 3.0; }
    uv.x += face * faceSize;
    uv.x += filterInt * 3.0 * cubeUV_minTileSize;
    uv.y += 4.0 * (exp2(uProbeInfo.x) - faceSize);
    return textureLod(uProbe, uv * uProbeInfo.yz, 0.0).rgb;
  }
  vec3 probeCity(vec3 dir, float rough) {
    float mip = clamp(roughnessToMip(rough), cubeUV_m0, uProbeInfo.x);
    float mi = floor(mip);
    vec3 c = probeTap(dir, mi);
    return fract(mip) > 0.0 ? mix(c, probeTap(dir, mi + 1.0), fract(mip)) : c;
  }
  #endif`;
