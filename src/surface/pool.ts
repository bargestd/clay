// A swimming pool's water (the beach bars', 22 Dec 2026: a flat turquoise sheet until then). One level face a pool, its
// texture coordinates 0 to 1 along and across, drawn as what is seen through it: the look goes on into the water, bent by
// the ripples, to the tiled bottom or a side, whose colour the water takes from by the way the light has gone through it;
// the light the ripples gather runs over the bottom (High and Ultra). At night the pool is lit from its long sides.
// The pool's size comes from the face itself; its mean depth is the look's wear, in 2.5 m; its colour is the tiles'.
import { BAR_MIRROR } from './bar';

export const POOL = BAR_MIRROR + 1;

// the ripples of a pool with a little wind on it: wave lengths (m), ways (degrees), steepness, starts
const LEN = [0.25, 0.28, 0.33, 0.38, 0.49, 0.68, 1.12, 1.93];
const WAY = [12, 74, 139, 211, 262, 318, 48, 171];
const STEEP = [0.042, 0.042, 0.044, 0.042, 0.04, 0.036, 0.03, 0.026];
const START = [0.3, 2.1, 4.4, 1.2, 5.6, 3.3, 0.9, 2.7];
const k = LEN.map((l) => (2 * Math.PI) / l), rad = WAY.map((d) => (d * Math.PI) / 180);
const v4 = (a: number[], i: number): string => `vec4(${a.slice(i, i + 4).map((x) => x.toFixed(4)).join(', ')})`;
/** four of the waves, added to the slope `g` and to how the surface bends, `h` (xx, yy, xy) */
const four = (i: number): string => {
  const kx = k.map((q, j) => q * Math.cos(rad[j]!)), ky = k.map((q, j) => q * Math.sin(rad[j]!));
  // (water's own speed for each length, a quarter off for a calmer pool)
  const w = k.map((q) => 0.75 * Math.sqrt(9.81 * q + 7.3e-5 * q ** 3));
  const at = (f: (j: number) => number): number[] => k.map((_, j) => f(j));
  const bend = (f: (j: number) => number): string => v4(at((j) => STEEP[j]! * k[j]! * f(j)), i);
  return `{
      vec4 a = p.x * ${v4(kx, i)} + p.y * ${v4(ky, i)} + t * ${v4(w, i)} + ${v4(START, i)}, c = cos(a), s = sin(a);
      g += vec2(dot(c, ${v4(at((j) => STEEP[j]! * Math.cos(rad[j]!)), i)}), dot(c, ${v4(at((j) => STEEP[j]! * Math.sin(rad[j]!)), i)}));
      h -= vec3(dot(s, ${bend((j) => Math.cos(rad[j]!) ** 2)}), dot(s, ${bend((j) => Math.sin(rad[j]!) ** 2)}), dot(s, ${bend((j) => Math.cos(rad[j]!) * Math.sin(rad[j]!))}));
    }`;
};

/** GLSL, before main */
export const POOL_GLSL = /* glsl */ `
  // the ripples at p (metres) and t (seconds): the surface's slope, and how it bends. Two slow swells carry the waves'
  // lines about, so no grid of them shows
  void poolWaves(vec2 p, float t, out vec2 g, out vec3 h) {
    p += 0.11 * sin(vec2(1.31 * p.y + 0.9 + 0.31 * t, 1.53 * p.x + 2.2 - 0.27 * t))
      + 0.066 * sin(vec2(2.9 * p.y - 1.7 * p.x + 0.23 * t, 2.3 * p.x + 2.1 * p.y + 1.0 - 0.37 * t));
    g = vec2(0.0); h = vec3(0.0);
    ${four(0)}
    #if BAR_TEX > 768
    ${four(4)}
    #endif
  }`;

