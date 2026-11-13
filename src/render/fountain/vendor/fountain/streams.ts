// The water that stays in one piece: a jet's column (a tube along its stream, laminar glass or white aerated water)
// and a sheet (a bell's dome, a bowl's overflow curtain). One template mesh each (rings x segments), instanced once a
// nozzle; the vertex shader puts every ring where the parcel launched `a` seconds ago is now, at the speed the pump had
// then, so a pulse of pressure climbs the jet and a jet switched off falls away in one piece.
//
// Cost: one draw for a fountain's columns and one for its sheets; vertices (radial+1) x (length+1) a column and
// (around+1) x (down+1) a sheet; pixels: the jets' own (thin) and the sheets' (a curtain round a bowl), shaded once
// (columns front faces only; sheets both faces, back then front).
import * as THREE from 'three';
import { COMMON } from './glsl';

/** a grid of (u, v) in 0..1 as positions: u around, v along; indices for its quads */
export function gridTemplate(nu: number, nv: number): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  let k = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos[k++] = i / nu; pos[k++] = j / nv; pos[k++] = 0; }
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const SHADE = /* glsl */ `
  uniform samplerCube uEnv;
  uniform sampler2D uNoise;
  uniform sampler2D uRefr;
  uniform vec2 uRes;

  // glass water: reflection of the probe by Fresnel, the sun's highlight, what is behind it bent (with refraction)
  vec3 glassWater(vec3 N, vec3 V, vec3 W, out float alpha) {
    float ndv = abs(dot(N, V));
    float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    vec3 R = reflect(-V, N);
    vec3 env = textureLod(uEnv, R, 0.0).rgb;
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 600.0) * 40.0 * step(0.0, uSunDir.y);
    vec3 col = env * F + uSunCol * spec;
    #ifdef REFRACT
      // a rod of water is a lens: what is behind it is pulled across and flipped near its edges
      vec3 Nv = mat3(viewMatrix) * N;
      vec2 suv = gl_FragCoord.xy / uRes - Nv.xy * (0.012 + 0.03 * (1.0 - ndv));
      vec3 bg = texture(uRefr, suv).rgb;
      col += bg * (1.0 - F) * vec3(0.9, 0.97, 0.98);
      alpha = 1.0;
    #else
      alpha = clamp(F + 0.12, 0.0, 1.0);
    #endif
    return col;
  }

  // white water: lit by the sun through it (forward scattering) and on it, by the sky, and its own lamp at night
  vec3 whiteWater(vec3 N, vec3 V, float dens) {
    float wrap = clamp((dot(N, uSunDir) + 0.6) / 1.6, 0.0, 1.0);
    float fwd = hgN(dot(-uSunDir, V), 0.6);
    // (white water scatters light many times: bright even where the sun only grazes it)
    return uSunCol * (0.2 + 0.6 * wrap + 0.12 * fwd * (1.0 - 0.5 * dens)) * step(-0.05, uSunDir.y) + uSkyCol * 0.85 + uGroundCol * 0.15;
  }
`;

