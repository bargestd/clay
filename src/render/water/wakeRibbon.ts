// The wakes of the boats under way on the plain sheet of Low and Medium (Quality.wakes: the nearest one, the nearest two), which has no
// height to it and nothing of its own to show them with (plainSea.ts, plainSurf.ts): a ribbon laid on the sheet, one draw for all of
// them. High and Ultra have theirs in the WebGPU sea (../gpuocean/wake.wgsl); this is the same wake, its two parts worked out in the same
// way from the way each boat came by (wasm/accra-sea run.rs, handed over by boatRuns.ts):
//  - her waves, as the two arms they make. At every moment she sends waves off at every angle, and where they are now is a sheet of
//    water folded over along its outermost line, some 19 degrees either side of a straight run and bent round a bend. The band inside
//    that line is laid here, and it shows the light and the shade that water of a wave's slope would have where the sheet is flat, with a
//    little foam where a crest is steep;
//  - what she stirs up: white water thrown off her bow in two lines, a thin line of it along her, the boil behind her stern, and out of
//    that two edges of foam with milky water between them, wider, thinner and more broken the older it is; in a bend the outer edge has
//    most of it.
// The foam is the photograph the sheet has loaded already, and it stays where it was left on the water: only how much of it shows
// changes. It has no light of its own: the sun, the sky and the lamps light it as they do the sheet's foam, and it is dark at night.
// A vertex is put in its place in the vertex shader, out of a small texture of the trails that is written once a frame (1,312 bytes a
// wake); nothing here goes over vertices or places. No boat near: not drawn, nothing written.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { HAZE_FOG, HAZE_PARS } from '../materials';

/** a trail as run.rs lays it out: eight numbers of her, then the places she was at, four numbers each, the newest first */
const NODES = 80, TRAIL = 8 + NODES * 4;
/** the lattice, the same one for each of a wake's three parts (an arm, the other arm, the strip): rows back along her way, columns across */
const ROWS = 41, ACROSS = 15, PARTS = 3, LAST = NODES - 1;
/** where the arms' sheet is folded on a straight run (35.26 degrees off her heading, the waves of the 19.47 degree line), and the share of
 *  the columns outside it: a column lies on the fold itself, so the arm's edge is a line of the lattice and not a row of teeth */
const FOLD = 0.61548, OUT = 3 / (ACROSS - 1);
/** after how many metres all that is fixed to the water comes round again, to the millimetre: every pattern's own length goes into it whole
 *  times, so a place needs only what is left of it past the last such line, and the kilometres stay out of the shader's numbers */
const AGAIN = 320;
/** how far over the sheet it lies (m). It is drawn after the sheet, which with Quality.surf writes no depth. Without, the sheet is opaque and
 *  does write it, and this keeps the two apart: some thirty steps of a 24-bit depth buffer at 900 m from an eye 2 m up with the near plane
 *  10 cm off (and the sheet's triangles, 1,250 m wide, lie under the earth's curve, never over it) */
const LIFT = 0.03;
/** how far any of a wake reaches from the middle of her tile, in tiles' sides: the trail stays inside the tile, the arms do not */
const REACH = 0.94;

const VERT_PARS = /* glsl */ `
  uniform highp sampler2D uTrail;
  // where her tile's corner is: from the first one's (which the object stands at), and past the last ${AGAIN} m line of the world
  uniform vec4 uAt[MOST];
  uniform float uCurv;
  // (none of these is flat: Metal has no last-vertex rule, and ANGLE makes the index buffer over again for a program that asks for one)
  varying vec3 vHazeW;
  varying vec2 vP, vR, vWay;
  varying vec4 vA, vB, vHer;
  // the place she was at (x, z) and her velocity there
  vec4 way(int j) { return texelFetch(uTrail, ivec2(clamp(j, 0, ${LAST}) + 2, gl_InstanceID / ${PARTS}), 0); }
  // how long ago, of all the time the trail goes back (run.rs aged)
  float aged(int j) { return pow(float(clamp(j, 0, ${LAST})) / ${LAST}.0, 1.5); }
  // where the waves are now that she sent off at such a place t seconds ago, at that angle to her heading: they carry on half as fast as their crests
  vec2 sent(vec4 w, float t, float angle, float off) {
    float U = max(length(w.zw), 0.5), c = cos(angle);
    vec2 d = w.zw / U;
    return w.xy + d * off + (d * c + vec2(-d.y, d.x) * sin(angle)) * (0.5 * U * c * t);
  }`;
