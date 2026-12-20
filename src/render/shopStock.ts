// What is inside a shop (docs/worklog/markets-shops.md, 19 Dec 2026): a ray from the shopfront's opening into a room that is
// not there, its three walls shelved and packed with goods by what the shop sells, a counter with goods on it, strips
// hanging in the opening, a tiled floor, a lamp; lit by day through the door and at night by the lamp. No geometry.
//
// The goods are pictures of real models seen square on (tools/trade/shops), ten in one array: the colour with the depth of
// each texel in its alpha, and the normal with the roughness. They keep inside cells of 0.3 m (clothes 0.6) and inside
// their row, so each cell of a wall takes any cell of any row of its kind: no wall shows a repeat, and a cell may be empty.
//
// Reads a pixel (SHOP_ROOM 2): near at most 7: the strips in the opening 1, the counter's goods 1, the shelf's depth 3, its
// colour 1, its normal 1; over 8 to 11 m away at most 3 (no depth, no normal); over 25 m 1; where a pixel is wider than 12 cm
// none (the kind's mean colour). SHOP_ROOM 1: the form of 25 m everywhere. Two samplers.
import * as THREE from 'three';
import { loadKtx2 } from './ktx2';

/** what a shop sells, as the building's record and the uniforms carry it */
export const SHOP_KINDS = ['provisions', 'phones', 'cosmetics', 'clothes', 'shoes', 'fabric'] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

export interface ShopStockUniforms {
  [k: string]: THREE.IUniform;
  uShopC: { value: THREE.Texture | null };
  uShopN: { value: THREE.Texture | null };
  /** the light of the sky on a wall outside (irradiance, linear), dark at night */
  uShopSky: { value: THREE.Color };
  /** the sun's light on what faces it (irradiance, linear; black when it is down) */
  uShopSun: { value: THREE.Color };
  /** towards the sun, world axes */
  uShopSunDir: { value: THREE.Vector3 };
}

export function shopStockUniforms(): ShopStockUniforms {
  return { uShopC: { value: null }, uShopN: { value: null }, uShopSky: { value: new THREE.Color(0.9, 1, 1.12) }, uShopSun: { value: new THREE.Color(0, 0, 0) }, uShopSunDir: { value: new THREE.Vector3(0, 1, 0) } };
}

/** the goods' two arrays, once for the city; returns their bytes on the GPU (memory.add) */
export async function loadShopStock(renderer: THREE.WebGLRenderer, u: ShopStockUniforms, base: string): Promise<number> {
  const { textures: [c, n], gpuBytes } = await loadKtx2(renderer, [`${base}shops_c.ktx2`, `${base}shops_n.ktx2`], { color: [true, false], aniso: 4 });
  u.uShopC.value = c;
  u.uShopN.value = n;
  return gpuBytes;
}

/**
 * The chunk: needs highp floats and SHOP_ROOM defined (1 or 2); nothing else of the host's. Call it once a pixel, where the
 * opening covers it, with numbers worked out before any branch (it takes no derivatives):
 *
 *   vec3 shopRoom(vec2 p, vec3 d, vec4 op, vec3 room, vec4 shop, vec3 sunD, float sunK, float night, float dist, float px)
 *
 * p     the point on the wall: metres along the bay from its left edge, metres above the shop's floor
 * d     the view ray in the wall's frame: x along it, y up, z out of it (so z < 0)
 * op    the opening in the same metres: left, right, foot, head
 * room  the bay's width, the ceiling's height, the depth behind the wall
 * shop  what it sells (0..5, SHOP_KINDS), the share of its cells stocked (0..1), the shop's own number (any, steady), lamp
 *       at night 0 (dark) or 1
 * sunD  towards the sun in the wall's frame; sunK how much of it reaches this pixel of the wall (its shadow), 0..1
 * dist  the eye's distance (m), px  a pixel's width on the wall square on (m)
 * returns the light that comes out of the opening there (radiance, linear): add it to the emission over a black diffuse.
 */
