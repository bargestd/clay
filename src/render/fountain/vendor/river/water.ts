// A river's water: one material for all of them (its settings are uniforms), drawn in chunks the frustum culls.
// Per pixel: its waves (waves.ts) at three sizes: undulations that stand over the bed, ripples and (near) wavelets
// that ride downstream (two phases half a period apart, crossfaded so they never stretch), steeper where the river
// churns; each with the variance of what is too fine for the pixel, so the light of far ripples is kept. Standing
// waves and boils from the river's baked field (rocks, the feet of falls). What it mirrors: the land round it, found
// by walking the mirrored ray through the frame's copy, else the sky's probe; by Fresnel, less where it is rough.
// The sun's glitter from the slopes themselves (a narrow lobe on the waves you can see, widened by those you cannot,
// which twinkle). The bed seen through it, bent, coloured by the water it crosses (Beer-Lambert, the river's tint and
// clarity) and veiled only by what is suspended in it. Foam from three plates (lace locked to the water, sheets
// stretched along the flow, a dense raft that churns) picked and eroded by how much foam there is, as Clay's sea
// does; and a soft shore where the water thins over the bank. From below: Snell's window (the world above, bent,
// within 48.6 degrees of straight up; outside it the water's own colour, totally reflected).
// Foam is bubbles (bubbles.ts); the water's edge laps (shore.ts); the flow bends round rocks (the second field); and
// where falls land its flow, foam, air and waves are simulated (plunge.ts).
// Cost: its pixels once; 4 field, 2 noise, 4 to 6 waves, 2 refraction, 1 probe, 1 to 4 shadow, 8 foam where there
// is any, 4 more where a fall's foot churns, 2 to 4 of the simulation; and the mirrored ray's steps
// (Quality.waterMirror: none on Low).
import * as THREE from 'three';
import { DEFAULT_SETTINGS, TINTS, type RiverSettings } from './model';
import { FLOW_RANGE, RING_RANGE, ROCK_FOAM, type ChunkOut, type PlungeOut, type RiverOut } from './build';
import { SHORE_GLSL } from './shore';
import type { PlungeSlot } from './plunge';

// the plunge pools' old simulation (plunge.ts) shows (1), or is off (0: `Quality.waterSimOn`; the particle fluid in
// fluid.ts is the moving water at the main fall's foot). Off, nothing of it reaches the water: not its waves (the
// mesh's rise and folds, the slopes, the hollows, the ruffling), not its flow, foam or air; nor the surge at a fall's
// foot, nor the baked rings or churn inside its squares. The water there is flat, with the foam baked at the foot
const SIM_ON = /* glsl */ `
  uniform float uSimOn;
`;

// rough water: the surface itself heaves in lumps a few metres across that ride the flow and rise and fall, where the
// water is turbulent (rapids, a rock's wake, a fall's foot) or fast; none on a calm reach. The vertices are moved by
// it, and the fragments light the same lumps (their slope from the screen's derivatives, with the field's waves); the
// trash afloat rides them too (trashDraw.ts)
export const ROUGH = /* glsl */ `
  // (the larger the setting, the longer the lumps as well as the higher: big water runs in long heaps, not spikes. A
  // river's own scale, from its setting alone, so the vertices and the fragments find the same lumps)
  float roughN(sampler2D n, vec2 x, vec4 rip2) {
    x /= 1.0 + 0.3 * rip2.y;
    return (texture(n, x * 0.085).r - 0.5) * 2.0 + 0.55 * (texture(n, x * 0.21 + vec2(0.37, 0.61)).g - 0.5) * 2.0;
  }
  // (how high, m: by the water's turbulence and its speed, and the rough-water setting; at most 2.5. The choppiness is
  // the ripples' steepness, not this: the two multiplied threw up spikes metres high)
  float roughA(float turb, float speed, vec4 surf, vec4 rip2) { return min(2.5, rip2.y * (0.025 * turb + 0.1 * smoothstep(1.5, 8.0, speed))); }
  // (fast water is turbulent water: from 1.5 m/s up, more and more of it, all of it past 8)
  float fastK(float speed) { return smoothstep(1.5, 8.0, speed); }
`;