const VERT = /* glsl */ `
  int boat = gl_InstanceID / ${PARTS}, part = gl_InstanceID - boat * ${PARTS};
  vec4 her = texelFetch(uTrail, ivec2(0, boat), 0), how = texelFetch(uTrail, ivec2(1, boat), 0);
  // (hf: half her length. size: how much of a big canoe she is, 0 a jet ski, as wake.wgsl has it)
  float now = max(how.x, 0.5), hf = how.y, lasts = max(how.w, 1.0), size = clamp((hf - 1.14) / 5.86, 0.0, 1.0);
  // (the oldest row comes first: where she crosses her own wake the newer water is laid over the older)
  int row = int(position.y + ${((ROWS - 1) / 2 + 0.5).toFixed(1)});
  vec2 at;
  if (part == 2) {
    // ---- the strip: from just before her bow to her stern, then along the way her stern came
    int j = int(float(max(row - 1, 0)) * ${(LAST / (ROWS - 2)).toFixed(6)} + 0.5);
    vec4 w = way(j);
    // (x: how far before her middle, t: how long ago her stern was there, since: how long ago her bow was)
    float U = length(w.zw), t = lasts * aged(j), x = -hf - now * t, since = t + 2.0 * hf / now;
    vec2 e = U > 0.05 ? w.zw / U : her.zw, mid = w.xy - e * hf;
    if (row == 0) { x = hf + 0.7; since = -0.7 / now; e = her.zw; mid = her.xy + e * x; }
    vec2 side = vec2(-e.y, e.x);
    // half how wide the foam behind her lies (wake.wgsl fs_wash), and how far the water off her bow has been thrown. (And room
    // to her right, where what the motor throws back lies at first: FRAG's aside)
    float wide = mix(0.26, 0.40, size) + mix(0.36, 0.60, size) * sqrt(t);
    // (it draws in once that water has got as far as it gets and its foam has gone, sooner the faster she goes: by the clock alone it cut the
    // line off a slow boat's bow with a ruled edge, 23 Dec 2026)
    float thrown = min(0.7 + 0.42 * max(U, 0.75) * max(since, 0.0), mix(2.9, 5.6, size)) * (1.0 - smoothstep(1.5, 4.0, since - mix(2.3, 4.9, size) / max(0.4 * U, 0.3)));
    // (at a crawl there is nothing of a wake to see: no breadth, here or in the arms, so no pixels)
    float d = U > 1.2 ? position.x * max(1.9 * wide + 0.85 * size * exp(-t / 1.4), thrown) : 0.0;
    // how hard she was turning (m/s2, to the right): how her velocity changed over a good part of a second
    int a = max(j - 6, 0), b = min(j + 6, ${LAST});
    float turn = dot((way(a).zw - way(b).zw) / (lasts * (aged(b) - aged(a))), side);
    at = mid + side * d;
    vA = vec4(x, d, row == 0 ? 0.0 : t, since);
    vB = vec4(turn, U, how.z * (1.0 - smoothstep(0.7, 1.0, aged(j))), wide);
    vWay = side;
  } else {
    // ---- an arm: a row is a moment, a column an angle, from a little inside the fold (the long waves that follow her) out to the
    // shortest that is laid; far back, where the band would be metres of nothing much, it ends sooner
    int j = int(float(row) * ${(LAST / (ROWS - 1)).toFixed(6)} + 0.5);
    vec4 w = way(j);
    float U = max(length(w.zw), 0.5), t = lasts * aged(j), s = U > 1.4 ? 0.5 * position.x + 0.5 : ${OUT.toFixed(6)};
    vec2 d = w.zw / U;
    float least = max(acos(clamp(sqrt(mix(1.15, 1.9, size) * 9.81 / (6.2832 * U * U)), 0.05, 0.98)), 0.66);
    least = mix(least, min(least, 1.06), smoothstep(3.0, 12.0, t));
    float angle = (s < ${OUT.toFixed(6)} ? mix(0.48, ${FOLD}, s / ${OUT.toFixed(6)}) : mix(${FOLD}, least, (s - ${OUT.toFixed(6)}) / ${(1 - OUT).toFixed(6)})) * (part == 0 ? -1.0 : 1.0);
    float c = cos(angle), off = 0.9 * hf;
    vec2 dir = d * c + vec2(-d.y, d.x) * sin(angle);
    // how high they stand: how much of what was sent lies over how much of the water, and why each share of it, is in wake.wgsl vs_wave;
    // how much there is of all of it is set here by eye, for a sheet that stays flat
    int a = max(j - 1, 0), b = min(j + 1, ${LAST});
    vec4 newer = way(a), older = way(b);
    float ta = lasts * aged(a), tb = lasts * aged(b);
    vec2 along = (sent(older, tb, angle, off) - sent(newer, ta, angle, off)) / (tb - ta);
    vec2 across = (-sin(angle) * dir + c * vec2(-dir.y, dir.x)) * (0.5 * U * t);
    float over = along.x * across.y - along.y * across.x;
    float soft = 0.175 * U * U * t * pow(max(4.905 * t / U, 1.0), -0.3333) + 4.0, k = 9.81 / (U * U * c * c);
    // (arm: the angle her two arms lie at, and how near to it this is: wake.wgsl armAt, armOf)
    float lies = max(${FOLD}, acos(clamp(sqrt(mix(8.0, 9.0, size) * 9.81 / (6.2832 * U * U)), 0.05, 0.98))), out1 = (abs(angle) - lies) / (0.245 * cos(lies)), arm = exp(-out1 * out1);
    float high = mix(0.6, 1.3, size) * how.z * smoothstep(0.5, 4.2, U) * sqrt(exp(-mix(0.05, 0.25, size) * k * k / (1.0 + 0.4 * k * k)) / (c * c) / (abs(over) + soft)) * exp(-0.006 * k * t);
    high *= 1.0 + mix(6.0, 2.5, size) * arm;
    // (nothing at any edge of the band, nor at its two ends)
    high *= smoothstep(0.1, 0.7, t) * (1.0 - smoothstep(0.8, 1.0, t / lasts)) * smoothstep(0.0, ${OUT.toFixed(6)}, s) * (1.0 - smoothstep(0.8, 1.0, s));
    at = w.xy + d * off + dir * (0.5 * U * c * t);
    vA = vec4(t, angle, min(high, 0.28 / k), arm);
    // how far from the fold, 0 on it, in the breadth a wave has there: over, and how quickly it changes along and across, say how many metres that is.
    // (bend: how fast she was turning, rad/s to the right. Reckoned as on a straight run it came out up to twice as far as it is on the outside of a
    // bend, so the arm came up there within a foot, with a rim like a pane of glass, 23 Dec 2026)
    float bend = dot(newer.zw - older.zw, vec2(-d.y, d.x)) / (U * (tb - ta)), cs = c * sin(angle);
    vec2 folds = 0.5 * U * U * t * ((3.0 * cs - (2.0 * c * c - 1.0) * bend * (0.5 * t + 2.0 * off / U)) * along + 0.5 * cs * bend * across);
    vB = vec4(clamp(over / (U * sqrt(0.164 * length(folds)) + 0.5), -3.0, 3.0), U, how.z, 0.0);
    vWay = dir;
  }
  // (x: 1 in an arm, 0 in the strip, and that at every corner: the canvas has several samples a pixel, so one at a triangle's edge is worked
  // out a little way outside it, and what changes across a wake far off is anything there. w: how far out in the strip, 1 at its edge)
  vHer = vec4(part == 2 ? 0.0 : 1.0, hf, size, position.x);
  vR = vec2(dot(at - her.xy, her.zw), dot(at - her.xy, vec2(-her.w, her.z)));
  vP = at + uAt[boat].zw;
  vec3 transformed = vec3(at.x + uAt[boat].x, 0.0, at.y + uAt[boat].y);
  vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  { vec2 d = vHazeW.xz - cameraPosition.xz; transformed.y -= uCurv * dot(d, d); }
  // (from under the water the sheet is not drawn, nor is this: all of it in one point is no triangle)
  if (cameraPosition.y < vHazeW.y) transformed = vec3(0.0);`;