const COLUMN_VERT = /* glsl */ `
  ${COMMON}
  attribute float aNoz;
  varying vec3 vWorld; varying vec3 vN; varying vec2 vFlow; varying float vAlpha; varying vec3 vEmit; varying float vAer;
  void main() {
    int i = int(aNoz + 0.5);
    vec4 t0 = noz(i, 0), t1 = noz(i, 1), t2 = noz(i, 2), t3 = noz(i, 3), t4 = noz(i, 4);
    vec4 t5 = noz(i, 5), t6 = noz(i, 6), t7 = noz(i, 7), t8 = noz(i, 8), t9 = noz(i, 9);
    float u = position.x, v = position.y;
    float aer = t2.w, k = t4.z;
    float a = v * t4.w * 1.05;
    float tL = uTime - a;
    vec4 pr = prog(t2.x, t9.w, tL - t2.y);
    float s = pr.x;
    vec3 v0 = t1.xyz * (t1.w * s);
    vec3 vt = termVel(k, 0.15);
    // (the stream wavers more the more air it carries and the further it has gone)
    vec4 w = rand4(uint(i), uint(floor(tL * 6.0)));
    vec4 w2 = rand4(uint(i), uint(floor(tL * 6.0)) + 1u);
    vec3 wob = (mix(w.xyz, w2.xyz, fract(tL * 6.0)) - 0.5) * (0.04 + 0.5 * aer) * s * t1.w * 0.05;
    vec3 c = dragPos(t0.xyz, v0 + wob, vt, k, a);
    vec3 vel = dragVel(v0 + wob, vt, k, a);
    // the parcel's own break-up (a part of its way to the top, or past its landing for a glass arc)
    float aB = max(t4.y * 2.0 * apexTime(v0.y, k), 0.02);
    float ly = landY(c.xz, t5, t6, t7, t8);
    float alive = step(0.03, s) * step(ly - 0.35, c.y);
    // the area keeps the flow: thinner where it runs fast, fatter as it slows at the top; air swells it
    float sp = length(vel), sp0 = max(t1.w * s, 0.1);
    float r = t2.z * sqrt(sp0 / max(sp, 0.25 * sp0 + 0.15)) * (1.0 + aer * (1.2 + 3.2 * min(a / aB, 1.0)));
    r = min(r, t2.z * 9.0);
    // (a glass stream beads just before it breaks: Rayleigh-Plateau)
    r *= 1.0 + (1.0 - aer) * 0.1 * sin(tL * 55.0 + t9.z * 40.0) * smoothstep(0.5, 1.0, a / aB);
    float fade = 1.0 - smoothstep(aB * mix(0.7, 0.4, aer), aB, a);
    // (white water swells into a crown where it breaks up; a column past its break-up keeps its width, unseen)
    r *= alive * (1.0 + aer * 1.6 * smoothstep(0.5, 1.0, a / aB));
    vec3 T = normalize(vel + vec3(0.0, 1e-4, 0.0));
    vec3 side = cross(T, vec3(0.0, 1.0, 0.0));
    side = dot(side, side) < 1e-4 ? normalize(cross(T, vec3(1.0, 0.0, 0.0))) : normalize(side);
    vec3 up2 = cross(side, T);
    float ang = u * 2.0 * PI;
    vec3 n = cos(ang) * side + sin(ang) * up2;
    // white water is ragged: its section bulges and pinches as it goes, and its outline is never round
    float tq = tL * 9.0;
    vec4 b0 = rand4(uint(i) + 911u, uint(floor(tq))), b1 = rand4(uint(i) + 911u, uint(floor(tq)) + 1u);
    vec4 bw = mix(b0, b1, smoothstep(0.0, 1.0, fract(tq)));
    float lobes = bw.x * cos(ang * 2.0 + bw.y * 6.283) + bw.z * cos(ang * 3.0 + bw.w * 6.283);
    r *= 1.0 + aer * (0.55 * (bw.x - 0.5) + 0.3 * lobes) * smoothstep(0.0, 0.25, a / aB);
    vec3 p = c + n * r;
    vWorld = p;
    vN = n;
    // the flow's own coordinates: around, and the launch time (features ride with the water)
    vFlow = vec2(u * 3.0, tL * (1.2 + 0.08 * t1.w));
    vAlpha = fade * alive;
    vAer = aer;
    vEmit = upLight(t3, pr, c.y - t0.y, 1.0 + 0.6 * t1.w * t1.w / (2.0 * G)) * (0.35 + 1.4 * aer);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const COLUMN_FRAG = /* glsl */ `
  ${COMMON}
  ${SHADE}
  varying vec3 vWorld; varying vec3 vN; varying vec2 vFlow; varying float vAlpha; varying vec3 vEmit; varying float vAer;
  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vN);
    float ga;
    vec3 glass = glassWater(N, V, vWorld, ga);
    float ndv = abs(dot(N, V));
    // white water: streaks of foam that ride with the stream
    float n1 = texture(uNoise, vFlow * vec2(1.0, 0.45)).r, n2 = texture(uNoise, vFlow * vec2(2.0, 1.3) + 0.37).g;
    float n3 = texture(uNoise, vFlow * vec2(4.0, 3.1) + 0.71).r;
    float dens = clamp((n1 * 0.7 + n2 * 0.5 + n3 * 0.35 - 0.3) * 2.2, 0.0, 1.0);
    // (thinner towards its end, where it is turning to drops)
    dens *= mix(1.0, smoothstep(0.15, 0.6, n2 + n3 * 0.5), smoothstep(0.4, 0.0, vAlpha));
    float wa = pow(dens, 0.8) * smoothstep(0.05, 0.55, ndv) * mix(1.0, n2 * 1.4, 1.0 - vAlpha);
    vec3 white = whiteWater(N, V, dens) * (0.7 + 0.45 * dens);
    vec3 col = mix(glass, white, vAer);
    float a = mix(ga * smoothstep(0.0, 0.18, ndv), wa, vAer) * vAlpha;
    // its lamp: white water glows with it, a glass stream carries it and shows it at its edges
    col += vEmit * mix(0.4 + 0.6 * (1.0 - ndv), 1.0 + dens, vAer);
    gl_FragColor = vec4(col * a, a);
  }