const VERT = /* glsl */ `
  attribute vec4 aFlow;
  attribute vec4 aRiv;
  attribute float aLip;
  // running on into another river's water where it joins it: how faded out, and how much it lies over that water
  attribute vec2 aJoin;
  uniform sampler2D uField;
  uniform sampler2D uField2;
  uniform float uFieldLen;
  uniform float uTime;
  uniform sampler2D uNoise;
  uniform vec4 uSurf;
  uniform vec4 uRipple2;
  ${ROUGH}
  #ifdef PATCH
    uniform sampler2D uSimWA;
    uniform vec4 uSimBoxA;
    uniform sampler2D uSimWB;
    uniform vec4 uSimBoxB;
    uniform vec4 uPlunge;
  #endif
  varying vec3 vWorld; varying float vViewZ; varying vec4 vFlow; varying vec4 vRiv; varying vec2 vBase; varying float vLip;
  varying float vJoin;
  #ifdef OPAQUE
    // ACCRA: a storm drain's sides (build.ts surface(): the left's, the right's)
    attribute vec4 aBankL; attribute vec4 aBankR;
    varying vec4 vBankL; varying vec4 vBankR;
  #endif
  ${SHORE_GLSL}
  ${SIM_ON}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    float still = uSimOn;
    // (where it is on the still water: what the simulation is read by)
    vBase = w.xz;
    // round a fall's foot the surface itself surges (the fragment's waves are shading only): it climbs the banks and
    // the rocks there and falls back
    vec2 fuv = vec2(aRiv.x / uFieldLen, aRiv.y);
    w.y += (0.1 * textureLod(uField, fuv, 0.0).a + 0.035 * textureLod(uField2, fuv, 0.0).a) * heave(w.xz, uTime) * still;
    // rough water heaves (none on the glassy run up to a lip); the two phases are the ripples' (the fragment's)
    {
      float spd = length(aFlow.xy);
      float tv = min(clamp(aFlow.z + textureLod(uField, fuv, 0.0).g * 2.8, 0.0, 4.0) + 1.8 * fastK(spd), 4.0);
      float A = roughA(tv, spd, uSurf, uRipple2) * (1.0 - smoothstep(0.15, 0.95, aLip));
      if (A > 1e-3) {
        float ph = fract(uTime / 2.4 + 0.6 * texture(uNoise, w.xz * 0.011).r), wB = abs(ph * 2.0 - 1.0);
        float wn = inversesqrt(wB * wB + (1.0 - wB) * (1.0 - wB));
        vec2 ra = w.xz - aFlow.xy * ph * 2.4, rb = w.xz - aFlow.xy * fract(ph + 0.5) * 2.4 + vec2(0.37, 0.19);
        w.y += A * ((1.0 - wB) * wn * roughN(uNoise, ra, uRipple2) + wB * wn * roughN(uNoise, rb, uRipple2));
      }
    }
    #ifdef PATCH
      // a simulated plunge pool's own fine mesh: the simulation's surface is its shape. Up and down by its height;
      // and sideways toward each crest (against the slope), which narrows the crests to folds and widens the
      // troughs, as steep water is. Nothing at the square's edge, where it meets the river's own mesh
      {
        vec2 ua = (vBase - uSimBoxA.xy) / uSimBoxA.z, ub = (vBase - uSimBoxB.xy) / uSimBoxB.z;
        vec2 ea = min(ua, 1.0 - ua), eb = min(ub, 1.0 - ub);
        bool inA = min(ea.x, ea.y) >= 0.0 && abs(w.y - uSimBoxA.w) < 1.0;
        vec4 sw = inA ? textureLod(uSimWA, ua, 0.0) : textureLod(uSimWB, ub, 0.0);
        float k = smoothstep(0.0, 0.1, inA ? min(ea.x, ea.y) : min(eb.x, eb.y)) * still;
        w.y += sw.r * k * uPlunge.x;
        w.xz -= clamp(sw.ba, -1.5, 1.5) * (k * 0.16 * uPlunge.x * uPlunge.y);
      }
    #endif
    vWorld = w.xyz; vFlow = aFlow; vRiv = aRiv; vLip = aLip;
    #ifdef OPAQUE
      vBankL = aBankL; vBankR = aBankR; // ACCRA
    #endif
    vec4 mv = viewMatrix * w;
    vViewZ = -mv.z;
    // (over the water of the river it joins, drawn a little nearer the eye, along the line of sight, so it stays
    // where it is on the screen: that river's surface heaves and its waves stand up through this one's, a hand
    // below it, in the squares of its mesh)
    vJoin = aJoin.x;
    gl_Position = projectionMatrix * vec4(mv.xyz * (1.0 - aJoin.y * 0.18 / max(length(mv.xyz), 0.5)), 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uField;
  uniform sampler2D uField2;
  uniform float uFieldLen;
  uniform vec2 uFieldSize;
  uniform sampler2D uFoamTex;
  uniform sampler2D uBub;
  uniform vec4 uPlunge;
  uniform vec4 uFoamSet;
  // the ripples layer by layer (x): undulations, ripples riding the flow, fine wavelets, riffles (0 even, 1 patchy);
  // uRipple2.x the rings at a fall's foot
  uniform vec4 uRipple;
  uniform vec4 uRipple2;
  ${ROUGH}
  varying vec2 vBase;
  #ifdef OPAQUE
    varying vec4 vBankL; varying vec4 vBankR; // ACCRA
  #endif
  ${SIM_ON}
  #ifdef SIM
    uniform sampler2D uSimFA;
    uniform sampler2D uSimWA;
    uniform vec4 uSimBoxA;
    uniform sampler2D uSimFB;
    uniform sampler2D uSimWB;
    uniform vec4 uSimBoxB;
  #endif
  uniform sampler2D uWave;
  uniform sampler2D uNoise;
  uniform mat4 projectionMatrix;
  uniform sampler2D uRefr;
  uniform sampler2D uPrev;
  uniform mat4 uPrevVP;
  uniform vec2 uRes;
  uniform samplerCube uEnv;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uSkyCol;
  uniform vec3 uAbsorb;
  uniform vec3 uScatter;
  // the tint's foam (white on clear water, tan on muddy) and its glass sheet's colour (a lip's brink seen from under)
  uniform vec3 uFoamTint;
  uniform vec3 uSheetTint;
  // the water other rivers of another colour bring in, as it mixes (build.ts bakeDye): its share here a channel each
  // (uDyeN of them), and each one's colour (how it takes light, what it scatters back, its foam)
  uniform sampler2D uField3;
  uniform int uDyeN;
  uniform vec3 uDyeAbs[4], uDyeSca[4], uDyeFoam[4];
  uniform float uSmooth;
  uniform float uFoamAmt;
  // the rocks standing out of it whose foam is drawn here (build.ts rockFoam): x, z, width at the water, the water's
  // speed; the way it runs (x, z), how strongly, how long the foam lasts
  uniform vec4 uRocks[ROCK_FOAM2];
  uniform float uRockN;
  uniform float uClarity;
  uniform float uNight;
  // the surface's settings: ripple length (x), how much they stand up, refraction, reflection; glitter, spark size,
  // milkiness, leaves
  uniform vec4 uSurf;
  uniform vec4 uSurf2;
  #ifdef SHADOWS
    uniform sampler2DShadow uShadow;
    uniform mat4 uShadowMat;
    uniform vec2 uShadowTexel;
  #endif
  varying vec3 vWorld; varying float vViewZ; varying vec4 vFlow; varying vec4 vRiv;
  // the run up to a fall's lip: 0 where it starts (or anywhere else), 1 at the edge the water goes over
  varying float vLip;
  varying float vJoin;

  ${SHORE_GLSL}

  // one layer of bubbles at p: those afloat are the ones whose number the foam's fullness has reached (whole
  // bubbles, never part of one). film: how white the foam is here; tilt: the dome's slope; dome: inside one
  void bubbles(vec2 p, float full, inout float film, inout vec2 tilt, inout float dome) {
    vec4 t = texture(uBub, p);
    float on = smoothstep(0.0, 0.05, full - t.a), f = t.b * on;
    if (f > film) { film = f; tilt = t.rg * 2.0 - 1.0; }
    dome = max(dome, on * smoothstep(0.02, 0.06, t.b));
  }

  // the water's colour over what is under it (bgc, seen through path m of it): it takes the light by its tint and
  // clarity, and what is suspended in it (its milkiness) both hides the bed and sends light back, in its own hue
  vec3 waterOver(vec3 bgc, vec3 ab, vec3 sc, float path, vec3 inLight) {
    vec3 ext = ab * (2.2 / max(uClarity, 0.2)) + 0.22 * uSurf2.z;
    vec3 T = exp(-ext * path);
    vec3 hue = sc / max(max(sc.r, sc.g), max(sc.b, 1e-3));
    return bgc * T + inLight * (sc * 1.3 + hue * 0.2 * min(uSurf2.z, 2.0)) * (1.0 - T);
  }

  float sunShadow(vec3 w) {
    #ifdef SHADOWS
      vec4 sc = uShadowMat * vec4(w, 1.0);
      sc.xyz /= sc.w;
      if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
      float z = sc.z - 0.0006;
      #if SHADOWS > 1
        vec2 o = uShadowTexel * 0.75;
        return 0.25 * (texture(uShadow, vec3(sc.xy + vec2(-o.x, -o.y), z)) + texture(uShadow, vec3(sc.xy + vec2(o.x, -o.y), z))
          + texture(uShadow, vec3(sc.xy + vec2(-o.x, o.y), z)) + texture(uShadow, vec3(sc.xy + vec2(o.x, o.y), z)));
      #else
        return texture(uShadow, vec3(sc.xy, z));
      #endif
    #else
      return 1.0;
    #endif
  }

  uvec4 pcg4(uvec4 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
    v ^= v >> 16u;
    v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
    return v;
  }
  vec4 hash4(vec2 id, float seed) { return vec4(pcg4(uvec4(ivec4(int(id.x), int(id.y), int(seed), 7)))) * (1.0 / 4294967296.0); }

  // a layer of the waves at p (in tiles), turned by m: its slope (x, z; unit RMS) and the variance of the slopes too
  // fine for this pixel
  const mat2 M1 = mat2(0.8, 0.6, -0.6, 0.8), M2 = mat2(0.28, -0.96, 0.96, 0.28), M3 = mat2(-0.6, 0.8, -0.8, -0.6), M4 = mat2(0.96, 0.28, -0.28, 0.96);
  // (read nearly two levels coarser than the pixel asks: slopes right at the pixel's size are what shimmers as the water
  // moves, and their light is not lost, the level's variance has it)
  vec3 waves(vec2 p, mat2 m) { vec4 t = texture(uWave, m * p, 1.8); return vec3(t.rg * m, t.a * t.a); }

  #ifdef GLINTS
  // the glitter of ripples too small to see: each is a facet that flashes when it happens to face the sun, so the
  // light they send is not even but a few bright points that come and go. Cells about three pixels across (two
  // sizes crossfaded as the water recedes), each redrawn 7 times a second: a few bright, most dark, 1 on average
  float flash(vec2 p, float size, float ti, float tf) {
    vec2 id = floor(p / size);
    float sd = log2(size) * 13.0;
    float a = hash4(id, ti + sd).x, b = hash4(id, ti + 1.0 + sd).x;
    a *= a; a *= a; a *= a; b *= b; b *= b; b *= b;
    return mix(a * a, b * b, tf) * 17.0;
  }
  float twinkle(vec2 p, float px) {
    float l = log2(max(px * 3.0 * uSurf2.y, 1e-4)), l0 = floor(l), tt = uTime * 7.0, ti = floor(tt), tf = smoothstep(0.0, 1.0, tt - ti);
    return mix(flash(p, exp2(l0), ti, tf), flash(p, exp2(l0 + 1.0), ti, tf), l - l0);
  }
  #endif

  #ifdef MIRROR
  // what the water mirrors of the land round it (banks, rocks, the cliff, trees): the mirrored ray walked through the
  // frame's copy (view depth in its alpha) in steps that lengthen, and where it first goes behind something, halved
  // onto it. Accepted only if it ends on the surface (a ray passing behind a nearer rock walks on). What is there is
  // read from the last frame, where that point was in it: the copy was taken before any water was drawn, the last
  // frame has the falls, their spray and the rivers on it (the copy's own colour where the point was out of view).
  // rgb, and how sure: 0 if it left the screen or met nothing (the sky's probe has it), fading at the frame's edges
  vec4 mirrored(vec3 P, vec3 R, float jit) {
    vec3 pv = (viewMatrix * vec4(P, 1.0)).xyz, rv = mat3(viewMatrix) * R;
    vec4 c0 = projectionMatrix * vec4(pv, 1.0), c1 = projectionMatrix * vec4(rv, 0.0);
    float t0 = 0.0, t1 = 0.22 * (1.0 + (MIRROR_G - 1.0) * jit);
    bool behind = false;
    for (int i = 0; i < MIRROR; i++) {
      float z = -(pv.z + rv.z * t1);
      if (z < 0.3) break;
      vec4 c = c0 + c1 * t1;
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float d = z - textureLod(uRefr, uv, 0.0).a;
      if (d > 0.0 && !behind) {
        float a = t0, b = t1, db = d;
        vec2 ub = uv;
        for (int j = 0; j < 5; j++) {
          float m = 0.5 * (a + b);
          vec4 cm = c0 + c1 * m;
          vec2 um = cm.xy / cm.w * 0.5 + 0.5;
          float dm = -(pv.z + rv.z * m) - textureLod(uRefr, um, 0.0).a;
          if (dm > 0.0) { b = m; db = dm; ub = um; } else a = m;
        }
        if (db < 0.12 + 0.3 * (t1 - t0)) {
          vec2 e = smoothstep(0.0, 0.07, ub) * smoothstep(0.0, 0.07, 1.0 - ub);
          vec4 pc = uPrevVP * vec4(P + R * b, 1.0);
          vec2 up = pc.xy / pc.w * 0.5 + 0.5;
          vec2 ep = smoothstep(0.0, 0.03, up) * smoothstep(0.0, 0.03, 1.0 - up);
          vec3 seen = mix(textureLod(uRefr, ub, 0.0).rgb, textureLod(uPrev, up, 0.0).rgb, pc.w > 0.0 ? ep.x * ep.y : 0.0);
          return vec4(seen, e.x * e.y);
        }
        behind = true;
      } else if (d <= 0.0) behind = false;
      t0 = t1; t1 *= MIRROR_G;
    }
    return vec4(0.0);
  }
  #endif

  #ifdef LEAVES
  // leaves afloat: at most one in each cell of the river's own frame, (the time the water took to get there - the
  // clock) by metres across; a leaf keeps its cell as it drifts, so it moves at the local speed, round the bends,
  // slowly in a pool. Turning slowly; yellow, orange, brown; lit from above
  vec4 leaf(float tau, float acr, float speed, vec2 dir, vec3 lit, float dist) {
    const float CT = 2.4, CA = 0.85;
    vec2 q = vec2((tau - uTime) / CT, acr / CA);
    vec2 id = floor(q);
    vec4 h = hash4(id, 5.0);
    if (h.x > uSurf2.w * 0.22) return vec4(0.0);
    vec2 c = id + 0.25 + 0.5 * h.yz;
    vec2 d = vec2((q.x - c.x) * CT * max(speed, 0.08), (q.y - c.y) * CA);
    vec4 g = hash4(id, 9.0);
    float a = g.x * 6.2832 + 0.5 * sin(uTime * (0.2 + 0.3 * g.y) + g.z * 9.0);
    vec2 uv = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    float L = 0.035 + 0.035 * g.y;
    float w = 0.42 * L * max(0.0, 1.0 - (uv.x / L) * (uv.x / L));
    float aa = max(length(fwidth(d)), 1e-4);
    float inside = smoothstep(aa, -aa, abs(uv.y) - w) * smoothstep(aa, -aa, abs(uv.x) - L);
    if (inside <= 0.0) return vec4(0.0);
    vec3 c1 = mix(vec3(0.78, 0.55, 0.08), vec3(0.72, 0.28, 0.05), g.w);
    vec3 col = mix(c1, vec3(0.36, 0.22, 0.09), step(0.78, g.z));
    col *= 0.82 + 0.18 * smoothstep(0.0, 0.25 * w + aa, abs(uv.y));
    // (too small to see far off: gone before they shimmer)
    return vec4(col * lit, inside * (1.0 - smoothstep(18.0, 45.0, dist)));
  }
  #endif

  void main() {
    // the river's own flow, and its way (the frame the field is laid in)
    // (out over a fall's drop: no water here, it has gone over the lip; build.ts, surface)
    // ACCRA: (a storm drain's has no falls: no discard, which would keep the GPU from skipping what the water hides)
    #ifndef OPAQUE
      if (vFlow.w > 0.0) discard;
    #endif
    #ifdef PATCH
      // (a square's water ends where the river's own does, at the far edge of its margin, on a line: its cells, drawn
      // wherever the river reached one or the next, ended in steps, a saw-tooth where it lay over another's water)
      if (vRiv.y < 0.0 || vRiv.y > 1.0 || vRiv.x > uFieldLen + 0.3) discard;
    #endif
    vec2 flow = vFlow.xy;
    float speed = length(flow);
    vec2 dir = speed > 1e-4 ? flow / speed : vec2(0.0, 1.0), side = vec2(-dir.y, dir.x);
    // (the field is coarse, a texel half a metre: sampled smoothly between texels, or its waves' slopes, read from it
    // by derivatives, are flat within each texel and the water shows facets)
    vec2 fu = vec2(vRiv.x / uFieldLen, vRiv.y) * uFieldSize - 0.5, fi = floor(fu), ff = fract(fu);
    vec2 fuv = (fi + ff * ff * (3.0 - 2.0 * ff) + 0.5) / uFieldSize;
    vec4 fld = texture(uField, fuv), fl2 = texture(uField2, fuv);
    // the water's colour here: its own, mixed with what other rivers bring in by their share of it
    // (dc: the share of it that came in from them; dAbs, dSca, dFoam: their colour, the channels' mean by share)
    vec3 dAbs = uAbsorb, dSca = uScatter, dFoam = uFoamTint;
    float dc = 0.0;
    if (uDyeN > 0) {
      vec4 dy = texture(uField3, fuv) * step(vec4(0.5, 1.5, 2.5, 3.5), vec4(float(uDyeN)));
      float dsum = dy.r + dy.g + dy.b + dy.a;
      if (dsum > 0.002) {
        dc = min(dsum, 1.0);
        dAbs = (dy.r * uDyeAbs[0] + dy.g * uDyeAbs[1] + dy.b * uDyeAbs[2] + dy.a * uDyeAbs[3]) / dsum;
        dSca = (dy.r * uDyeSca[0] + dy.g * uDyeSca[1] + dy.b * uDyeSca[2] + dy.a * uDyeSca[3]) / dsum;
        dFoam = (dy.r * uDyeFoam[0] + dy.g * uDyeFoam[1] + dy.b * uDyeFoam[2] + dy.a * uDyeFoam[3]) / dsum;
      }
    }
    vec3 wSca = mix(uScatter, dSca, dc), wFoam = mix(uFoamTint, dFoam, dc);
    // the water does not all go the river's way: it parts round a rock and is slack behind it, and runs outward from
    // where a fall lands. Everything that rides on it (ripples, foam, bubbles) goes where it goes
    vec2 bend = (fl2.rg - 128.0 / 255.0) * (2.0 * FLOW_RANGE), flow0 = flow;
    flow += dir * bend.x - side * bend.y;
    #ifdef SIM
      // where falls land, the water is simulated (plunge.ts): its flow, foam and air (simF), its waves (simW: height,
      // rate, slope). simK: how much this pixel is in a simulated square (0 outside, easing in over its edge; only
      // the water at the square's own level)
      vec4 simF = vec4(0.0), simW = vec4(0.0);
      float simK = 0.0;
      {
        vec2 ua = (vBase - uSimBoxA.xy) / uSimBoxA.z, ub = (vBase - uSimBoxB.xy) / uSimBoxB.z;
        vec2 ea = min(ua, 1.0 - ua), eb = min(ub, 1.0 - ub);
        #ifndef PATCH
          // (inside a simulated square the water is the square's own fine mesh, not this one; with the simulation off
          // there is no fine mesh (flat, it would only cost its vertices): this one draws it)
          float ina = min(ea.x, ea.y) * uSimBoxA.z, inb = min(eb.x, eb.y) * uSimBoxB.z;
          if (uSimOn > 0.5 && ((ina > 0.2 && abs(vWorld.y - uSimBoxA.w) < 0.5) || (inb > 0.2 && abs(vWorld.y - uSimBoxB.w) < 0.5))) discard;
        #endif
        float ka = smoothstep(0.0, 0.1, min(ea.x, ea.y)) * (1.0 - smoothstep(0.8, 1.1, abs(vWorld.y - uSimBoxA.w)));
        float kb = smoothstep(0.0, 0.1, min(eb.x, eb.y)) * (1.0 - smoothstep(0.8, 1.1, abs(vWorld.y - uSimBoxB.w)));
        // (with the simulation off what it holds counts for nothing (simK is 0 below): not read)
        if (ka > 0.0) { if (uSimOn > 0.0) { simF = textureLod(uSimFA, ua, 0.0); simW = textureLod(uSimWA, ua, 0.0); } simK = ka; }
        else if (kb > 0.0) { if (uSimOn > 0.0) { simF = textureLod(uSimFB, ub, 0.0); simW = textureLod(uSimWB, ub, 0.0); } simK = kb; }
      }
      // (simIn: in a square at all; simK: and the simulation shown there)
      float simIn = simK;
      simK *= uSimOn;
      // (its eddies turn faster than the ripples' two phases can follow: the ripples take the river's flow and half
      // of what the simulation adds to it)
      flow = mix(flow, mix(flow0, simF.xy, 0.5), simK);
    #endif
    speed = length(flow);
    // (turbulence: the rapids' and the rocks' and the falls', and fast water's own; to 4, a violent river)
    float turb = min(clamp(vFlow.z + fld.g * 2.8, 0.0, 4.0) + 1.8 * fastK(speed), 4.0);
    vec3 toCam = cameraPosition - vWorld;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    // ---- the flow: what rides on the surface goes downstream, in two phases crossfaded (the phase shifted slowly
    // from place to place, so the whole river never fades over at once)
    float P = 2.4, ph = fract(uTime / P + 0.6 * texture(uNoise, vWorld.xz * 0.011).r), wB = abs(ph * 2.0 - 1.0);
    vec2 xa = vWorld.xz - flow * ph * P, xb = vWorld.xz - flow * fract(ph + 0.5) * P + vec2(0.37, 0.19);
    // (two fields crossfaded lose height half way over: weighted to keep their variance)
    float wn = inversesqrt(wB * wB + (1.0 - wB) * (1.0 - wB)), wa = (1.0 - wB) * wn, wb = wB * wn;
    // rough water's lumps, as the vertices heave (by the vertices' own flow, so the light falls on the same lumps)
    float roughH = 0.0, roughK = roughA(turb, speed, uSurf, uRipple2) * (1.0 - smoothstep(0.15, 0.95, vLip));
    if (roughK > 1e-3) {
      vec2 ra = vWorld.xz - vFlow.xy * ph * P, rb = vWorld.xz - vFlow.xy * fract(ph + 0.5) * P + vec2(0.37, 0.19);
      roughH = wa * roughN(uNoise, ra, uRipple2) + wb * roughN(uNoise, rb, uRipple2);
    }
    float churn = fld.a;
    #ifdef SIM
      // (where falls land the air beaten into the water is the simulation's, carried about by its flow)
      // (and where the simulation is off, none of the baked churn either: its boil, its milky clouds)
      churn = max(churn * mix(1.0, uSimOn, simIn), simK * min(simF.w, 1.0));
    #endif
    #ifdef SIM
      // (where the simulated surface is rising or falling fast it is broken water: ruffled all over)
      turb = min(turb + simK * min(abs(simW.g) * 0.9, 1.2), 4.0);
    #endif
    // ---- the water's edge: it is only there where it is deeper than the lapping waves leave it now (its depth
    // straight down, from what the view crosses in the frame's copy), so the edge runs up the bank and back.
    // margin: the hand's breadth of water next to the edge, where bubbles gather; shoal: the shallows
    vec2 suv = gl_FragCoord.xy / uRes;
    #ifdef OPAQUE
      // ACCRA: a storm drain's: drawn in the scene's own pass, with no copy of the frame under it. Water so thick with
      // silt that nothing shows through it (the bed, its edge's shallows): as if deep everywhere
      vec4 bg0 = vec4(0.0, 0.0, 0.0, 1e4);
    #else
      vec4 bg0 = texture(uRefr, suv);
    #endif
    float deep = max(bg0.a - vViewZ, 0.0) * dist / max(vViewZ, 1e-3) * abs(V.y), lap = lapDepth(vWorld.xz, uTime) * uPlunge.z;   // ACCRA: x the shore's lapping (setSurface; 1 as it was)
    float there = smoothstep(lap - 0.004, lap + 0.008, deep), margin = there * (1.0 - smoothstep(lap + 0.015, lap + 0.09, deep));
    float shoal = gl_FrontFacing ? 1.0 - smoothstep(0.04, 0.4, deep) : 0.0;
    if (!gl_FrontFacing) margin = 0.0;
    // ---- the waves. How steep: the river's smoothness, its rapids, a fall's foot, the ripples setting
    float rs = 1.0 / max(uSurf.x, 0.2);
    float steep = (mix(1.0, 0.1, uSmooth) * (0.55 + 0.45 * smoothstep(0.2, 1.8, speed)) + 0.9 * turb + 1.6 * churn) * uSurf.y;
    // (running up to a fall's lip the water is drawn out and quickens: its ripples are smoothed away into a glassy
    // tongue that bends over the edge into the sheet, the sheet's own glass brink)
    float brink = smoothstep(0.15, 0.95, vLip);
    // (nor the field's churn, standing waves or rings there: the tongue's columns are drawn along the river toward the
    // lip's line, and over a sheer cliff the pool's own texels lie just past the lip, so they read the pool's rings,
    // 16 m below, as a zipper along the brink)
    churn *= 1.0 - brink;
    steep *= 1.0 - 0.8 * brink;
    // (a river is not ruffled evenly, as a sea is: riffles a few strides across with slicks of smooth water between
    // them, staying where they are over the bed; all of it ruffled where it churns)
    vec2 pn = texture(uNoise, vWorld.xz * 0.045 + uTime * 0.003).rg;
    float riffle = max(0.0, mix(1.0, mix(0.22, 1.55, smoothstep(0.36, 0.62, 0.6 * pn.r + 0.4 * pn.g)), uRipple.w));
    riffle = mix(riffle, 1.0, clamp(turb + churn, 0.0, 1.0));
    // (running water over a shallow bed is always ruffled: the margins at the banks, a bar, a rock just under)
    riffle = max(riffle, 1.5 * shoal * smoothstep(0.15, 0.9, speed));
    riffle = mix(riffle, 0.6, brink);
    // undulations a stride or two long: they stand over the bed where the water runs (two fields sliding slowly
    // through each other, so they shimmer in place), and all but go where it is still
    float aA = 0.05 * steep * (0.3 + 0.7 * smoothstep(0.0, 1.6, speed)) * uRipple.x;
    vec2 wp = vWorld.xz * rs;
    vec3 l1 = waves(wp / 5.3 + uTime * vec2(0.012, 0.007), M1), l2 = waves(wp / 3.1 - uTime * vec2(0.01, 0.014), M2);
    vec2 slope = aA * (l1.xy + l2.xy);
    float var = aA * aA * (l1.z + l2.z);
    // ripples a hand to a forearm long, riding the flow and drifting across it
    float aB = 0.075 * steep * riffle * uRipple.y;
    l1 = waves(xa * rs / 1.37 + uTime * vec2(0.05, -0.035), M3); l2 = waves(xb * rs / 1.37 + uTime * vec2(0.05, -0.035), M3);
    slope += aB * (wa * l1.xy + wb * l2.xy);
    var += aB * aB * (wa * wa * l1.z + wb * wb * l2.z);
    // wavelets a finger long: seen close, and what the sun glints on (where they are not drawn, their light only)
    float aC = 0.05 * steep * riffle * uRipple.z;
    #ifdef FINE
      l1 = waves(xa * rs / 0.43 - uTime * vec2(0.09, 0.06), M4); l2 = waves(xb * rs / 0.43 - uTime * vec2(0.09, 0.06), M4);
      slope += aC * (wa * l1.xy + wb * l2.xy);
      var += aC * aC * (wa * wa * l1.z + wb * wb * l2.z);
    #else
      var += aC * aC;
    #endif
    // (and the ripples finer than any of them: never seen, they only soften the mirror)
    var += mix(3e-4, 4e-5, uSmooth);
    // the foot of a fall: water full of air wells up and spreads out faster than the river carries it, boiling (its
    // pattern drifts outward in the same two phases, so it swells and fades in place); none elsewhere, nothing fetched
    float boil = 0.5;
    // (two fields, one turned against the other: one alone shows the square grid it was made on)
    if (churn > 0.01) boil = 0.5 * mix(texture(uNoise, xa * 0.42).r + texture(uNoise, M2 * xa * 0.57).g, texture(uNoise, xb * 0.42 + 0.37).r + texture(uNoise, M2 * xb * 0.57 + 0.11).g, wB);
    vec2 dX = dFdx(vWorld.xz), dY = dFdy(vWorld.xz);
    float det = dX.x * dY.y - dX.y * dY.x;
    // (a pixel's size on the water, m; and its long side, seen at a grazing angle: what a pattern must be larger
    // than to be drawn, or it shows as a grid of dots)
    float px = sqrt(abs(det)), pxl = max(length(dX), length(dY));
    // standing waves and boils: the field's waves (and the churn's heave), their slope found from the screen's derivatives
    float wv = (fld.b - 0.5) * 0.35 * (1.0 - brink) + (boil - 0.5) * 0.5 * churn + roughK * roughH;
    // a fall's foot: rings run out from the line it lands on (a stride apart, broken into arcs, a finer set between
    // them; none once a pixel is a third of one), and the pool surges (the vertices' rise and fall, here for its slope)
    float reach = fl2.a * (1.0 - brink);
    if (reach > 0.01) {
      float d = fl2.b * RING_RANGE;
      float rk = reach * (1.0 - smoothstep(0.1, 0.3, px)) * uRipple2.x;
      #ifdef SIM
        // (not where the old simulation's own waves are drawn; where it is off, they run out round the particle fluid)
        rk *= 1.0 - simK;
      #endif
      wv += rk * (0.02 * sin(d * 6.6 - uTime * 7.4 + 5.0 * pn.g) * (0.4 + 1.2 * pn.r) + 0.008 * sin(d * 13.0 - uTime * 10.5 + 9.0 * pn.r));
    }
    // (the surge's slope, where the mesh surges)
    float still = uSimOn;
    wv += (0.1 * fld.a + 0.035 * reach) * heave(vWorld.xz, uTime) * still;
    if (brink > 0.01) {
      // the tongue's streaks: long ridges down the flow, a hand apart across it, riding with the water (in the same
      // two phases as the ripples, so they never stretch), in the river's own frame (metres along, across)
      float sa = vRiv.x - speed * ph * P, sb = vRiv.x - speed * fract(ph + 0.5) * P + 3.7;
      float stA = textureLod(uNoise, vec2(vRiv.z * 0.9, sa * 0.045), 0.0).r, stB = textureLod(uNoise, vec2(vRiv.z * 0.9 + 0.31, sb * 0.045), 0.0).r;
      wv += brink * 0.022 * (mix(stA, stB, wB) - 0.5) * (1.0 - smoothstep(0.08, 0.25, px));
    }
    float fx = dFdx(wv), fy = dFdy(wv);
    vec2 gw = abs(det) > 1e-12 ? vec2(fx * dY.y - fy * dX.y, fy * dX.x - fx * dY.x) / det : vec2(0.0);
    slope += clamp(gw, -3.0, 3.0);
    #ifdef SIM
      // (the simulated surface's own slope: its mesh has that shape)
      slope += clamp(simW.ba, -1.5, 1.5) * (simK * uPlunge.x);
    #endif
    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
    bool below = !gl_FrontFacing;
    if (below) N = -N;
    float ndv = max(dot(N, V), 0.0);
    // ---- what is behind it (the frame's copy, depth in alpha), and how much water the view crosses
    vec3 Nv = mat3(viewMatrix) * N;
    vec2 off = Nv.xy * 0.05 / max(1.0, vViewZ * 0.1);
    // (what is under it is shifted by its depth times the surface's slope: the bed of a shallow edge barely moves, a
    // pebble half a metre down wobbles as the ripples pass)
    if (!below) off = clamp(Nv.xy * uSurf.z * 0.35 * min(max(bg0.a - vViewZ, 0.0), 2.5) / max(vViewZ, 0.5), -0.06, 0.06);
    // (at the brink, what is under it is the rock lip a hand down; bent much, the view through it found the pool far
    // below the edge and the tongue's last metre went dark)
    off *= 1.0 - 0.75 * brink;
    #ifdef OPAQUE
      vec4 bg = bg0; // ACCRA: (nothing seen through it)
    #else
    vec4 bg = texture(uRefr, suv + off);
    // (what the bent view finds much nearer the surface than the bed under this pixel, a piece of trash afloat, is bent
    // only as far as its own depth bends it: bent as far as the bed's, every piece was seen again a hand's breadth
    // off, a second copy of it beside it. A second look only there)
    if (!below) {
      float d0 = max(bg0.a - vViewZ, 0.0), d1 = max(bg.a - vViewZ, 0.0);
      if (d1 < 0.6 * d0) { off *= d1 / max(d0, 1e-3); bg = texture(uRefr, suv + off); }
    }
    #endif
    if (bg.a < vViewZ && !below) bg = bg0;
    float path = max(bg.a - vViewZ, 0.0) * dist / max(vViewZ, 1e-3);
    path = mix(path, min(path, 0.7), brink);
    vec3 col;
    float sh = sunShadow(vWorld);
    float sunUp = smoothstep(-0.03, 0.06, uSunDir.y);
    if (!below) {
      // how much it mirrors: Fresnel's, less at a grazing view the rougher it is (the unseen ripples' faces turn
      // toward the eye; Bruneton's fit)
      float sig = sqrt(var);
      float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
      // what it mirrors: the sky's probe, blurred as wide as the unseen ripples scatter it; the land where the ray
      // meets it in the frame
      vec3 R = reflect(-V, N);
      R.y = max(R.y, 0.03);
      R = normalize(R);
      vec3 refl = textureLod(uEnv, R, clamp(log2(max(sig * ENVRES * 1.3, 1.0)), 0.0, 6.0)).rgb;
      #ifdef MIRROR
        // (none where it mirrors next to nothing: looked down into)
        float want = smoothstep(0.028, 0.06, F);
        // (nor under foam or in water white with air: nothing of it would show)
        float hid = max(churn, fld.r);
        #ifdef SIM
          hid = max(hid, simK * simF.z);
        #endif
        want *= 1.0 - smoothstep(0.35, 0.8, hid);
        if (want > 0.0) {
          float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec4 m = mirrored(vWorld, R, jit);
          refl = mix(refl, m.rgb, m.a * want);
        }
      #endif
      #ifdef OPAQUE
        // ACCRA: the drain's own sides in it, with no copy of the frame to walk: the mirrored ray met across the drain
        // where it leans out to its rim (a plane from the water's edge to the rim, each side), lit as the game lights
        // its concrete (the albedo over pi; the sun on its face, where the other side's rim does not shade it; the
        // sky's hemisphere); over the rim, the sky's. Softened by the unseen ripples as the probe's blur is. The
        // water's own shadow darkens it only where the drain's sides do not explain it (a building's, a tree's)
        {
          vec2 lv = vec2(vBankL.w, vBankR.w);
          float ra = dot(R.xz, lv), sd = ra >= 0.0 ? 1.0 : -1.0;
          vec3 bk = ra >= 0.0 ? vBankL.xyz : vBankR.xyz, bo = ra >= 0.0 ? vBankR.xyz : vBankL.xyz;
          float den = abs(ra) - bk.z * R.y;
          if (bk.y > 0.05 && den > 1e-4) {
            float t = max(bk.x, 0.0) / den, hh = R.y * t, soft = 0.06 + 0.6 * sig * t;
            float onSide = 1.0 - smoothstep(bk.y - soft, bk.y + soft, hh);
            vec3 n = normalize(vec3(-lv.x * sd, bk.z, -lv.y * sd));
            float sl = dot(uSunDir.xz, lv), sa = max(-sl * sd, 1e-3);
            float rimLit = smoothstep(-soft, soft, (bk.x + bk.z * hh + bo.x + bo.z * bo.y) * uSunDir.y / sa - (bo.y - hh));
            vec3 bs = sl >= 0.0 ? vBankL.xyz : vBankR.xyz;
            float waterLit = step(bs.y * abs(sl), (bs.x + bs.z * bs.y) * uSunDir.y);
            vec3 lit = uSunCol * (max(dot(n, uSunDir), 0.0) * rimLit * mix(1.0, sh, waterLit) * sunUp) + uSkyCol * (1.4 + n.y);
            refl = mix(refl, lit * (DRAIN_SIDE / 3.14159), onSide);
          }
        }
      #endif
      // the sun's glitter: the share of the surface's facets that face half way between the sun and the eye. The
      // waves on screen have one slope a pixel (a thin bright curl where it is the right one); those too fine for
      // the pixel spread the light as wide as they vary
      vec3 H = normalize(uSunDir + V);
      vec2 hd = -H.xz / max(H.y, 0.05) - slope;
      float lobe = exp(-dot(hd, hd) / (2.0 * var)) / (6.2832 * var);
      float hy2 = max(H.y, 0.05) * max(H.y, 0.05);
      float spec = lobe * (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) / (4.0 * hy2 * hy2 * max(V.y, 0.1));
      #ifdef GLINTS
        // (the unseen ones' light comes in flashes)
        spec *= mix(1.0, twinkle(vWorld.xz, px), smoothstep(2e-4, 1.5e-3, var) * min(uSurf2.x, 1.0));
      #endif
      vec3 glitter = uSunCol * min(spec * uSurf2.x, 90.0) * sh * sunUp;
      // the water's colour on what is under it: it takes the light by its tint and clarity, and what is suspended
      // in it (its milkiness) both hides the bed and sends light back, in the water's own hue. Clear and shallow,
      // the bed; deep, the water's colour
      vec3 inLight = uSunCol * max(uSunDir.y, 0.0) * sh * 0.3 + uSkyCol * 0.7;
      vec3 refr = waterOver(bg.rgb, uAbsorb, uScatter, path, inLight);
      // (where other rivers' water is mixed in: the two looks blended by its share, not their absorption averaged.
      // Muddy water takes light several times faster than clear: averaged, a clear river's water coming into a muddy
      // one read muddy at a third of the mix, and its plume was gone within metres)
      if (dc > 0.002) refr = mix(refr, waterOver(bg.rgb, dAbs, dSca, path, inLight), dc);
      col = mix(refr, refl, clamp(F * uSurf.w, 0.0, 1.0)) + glitter;
    } else {
      // from under it: within Snell's window the world above, bent; outside it, the water's own colour reflected
      float c = ndv, sinT2 = 1.777 * (1.0 - c * c);
      vec3 fogCol = wSca * (uSunCol * max(uSunDir.y, 0.0) * 0.3 + uSkyCol * 0.8) * 2.2;
      if (sinT2 >= 1.0) col = fogCol;
      else {
        float ct = sqrt(1.0 - sinT2), rp = (1.333 * c - ct) / (1.333 * c + ct), F = rp * rp;
        vec3 above = texture(uRefr, suv + off * 2.5).rgb;
        col = mix(above, fogCol, F) + uSunCol * pow(max(dot(-V, uSunDir), 0.0), 900.0) * 30.0 * sh;
        // (the window's edge is bright: the whole sky crowded into a ring)
        col += uSkyCol * smoothstep(0.75, 1.0, sinT2) * 0.6;
      }
      // (the tongue's underside where it runs out past the rock at a lip, seen from the air under it: no ceiling of
      // water seen from in it, which drew a dark band over the fall, but a film of glass with the world seen through
      // it, as the sheet's own brink)
      col = mix(col, texture(uRefr, suv + off * 2.5).rgb * uSheetTint + uSkyCol * 0.08, brink);
    }
    // ---- foam: how much there is here (rocks, falls, rapids; and it gathers in the still margin at the banks)
    // the foam of the rocks standing out of it, drawn here sharp and moving (the field is far too coarse across a wide
    // pool: there the streams that leave a rock were smeared into an even film, and a ring of foam drew its outline).
    // Piled on the face the water runs onto, thinning round its sides and none in its lee, in clumps the water slides
    // round it; what is swept round it leaves it in two streams off its sides where the water parts from it, in puffs
    // carried off downstream at the water's pace, spreading and thinning until they are scattered; its wake behind it
    float rockF = 0.0;
    for (int i = 0; i < ROCK_FOAM; i++) {
      if (float(i) >= uRockN) break;
      vec4 A = uRocks[i * 2], B = uRocks[i * 2 + 1];
      vec2 p = vWorld.xz - A.xy, rd = B.xy, rs = vec2(-rd.y, rd.x);
      float Rw = A.z, v = max(A.w, 0.05), life = B.w;
      float ds = dot(p, rd), da = dot(p, rs), dsp = max(ds, 0.0);
      float Ls = (4.5 + 3.0 * Rw + 2.0 * v) * life, Lw = (2.5 + 3.0 * Rw + v) * life;
      if (ds < -2.0 * Rw - 0.5 || ds > 3.0 * max(Ls, Lw) || abs(da) > 2.2 * Rw + 0.6 + 0.15 * dsp) continue;
      float d = length(p), ca = ds / max(d, 1e-3), carry = min(1.3, 0.5 + 0.5 * v);
      float clumpR = smoothstep(0.38, 0.6, texture(uNoise, p / max(d, 1e-3) * 0.3 + A.xy * 0.07 + vec2(uTime * 0.013, 0.0)).g);
      float cw = 0.05 + 0.08 * Rw, er = (d - Rw * 1.04) / cw;
      float pile = exp(-er * er) * smoothstep(0.35, -0.65, ca) * step(Rw * 0.85, d) * (0.35 + 0.65 * clumpR);
      // (what the water carries off: its own place along the flow, (ds - v t), so a puff keeps its shape as it goes;
      // each stream wanders from side to side as it goes, the more the further, and is in blobs, not ruled bars)
      float tq = ds - v * uTime, sd = da >= 0.0 ? 1.0 : -1.0;
      float ws = 0.05 + 0.08 * Rw + 0.045 * dsp;
      float lat = Rw * (1.0 + 0.1 * min(dsp, 4.0 * Rw + 2.0) / (Rw + 0.5)) + (texture(uNoise, vec2(A.x * 0.13 + sd * 0.31, tq * 0.11)).g - 0.5) * (0.3 + 0.25 * dsp);
      float es = (abs(da) - lat) / ws;
      float puff = smoothstep(0.38, 0.6, texture(uNoise, vec2((abs(da) - lat) / ws * 0.18 + sd * 0.5 + A.x * 0.37, tq * 0.3 + A.y * 0.29)).r);
      float stream = exp(-es * es) * sqrt((0.05 + 0.08 * Rw) / ws) * smoothstep(-0.6 * Rw, 0.1 * Rw, ds) * step(Rw * 0.9, d)
                   * exp(-dsp / Ls) * mix(1.0, puff, smoothstep(0.0, 1.5 * Rw + 0.5, dsp));
      float ww = 0.6 * Rw + 0.12 * dsp, ew = da / ww;
      float wake = exp(-ew * ew) * smoothstep(Rw * 0.6, Rw * 2.0, ds) * exp(-dsp / Lw) * puff;
      // (as much as the foam at a fall's foot where it is thickest: thinner, it all fell under the cut that breaks
      // foam into patches, and none showed)
      rockF += B.z * (1.6 * pile + carry * (1.9 * stream + 1.1 * wake));
    }
    float lies = fld.r + rockF;
    #ifdef SIM
      // (never a whole sheet of it: broken water shows between the foam, even at a fall's foot)
      lies += simK * min(simF.z, 1.0) * 0.62;
    #endif
    // (whitecaps: rough water breaks white on its crests, more the more turbulent or the faster)
    lies += smoothstep(0.25, 0.8, roughH) * clamp(0.3 * (turb - 1.0), 0.0, 1.2) * step(1e-3, roughK);
    float edgeF = margin * (0.5 * lies + 0.25 * turb);
    float cover = clamp((lies + vFlow.z * 0.3 + edgeF) * uFoamAmt, 0.0, 1.4);
    if (churn > 0.01) {
      // (under the foam the water is milky with air: it sends the light back, pale green-white, in clouds where it
      // wells up, with clear dark water between them)
      vec3 mh = wSca / max(max(wSca.r, wSca.g), max(wSca.b, 1e-3));
      vec3 milk = dot(uSunCol * 0.45 * sh * sunUp + uSkyCol * 0.95, vec3(0.3, 0.55, 0.15)) * mix(vec3(0.8, 0.95, 0.93) * wFoam, mh, 0.4) * 0.8;
      float cloud = min(fld.a * 1.3, 1.0) * (0.06 + 0.7 * smoothstep(0.38, 0.72, boil));
      #ifdef SIM
        // (where it is simulated the air is the simulation's: a plume from the fall's foot that the flow draws out
        // and winds up, soft all through. Cut into blots by a noise, it looked curdled)
        cloud = mix(cloud, 0.5 * smoothstep(0.1, 1.0, simF.w) * (0.55 + 0.9 * boil * boil), simK);
      #endif
      // (no foam, no white water: the river's foam setting is for both)
      col = mix(col, milk, cloud * min(uFoamAmt, 1.0) * (below ? 0.4 : 1.0));
    }
    if (cover > 0.02) {
      // where it lies: in patches drawn out along the flow, a dense raft where there is most; how full of bubbles
      // each patch is (0 none, 1 packed) falls away softly at its edges, so a patch ends in scattered bubbles
      // (the patches and the bubbles ride the river's own smooth flow, not its bends or the simulation's eddies:
      // carried by a flow that pulls apart, they would be drawn out into streaks. What bends is where the foam is)
      vec2 ba = vWorld.xz - flow0 * ph * P, bb = vWorld.xz - flow0 * fract(ph + 0.5) * P + vec2(0.37, 0.19);
      // (the plates tile every 2 m and 1.1 m: from afar, where no bubble is drawn, the same patch came back and back
      // across the water. Where they lie is bent by a noise a few metres across, so each copy is bent unlike the one
      // beside it, and a second copy of each, at another size and angle, is swapped in over ten metres or so: nothing
      // repeats in sight. The bend rides the flow with the patches)
      vec2 pa = ba + (texture(uNoise, ba * 0.05).rg - 0.5) * 5.0, pb = bb + (texture(uNoise, bb * 0.05 + 0.5).rg - 0.5) * 5.0;
      float selA = smoothstep(0.4, 0.6, texture(uNoise, ba * 0.012 + 0.27).g), selB = smoothstep(0.4, 0.6, texture(uNoise, bb * 0.012 + 0.77).g);
      // (the foam at an edge, a rock's or a bank's, in clumps that the water carries along it: never a line drawn
      // round the rock's own outline)
      float clump = smoothstep(0.32, 0.68, mix(texture(uFoamTex, pa * 1.3 + 0.21).g, texture(uFoamTex, pb * 1.3 + 0.21).g, wB));
      cover = max(0.0, cover - edgeF * (1.0 - clump) * uFoamAmt);
      // (drawn out along the flow where the river runs smooth; not where it is broken or simulated: there the water
      // turns it over, and combed it looks like paste)
      float comb = 0.42;
      #ifdef SIM
        comb = mix(comb, 1.0, simK);
      #endif
      comb = mix(comb, 1.0, clamp(churn + 0.5 * turb, 0.0, 1.0));
      vec2 sa = vec2(dot(pa, side), dot(pa, dir) * comb), sb = vec2(dot(pb, side), dot(pb, dir) * comb);
      float sheet = mix(mix(texture(uFoamTex, sa * 0.5).g, texture(uFoamTex, M3 * sa * 0.37 + 0.43).g, selA), mix(texture(uFoamTex, sb * 0.5).g, texture(uFoamTex, M3 * sb * 0.37 + 0.43).g, selB), wB);
      vec2 ra = pa - flow0 * ph * 0.6, rb = pb - flow0 * fract(ph + 0.5) * 0.6;
      float raft = mix(mix(texture(uFoamTex, ra * 0.9).b, texture(uFoamTex, M4 * ra * 0.61 + 0.29).b, selA), mix(texture(uFoamTex, rb * 0.9).b, texture(uFoamTex, M4 * rb * 0.61 + 0.29).b, selB), wB);
      float dens = mix(sheet, raft, smoothstep(0.6, 1.15, cover));
      // (where it boils, the foam is the boil's: thickest where the water wells up, thinning between)
      dens = mix(dens, dens * 0.55 + boil * 0.6, churn);
      float cut = 1.0 - 0.62 * min(cover, 1.2);
      float full = smoothstep(cut - 0.08, cut + 0.3, dens) * smoothstep(0.02, 0.18, cover);
      // the bubbles, at two sizes: a finger wide, and a froth of pinheads that comes as the foam thickens (none of
      // those inside a large bubble's dome). Each of the flow's two phases has its own; as a phase fades its bubbles
      // go out one by one and the other's come up: they pop and are replaced, nothing dissolves
      float film = 0.0, dome = 0.0, filmS = 0.0, domeS = 0.0, fine = 1.25 * smoothstep(0.2, 0.75, full) * min(uFoamSet.y, 1.5);
      float fs = max(uFoamSet.x, 0.2);
      vec2 tilt = vec2(0.0), tiltS = vec2(0.0);
      // (thin foam: each phase shows its share, so there is as much throughout. A packed raft stays packed: each
      // phase's bubbles are all up for the middle of its time, and go only at its ends)
      float ga = mix(1.0 - wB, min(1.0, 2.2 * (1.0 - wB)), full * full), gb = mix(wB, min(1.0, 2.2 * wB), full * full);
      bubbles(ba / (0.42 * fs), full * ga, film, tilt, dome);
      bubbles(bb / (0.42 * fs), full * gb, film, tilt, dome);
      bubbles(ba / (0.2 * fs) + 0.31, fine * ga, filmS, tiltS, domeS);
      bubbles(bb / (0.2 * fs) + 0.31, fine * gb, filmS, tiltS, domeS);
      filmS *= 1.0 - dome;
      if (filmS > film) tilt = tiltS;
      // thick foam is froth through and through: white between the bubbles too, but a large bubble's dome is a
      // window in it
      float froth = smoothstep(0.62, 0.96, full) * (1.0 - 0.55 * dome * (1.0 - film)) * min(uFoamSet.y, 1.0);
      // (froth is bubbles too, the size of pinheads: seen close, its grain and each one's own light and shade; it is
      // thinner between them, and the water shows a little through all of it)
      float nearK = 1.0 - smoothstep(0.002, 0.008, pxl);
      if (froth * nearK > 0.01) {
        vec4 ga4 = texture(uBub, ba / (0.075 * fs) + 0.57), gb4 = texture(uBub, bb / (0.075 * fs) + 0.57);
        float gw = smoothstep(0.35, 0.65, wB), grain = mix(ga4.b, gb4.b, gw);
        float only = froth * nearK * (1.0 - smoothstep(0.1, 0.5, max(film, filmS)));
        tilt = mix(tilt, mix(ga4.rg, gb4.rg, gw) * 2.0 - 1.0, only);
        froth *= 1.0 - 0.3 * nearK * (1.0 - smoothstep(0.1, 0.6, grain));
      }
      froth *= 0.88;
      float fa = max(max(film, filmS), froth);
      // (too far to see a bubble: their white, evenly)
      float farK = smoothstep(0.004, 0.02, pxl);
      fa = mix(fa, max(froth, 0.62 * full), farK);
      // lit as what it is: every bubble a dome, bright on the side the sun is on and dark on the other, with the
      // sun's glint on the large ones
      vec3 nb = normalize(vec3(tilt.x * 1.15 + N.x, sqrt(max(1.0 - dot(tilt, tilt), 0.03)), tilt.y * 1.15 + N.z));
      vec3 lit = uSunCol * (0.16 + 0.84 * max(dot(nb, uSunDir), 0.0)) * 0.7 * sh * sunUp + uSkyCol * (0.55 + 0.45 * nb.y) * 1.05;
      // (white, a little of the light's colour: a low sun does not turn foam to cream)
      lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.55, 0.15))), 0.4);
      col = mix(col, lit * 0.84 * wFoam, fa * (below ? 0.5 : 0.96));
      // (a dome is a mirror too: the sky on its steep sides, the sun's glint, small and sharp in a wider soft one)
      vec3 Hb = normalize(uSunDir + V);
      float gl = max(dot(nb, Hb), 0.0), steepB = dot(tilt, tilt);
      col += (uSkyCol * 0.35 * steepB * steepB + uSunCol * (pow(gl, 700.0) * 16.0 + pow(gl, 60.0) * 0.5) * sh * sunUp) * dome * (1.0 - farK) * (below ? 0.0 : 1.0);
    }
    #ifdef SIM
      // (the hollows of the thrown water are shaded by the water round them)
      col *= mix(1.0, mix(0.72, 1.06, smoothstep(-0.16, 0.1, simW.r * uPlunge.x)), simK);
    #endif
    #ifdef LEAVES
      if (!below && uSurf2.w > 0.0) {
        vec3 lit = uSunCol * max(uSunDir.y, 0.0) * sh * 0.85 + uSkyCol * 0.55;
        // (a leaf rides the river's own flow: sized by the bent or simulated flow it was drawn out into a streak; and
        // none in white water, which takes them under)
        vec4 lf = leaf(vRiv.w, vRiv.z, length(flow0), dir, lit, dist);
        col = mix(col, lf.rgb, lf.a * (1.0 - smoothstep(0.15, 0.5, max(churn, cover))));
      }
    #endif
    // ---- the shore: no water beyond its edge (the bank as it is), and at the edge the thin bright line of the
    // water curling up against the ground
    if (!below) col = mix(bg0.rgb, col + uSkyCol * 0.12 * (1.0 - smoothstep(lap + 0.008, lap + 0.016, deep)), there);
    // ACCRA: never a colour that is not finite (in the game something standing at the water's surface, a lily pad or a
    // reed, made some; the passes after it, the ambient occlusion's blur, spread one over the whole picture): what is
    // behind it instead. Compared, not isnan, which lies on Metal
    if (!(col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0 && col.r < 60000.0 && col.g < 60000.0 && col.b < 60000.0)) col = bg0.rgb;
    if (!(col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0 && col.r < 60000.0 && col.g < 60000.0 && col.b < 60000.0)) col = vec3(0.0);
    // (faded out where it runs on into the river it joins: the two blended)
    gl_FragColor = vec4(col, 1.0 - vJoin);
  }
`;