const FRAG_PARS = /* glsl */ `
  uniform sampler2D uFoam;
  varying vec3 vHazeW;
  varying vec2 vP, vR, vWay;
  varying vec4 vA, vB, vHer;
  ${HAZE_PARS}
  // What is laid over the sheet is mixed with it where the picture is written, and that is one of two things: the canvas itself, in the
  // numbers a screen is given (Low and Medium as they are), or a target of light (the lighting's, the sea's test pages). A share that
  // looks right in the one is too much or too little in the other. SEEN: light as the mixing sees it, near enough. SHARE: what a share
  // of white over dark water judged on the canvas comes to in light
  #ifdef TONE_MAPPING
  #define SEEN(x) sqrt(x)
  #define SHARE(x) (x)
  #else
  #define SEEN(x) (x)
  #define SHARE(x) ((x) * (0.26 + 0.74 * (x)))
  #endif
  vec3 upV, flatShine;`;
// (every light, a street's lamp too, comes through here once: its shine on the leaning water is Phong's own sum, its shine on the sheet
// as it lies is wanted beside it, for an arm in the sun's glitter is only what the two differ by)
const FRAG_LIGHT = /* glsl */ `#include <lights_phong_pars_fragment>
  void RE_Direct_Wake(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight) {
    RE_Direct_BlinnPhong(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    flatShine += saturate(dot(upV, directLight.direction)) * directLight.color * BRDF_BlinnPhong(directLight.direction, geometryViewDir, upV, material.specularColor, material.specularShininess);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Wake`;
