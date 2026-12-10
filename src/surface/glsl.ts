// Concrete that has aged, in the shader: the one chunk every material that draws the library's concrete includes (the
// bridges' own program, src/surface/material.ts; next the landmarks' concrete and the model editor's preview). It reads a
// look (src/surface/look.ts packConcrete: twelve bytes) and where the pixel is on its object (metres over the ground
// under it, metres under the top of its face), and gives the albedo, roughness, occlusion and normal.
//
// What it lays, in order (each fades out where it can no longer be seen, and is not fetched there):
//   the base scan, anti-tiled (src/render/antiTile.ts) on the face's own axes, its brightness set by age and tone;
//   a broad patchiness across the face (pours, repairs, sun), from the noise the roads read;
//   grime into the scan's hollows;
//   on upright faces: the dark runs, white leaching and rust bled from the steel, as the library's leaks layer has them
//     (columns of it, each shifted its own way, read from the face's top edge down and running out further with age);
//   under soffits: damp stains;
//   algae or moss from the foot, the top or both, reaching so far with a ragged edge, into the hollows first; on the
//     tops of caps and ledges in patches;
//   the red earth thrown up the foot;
//   joints along upright faces;
//   cracks and spalls (to the rebar), the library's stamps, one in some cells of a grid fixed to the world: which cells
//     by the look's amounts, which stamp, its size, turn and mirror by the cell's hash.
//
// Inputs (the including shader declares them): the library's arrays uCA (albedo, sRGB), uCN (normal: x, y, height),
// uCO (occlusion, roughness, grime or a stamp's mask); uCMean[5] (each base kind's mean albedo, linear, and its
// luminance); uWearNoise (the roads' four value noises, src/render/wearNoise.ts) through nz4; uFade (src/render/fade.ts);
// ANTI_TILE_GLSL and FADE_GLSL before it.
import { AT_CELL } from '../render/antiTile';

/** the library's base kinds' tile sizes (m), as conc.json has them (pipeline concrete.py LAYERS), in kind order */
export const CONC_METRES = [0.6, 0.55, 2.0, 2.4, 1.6];