export interface RiverShared {
  uRefr: THREE.IUniform; uPrev: THREE.IUniform; uPrevVP: THREE.IUniform; uRes: THREE.IUniform; uEnv: THREE.IUniform; uWave: THREE.IUniform; uBub: THREE.IUniform; uFoamTex: THREE.IUniform; uNoise: THREE.IUniform;
  uTime: THREE.IUniform; uSunDir: THREE.IUniform; uSunCol: THREE.IUniform; uSkyCol: THREE.IUniform; uNight: THREE.IUniform;
  uShadow: THREE.IUniform; uShadowMat: THREE.IUniform; uShadowTexel: THREE.IUniform;
  /** the plunge pools' old simulation shows (1) or is off (0): SIM_ON */
  uSimOn: THREE.IUniform;
}

/** a river's material: shared uniforms by reference, its own settings, its field; `order` puts a later river behind an
 *  earlier one where they meet (a polygon offset), so two waters never fight over the same pixels */
/** the shader's variants, by the preset: `mirror` the mirrored ray's steps (0 none), `envRes` the probe's face */
export interface RiverVariants { shadows: number; fine: boolean; glints: boolean; leaves: boolean; mirror: number; envRes: number; sim: boolean; /** ACCRA: drawn in the scene's pass, nothing seen through it (a storm drain's; no mirror then: it reads the frame's copy) */ opaque?: boolean }