// (in the place of three's normal maps: what is there, how much foam and stirred water, and which way the water leans)
const FRAG = /* glsl */ `
  float hf = vHer.y, size = vHer.z, U = vB.y;
  // how far off her side: her outline where the water meets her (craft.rs section(), 0.42 m deep)
  float ahead = vR.x / hf, e2 = min(ahead * ahead, 1.0), gap = abs(vR.y) - (0.19 + 0.0943 * hf) * (1.0 - e2) * (1.0 + 0.15 * e2);
  // the photograph twice, turned and at two sizes, each pushed about by metres in long bends that its tile does not share: neither comes
  // round again along any way she can take (tried over 90 m of 26 headings: no more alike than chance), and its shares change slowly.
  // (No steeper bends than these: they drew it out to three and a half times its breadth in places, and it lay there combed, 23 Dec 2026)
  vec2 bent = 0.9 * sin(vP.yx * 0.255254 + vec2(2.1, 0.4)), q = vP + bent, r = vP - 1.5 * sin(vP.yx * 0.15708 + vec2(1.1, 2.4));
  vec4 tile = vec4(0.8 * q.x - 0.6 * q.y, 0.6 * q.x + 0.8 * q.y, 0.25 * vec2(0.28 * r.x + 0.96 * r.y, 0.28 * r.y - 0.96 * r.x)) / 3.2, mark = abs(fract(tile) - vec4(0.9458, 0.0542, 0.9458, 0.0542));
  vec2 raw = vec2(texture(uFoam, tile.xy).r, texture(uFoam, tile.zw).r), star = 1.0 - smoothstep(0.028, 0.04, mark.xz + mark.yw);
  // (a white star is printed near one corner of it, no foam (foamSkin.wgsl), and it lay in old foam every 12.8 m, six decimetres wide: there each size
  // has what the other has, 23 Dec 2026)
  raw += star * (mix(raw.yx, vec2(0.66), star.yx) - raw);
  vec2 ab = raw * raw;
  // (its greys spread evenly from 0 to 1: the darkest, the bubbles' holes, are where foam goes first. Far: how much of them is smaller than
  // a pixel, whose smaller copies of the photograph are plain grey: they are as bright as the whole again, and further down as white)
  float footprint = max(length(dFdx(vP)), length(dFdy(vP))), far = footprint / (footprint + 0.06);
  ab = min(2.27 * ab * ab, 1.0) + 0.11 * far;
  float cover = 0.0, milk = 0.0, rise = 0.0;
  vec2 lean = vec2(0.0);
  if (vHer.x < 0.5) {
    // patches two to four metres wide, no two alike: old foam lasts in them, and they tear its edge
    float lump = 0.45 * dot(sin(vec3(dot(vP, vec2(0.746128, 0.490874)), dot(vP, vec2(-0.569414, 1.178097)), dot(vP, vec2(1.394082, -1.021018))) + vec3(1.6 * bent, 1.3 * (bent.x - bent.y))), vec3(1.0));
    // (on: a jet ski up on the water, which throws it from under her middle and flatter)
    // (go: how much of a wake at that speed, and nothing at the strip's edge, so that its outline never shows)
    float off = abs(vA.y), old = max(vA.z, 0.0), go = smoothstep(1.2, 4.6, U) * vB.z * (1.0 - smoothstep(0.85, 1.0, abs(vHer.w))), on = (1.0 - size) * smoothstep(4.0, 8.5, U);
    // (loose: how ragged an edge is here; the more so the older the water)
    float loose = (ab.y - 0.5) + 0.7 * lump, torn = off + loose * (0.12 + 0.12 * clamp(vA.w, 0.0, 5.0));
    // the white water off her bow: a line that runs outward as she goes on, thick at its front, and rags of foam behind it. It comes up along
    // her first metre or two (there at once it met before her stem, and she pushed a white spike along, 23 Dec 2026)
    float opens = max(U * mix(0.40, 0.30, on), 0.3), since = vA.w - 1.1 * hf * on / max(U, 0.5) - (torn - 0.3) / opens, reach = mix(2.6, 5.2, size), near = 1.0 - smoothstep(0.35 * reach, reach, off);
    float front = smoothstep(-0.05, 0.08, since) * near * smoothstep(0.0, mix(0.1, 0.35, size), vA.w), past = max(since, 0.0);
    float bow = front * (0.92 * exp(-past / mix(0.2, 0.32, size)) + 0.42 * exp(-past / mix(0.7, 1.3, size)));
    // (lead: how far ahead of her middle the water first meets her, in her half lengths: her stem, or on the plane, her bow in the air, a little
    // before her middle. Laid to her stem there too it lay under the air she rides on, cut off by a ruler at its tip, 25 Dec 2026)
    float lead = mix(1.0, 0.25, on), line = 0.85 * exp(-max(gap, 0.0) / 0.2) * (1.0 - smoothstep(lead - mix(0.12, 0.35, on), lead, ahead)) * step(-1.0, ahead);
    // the propeller's: all white right behind it, then an edge either side of it and streaks along the way between them. In a bend the
    // outer edge has the most (a bend throws the water outward), the inner one half. (A canoe's motor hangs over her right quarter: craft.rs
    // MOTOR. What it throws back runs in behind her, as in wake.wgsl; it had come from under her stern, with nothing behind the motor, 23 Dec 2026)
    float aside = 0.85 * size * exp(-old / 1.4), e = vA.y - aside;
    float behind = 1.0 - smoothstep(-hf + mix(-0.3, 0.7, size), -hf + mix(0.6, 1.7, size), vA.x + 0.6 * abs(e)), u = (abs(e) + loose * (0.12 + 0.12 * min(old, 5.0))) / vB.w;
    float outer = 1.0 + clamp(-0.5 * vB.x * sign(e), -0.45, 0.9), broken = max(1.0 + min(0.25 + old / 9.0, 1.0) * lump, 0.0);
    float streak = 0.5 + 0.5 * sin(e * 6.0 + 5.0 * ab.y + 1.7 * sin(vP.x * 0.392699 + vP.y * 0.706858));
    float fresh = 0.97 * exp(-old / 1.6) * (1.0 - smoothstep(0.6, 1.15, u));
    float edges = 0.6 * outer * broken * exp(-old / 8.5) * smoothstep(0.35, 0.92, u) * (1.0 - smoothstep(0.95, 1.4, u));
    float inside = 0.36 * (0.2 + 0.8 * streak) * broken * exp(-old / 5.5) * (1.0 - smoothstep(0.7, 1.15, u));
    cover = (max(bow, line) + behind * max(fresh, max(edges, inside))) * go;
    milk = (behind * (1.0 - smoothstep(0.4, 1.4, u)) * exp(-old / 7.5) * (0.5 + 0.3 * streak + 0.3 * ab.y) + 0.3 * front * exp(-past / 1.2)) * go;
    // the line's front stands up, a small wave of its own (wake.wgsl's arm): its slope along her and across, gone where half a metre is
    // not two pixels (from the side it was a line drawn with a pen)
    float w = (since - 0.1) / 0.16, d = -1.6 * w * exp(-w * w) * mix(0.5, 1.0, size) * near * smoothstep(0.0, 0.5, vA.w) * go * (1.0 - smoothstep(0.1, 0.45, footprint));
    lean = d * (vec2(vWay.y, -vWay.x) * (-1.0 / max(U, 0.5)) + vWay * (-sign(vA.y) / opens));
  } else {
    // the phase of the wave that is here now (a quarter turn apart on the fold's two sides), and how steep it is: nothing on the fold,
    // which is the arm's outer edge, and nothing where a wave is under two or three pixels
    float c = cos(vA.y), k = 9.81 / (U * U * c * c), at = 4.905 * vA.x / (U * c) - 0.7854 * clamp(4.0 - 6.0 * c * c, -1.0, 1.0);
    float e = vA.z * k * smoothstep(0.0, 0.95, abs(vB.x)) * smoothstep(0.0, 0.6, abs(vB.x)) * (1.0 - smoothstep(1.2, 3.0, fwidth(at))), past = fract(at / 6.2832);
    // (steeper than it is: the sheet does not lift, so its slope has to say all of it; sharp at the crest, flat in the trough, a little rough)
    lean = normalize(vWay) * 2.5 * (e * sin(at) + 3.0 * e * e * sin(2.0 * at)) + (ab.yx - 0.5) * 3.2 * e;
    rise = e * cos(at);
    // a crest that stands steep breaks: a sharp front, and foam left behind it that lasts a second
    // and along her two arms it is feathered with foam as far back as they stand up (wake.wgsl fs_wave)
    float bows = vA.w * smoothstep(0.0, 0.5, abs(vB.x)) * smoothstep(0.02, 0.07, vA.z * k) * smoothstep(0.1, 0.5, vA.x) * mix(0.62, 1.0, smoothstep(2.0, 4.6, U));
    cover = 0.95 * bows * mix(0.62, 1.0, smoothstep(-0.2, 0.9, cos(at + 0.35))) * exp(-vA.x / 6.0);
    cover = max(cover, 0.6 * smoothstep(0.07, 0.2, e) * max(exp(-past * 6.2832 * U * c / 9.81 / 1.1), smoothstep(0.94, 1.0, past)));
  }
  // how much of the photograph shows: its whitest first. Half of it soft, so that thin foam is thin and not small
  float mask = mix(ab.x, ab.y, 0.5 + 0.2 * sin(vP.x * 0.15708 + vP.y * 0.11781));
  mask = (mask < 0.5 ? 2.0 * mask * mask : 1.0 - 2.0 * (1.0 - mask) * (1.0 - mask)) - (1.0 - cover);
  float white = 0.35 * smoothstep(-0.32, 0.0, mask) + 0.65 * smoothstep(-0.04, 0.2, mask);
  // (a pixel that holds holes and what is between them has the share of it that is white: no less foam from far off than close by)
  white = 0.92 * mix(white, clamp(mask + 0.5, 0.0, 1.0), min(1.25 * far, 1.0)) * smoothstep(0.0, 0.08, cover);
  vec3 eyeW = normalize(cameraPosition - vHazeW), leanW = normalize(vec3(-lean.x, 1.0, -lean.y));
  normal = (viewMatrix * vec4(leanW, 0.0)).xyz;
  upV = viewMatrix[1].xyz; flatShine = vec3(0.0);`;