export const SHOP_STOCK_GLSL = /* glsl */ `
  uniform mediump sampler2DArray uShopC;
  uniform mediump sampler2DArray uShopN;
  uniform vec3 uShopSky, uShopSun, uShopSunDir;
  float shHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

  // the cell at \`c\` of row \`r\` on wall \`w\`: where its goods are in the array (u of its left edge, v of its head, the
  // picture), and 0 in w where it stands empty
  vec4 shCell(float c, float r, float w, float kind, float rows, float cells, float stock, float seed) {
    float h = shHash(vec2(c + w * 37.0 + 3.0, r * 7.0 + seed)), h2 = fract(h * 57.31), h3 = fract(h * 911.7);
    float lay = kind < 0.5 ? step(0.5, h3) : kind < 2.5 ? kind + 1.0 : kind < 3.5 ? 4.0 + step(0.5, h3) : kind + 2.0;
    return vec4(floor(h * cells) / cells, floor(h2 * rows) / rows, lay, step(fract(h * 313.9), stock));
  }

  // the light at a point of the room on a face looking \`n\`: the door's (a window of sky as big as the opening), the sun's
  // patch through it, the lamp's
  vec3 shLight(vec3 h, vec3 n, vec4 op, vec3 room, vec3 sunD, float sunK, vec3 lamp, float soft) {
    vec3 v = vec3(0.5 * (op.x + op.y), 0.55 * (op.z + op.w), 0.0) - h;
    float a = (op.y - op.x) * (op.w - op.z), r2 = dot(v, v), ir = inversesqrt(r2 + 0.05);
    vec3 e = uShopSky * (1.3 * a * (0.25 + 0.75 * max(dot(n, v) * ir, 0.0)) * (0.3 + 0.7 * max(v.z * ir, 0.0)) / (3.14159 * r2 + a));
    if (sunK > 0.0 && sunD.z > 0.02) {
      vec2 q = h.xy - sunD.xy * (h.z / sunD.z);
      vec2 g = smoothstep(vec2(-soft), vec2(soft), min(q - op.xz, op.yw - q));
      e += uShopSun * (g.x * g.y * sunK * max(dot(n, sunD), 0.0));
      e += uShopSun * (0.06 * sunK * sunD.z * max(1.0 + h.z / room.z, 0.2));      // (what its patch throws back into the room)
    }
    vec3 l = vec3(0.5 * room.x, room.y - 0.12, -0.45 * room.z) - h;
    float l2 = dot(l, l);
    return e + lamp * ((0.35 + 0.65 * max(dot(n, l) * inversesqrt(l2), 0.0)) / (0.6 + 0.35 * l2));
  }

  vec3 shopRoom(vec2 p, vec3 d, vec4 op, vec3 room, vec4 shop, vec3 sunD, float sunK, float night, float dist, float px) {
    d = vec3(abs(d.x) < 1e-4 ? 1e-4 : d.x, abs(d.y) < 1e-4 ? -1e-4 : d.y, min(d.z, -1e-3));
    float kind = floor(shop.x + 0.5), seed = floor(fract(shop.z * 0.618034) * 991.0);
    vec3 mean = kind < 0.5 ? vec3(KMEAN0) : kind < 1.5 ? vec3(KMEAN1) : kind < 2.5 ? vec3(KMEAN2) : kind < 3.5 ? vec3(KMEAN3) : kind < 4.5 ? vec3(KMEAN4) : vec3(KMEAN5);
    float hl = shHash(vec2(seed, 5.0));
    vec3 lampC = hl < 0.62 ? vec3(0.86, 0.96, 1.0) : vec3(1.0, 0.76, 0.5);
    // (at night it is the light there is; by day a deep shop's lamp is on too, and hardly seen)
    vec3 lamp = lampC * (night * shop.w * (2.3 + 1.5 * fract(hl * 7.0)) + (1.0 - night) * step(0.35, fract(hl * 13.0)) * 0.9);
    float foot = px;
    #if SHOP_ROOM > 1
    float near = 1.0 - smoothstep(0.006, 0.0085, px);
    #else
    const float near = 0.0;
    #endif
    if (px > 0.12) {
      vec3 at = vec3(p.x, p.y, -0.6 * room.z);
      return mix(vec3(0.16), mean, shop.y) * shLight(at, vec3(0.0, 0.0, 1.0), op, room, sunD, 0.0, lamp, 0.1) * 0.3183;
    }
    bool mid = px < 0.026;
    float few = 1.0 - smoothstep(0.016, 0.026, px);               // (what hangs and stands in front goes piece by piece)

    // the wall's own thickness round the opening
    vec3 o = vec3(p, 0.0);
    {
      float tx = (d.x > 0.0 ? op.y - p.x : op.x - p.x) / d.x;
      float ty = (d.y > 0.0 ? op.w - p.y : op.z - p.y) / d.y;
      float t = max(min(tx, ty), 0.0);
      if (t < -0.18 / d.z) {
        vec3 h = o + d * t, n = tx < ty ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, -sign(d.y), 0.0);
        return vec3(0.5, 0.48, 0.44) * (shLight(h - vec3(0.0, 0.0, 0.3), n, op, room, sunD, sunK, lamp, 0.02) + uShopSky * 0.25) * 0.3183;
      }
    }
    const float SD = 0.30;                                     // (how deep the shelves down the sides are)

    #if SHOP_ROOM > 1
    // strips hanging in the opening: sachets over a provisions counter, clothes, sandals and bags
    float hs = kind < 0.5 ? 0.0 : abs(kind - 3.0) < 0.5 ? 1.0 : abs(kind - 4.0) < 0.5 ? 2.0 : -1.0;
    if (mid && hs > -0.5) {
      float t = -0.22 / d.z;
      vec3 h = o + d * t;
      float y = op.w + 0.06 - h.y;                               // (down from the wire)
      float cw = abs(hs - 1.0) < 0.5 ? 0.6 : 0.3, c = floor(h.x / cw);
      float k = shHash(vec2(c + 19.0, seed));
      if (y > 0.0 && y < 0.79 && h.x > op.x - 0.1 && h.x < op.y + 0.1 && k < shop.y * (hs == 1.0 ? 0.6 : 0.75) * few) {
        foot = px * (1.0 + t / dist);
        float nc = 1.2 / cw;
        vec2 uv = vec2((h.x / cw - c + floor(fract(k * 91.7) * nc)) / nc, (hs * 0.8 + y) / 2.4);
        vec4 g = textureGrad(uShopC, vec3(uv, 9.0), vec2(foot / (1.2 * max(-d.z, 0.2)), 0.0), vec2(0.0, foot / 2.4));
        if (hs == 1.0) g.rgb *= 0.68 + 0.32 * cos(6.2832 * (fract(k * 37.7) + vec3(0.0, 0.33, 0.67)));       // (shirts in other colours)
        if (g.a > 0.06) return g.rgb * (shLight(h, vec3(0.0, 0.0, 1.0), op, room, sunD, sunK, lamp, 0.02) * 0.8 + uShopSky * 0.12) * 0.3183;
      }
    }
    #endif

    // the end of the shelves down a side, where the opening is wider than the way between them
    {
      float x = p.x - d.x * 0.2 / d.z;
      if ((x < SD || x > room.x - SD) && p.y < 2.4) {
        vec3 c = kind < 0.5 ? vec3(0.5, 0.42, 0.29) : kind > 4.5 ? vec3(0.26, 0.17, 0.08) : vec3(0.62, 0.6, 0.55);
        return c * (shLight(vec3(x, p.y, -0.35), vec3(0.0, 0.0, 1.0), op, room, sunD, sunK, lamp, 0.02) * 0.6 + uShopSky * 0.2) * 0.3183;
      }
    }

    // the counter across the shop, a way past it at one end; what stands on it
    float tHit = 1e3;
    float ch = kind < 0.5 ? 0.98 : kind < 1.5 ? 0.94 : kind < 2.5 ? 0.96 : 0.0;
    float cz = 0.62 + 0.3 * shHash(vec2(seed, 2.0));
    bool onCounter = false;
    vec3 cn = vec3(0.0, 0.0, 1.0);
    vec2 cx = fract(seed * 0.37) < 0.5 ? vec2(0.0, room.x - 0.95) : vec2(0.95, room.x);
    if (ch > 0.0) {
      float t = -cz / d.z;
      vec3 h = o + d * t;
      if (h.x > cx.x && h.x < cx.y) {
        if (h.y < ch && h.y > 0.0) { tHit = t; onCounter = true; }
        else if (h.y >= ch && d.y < 0.0) {
          float t2 = (ch - p.y) / d.y, z = -d.z * t2;
          if (z < cz + 0.55) { tHit = t2; onCounter = true; cn = vec3(0.0, 1.0, 0.0); }
        }
        #if SHOP_ROOM > 1
        float tg = -(cz + 0.1) / d.z;
        vec3 g = o + d * tg;
        float c = floor(g.x / 0.3), k = shHash(vec2(c + 71.0, seed));
        if (mid && g.y > ch && g.y < ch + 0.395 && k < shop.y * 0.8 * few
            && c * 0.3 > max(cx.x, SD) - 0.01 && c * 0.3 + 0.3 < min(cx.y, room.x - SD) + 0.01) {      // (whole places, clear of the shelves)
          foot = px * (1.0 + tg / dist);
          float cs = kind < 0.5 ? step(0.5, fract(k * 41.3)) : kind < 1.5 ? 2.0 : 3.0;
          vec2 uv = vec2((g.x / 0.3 - c + floor(fract(k * 91.7) * 4.0)) * 0.25, (cs * 0.4 + 0.4 - (g.y - ch)) / 2.4);
          vec4 q = textureGrad(uShopC, vec3(uv, 8.0), vec2(foot / (1.2 * max(-d.z, 0.2)), 0.0), vec2(0.0, foot / 2.4));
          if (q.a > 0.06) return q.rgb * shLight(g, vec3(0.0, 0.0, 1.0), op, room, sunD, sunK, lamp, 0.03) * 0.3183;
        }
        #endif
      }
    }

    // the room inside its shelves: which wall, floor or ceiling the ray meets
    vec2 ox = clamp(o.xx, SD + 1e-3, room.x - SD - 1e-3);
    float tx = (d.x > 0.0 ? room.x - SD - ox.x : SD - ox.x) / d.x, ty = (d.y > 0.0 ? room.y - p.y : -p.y) / d.y;
    float tz = -(room.z - SD) / d.z;
    float t = min(tx, min(ty, tz));
    // (the pictures' own back walls: an empty place is the same wall)
    vec3 wallC = kind < 0.5 ? vec3(0.47, 0.48, 0.43) : kind < 1.5 ? vec3(0.5, 0.49, 0.44) : kind < 2.5 ? vec3(0.47, 0.44, 0.46) : kind < 3.5 ? vec3(0.43, 0.41, 0.35) : kind < 4.5 ? vec3(0.46, 0.43, 0.38) : vec3(0.16, 0.14, 0.1);
    if (tHit < t) {
      vec3 h = o + d * tHit;
      vec3 c = kind > 0.5 && kind < 1.5 ? vec3(0.10, 0.12, 0.13) : mix(vec3(0.30, 0.17, 0.09), vec3(0.2, 0.32, 0.36), step(0.5, fract(seed * 0.71)));
      if (cn.y < 0.5) {
        float g = abs(fract((h.x - cx.x) / 0.6) - 0.5) * 0.6;      // (its panels' joints; its top's edge)
        c *= 1.0 - 0.45 * (1.0 - smoothstep(0.003, 0.005 + foot, g)) * (1.0 - smoothstep(0.01, 0.03, foot));
        c = mix(c, vec3(0.45, 0.4, 0.32), step(ch - 0.04, h.y));
        c *= 0.55 + 0.45 * smoothstep(0.0, 0.35, h.y);
      } else c = vec3(0.4, 0.36, 0.3);
      return c * shLight(h, cn, op, room, sunD, sunK, lamp, 0.03) * 0.3183;
    }
    vec3 h = o + d * t;
    h.x = t == tx ? (d.x > 0.0 ? room.x - SD : SD) : h.x;
    foot = px * (1.0 + t / dist);
    vec3 n;
    if (t == ty) {
      // the ceiling and its tube; the floor, tiled, dark where the shelves stand
      n = vec3(0.0, d.y > 0.0 ? -1.0 : 1.0, 0.0);
      vec3 c = vec3(0.66, 0.65, 0.6);
      float e = min(min(h.x - SD, room.x - SD - h.x), room.z - SD + h.z);
      if (d.y > 0.0) {
        vec2 q = abs(vec2(h.x - 0.5 * room.x, h.z + 0.45 * room.z)) - (hl < 0.62 ? vec2(0.6, 0.02) : vec2(0.045));
        float on = 1.0 - smoothstep(-foot, foot + 0.004, max(q.x, q.y));
        return c * (0.35 + 0.65 * smoothstep(0.0, 0.8, e)) * shLight(h, n, op, room, sunD, 0.0, lamp, 0.1) * 0.3183 + lamp * on * 3.0;
      }
      vec2 g = abs(fract(h.xz / 0.4) - 0.5);
      foot /= max(-d.y, 0.05);
      c = mix(vec3(0.36, 0.32, 0.28), vec3(0.5, 0.49, 0.46), shHash(vec2(seed, 4.0)));
      c *= 1.0 - 0.35 * smoothstep(0.49 - foot, 0.5, max(g.x, g.y)) * (1.0 - smoothstep(0.015, 0.045, foot));
      return c * (0.3 + 0.7 * smoothstep(0.0, 0.7, e)) * shLight(h, n, op, room, sunD, sunK, lamp, 0.03) * 0.3183;
    }
    // a wall: \`s\` along it, \`dv\` the ray in its frame (along, up, into the shelf)
    bool side = t == tx;
    float wi = side ? (d.x > 0.0 ? 2.0 : 1.0) : 0.0;
    float s = side ? (d.x > 0.0 ? h.z + room.z : -h.z) : h.x;
    vec3 dv = side ? vec3(d.x > 0.0 ? d.z : -d.z, d.y, abs(d.x)) : vec3(d.x, d.y, -d.z);
    n = side ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
    if (h.y > 2.4) return vec3(0.52, 0.51, 0.46) * shLight(h, n, op, room, sunD, sunK, lamp, 0.03) * (0.7 + 0.3 * smoothstep(2.4, 2.7, h.y)) * 0.3183;

    float rows = kind < 0.5 ? 7.0 : kind < 2.5 ? 8.0 : kind < 3.5 ? 2.0 : kind < 4.5 ? 11.0 : 7.0;
    float cw = abs(kind - 3.0) < 0.5 ? 0.6 : 0.3, cells = 1.2 / cw;
    // (how deep the goods' wall is, and where the boards begin)
    float back = kind > 0.5 && kind < 1.5 ? 0.12 : 0.29, bf = abs(kind - 4.0) < 0.5 ? 0.115 : 0.0;
    vec3 boardC = kind < 0.5 ? vec3(0.5, 0.42, 0.29) : kind > 4.5 ? vec3(0.26, 0.17, 0.08) : vec3(0.75, 0.72, 0.66);
    float hr = 2.4 / rows, v = (2.4 - h.y) / hr, r = min(floor(v), rows - 1.0);
    float e = kind < 1.5 && kind > 0.5 ? 0.075 : abs(kind - 3.0) < 0.5 ? 0.1 : kind > 3.5 && kind < 4.5 ? 0.17 : 0.035;       // (far: one flat picture, this far in)
    float board = 0.0;
    vec2 q = vec2(s, v - r);                                  // (along the wall; down the row 0..1)
    // (seen along the wall the goods slide no further than 0.75 of their depth: three looks cannot follow more)
    vec3 step1 = vec3(vec2(dv.x, -dv.y / hr) * min(1.0 / max(dv.z, 1e-3), 0.75 / max(length(dv.xy), 1e-3)), 1.0);
    float eB = 1e3;                                           // (where the ray meets a board above or below)
    if (rows > 2.5) eB = max(step1.y > 1e-3 ? (1.0 - BT / hr - q.y) / step1.y : step1.y < -1e-3 ? -q.y / step1.y : 1e3, step(1e-4, bf) * (bf + 0.02));
    bool lip = rows > 2.5 && bf < 1e-4 && q.y > 1.0 - BT / hr;     // (a board's own front edge)
    float eM = lip ? 0.0 : min(back, eB);
    vec4 cell = shCell(floor(s / cw), r, wi, kind, rows, cells, shop.y, seed);
    #if SHOP_ROOM > 1
    if (near > 0.0 && !lip && abs(kind - 4.0) > 0.5) {        // (shoes stand all as far in: looking for each one's depth from the side tears it)
      // three looks at the depth of what is there, the last drawn between the two before
      float lod = max(log2(foot * 426.7), 0.0) + 0.5, e0 = 0.0, g0 = 0.0, g1;
      float e1 = min(0.06, eM);
      vec2 a;
      #define SH_AT(E) a = q + step1.xy * (E); a.y = clamp(a.y, 0.004, 0.996); cell = shCell(floor(a.x / cw), r, wi, kind, rows, cells, shop.y, seed); \\
        g1 = cell.w > 0.5 ? (1.0 - textureLod(uShopC, vec3(cell.x + fract(a.x / cw) / cells, cell.y + a.y / rows, cell.z), lod).a) * 0.30 : back; g1 = min(g1, back) - (E);
      SH_AT(e1)
      if (g1 > 0.0) {
        e0 = e1; g0 = g1; e1 = min(e1 + max(g1, 0.03) * 0.8, eM);
        SH_AT(e1)
        if (g1 > 0.0) { e0 = e1; g0 = g1; e1 = min(e1 + max(g1, 0.03), eM); SH_AT(e1) }
        else { float em = mix(e0, e1, g0 / max(g0 - g1, 1e-4)); e1 = em; SH_AT(e1) }
      } else { float em = e1 * 0.5; SH_AT(em) e1 = g1 > 0.0 ? mix(em, e1, 0.5) : em * 0.5; }
      // (clothes seen along their wall lie flat again: their thin edges tear)
      e = mix(min(e, eM), e1, near * (rows < 2.5 ? smoothstep(0.7, 0.95, dv.z) : 1.0));
    } else
    #endif
    e = min(e, eM);
    board = lip ? 0.0 : step(eB - 1e-4, e) * step(bf, e);
    q += step1.xy * e;
    q.y = clamp(q.y, 0.004, 0.996);
    cell = shCell(floor(q.x / cw), r, wi, kind, rows, cells, shop.y, seed);
    h -= n * e;
    vec3 E = shLight(h + n * 0.25, n, op, room, sunD, sunK, lamp, 0.03);
    if (board > 0.5) {
      // a board's top or underside, darker the further in
      vec3 bn = vec3(0.0, step1.y > 0.0 ? 1.0 : -1.0, 0.0);
      return boardC * E * (step1.y > 0.0 ? 0.62 : 0.3) * (1.0 - 2.2 * e) * 0.3183;
    }
    if (cell.w < 0.5) {
      // an empty place: the wall behind, the shelf's front
      float bd = rows > 2.5 ? smoothstep(1.0 - BT / hr - foot / hr, 1.0 - BT / hr + foot / hr, q.y) : 0.0;
      float o2 = rows < 2.5 ? 0.95 : kind > 0.5 && kind < 1.5 ? 0.8 + 0.2 * q.y : 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.4, q.y)) - 0.55 * smoothstep(0.5, 1.0, q.y);
      return mix(wallC * o2, boardC, bd * (1.0 - smoothstep(0.02, 0.05, foot))) * E * 0.3183;
    }
    vec2 uv = vec2(cell.x + clamp(fract(q.x / cw), 0.006, 0.994) / cells, cell.y + q.y / rows);
    float gx = foot / (1.2 * max(dv.z, 0.12)), gy = foot / 2.4;
    vec3 c = textureGrad(uShopC, vec3(uv, cell.z), vec2(gx, 0.0), vec2(0.0, gy)).rgb;
    #if SHOP_ROOM > 1
    if (near > 0.0) {
      // its own shape in the light that reaches it, and the glint of tin and wrapping
      vec3 m = textureGrad(uShopN, vec3(uv, cell.z), vec2(gx, 0.0), vec2(0.0, gy)).xyz;
      vec2 b = m.xy * 2.0 - 1.0;
      float bz = sqrt(max(1.0 - dot(b, b), 0.04));
      vec3 N = side ? vec3(n.x * bz, b.y, -n.x * b.x) : vec3(b, bz);
      vec3 L = normalize(mix(vec3(0.5 * room.x, 1.5, 0.0), vec3(0.5 * room.x, room.y, -0.45 * room.z), night) - h);
      c *= mix(1.0, (0.35 + 0.65 * max(dot(N, L), 0.0)) / (0.35 + 0.65 * max(dot(n, L), 0.15)), near * 0.8);
      float sp = max(dot(reflect(d, N), L), 0.0), k = 1.0 - m.z;
      sp *= sp; sp *= sp; sp *= sp; sp *= sp;
      c += near * k * k * sp * 0.9;
    }
    #endif
    return c * E * 0.3183;
  }
`.replaceAll('BT', '0.022');

/** the kinds' mean colours (pictures.py prints them), linear */
const MEAN: readonly [number, number, number][] = [[0.361, 0.287, 0.218], [0.41, 0.36, 0.335], [0.304, 0.253, 0.246], [0.282, 0.236, 0.206], [0.381, 0.344, 0.306], [0.228, 0.154, 0.109]];
export const SHOP_ROOM_GLSL = MEAN.reduce((s, c, k) => s.replace(`KMEAN${k}`, c.map((x) => x.toFixed(3)).join(', ')), SHOP_STOCK_GLSL);