export function riverMaterial(shared: RiverShared, s: RiverSettings, field: THREE.DataTexture, field2: THREE.DataTexture, length: number, v: RiverVariants, order: number, slots: PlungeSlot[] = []): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (v.shadows) defines.SHADOWS = String(v.shadows);
  if (v.fine) defines.FINE = '';
  if (v.glints) defines.GLINTS = '';
  if (v.leaves) defines.LEAVES = '';
  // (the steps lengthen by a ratio that takes them from a hand's breadth to 120 m)
  if (v.mirror > 0 && !v.opaque) { defines.MIRROR = String(v.mirror); defines.MIRROR_G = Math.pow(120 / 0.22, 1 / (v.mirror - 1)).toFixed(4); }
  if (v.opaque) { defines.OPAQUE = ''; defines.DRAIN_SIDE = 'vec3(0.33, 0.315, 0.29)'; } // ACCRA: (the drain's concrete)
  defines.ENVRES = v.envRes.toFixed(1);
  if (v.sim) defines.SIM = '';
  // (the simulated squares of this river's water: two at most; a slot with none is nowhere)
  const none = new THREE.Vector4(1e6, 1e6, 1, -1e6), a = slots[0], b = slots[1];
  defines.FLOW_RANGE = FLOW_RANGE.toFixed(1);
  defines.RING_RANGE = RING_RANGE.toFixed(1);
  defines.ROCK_FOAM = String(ROCK_FOAM); defines.ROCK_FOAM2 = String(ROCK_FOAM * 2);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uField: { value: field }, uField2: { value: field2 }, uFieldLen: { value: length }, uFieldSize: { value: new THREE.Vector2(field.image.width, field.image.height) },
      uAbsorb: { value: new THREE.Vector3() }, uScatter: { value: new THREE.Color() }, uFoamTint: { value: new THREE.Vector3(1, 1, 1) }, uSheetTint: { value: new THREE.Vector3(0.78, 0.92, 0.86) },
      uField3: { value: null }, uDyeN: { value: 0 }, uDyeAbs: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uDyeSca: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uDyeFoam: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1, 1, 1)) },
      uSmooth: { value: 0 }, uFoamAmt: { value: s.foam }, uClarity: { value: 0 },
      uRocks: { value: Array.from({ length: ROCK_FOAM * 2 }, () => new THREE.Vector4()) }, uRockN: { value: 0 },
      uSurf: { value: new THREE.Vector4() }, uSurf2: { value: new THREE.Vector4() }, uPlunge: { value: new THREE.Vector4(1, 1, 1, 0) } /* ACCRA: z the lapping */, uFoamSet: { value: new THREE.Vector4(1, 1, 0, 0) },
      uRipple: { value: new THREE.Vector4(1, 1, 1, 1) }, uRipple2: { value: new THREE.Vector4(1, 1, 0, 0) },
      uSimFA: a?.uF ?? { value: null }, uSimWA: a?.uW ?? { value: null }, uSimBoxA: { value: a?.box ?? none },
      uSimFB: b?.uF ?? { value: null }, uSimWB: b?.uW ?? { value: null }, uSimBoxB: { value: b?.box ?? none },
    },
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines,
    // (blended by its alpha, which is 1 but where it runs on into another river's water and fades out; drawn with the
    // opaque things still, in its order)
    // ACCRA: a storm drain's not blended (it joins none: its alpha is 1), so the GPU skips the drain's floor under it
    // (blended, the floor was shaded and then the water over it: 0.3 to 0.75 ms near the drains)
    blending: v.opaque ? THREE.NoBlending : THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  setSurface(m, s);
  m.name = 'river-water';
  // ACCRA: (not a storm drain's: it joins no other water, and the offset, about a pixel's size in metres, put it behind
  // the drain's floor wherever it lies less than that over the floor: 3 cm of water went under it from 37 m)
  if (order > 0 && !v.opaque) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2 * order; }
  // its simulated squares' fine meshes: the same water, its vertices moved by the simulation (the same uniforms,
  // by reference: a setting changed is changed for both)
  if (v.sim && slots.length) {
    const p = new THREE.ShaderMaterial({
      uniforms: m.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: { ...defines, PATCH: '' },
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    p.name = 'river-water-plunge';
    p.polygonOffset = m.polygonOffset; p.polygonOffsetFactor = m.polygonOffsetFactor; p.polygonOffsetUnits = m.polygonOffsetUnits;
    m.userData.patch = p;
  }
  return m;
}

/** a river's surface settings into its material: no rebuild, no new program */
/** the rocks whose foam the water's shader draws (the build's rockFoam: 8 numbers a rock) */
export function setRocks(m: THREE.ShaderMaterial, a: Float32Array): void {
  const v = m.uniforms.uRocks.value as THREE.Vector4[], n = Math.min(ROCK_FOAM, Math.floor(a.length / 8));
  for (let i = 0; i < n; i++) { v[i * 2].set(a[i * 8], a[i * 8 + 1], a[i * 8 + 2], a[i * 8 + 3]); v[i * 2 + 1].set(a[i * 8 + 4], a[i * 8 + 5], a[i * 8 + 6], a[i * 8 + 7]); }
  m.uniforms.uRockN.value = n;
}

/** a piece of a river's water draws the foam of only the rocks (of the river's rockFoam, 8 numbers each) whose foam
 *  can reach it: what the shader's loop runs over, set just before the piece is drawn (all of a river's rocks for
 *  every pixel of it cost a loop a rock, however far off; the loop, not what it draws, was most of it). The reach
 *  is the shader's own bounds: from 2 widths and half a metre above the rock to three of its foam's lengths below,
 *  widening as it goes */
export function useRocks(mesh: THREE.Mesh, rocks: Float32Array): void {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox!, M = 1.5, keep: number[] = [];
  for (let i = 0; i + 8 <= rocks.length; i += 8) {
    const x = rocks[i], z = rocks[i + 1], Rw = rocks[i + 2], v = Math.max(rocks[i + 3], 0.05), tx = rocks[i + 4], tz = rocks[i + 5], life = rocks[i + 7];
    const L = 3 * Math.max((4.5 + 3 * Rw + 2 * v) * life, (2.5 + 3 * Rw + v) * life), s0 = -2 * Rw - 0.5, w0 = 2.2 * Rw + 0.6, w1 = w0 + 0.15 * L;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [s, a] of [[s0, w0], [s0, -w0], [L, w1], [L, -w1]]) {
      const px = x + tx * s - tz * a, pz = z + tz * s + tx * a;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
    }
    if (x1 < b.min.x - M || x0 > b.max.x + M || z1 < b.min.z - M || z0 > b.max.z + M) continue;
    for (let k = 0; k < 8; k++) keep.push(rocks[i + k]);
  }
  const list = Float32Array.from(keep);
  // (pieces drawn one after another with the same rocks: set once. Kept on the uniform, which a river's simulated
  // squares share with its chunks: a material switch uploads all of them anyway)
  mesh.onBeforeRender = (_r, _s, _c, _g, mat) => {
    // (the editor's picker draws the scene with its own material, which has no uRocks: nothing to set then)
    const m = mat as THREE.ShaderMaterial, u = m.uniforms?.uRocks as (THREE.IUniform & { now?: Float32Array }) | undefined;
    if (!u || u.now === list) return;
    u.now = list;
    setRocks(m, list);
    m.uniformsNeedUpdate = true;
  };
}