const FRAG_OUT = /* glsl */ `
  vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, sky = reflectedLight.indirectDiffuse;
  // the water as plainSurf.ts has it deep down
  vec3 body = vec3(0.012, 0.062, 0.08) * lit, laid = vec3(0.0);
  float left = 1.0;
  {
    // how bright water that leans so would be against the sheet as it lies: more or less of the sky in it, from another height of the sky,
    // the sun's shine come or gone, and in a crest the light that comes through it. Then so much of the sky's colour, or of the deep
    // water's, is laid as makes the one into the other: a line of light, a line of shade
    // (The sheet is no mirror: its ripples turn some of it to the eye however low that is, so from under some 15 degrees it gives back an eighth
    // of the sky, where a flat face gives a third to all of it. Taken for one it was thought four times as bright as it is, and from the beach
    // a crest that was to be a shade lighter was a white streak, 23 Dec 2026. Water that leans away gives back more, that leans to the eye less:
    // the mean over its ripples, and twice that, for a sheet that hides nothing behind its waves.) (Held at 1 as well: two directions of length 1
    // can come to a hair more, and a power of less than nothing is not a number, which a lit picture's bloom spreads over all of it)
    float turned = dot(leanW, eyeW), along = 1.0 - smoothstep(0.2, 0.65, eyeW.y), up = 2.0 * turned * leanW.y - eyeW.y, away = eyeW.y - turned;
    vec2 face = clamp(vec2(eyeW.y, turned), 0.0, 1.0);
    face *= face;
    face = 0.02 + 0.98 * pow(1.0 - min(sqrt(sqrt(face * face + 0.018 * along)), 1.0), vec2(5.0));
    float was0 = face.x, is0 = face.y * (1.0 + (away > 0.0 ? 2.4 : 1.3) * along * away / (0.3 + abs(away)));
    vec3 sky0 = sky * mix(1.15, 0.45, sqrt(clamp(eyeW.y, 0.0, 1.0))), sky1 = sky * mix(1.15, 0.45, sqrt(clamp(up, 0.0, 1.0)));
    vec3 wave = body * (1.0 + 4.0 * rise) + vec3(0.0, 0.2, 0.17) * max(rise, 0.0) * lit, shine = reflectedLight.directSpecular - flatShine;
    // (it breaks up into sparks: the sheet's own ripples would do that to it)
    if (shine.g > 0.0) shine *= mix(3.0 * ab.x * ab.x * ab.x, 0.75, far);
    float was = SEEN(luminance(body + was0 * sky0 + flatShine)), is = SEEN(max(luminance(wave + is0 * sky1 + flatShine + shine), 0.0));
    vec3 to = is > was ? wave * 2.0 + sky1 + flatShine + max(shine, 0.0) : body * 0.6;
    float a = is > was ? clamp((is - was) / max(SEEN(luminance(to)) - was, 1e-5), 0.0, 1.0) : clamp((was - is) / max(was - SEEN(luminance(to)), 0.3 * was + 1e-5), 0.0, 0.08);
    // (a shade no deeper than a twelfth; a fifth was still two dark dashes behind a canoe that turned, 25 Dec 2026: over the turquoise by the shore the arms were two dark strokes with cut ends, 24 Dec 2026)
    laid = to * a; left = 1.0 - a;
  }
  float m = SHARE(0.62 * min(milk, 1.0)), f = SHARE(white);
  laid = mix(laid, vec3(0.2, 0.44, 0.41) * lit, m); left *= 1.0 - m;
  laid = mix(laid, vec3(0.82, 0.84, 0.85) * (0.5 + 0.6 * mix(raw.x, 0.88, far)) * lit, f); left *= 1.0 - f;
  // (under a third of a screen's step: at eight times this the arm's light ended in a faint line, 23 Dec 2026. And nothing of it in the boat
  // herself: a canoe is open, and her boards lie lower than the water. Only here: once a pixel is let go of, what changes from it to the ones
  // beside it, which the sums above ask for, is not known)
  // (a jet ski is closed, and hides what is under her herself: what is left out for her showed as a wedge of bare water under a lifted bow)
  if (left > 0.9995 || (gap < 0.0 && e2 < 1.0 && size > 0.15)) discard;
  outgoingLight = laid / (1.0 - left);
  diffuseColor.a = 1.0 - left;
  #include <opaque_fragment>`;