/** GLSL for the colour step: \`hBase\` is the tiles' colour (linear) and becomes the pool's */
export const POOL_COLOUR = /* glsl */ `
          // the face's own frame in the view's: how fast its coordinates run a metre, so its length and width as well
          vec3 pP0 = dFdx(-vViewPosition), pP1 = dFdy(-vViewPosition), pN = viewMatrix[1].xyz;
          vec3 pC1 = cross(pP1, pN), pC0 = cross(pN, pP0);
          float pDt = dot(cross(pP0, pP1), pN);
          pDt = 1.0 / (abs(pDt) < 1e-12 ? 1e-12 : pDt);
          vec3 pT = (pC1 * hFuX.x + pC0 * hFuY.x) * pDt, pB = (pC1 * hFuX.y + pC0 * hFuY.y) * pDt;
          vec2 pS = 1.0 / clamp(vec2(length(pT), length(pB)), 1e-3, 1.0);
          vec3 pV = normalize(-vViewPosition);
          vec3 pR = normalize(vec3(dot(pV, pT) * pS.x, dot(pV, pB) * pS.y, min(dot(pV, pN), -0.02)));
          vec2 pQ = hFu * pS;
          float pPx = max(length(pP0), length(pP1)), pK = 1.0 - smoothstep(0.03, 0.22, pPx);   // (a pixel of it, metres)
          vec2 pG; vec3 pH;
          poolWaves(pQ, uGrass.x, pG, pH);
          pG *= pK;
          hRockSl = pG;
          vec3 pD = refract(pR, normalize(vec3(-pG, 1.0)), 0.752);
          if (pS.y > pS.x) { pS = pS.yx; pQ = pQ.yx; pD = pD.yxz; }          // (from here on x is along the pool)
          // to the bottom, which falls away along a long pool, or to a side
          float pZ = vPbr.w * 2.5, pSl = pS.x > 7.0 ? 0.5 * pZ / pS.x : 0.0, pZ0 = pZ - 0.5 * pSl * pS.x;
          vec2 pDs = mix(vec2(1e-3), pD.xy, step(1e-3, abs(pD.xy)));
          vec2 pE = (step(0.0, pDs) * pS - pQ) / pDs;
          float pF = (pZ0 + pSl * pQ.x) / max(-pD.z - pSl * pD.x, 0.05), pW = max(min(pE.x, pE.y), 0.0), pL = min(pF, pW);
          bool pFl = pF < pW;
          vec3 pA = vec3(pQ, 0.0) + pD * pL;
          // the tiles, 15 cm, no two quite the same; a dark course round the bottom and at the water's line
          vec2 pU = pFl ? pA.xy : pE.x < pE.y ? pA.yz : pA.xz, pJ = abs(fract(pU / 0.15) - 0.5);
          float pNr = 1.0 - smoothstep(0.03, 0.08, pPx), pAa = pPx / 0.15;
          float pGr = smoothstep(0.476 - pAa, 0.476 + pAa, max(pJ.x, pJ.y));
          vec2 pO = min(pA.xy, pS - pA.xy);
          float pEd = min(pO.x, pO.y);
          float pBd = pFl ? smoothstep(0.3 - pPx, 0.3 + pPx, pEd) * (1.0 - smoothstep(0.45 - pPx, 0.45 + pPx, pEd)) : smoothstep(-0.3 - pPx, -0.3 + pPx, pA.z);
          vec3 pCo = mix(hBase * mix(1.0, 0.86 + 0.24 * hh12(floor(pU / 0.15)), pNr), vec3(0.012, 0.06, 0.2), 0.88 * pBd);
          pCo = mix(pCo, 0.35 * hBase + vec3(0.2, 0.235, 0.235), mix(0.09, 0.75 * pGr, pNr));   // (its joints: grey cement, stained as the tiles)
          pCo *= pFl ? 1.0 - 0.3 * exp(-5.0 * pEd) : 0.74;                     // (its corners, its sides: less of the sky)
          #if BAR_TEX > 768
          // the light the ripples gather: a point of the bottom has its light from a place of the surface a little off,
          // as much of it as the surface there draws together
          if (pK > 0.0) {
            float pC = 0.25 * max(-pA.z, 0.0);
            poolWaves(pA.xy, uGrass.x, pG, pH);
            poolWaves(pA.xy + pC * pG, uGrass.x, pG, pH);
            float pCa = 1.24 / (abs((1.0 - pC * pH.x) * (1.0 - pC * pH.y) - pC * pC * pH.z * pH.z) + 0.22);
            pCo *= mix(1.0, 0.7 + 0.3 * pow(pCa, 1.5), pK * (pFl ? 1.0 : 0.5) * (1.0 - 0.8 * uNight));
          }
          #endif
          // what the water keeps of the light on its way down and up again, red first, and what it gives back itself
          hBase = pCo * exp(-vec3(0.42, 0.055, 0.026) * (pL - 1.15 * pA.z)) + vec3(0.004, 0.034, 0.045) * (1.0 - exp(-0.4 * pL));
          hRufA = 0.2 * (1.0 - pK);
          // at night: lamps under the water, every four or five metres along both long sides
          float pCl = pS.x / max(floor(pS.x / 4.5 + 0.5), 1.0), pLu = (fract(pA.x / pCl) - 0.5) * pCl, pLz = pA.z + 0.5;
          vec2 pLv = vec2(pA.y, pS.y - pA.y);
          float pLi = dot(1.0 / (0.16 + pLu * pLu + pLz * pLz + pLv * pLv), vec2(1.0));
          float pLn = pFl || pE.x < pE.y ? 0.0 : 1.0 - smoothstep(0.09, 0.12 + pPx, length(vec2(pLu, pLz)));
          barLit = uNight * (0.07 + 0.2 * pLi + 6.0 * pLn);`;