export function setSurface(m: THREE.ShaderMaterial, s: RiverSettings): void {
  const d = DEFAULT_SETTINGS, t = TINTS[s.tint] ?? TINTS.mint, u = m.uniforms;
  (u.uAbsorb.value as THREE.Vector3).set(...t.absorb);
  (u.uScatter.value as THREE.Color).setRGB(...t.scatter);
  (u.uFoamTint.value as THREE.Vector3).set(...t.foam);
  (u.uSheetTint.value as THREE.Vector3).set(...t.sheet);
  u.uSmooth.value = s.smoothness;
  u.uClarity.value = s.clarity;
  (u.uSurf.value as THREE.Vector4).set(s.rippleSize ?? d.rippleSize, s.ripples ?? d.ripples, s.refraction ?? d.refraction, s.reflection ?? d.reflection);
  (u.uSurf2.value as THREE.Vector4).set(s.glitter ?? d.glitter, s.sparkle ?? d.sparkle, s.milk ?? d.milk, s.leaves ?? d.leaves);
  // ACCRA: z the shore's lapping (src/data/rivers.ts shoreLap; 1 as it was)
  (u.uPlunge.value as THREE.Vector4).set(s.plungeHeight ?? d.plungeHeight, s.plungeChop ?? d.plungeChop, (s as RiverSettings & { shoreLap?: number }).shoreLap ?? 1, 0);
  (u.uFoamSet.value as THREE.Vector4).set(s.foamSize ?? d.foamSize, s.foamFroth ?? d.foamFroth, 0, 0);
  (u.uRipple.value as THREE.Vector4).set(s.rippleSwell ?? d.rippleSwell, s.rippleFlow ?? d.rippleFlow, s.rippleFine ?? d.rippleFine, s.riffles ?? d.riffles);
  (u.uRipple2.value as THREE.Vector4).set(s.rippleRings ?? d.rippleRings, s.roughWaves ?? d.roughWaves, 0, 0);
}