`;

const SHEET_VERT = /* glsl */ `
  ${COMMON}
  attribute float aNoz;
  varying vec3 vWorld; varying vec3 vN; varying vec2 vFlow; varying float vAlpha; varying vec3 vEmit; varying float vEdge;
  varying float vAer; varying float vEnds;
  varying vec4 vFall;
  varying vec4 vLook; varying float vProg; varying float vWhiteOp;
  varying vec4 vSheet; varying vec3 vMurkC; varying vec3 vFoamT;
  void main() {
    int i = int(aNoz + 0.01);
    float layer = step(0.2, fract(aNoz));
    vec4 t0 = noz(i, 0), t1 = noz(i, 1), t2 = noz(i, 2), t3 = noz(i, 3), t4 = noz(i, 4);
    vec4 t5 = noz(i, 5), t6 = noz(i, 6), t7 = noz(i, 7), t8 = noz(i, 8), t9 = noz(i, 9), t11 = noz(i, 11);
    vec4 t12 = noz(i, 12), t13 = noz(i, 13);
    float u = position.x, v = position.y, k = t4.z;
    float a = v * t4.w * 1.05;
    float tL = uTime - a;
    vec4 pr = prog(t2.x, t9.w, tL - t2.y);
    float s = pr.x;
    // a bell leaves its disc at an angle above horizontal, a curtain its bowl's rim almost level, a weir its lip
    vec3 p0, dir, across; float lip;
    sheetStart(i, t0, t1, t2, t8, t11, u, p0, dir, across, lip);
    vec3 v0 = dir * (t1.w * s * lip);
    vec3 vt = termVel(k, 0.25);
    vec3 c = dragPos(p0, v0, vt, k, a);
    float ly = landY(c.xz, t5, t6, t7, t8);
    // (a row past its landing is held where its column landed: every such row of a column finds the same point, so
    // their triangles have no area. Sent back to the lip, they stretched from the pool to the lip: wedges, a ladder)
    float aw = a;
    if (c.y < ly - 0.08) {
      float lo = 0.0, hi = t4.w * 1.05;
      for (int it = 0; it < 12; it++) {
        float m = 0.5 * (lo + hi);
        vec3 cm = dragPos(p0, v0, vt, k, m);
        if (cm.y < landY(cm.xz, t5, t6, t7, t8) - 0.08) hi = m; else lo = m;
      }
      aw = hi;
      c = dragPos(p0, v0, vt, k, aw);
    }
    vec3 vel = dragVel(v0, vt, k, aw);
    float alive = step(0.03, s);
    // the sheet's normal: across the flow and along it
    vec3 n = normalize(cross(across, normalize(vel)));
    vec3 p = mix(p0, c, alive);
    // (the back layer of a thick sheet: behind the front by its thickness, a little narrower, its features its own)
    p -= n * t11.z * layer * alive;
    vWorld = p;
    vN = n;
    bool weir = t0.w > 4.5;
    float len = weir ? 2.0 * t2.z : 2.0 * PI * max(t2.z, 0.05);
    // (white water's features are shorter in launch time: they stretch as the fall speeds them up)
    vFlow = vec2(u * floor(len * 9.0 + 1.0), tL * mix(1.6, 9.0, t2.w)) + layer * vec2(13.7, 5.3);
    vEdge = v;
    // a thin flow breaks into strands before it lands; less water where the lip carries less
    vAlpha = alive * smoothstep(0.03, 0.25, s * lip);
    vAer = t2.w;
    // (a straight sheet's two ends, in fray widths from them: they pull in and fray as it falls, a rock lip's far more;
    // at the brink it is as wide as the water that comes over it)
    vEnds = weir ? min(u, 1.0 - u) * len / mix(0.04, 0.12 + 0.9 * t11.x, smoothstep(0.0, 0.45, a)) : 1e3;
    vEmit = upLight(t3, pr, max(t0.y - c.y, 0.0), weir ? max(2.0, t0.y - ly) : 1.2);
    // white water's own coordinates: metres across, the lip's time it left (its features ride with it), seconds since
    // the lip, metres above where it lands (the back layer's features its own)
    vFall = vec4((u - 0.5) * len + layer * 7.3, tL + layer * 3.1, a, c.y - ly);
    // its look as asked (spec.ts: glass down to, white, the glass's opacity, streaks), and how far down its drop it is
    vLook = vec4(t11.w, t12.z, t12.w, t13.x);
    vWhiteOp = t13.y;
    // its water's colour (a river's tint): the glass's tint against a clear stream's and its murk, the murk's colour,
    // the white water's
    vSheet = noz(i, 14); vMurkC = noz(i, 15).rgb; vFoamT = noz(i, 16).rgb;
    vProg = clamp(1.0 - (c.y - ly) / max(t0.y - ly, 0.1), 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const SHEET_FRAG = /* glsl */ `
  ${COMMON}
  ${SHADE}
  varying vec3 vWorld; varying vec3 vN; varying vec2 vFlow; varying float vAlpha; varying vec3 vEmit; varying float vEdge;
  varying float vAer; varying float vEnds;
  varying vec4 vFall;
  varying vec4 vLook; varying float vProg; varying float vWhiteOp;
  varying vec4 vSheet; varying vec3 vMurkC; varying vec3 vFoamT;

  // glass water of the nozzle's colour: tinted as its water tints what is seen through it, and as murky as it is (the
  // light its mud scatters back, lit by the sun on it and the sky, in place of what is behind)
  vec3 tinted(vec3 glass, vec3 N, inout float ga) {
    vec3 body = vMurkC * (uSunCol * (0.2 + 0.8 * max(dot(N, uSunDir), 0.0)) * 0.6 * step(-0.05, uSunDir.y) + uSkyCol * 0.85) * 1.6;
    ga = mix(ga, 1.0, vSheet.w);
    return mix(glass * vSheet.rgb, body, vSheet.w);
  }

  // A fall of white water (a river off rock: any sheet that takes air). Its brink is still a glass sheet, turning white
  // within a metre or two, sooner the more air it takes. Below it the water goes down in lumps, a metre or two across
  // and a third of a second of the lip's water apart, which stretch as the fall speeds them up; gaps open between them
  // as it falls, where the rock shows through. Strands run in the lumps, wandering across, never in even lines. The
  // lumps are lit as lumps (a bump from the same field: the sun on their tops, their sides in shade), thin water is
  // greyer than thick, and at the foot it goes into the spray it throws up.
  vec4 fallWater(vec3 N, vec3 V) {
    float X = vFall.x, T = vFall.y, age = vFall.z, above = vFall.w;
    float brk = smoothstep(0.05, 1.5, age);
    // the brink: glass alone, turning white sooner the more air it takes
    float glassK = 1.0 - smoothstep(0.03, mix(0.9, 0.22, vAer), age);
    // the glass base: the sheet of water under its white, as far down the drop as asked (to its foot at 1). The white
    // water is drawn over it, its gaps showing the glass, not the rock
    float ge = vLook.x * 1.15;
    float gK = max(glassK, 1.0 - smoothstep(ge - 0.15, ge, vProg));
    // (a slow wander across, so the lumps and strands bend and merge)
    // (less of it at the brink, where the water is still slow and a wander in its time is a sharp bend in space)
    float wv = texture(uNoise, vec2(X * 0.07, T * 0.4) + vec2(0.31, 0.77)).g;
    float Xs = X + (wv - 0.5) * 3.0 * (0.3 + 0.7 * brk);
    // (the lumps from the noise's larger octaves only, a mip or two down: its fine ones, lit as a bump, are marbling.
    // The fine detail is the streaks')
    float lump = texture(uNoise, vec2(Xs * 0.15, T * 0.7) + vec2(0.17, 0.41), 1.5).r;
    float lump2 = texture(uNoise, vec2(Xs * 0.45, T * 1.7) + vec2(0.63, 0.12), 1.0).g;
    // (streaks, long down the fall: ridged noise here draws rings, like marbled paper)
    float sn = texture(uNoise, vec2(Xs * 1.8, T * 0.3) + vec2(0.05, 0.58), 1.0).r;
    float strand = smoothstep(0.32, 0.72, sn);
    float d = 0.5 + (lump - 0.5) * 2.6 + (lump2 - 0.5) * 1.2;
    // the gaps: none at the brink, opening as it falls, wider the more air it takes (and the less white asked for)
    float thr = mix(-0.3, 0.38, brk * vAer) + (1.0 - vLook.y) * 0.6;
    float cover = smoothstep(thr - 0.08, thr + 0.2, d + 0.3 * (strand - 0.5));
    // (whole at the brink: the gaps open over its first few metres)
    cover = mix(1.0, cover, smoothstep(0.2, 0.7, brk));
    float thick = smoothstep(thr, thr + 0.55, d);
    // the bump: the large lumps stand out of the sheet (none at the glassy brink). The smaller lumps and the streaks
    // only shade it: lit as a bump too, they drew wavy lines like wood grain
    float h = 0.3 * (lump - 0.5) * 2.6 * (1.0 - 0.85 * glassK);
    vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 Nb = normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
    // the glass: a little green with the water's depth, its surface streaked along the flow
    float ga = 0.0;
    vec3 glass = vec3(0.0);
    if (gK > 0.01) {
      glass = tinted(glassWater(normalize(Nb + 0.08 * vLook.w * (sn - 0.5) * cross(N, vec3(0.0, 1.0, 0.0))), V, vWorld, ga) * vec3(0.78, 0.92, 0.86), Nb, ga);
      ga = clamp(ga * vLook.z, 0.0, 1.0) * gK;
    }
    // white: light scattered back many times; less of it where the water is thin (greyer, a little of the sky's blue)
    vec3 wcol = whiteWater(Nb, V, thick) * (0.62 + 0.3 * thick + 0.16 * strand);
    wcol = mix(wcol, uSkyCol * 0.7, 0.25 * (1.0 - thick)) * vFoamT;
    float w = (1.0 - glassK) * mix(0.4, 1.0, vAer);
    // (as much of it as asked, and as opaque: none at 0)
    float wa = clamp(cover * (0.8 + 0.2 * thick) * w * min(vLook.y * 2.0, 1.0) * vWhiteOp, 0.0, 1.0);
    // at the foot it goes into its own spray: thinner and ragged, the last metres hidden in it (glass less so)
    float foot = 1.0 - smoothstep(0.1, 2.6, above + (lump2 - 0.5) * 2.0);
    wa *= 1.0 - 0.7 * foot;
    ga *= 1.0 - foot * mix(0.7, 0.3, gK);
    // (its two ends fray)
    float fray = smoothstep(0.0, 1.0, vEnds - 0.8 * (lump2 - 0.3)) * vAlpha;
    wa *= fray; ga *= fray;
    // the white over the glass
    float a = wa + ga * (1.0 - wa);
    return vec4(wcol * wa + glass * ga * (1.0 - wa) + vEmit * (0.5 + w) * a, a);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    // (a sheet that takes air is white water: its own look. vAer is the nozzle's, the same over the whole draw)
    if (vAer > 0.01) { gl_FragColor = fallWater(N, V); return; }
    float ga = 1.0;
    // (white water hides the glass under it: past three quarters aerated it is not worked out)
    vec3 col = vAer < 0.8 ? tinted(glassWater(N, V, vWorld, ga), N, ga) * (1.0 - 0.75 * vAer) : vec3(0.0);
    ga = clamp(ga * vLook.z, 0.0, 1.0);
    // the flow's streaks (fine across, long down), and the sheet tearing into strands near its foot
    // (two scales of streak, the finer drifting across the coarser, so they never line up in a comb)
    float st = texture(uNoise, vFlow * vec2(0.37, 0.12)).r * 0.6 + texture(uNoise, vFlow * vec2(1.13, 0.31) + vec2(0.0, vEdge * 0.3)).g * 0.55;
    float st2 = texture(uNoise, vFlow * vec2(0.23, 0.05) + 0.5).g;
    // (as streaked, and as torn, as asked; as white: its streaks drawn white read as the teeth of a comb)
    float tear = smoothstep(0.3, 1.0, vEdge) * (1.15 - vAlpha * 0.45) * min(vLook.w, 1.0);
    float holes = smoothstep(tear * 0.9, tear * 0.9 + 0.1, st2 * 0.8 + st * 0.35);
    float white = min(smoothstep(0.42, 0.85, st) * (0.3 + 0.7 * vEdge) * vLook.w + 0.25 * smoothstep(0.6, 1.0, vEdge), 1.0) * vLook.y;
    // white water (a river over rock): wide tongues that thicken and thin, streaks within them, packets of foam that
    // ride down and stretch; matte, the cliff seen dark in its gaps
    float tongue = texture(uNoise, vec2(vFlow.x * 0.045, vFlow.y * 0.004)).r;
    float packet = texture(uNoise, vec2(vFlow.x * 0.21, vFlow.y * 0.05) + 0.6).g;
    float ww = clamp(0.42 + 0.8 * tongue + 0.45 * (packet - 0.5) + 0.2 * (st - 0.5) - 0.25 * vEdge * (1.0 - tongue), 0.0, 1.0);
    white = clamp(mix(white, ww * vLook.y, vAer) * vWhiteOp, 0.0, 1.0);
    // (it parts between its tongues, down the fall, never across it: the gaps follow the tongues alone)
    float gap = clamp(0.35 + 1.1 * tongue + 0.25 * (st2 - 0.5) - 0.35 * vEdge * (1.0 - tongue), 0.0, 1.0);
    holes = mix(holes, holes * smoothstep(0.08, 0.32, gap), vAer);
    vec3 wcol = whiteWater(N, V, white) * vFoamT;
    col = mix(col, wcol, white * mix(0.7, 0.95, vAer));
    float ndv = abs(dot(N, V));
    float a = mix(ga, 1.0, white * mix(0.7, 0.92, vAer)) * vAlpha * holes * mix(1.0, smoothstep(0.0, 0.2, ndv), 0.5);
    // (white water is nearly opaque where it is thick: light scatters in it many times)
    a = mix(a, smoothstep(0.08, 0.55, white) * 0.97 * vAlpha * holes, vAer);
    // (a straight sheet frays at its two ends)
    a *= smoothstep(0.0, 1.0, vEnds - 0.6 * st2 * step(100.0, -vEnds + 200.0));
    col += vEmit * (0.5 + white);
    gl_FragColor = vec4(col * a, a);
  }
`;

export interface StreamUniforms { [k: string]: THREE.IUniform }

function make(vert: string, frag: string, u: StreamUniforms, refract: boolean, sheet: boolean): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    side: sheet ? THREE.DoubleSide : THREE.FrontSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    defines: refract ? { REFRACT: '' } : {},
  });
  m.name = sheet ? 'fountain-sheet' : 'fountain-column';
  return m;
}

export const columnMaterial = (u: StreamUniforms, refract: boolean) => make(COLUMN_VERT, COLUMN_FRAG, u, refract, false);
export const sheetMaterial = (u: StreamUniforms, refract: boolean) => make(SHEET_VERT, SHEET_FRAG, u, refract, true);

/** one fountain's columns or sheets: the template instanced once a nozzle (aNoz: the nozzle's row in the table) */
export function streamMesh(template: THREE.BufferGeometry, rows: number[], mat: THREE.ShaderMaterial, sphere: THREE.Sphere): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.index = template.index;
  g.setAttribute('position', template.getAttribute('position'));
  g.setAttribute('aNoz', new THREE.InstancedBufferAttribute(new Float32Array(rows), 1));
  g.instanceCount = rows.length;
  g.boundingSphere = sphere.clone();
  const m = new THREE.Mesh(g, mat);
  m.matrixAutoUpdate = false;
  m.renderOrder = 10;
  return m;
}