export class WakeRibbons {
  /** whether it is `visible` is set()'s to say, every frame: whoever hides the sheet does it by the sheet's layers, and this one is to have the
   *  same ones (`object.layers = sheet.layers`) */
  readonly object: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshPhongMaterial>;
  private readonly most: number;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly way: THREE.DataTexture;
  private readonly at: THREE.Vector4[];
  private readonly bytes: number;
  /** the trails as they were last handed over, and as much of them as there is room for */
  private from: Float32Array | null = null;
  private part: Float32Array | null = null;

  /** `most` wakes (Quality.wakes: 1 on Low, 2 on Medium); `foam`: the sheet's photograph (plainSurf.ts uFoamTile), which stays the sheet's;
   *  `seen`: the bit of the stencil that the sheet sets where it is drawn, and the ribbon is drawn there only: not in the other boats a
   *  wake runs under, which the sheet is kept out of (Quality.hulls), nor on the sand past the water's edge. 0: it sets none */
  constructor(most: number, foam: THREE.Texture, shared: { uHaze: { value: number }; uCurv: { value: number } }, seen = 0) {
    this.most = most;
    this.data = new Float32Array(most * TRAIL);
    this.way = new THREE.DataTexture(this.data, TRAIL / 4, most, THREE.RGBAFormat, THREE.FloatType);
    this.at = Array.from({ length: most }, () => new THREE.Vector4());
    // white, and a shine as wide as the sheet's (roughness 0.12 broken up by its ripples); its colours are laid in FRAG_OUT
    const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: new THREE.Color(0.02, 0.02, 0.02), shininess: 90, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    if (seen) { m.stencilWrite = true; m.stencilWriteMask = 0; m.stencilFunc = THREE.EqualStencilFunc; m.stencilRef = m.stencilFuncMask = seen; }
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTrail: { value: this.way }, uAt: { value: this.at }, uFoam: { value: foam }, uHaze: shared.uHaze, uCurv: shared.uCurv });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS.replace('MOST', String(most))}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', VERT);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <lights_phong_pars_fragment>', FRAG_LIGHT)
        .replace('#include <normal_fragment_maps>', FRAG).replace('#include <opaque_fragment>', FRAG_OUT).replace('#include <fog_fragment>', HAZE_FOG);
    };
    m.customProgramCacheKey = () => `wake-ribbon-${most}`;
    const flat = new THREE.PlaneGeometry(2, ROWS - 1, ACROSS - 1, ROWS - 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', flat.getAttribute('position'));
    g.setIndex(flat.getIndex());
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere();
    const o = this.object = new THREE.Mesh(g, m);
    o.name = 'wakes';
    o.visible = false;
    o.matrixAutoUpdate = false;
    // over the sheet (src/main.ts ORDER.cut + 1, 11 on the test pages) and under whatever is drawn after it
    o.renderOrder = 11.5;
    // (no click finds it: what is under it is meant)
    o.raycast = () => {};
    this.bytes = this.data.byteLength + g.getAttribute('position').array.byteLength + g.getIndex()!.array.byteLength;
    memory.add('water', this.bytes);
  }

  /** this frame's wakes (boatRuns.ts): `trail` TRAIL numbers a wake, `tiles` four (x and z of her tile's corner, 1 / its side, which boat),
   *  `n` of them; `level` how high the sheet stands (m) */
  set(trail: Float32Array, tiles: Float64Array, n: number, level: number): void {
    const o = this.object, k = Math.min(n, this.most);
    o.visible = k > 0;
    if (!o.visible) return;
    if (trail !== this.from) { this.from = trail; this.part = trail.length > this.data.length ? trail.subarray(0, this.data.length) : trail; }
    this.data.set(this.part!);
    this.way.needsUpdate = true;
    const x = tiles[0], z = tiles[1], side = 1 / tiles[2];
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    for (let i = 0; i < k; i++) {
      const a = tiles[i * 4], b = tiles[i * 4 + 1], u = a - x, v = b - z;
      this.at[i].set(u, v, a - Math.floor(a / AGAIN) * AGAIN, b - Math.floor(b / AGAIN) * AGAIN);
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v);
    }
    const g = o.geometry;
    g.instanceCount = k * PARTS;
    // (a ball round them all, from their tiles alone: out of view, nothing is drawn)
    g.boundingSphere!.center.set((x0 + x1 + side) / 2, 0, (z0 + z1 + side) / 2);
    g.boundingSphere!.radius = REACH * side + Math.hypot(x1 - x0, z1 - z0) / 2;
    o.position.set(x, level + LIFT, z);
    o.updateMatrix();
  }

  /** the photograph stays: it is the sheet's */
  dispose(): void {
    this.object.removeFromParent();
    this.way.dispose();
    this.object.geometry.dispose();
    this.object.material.dispose();
    memory.remove('water', this.bytes);
  }
}