/** a field a river's build baked (its first, or its second), as a texture (linear, clamped across, the length along) */
export function fieldTexture(r: RiverOut, second = false): THREE.DataTexture {
  const t = new THREE.DataTexture(second ? r.field2 : r.field, r.fieldW, r.fieldH, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** the water other rivers bring into this one (build.ts bakeDye): its texture (as the field's) and colours, onto the
 *  river's material (and its simulated squares', which share its uniforms). Null when none comes in */
export function setDye(m: THREE.ShaderMaterial, r: RiverOut): THREE.DataTexture | null {
  const u = m.uniforms, L = r.dyeLook;
  let n = 0;
  for (let c = 0; c < 4; c++) if (L[c * 9 + 3] + L[c * 9 + 4] + L[c * 9 + 5] > 0) n = c + 1;
  u.uDyeN.value = n;
  if (!n) { u.uField3.value = null; return null; }
  const t = new THREE.DataTexture(r.dye, r.fieldW, r.fieldH, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  u.uField3.value = t;
  for (let c = 0; c < 4; c++) {
    (u.uDyeAbs.value as THREE.Vector3[])[c].fromArray(L, c * 9);
    (u.uDyeSca.value as THREE.Vector3[])[c].fromArray(L, c * 9 + 3);
    (u.uDyeFoam.value as THREE.Vector3[])[c].fromArray(L, c * 9 + 6);
  }
  return t;
}

/** a simulated square's fine mesh (the river's `userData.patch` material moves it) */
export function plungeMesh(p: PlungeOut, mat: THREE.ShaderMaterial): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.mesh.pos, 3));
  g.setAttribute('aFlow', new THREE.BufferAttribute(p.mesh.flow, 4));
  g.setAttribute('aRiv', new THREE.BufferAttribute(p.mesh.riv, 4));
  g.setAttribute('aLip', new THREE.BufferAttribute(p.mesh.lip, 1));
  g.setAttribute('aJoin', new THREE.BufferAttribute(p.mesh.join, 2));
  g.setIndex(new THREE.BufferAttribute(p.mesh.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.x, p.level, p.z), p.size * 0.71 + 1);
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  m.name = 'river-plunge';
  return m;
}