export const CONC_GLSL = /* glsl */ `
  float concH(ivec2 c, int salt) { return float(atH(c + ivec2(salt * 7919, salt * 104729)) & 0xffffu) * (1.0 / 65535.0); }
  // how much of a mask shows for an amount: the strongest of it first, all of it at 1
  float concRank(float m, float amt) { return clamp((m - (1.0 - amt) * 0.62) * 3.0, 0.0, 1.0) * smoothstep(0.0, 0.12, amt); }
  // a footprint seen edge-on longer than the filtering's 4 samples cover (a soffit or a deck's side from below and
  // along it): widened across to a quarter of its length, so the 4 cover it and it does not shimmer as the view moves
  void concGrad(inout vec2 dx, inout vec2 dy) {
    float a2 = dot(dx, dx), b2 = dot(dy, dy), ar = abs(dx.x * dy.y - dx.y * dy.x);
    if (a2 >= b2) { if (a2 > 4.0 * ar) dy = vec2(-dx.y, dx.x) * 0.25; }
    else if (b2 > 4.0 * ar) dx = vec2(-dy.y, dy.x) * 0.25;
  }
  float concMetres(float k) { return k < 0.5 ? ${CONC_METRES[0].toFixed(2)} : k < 1.5 ? ${CONC_METRES[1].toFixed(2)} : k < 2.5 ? ${CONC_METRES[2].toFixed(2)} : k < 3.5 ? ${CONC_METRES[3].toFixed(2)} : ${CONC_METRES[4].toFixed(2)}; }
  // a stamp of the library (layer L: four in its quarters) at p (m on the face) in cells of size cs, in a share of the
  // cells; its size between s0 and s1 (m). Returns the stamp's uv in the layer (x < 0: none here) and its mirror
  vec3 concStamp(vec2 p, float cs, float share, float s0, float s1, int salt, out vec2 fl) {
    vec2 cp = p / cs; ivec2 ci = ivec2(floor(cp)); vec2 cf = cp - floor(cp);
    fl = vec2(1.0);
    if (concH(ci, salt) >= share) return vec3(-1.0);
    float sz = mix(s0, s1, concH(ci, salt + 1)) / cs;
    vec2 off = vec2(concH(ci, salt + 2), concH(ci, salt + 3)) * max(1.0 - sz, 0.0);
    vec2 l = (cf - off) / sz;
    if (l.x < 0.0 || l.y < 0.0 || l.x > 1.0 || l.y > 1.0) return vec3(-1.0);
    float q = floor(concH(ci, salt + 4) * 3.999);
    fl = vec2(concH(ci, salt + 5) < 0.5 ? -1.0 : 1.0, 1.0);
    if (fl.x < 0.0) l.x = 1.0 - l.x;
    return vec3((l + vec2(mod(q, 2.0), floor(q * 0.5))) * 0.5, sz * cs);
  }

  // the look (0..255 each), the place (metres on the face from the floating origin, the origin's own part, the face's
  // axes in the world), metres over the ground and under the face's top, the world normal (flat), the distance, the
  // pixel's size (m). Out: albedo (linear), roughness, occlusion, the normal's slope along (U, V)
  void concSurface(vec4 la, vec4 lb, vec4 lc, vec2 pR, vec2 pO, vec2 hh, vec3 nW, bool up, bool down, float dist, float px,
                   float fm, out vec3 alb, out float rough, out float ao, out vec2 slope) {
    float kind = mod(la.x, 16.0), gk = mod(floor(la.x / 16.0), 4.0), gf = floor(la.x / 64.0);
    float age = la.y / 255.0, grime = la.z / 255.0, tone = (la.w - 128.0) / 127.0;
    float runs = lb.x / 255.0, leach = lb.y / 255.0, rust = lb.z / 255.0, growth = lb.w / 255.0;
    float reach = max(lc.x / 20.0, 0.05), splash = lc.y / 255.0, cracks = mod(lc.z, 16.0) / 15.0, spalls = floor(lc.z / 16.0) / 15.0, joints = lc.w / 10.0;
    bool side = !up && !down;
    vec2 fw = pR + pO;                                         // metres on the face, the world's
    // ---- the base scan
    vec4 mean = uCMean[int(kind)];
    vec3 base = mean.rgb; float hgt = 0.5, scanGrime = 0.3;
    rough = 0.86; ao = 0.94; slope = vec2(0.0);
    float nearB = fadeK(uFade[FADE_CONC], dist, fm);
    float m = concMetres(kind);
    vec2 uv = pR / m + fract(pO / m), wuv = fw / m;
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    concGrad(dx, dy);
    if (nearB > 0.0) {
      // (turned only where the scan has no up: on tops and soffits, and not a scan with a grain (the boards', the
      // precast's trowel, the wall's panels: turned cell by cell they swirl like fur); an upright face keeps its pours'
      // lines level and its pores' drips down)
      bool turn = !side && kind < 2.0;
      AtS at = atAt(atHex(wuv * ${(1 / AT_CELL).toFixed(4)}), uv, floor(wuv - uv + 0.5), turn);
      vec3 a; AT_ALB(a, at, uCA, kind, dx, dy);
      vec4 n4, o4;
      if (px < 0.03) { AT_NRM3(n4, at, uCN, kind, dx, dy); AT_TEX3(o4, at, uCO, kind, dx, dy); }
      else { AT_NRM1(n4, at, uCN, kind, dx, dy); AT_TEX1(o4, at, uCO, kind, dx, dy); }
      // (the formwork's and the precast's normals were made from their colour, a fine grain that sparkles in the sky's
      // light at full strength, and reads as scales where the sun skims a face: theirs at a fifth, the scanned ones' as
      // they are)
      float relief = kind == 2.0 || kind == 3.0 ? 0.22 : 0.85;
      base = mix(base, a, nearB); slope = n4.xy * (nearB * relief); hgt = mix(0.5, n4.z, nearB);
      ao = mix(ao, o4.r, nearB); rough = mix(rough, o4.g, nearB); scanGrime = mix(scanGrime, o4.b, nearB);
    }
    // its brightness: new concrete pale, old darker, and the tone set (the kinds' own hues kept)
    float target = mix(0.34, 0.2, age) * (1.0 + tone * 0.4);
    base *= target / max(mean.a, 0.02);
    // ---- broad patches across the face (a few metres and a few tens), and the years' greying
    float mac = nz4(fw * 0.09, 17).r * 0.6 + nz4(fw * 0.021, 19).g * 0.4;
    base *= 0.82 + 0.36 * mac;
    base = mix(base, base * vec3(0.93, 0.92, 0.9), age);
    // ---- grime into the hollows (and the scan's own dirt)
    // (mostly broad, in patches a metre or two across: into the pores only a little, or the pores sparkle)
    float gBroad = nz4(fw * 0.35, 59).b;
    base *= 1.0 - grime * (0.1 + 0.14 * clamp(1.0 - hgt * 1.4, 0.0, 1.0) + 0.2 * scanGrime + 0.3 * gBroad);
    vec4 nb = nz4(fw * 0.6, 23);                               // ragged edges, at half a metre
    float nearF = fadeK(uFade[FADE_CONC_FINE], dist, fm);
    // ---- runs, leaching and rust from the face's top edge (the leaks layer: R runs, G leaching, B rust)
    if (side && runs + leach + rust > 0.0) {
      // (a new face's runs a metre or two under its edge; forty years' down a whole pier)
      float runLen = 1.5 + age * 9.0;
      float k = 1.0 - smoothstep(runLen * 0.5, runLen, hh.y);
      if (k > 0.0) {
        // columns half a tile wide (the tile 3.2 m across), each the layer shifted its own way, blended where two meet
        float cx = fw.x / 1.6, ci = floor(cx), cf = cx - ci;
        // (the layer's height stretched over the runs' length: longer runs on older concrete)
        float vy = clamp(hh.y / runLen, 0.0, 0.999);
        vec2 gx = vec2(dFdx(fw.x) / 3.2, dFdx(hh.y) / runLen), gy = vec2(dFdy(fw.x) / 3.2, dFdy(hh.y) / runLen);
        float w2 = smoothstep(0.3, 0.7, cf);
        vec3 lk = vec3(0.0);
        if (w2 < 1.0) lk += (1.0 - w2) * textureGrad(uCA, vec3(fw.x / 3.2 + concH(ivec2(int(ci), 3), 31), vy, 8.0), gx, gy).rgb;
        if (w2 > 0.0) lk += w2 * textureGrad(uCA, vec3(fw.x / 3.2 + concH(ivec2(int(ci) + 1, 3), 31), vy, 8.0), gx, gy).rgb;
        // (a broad noise thins them out along the face, so they gather where the water does)
        float gather = smoothstep(0.25, 0.7, nz4(vec2(fw.x * 0.18, 0.0), 29).b);
        // (the layer's runs are bars a column wide: split into streaks a few centimetres to a hand across, each of its own
        // length, and softer at their edges than a rank's cut, or a short face under a ledge read as a row of dark blocks)
        vec4 sk = nz4(vec2(fw.x * 6.0, hh.y * 0.15 + fw.x * 0.41), 33);
        float streak = smoothstep(0.35, 0.75, sk.r) * (1.0 - smoothstep(0.4, 1.0, vy * (0.6 + sk.g)));
        float rr = runs * (0.5 + 0.7 * gather);
        float r = clamp((lk.r - (1.0 - rr) * 0.62) * 1.6, 0.0, 1.0) * smoothstep(0.0, 0.12, rr) * streak * k;
        float l = concRank(lk.g, leach) * k;
        float rs = concRank(lk.b, rust * (0.4 + 0.8 * gather)) * k * (0.4 + 0.6 * streak);
        base *= mix(vec3(1.0), vec3(0.5, 0.48, 0.45), r * 0.8);
        base = mix(base, vec3(0.62, 0.61, 0.58), l * 0.6);
        base = mix(base, vec3(0.2, 0.075, 0.025), rs * 0.8);
        rough = mix(rough, 0.97, l * 0.5);
      }
    }
    // ---- under a soffit: damp in broad stains
    if (down) {
      float st = smoothstep(0.45, 0.75, nz4(fw * 0.15, 37).r * 0.7 + nb.g * 0.3);
      base *= 1.0 - st * (0.15 + 0.4 * grime);
    }
    // ---- algae and moss: from the foot, the top or both; on ledges and caps' tops in patches
    float zone = 0.0, rg = reach * (0.7 + 0.6 * nb.r);
    if (gf != 1.0) zone = max(zone, 1.0 - smoothstep(rg * 0.35, rg, hh.x));
    if (gf >= 1.0) zone = max(zone, 1.0 - smoothstep(rg * 0.35, rg, hh.y));
    if (up) zone = max(zone, smoothstep(0.45, 0.75, nz4(fw * 0.4, 41).g) * 0.8);
    if (down) zone *= 0.3;
    // (in patches a metre or two across and their specks, into the hollows first: a broad fill read as paint)
    // (the amount shows that share of the patches, the hollows first: concRank's way)
    float gPatch = nz4(fw * 0.55, 47).r * 0.5 + nz4(fw * 2.3, 49).g * 0.2 + nb.b * 0.1 + (1.0 - hgt) * 0.2;
    float gm = clamp((gPatch - (1.0 - growth * zone) * 0.75) * 3.5, 0.0, 1.0) * smoothstep(0.0, 0.1, growth * zone);
    if (gm > 0.004) {
      // (mixed: algae and moss in patches a few metres across, their meeting ragged and blended over a hand or two, not cut
      // straight; both read only along it)
      float mw = gk < 0.5 ? 0.0 : gk < 1.5 ? 1.0 : smoothstep(0.42, 0.58, nz4(fw * 0.25, 43).a + (nb.r - 0.5) * 0.16 + (hgt - 0.5) * 0.1);
      float moss = step(0.5, mw), L = 5.0 + moss, mo = moss > 0.5 ? 1.0 - mw : mw;
      if (nearF > 0.0) {
        float gmt = mix(0.45, 0.6, moss);
        vec2 guv = pR / gmt + fract(pO / gmt), gw = fw / gmt;
        AtS ga = atAt(atHex(gw * ${(1 / AT_CELL).toFixed(4)}), guv, floor(gw - guv + 0.5), true);
        vec2 gdx = dFdx(guv), gdy = dFdy(guv);
        concGrad(gdx, gdy);
        vec3 gA; AT_ALB(gA, ga, uCA, L, gdx, gdy);
        if (mo > 0.0) { vec3 gB; AT_ALB(gB, ga, uCA, 11.0 - L, gdx, gdy); gA = mix(gA, gB, mo); }
        vec4 gN, gO; AT_NRM1(gN, ga, uCN, L, gdx, gdy); AT_TEX1(gO, ga, uCO, L, gdx, gdy);
        gA = mix(mix(textureLod(uCA, vec3(0.5, 0.5, L), 16.0).rgb, textureLod(uCA, vec3(0.5, 0.5, 11.0 - L), 16.0).rgb, mo), gA, nearF);
        gA = mix(vec3(dot(gA, vec3(0.2126, 0.7152, 0.0722))), gA, 0.7);         // (the scan's moss is greener than a wall's)
        base = mix(base, gA, gm); slope = mix(slope, gN.xy * nearF, gm);
        rough = mix(rough, gO.g, gm); ao = mix(ao, gO.r, gm * nearF);
      } else {
        base = mix(base, mix(textureLod(uCA, vec3(0.5, 0.5, L), 16.0).rgb, textureLod(uCA, vec3(0.5, 0.5, 11.0 - L), 16.0).rgb, mo), gm);
        rough = mix(rough, 0.65, gm);
      }
    }
    // ---- the red earth thrown up the foot
    if (side && splash > 0.0) {
      float sp = splash * (1.0 - smoothstep(0.05, (0.15 + 0.5 * splash) * (0.6 + 0.8 * nb.a), hh.x));
      base = mix(base, base * vec3(1.08, 0.66, 0.46), sp * 0.85);
    }
    // ---- joints along upright faces (12 mm wide; gone once they are under half a pixel)
    if (side && joints > 0.0) {
      float d = abs(fract(fw.x / joints + 0.5) - 0.5) * joints;
      float jw = (1.0 - smoothstep(0.006, 0.006 + px, d)) * (1.0 - smoothstep(0.012, 0.04, px));
      base *= 1.0 - 0.55 * jw; ao *= 1.0 - 0.4 * jw;
      slope.x += jw * sign(fract(fw.x / joints + 0.5) - 0.5) * 0.8;
    }
    // ---- cracks and spalls, the library's stamps in some cells of grids fixed to the world
    float nearS = fadeK(uFade[FADE_CONC_STAMPS], dist, fm);
    if (nearS > 0.0 && cracks > 0.0) {
      vec2 fl; vec3 st = concStamp(fw, 2.6, cracks * 0.55, 0.9, 2.2, 51, fl);
      if (st.x >= 0.0) {
        vec2 sdx = dFdx(fw) / (st.z * 2.0) * vec2(fl.x, 1.0), sdy = dFdy(fw) / (st.z * 2.0) * vec2(fl.x, 1.0);
        // (over a floor: the occlusion array's compression leaves a little noise in its blue)
        // (a crack a few millimetres wide: sharp only while a pixel is under a centimetre or so; further off its filtered
        // mask as it is, thinner and paler, or the stamps read as black lines drawn on from across the road)
        float cr = textureGrad(uCO, vec3(st.xy, 9.0), sdx, sdy).b;
        float cm = mix(cr * 0.55, smoothstep(0.2, 0.6, cr), 1.0 - smoothstep(0.004, 0.02, px)) * nearS;
        vec2 cn = (textureGrad(uCN, vec3(st.xy, 9.0), sdx, sdy).xy * 2.0 - 1.0) * fl;
        base *= 1.0 - 0.6 * cm; ao *= 1.0 - 0.45 * cm;
        base = mix(base, vec3(0.62, 0.61, 0.58), cm * leach * 0.6);
        slope += cn * nearS;
      }
    }
    if (nearS > 0.0 && spalls > 0.0) {
      vec2 fl; vec3 st = concStamp(fw + 0.37, 1.5, spalls * 0.3, 0.3, 0.75, 61, fl);
      if (st.x >= 0.0) {
        vec2 sdx = dFdx(fw) / (st.z * 2.0) * vec2(fl.x, 1.0), sdy = dFdy(fw) / (st.z * 2.0) * vec2(fl.x, 1.0);
        vec4 so = textureGrad(uCO, vec3(st.xy, 10.0), sdx, sdy);
        float sm = smoothstep(0.06, 0.4, so.b) * nearS;
        if (sm > 0.0) {
          vec3 sa = textureGrad(uCA, vec3(st.xy, 10.0), sdx, sdy).rgb;
          vec2 sn = (textureGrad(uCN, vec3(st.xy, 10.0), sdx, sdy).xy * 2.0 - 1.0) * fl;
          // (the broken concrete and its rebar at the face's own brightness)
          base = mix(base, sa * (target / 0.3), sm);
          slope = mix(slope, sn, sm); rough = mix(rough, so.g, sm); ao = mix(ao, so.r, sm);
        }
      }
    }
    alb = base;
    // (concrete is never glossy: a scan's smoother spots glinted in the sky's light as a sparkle)
    rough = clamp(mix(rough, rough + 0.06, age), 0.72, 1.0);
  }
`;