export function chunkMesh(c: ChunkOut, mat: THREE.ShaderMaterial): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
  g.setAttribute('aFlow', new THREE.BufferAttribute(c.flow, 4));
  g.setAttribute('aRiv', new THREE.BufferAttribute(c.riv, 4));
  g.setAttribute('aLip', new THREE.BufferAttribute(c.lip, 1));
  g.setAttribute('aJoin', new THREE.BufferAttribute(c.join, 2));
  // ACCRA: a storm drain's sides (OPAQUE)
  if (c.bank) { const ib = new THREE.InterleavedBuffer(c.bank, 8); g.setAttribute('aBankL', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aBankR', new THREE.InterleavedBufferAttribute(ib, 4, 4)); }
  g.setIndex(new THREE.BufferAttribute(c.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.sphere[0], c.sphere[1], c.sphere[2]), c.sphere[3]);
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  m.name = 'river-chunk';
  return m;
}

// ---------------------------------------------------------------------------------------------- the foam's plates

const fhash = (x: number, y: number, s: number): number => { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** where foam lies, as two plates in one texture, 256 px tiling: G patches (ragged, with holes and torn edges, as
 *  foam is left by water that has pulled it about), B a raft (nearly whole, thin in places). Both are noise bent
 *  through itself (no cells: a pattern of cells showed as a honeycomb where the foam was thick). Made once */
export function foamTexture(): THREE.DataTexture {
  const N = 256, out = new Uint8Array(N * N * 4);
  const vn = (u: number, v: number, p: number, s: number) => {
    const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, w = (n: number) => ((n % p) + p) % p;
    const a = fhash(w(i), w(j), s), b = fhash(w(i + 1), w(j), s), c = fhash(w(i), w(j + 1), s), d = fhash(w(i + 1), w(j + 1), s);
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (u: number, v: number, base: number, oct: number, s: number) => { let n = 0, amp = 0.5, f = base, tot = 0; for (let o = 0; o < oct; o++) { n += amp * vn(u, v, f, s + o * 17); tot += amp; amp *= 0.55; f *= 2; } return n / tot; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    // (bent twice: the first bend's own shape bends the second, which is what gives torn, wispy edges)
    const w1x = fbm(u, v, 3, 3, 31) - 0.5, w1y = fbm(u, v, 3, 3, 47) - 0.5;
    const w2x = fbm(u + 0.35 * w1x, v + 0.35 * w1y, 5, 3, 59) - 0.5, w2y = fbm(u + 0.35 * w1x, v + 0.35 * w1y, 5, 3, 71) - 0.5;
    const pu = u + 0.22 * w1x + 0.1 * w2x, pv = v + 0.22 * w1y + 0.1 * w2y;
    const body = fbm(pu, pv, 4, 5, 3), holes = 1 - Math.abs(2 * fbm(pu, pv, 9, 3, 83) - 1);
    const sheet = Math.min(1, Math.max(0, (body - 0.36) * 2.5)) * (0.7 + 0.3 * holes);
    const raft = Math.min(1, Math.max(0, 0.5 + 1.1 * (fbm(pu + 0.4, pv + 0.2, 6, 4, 23) - 0.38) + 0.22 * (holes - 0.5)));
    const k = (j * N + i) * 4;
    out[k] = 0; out[k + 1] = Math.round(sheet * 255); out[k + 2] = Math.round(raft * 255); out[k + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
