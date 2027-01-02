// What time, weather and fire do to a vehicle (Kobina, 1 Jan 2027: "dirt accumulation", "rusting and aging", "destroying+burning the car and leaving soot"), and its paint's finish after a
// respray. Laid over whatever the body is (src/npc/materials.ts vehicleMaterial), by numbers that say how much; where, by the shape of the vehicle: dust low down, behind its wheels, on its
// tail and on what lies flat; mud thrown up behind the wheels; rust from the sills, the arches and the edges; soot from the bonnet back. docs/game/vehicle-life.md says who owns the numbers.
//
// A vehicle of the game's own has them in its record (src/game/draw.ts WEAR_AT); the street's have none: theirs come from their paint's number and their model by one sum, the same as the
// physics' (docs/game/vehicle-life.md "How old and how dirty a car is before anybody touches it"), so a car taken over is the car it was.
//
// Cost (perf-gate): Quality.carWear. 1 (Medium): in the corners alone, a film of dust low down and a duller coat: no fetch, nothing a pixel. 2 (High, Ultra; the near level, within Quality.lifeNear):
// four fetches of one 256 x 256 tile a pixel of a near body that is not clean (eight along its turns), one branch where it is. 0 (Low): none of this is in any program but that a car has burnt (WEAR_ASH). The tile is 0.34 MB, made at load in a worker.
import { HL } from '../game/shared';
import * as THREE from 'three';

import { memory } from '../stream/memory';

/** the tile's side */
export const WEAR_TILE = 256;
/** the tile the patterns are in (wasm/accra-cars wear.rs): one grey pixel until it has come */
const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); grey.needsUpdate = true;
export const wearTile: { value: THREE.Texture } = { value: grey };
/** given to a program that has no records (a playground, an editor): `uWearAt` -2 and these two: dirt, mud, age, rust; burnt, finish, its wheels' states and how far they lean (src/npc/materials.ts HURT_OF) */
export const wearTry = { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] };
/** where a program finds them: the first texel of the rows and of its vehicles' records (src/game/draw.ts); -1: the street's, by the sum; -2: `wearTry` */
export const WEAR_STREET = { value: new THREE.Vector2(-1, 0) }, WEAR_TRY = { value: new THREE.Vector2(-2, 0) };

export function setWearTile(bytes: Uint8Array): void {
  const t = new THREE.DataTexture(bytes, WEAR_TILE, WEAR_TILE, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  wearTile.value = t; memory.add('street life', Math.round(WEAR_TILE * WEAR_TILE * 4 * 4 / 3));
}
/** on the page, where no worker makes it */
export async function makeWearTile(): Promise<void> { if (wearTile.value !== grey) return; const m = await import('../wasm/cars/accra_cars.js'); await m.default(); setWearTile(m.wear_tile(WEAR_TILE)); }

/** the last two of a vehicle's eight: what state its four wheels are in (three bits each: 1 flat, 2 bent, 4 gone; over them one where the bare rim is on the road) and how far each
 *  leans (five bits each, 16 upright, 0 none said), out of its condition `h` floats into the game's snapshot (src/game/shared.ts HL); materials.ts HURT_OF takes them apart */
export const wheelBits = (c: ArrayLike<number>, h: number): number => c[h + HL.wheels] + (c[h + HL.grind] > 0.05 ? 4096 : 0);
export function wheelLean(c: ArrayLike<number>, h: number): number {
  let n = 0;
  for (let i = 3; i >= 0; i--) { const b = c[h + HL.bend + i]; n = n * 32 + (b === 0 ? 0 : Math.max(1, Math.min(31, Math.round(b * 37.5) + 16))); }
  return n;
}

/** the police's, an ambulance, a fire engine: kept clean (wasm/accra-phys health.rs OFFICIAL has the same). Said to the programs as a quarter on top of the model's role */
export const OFFICIAL = 0.25, official = (name: string | null): boolean => !!name && /police|ambulance|fire-engine/.test(name);

/** the corners' part. WEAR_OF gives `lWa` (dirt, mud, age, rust) and `lWb` (burnt, finish, 0, 1), before the finish is chosen (vehicleLook.ts LOOK_PARTS) */
export const WEAR_PARS = (fine: boolean): string => /* glsl */ `
  uniform vec2 uWearAt; uniform vec4 uWearTry[2];${fine ? '\n  varying vec4 vWear, vWearN, vWearX; varying vec3 vWearP; varying float vWearB;' : ''}`;
export const WEAR_OF = /* glsl */ `
          vec4 lWa = vec4(0.0), lWb = vec4(0.0);
          {
            float lSlot = (lBase - uWearAt.y) / 3.0;
            if (uWearAt.x < -1.5) { lWa = uWearTry[0]; lWb = uWearTry[1]; }
            else if (uWearAt.x > -0.5 && lSlot < 127.5)   /* (the slots, and after them what came off: src/game/draw.ts LOOSE_AT) */ { lWa = lifeAt(uWearAt.x + lSlot * 2.0); lWb = lifeAt(uWearAt.x + lSlot * 2.0 + 1.0); }
            else {
              float h = fract(lM.x * 0.00009173 + lKind * 0.618), d = fract(lM.x * 0.0000513 + lKind * 0.377);
              bool lWork = lRole > 3.5 && lRole < 6.5, lKept = fract(lRole) > 0.1;   // (the police's and the like: OFFICIAL)
              lWa.z = lKept ? 0.1 + 0.2 * h : lWork ? 0.35 + 0.6 * h : taxi ? 0.3 + 0.5 * h : h < 0.2 ? 0.55 + 1.5 * (0.2 - h) : 0.05 + 0.5625 * (h - 0.2);
              lWa.x = lKept ? 0.05 + 0.15 * d : lWork ? 0.1 + 0.42 * d * d : taxi ? 0.05 + 0.25 * d * d : 0.015 + 0.3 * d * d * d;   // (most are washed: one private car in five shows its dust from across the road)
              lWa.w = clamp((lWa.z - 0.5) * 1.1, 0.0, 1.0) * (0.4 + 0.6 * d);
            }
          }`;

/** Quality.carWear 0: no more than that a vehicle has burnt, in the corners: soot, and pale ash on what lies flat */
export const WEAR_ASH = /* glsl */ `
          { float lS = (lBase - uWearAt.y) / 3.0, lBt = smoothstep(0.1, 0.7, uWearAt.x < -1.5 ? uWearTry[1].x : uWearAt.x > -0.5 && lS < 127.5 ? lifeAt(uWearAt.x + lS * 2.0 + 1.0).x : 0.0);
            if (lBt > 0.0) { vLCol = mix(vLCol, mix(vec3(0.022, 0.02, 0.019), vec3(0.15, 0.135, 0.12), smoothstep(0.6, 0.95, normal.y)), lBt); vLMat = mix(vLMat, vec3(0.95, 0.0, 0.0), lBt); } }`;

/** how much of each a place has, by where it is on the vehicle: `n` its way out, `y` how high of all its height, `X` how far ahead the front and the rear axle are, `xl` how far along
 *  (-1 the tail), `ao` what its corners keep from the light (a gap, an arch's lip), `W` the vehicle's own numbers. By the pixel on the near level: at the corners of a door's two large
 *  triangles it had a saw's edge */
const WHERE = /* glsl */ `
            float low = 1.0 - smoothstep(0.02, 0.62, y), flat_ = smoothstep(0.55, 0.95, n.y), tail = smoothstep(0.55, 0.98, -n.x) * smoothstep(-0.6, -0.95, xl);
            // (what the wheels throw: back along the side from each, fading in a metre)
            vec2 lTh = smoothstep(vec2(0.1), vec2(0.42), X) * (1.0 - smoothstep(vec2(0.42), vec2(1.25), X)); float thrown = max(lTh.x, lTh.y) * (1.0 - smoothstep(0.2, 0.55, y));
            float dust = W.x * (0.28 + 0.95 * low + 0.3 * flat_ + 0.5 * tail + 0.55 * thrown), mud = W.y * (0.05 + 1.0 * thrown + 0.65 * low * low + 0.25 * tail * low);
            float rust = W.w * (0.05 + 0.8 * (1.0 - smoothstep(0.1, 0.42, y)) + 0.5 * thrown + 0.3 * flat_ * W.w + 0.3 * (1.0 - smoothstep(0.35, 0.85, ao)));`;

/** the corners: each part's share of it (the glass half the dust, a lamp too; nothing within; a wheel all over, and no rust of its own). In scope: P its part, lWa and lWb, `position` and
 *  `normal` as the model has them, so that it stays on a door that opens and a wheel that turns. `fine`: handed to the pixel's part; else laid on here: the colour `c`, `rough`, the coat */
export const WEAR_CORNER = (fine: boolean, wheels: boolean): string => /* glsl */ `
          {
            bool lOut = !(P > 2.5 && P < 4.5) && !(P > 6.5 && P < 13.5) && !(P > 15.5 && P < 20.5) && P < 25.5, lTyre = aPM.x > 127.5, lSeen = P > 2.5 && P < 9.5;
            vec4 lWm = lOut ? vec4(1.0, 1.0, 1.0, P > 1.5 && !(P > 23.5) ? 0.35 : 1.0) : lSeen ? vec4(0.5, 0.3, 0.0, 0.0) : vec4(0.0);
            vec4 W = lWa * lWm; float y = position.y / max(uBox[lMk].z, 0.5), xl = position.x / uBox[lMk].x; vec2 X = vec2(-9.0);${wheels ? `
            { vec4 ax = uAxle[lMk]; X = vec2(ax.x, ax.w != 0.0 ? ax.w : ax.z != 0.0 ? ax.z : ax.y) - position.x; }` : ''}
            ${fine ? `if (lTyre) { W = vec4(lWa.x * 0.9, lWa.y * 0.9, 0.0, -1.0); }
            vWear = W; vWearP = position; vWearN = vec4(normal, aCol.a); vWearX = vec4(X, y, xl); vWearB = P > 9.5 && P < 12.5 ? 0.0 : lWb.x; if (P > 9.5 && P < 12.5) c *= 1.0 - 0.95 * lWb.x;`
              : `vec3 n = normal; float ao = aCol.a; if (lTyre) W.w = 0.0;${WHERE}
            if (P > 9.5 && P < 12.5) c *= 1.0 - 0.95 * lWb.x;
            float lK = clamp(dust * 0.8 + mud * 0.8, 0.0, 0.85); c = mix(c, vec3(0.38, 0.25, 0.145), lK); rough = mix(rough, 0.95, lK); lCoat *= 1.0 - lK; lCoatR += 0.3 * lK;
            c = mix(c, mix(mix(vec3(0.085, 0.083, 0.082), vec3(0.016, 0.015, 0.014), clamp(0.75 * smoothstep(-0.1, 0.75, xl) + 0.5 * (1.0 - ao), 0.0, 1.0)), vec3(0.075, 0.034, 0.017), 0.8 * (1.0 - smoothstep(0.12, 0.42, y))), smoothstep(0.0, 0.6, lWb.x)); rough = mix(rough, 0.95, lWb.x); metal *= 1.0 - lWb.x; lCoat *= 1.0 - lWb.x;`}
          }`;

/** the pixel's part: declarations; then where the colour is; then, after the normal, the surface; `lWk` says what is left of the coat */
export const WEAR_FRAG_PARS = /* glsl */ `
  uniform sampler2D uWearTile; varying vec4 vWear, vWearN, vWearX; varying vec3 vWearP; varying float vWearB;
  vec4 lWk = vec4(1.0, 0.0, 0.0, 0.0);   // the coat left; how much rougher; what is laid on (0 .. 1) and its roughness
  vec3 lWd = vec3(0.0);                  // the height's slope over the picture, for the rough of rust and the edge of mud`;
export const WEAR_PAINT = /* glsl */ `
        {
          // (vWear: dirt, mud, age, rust of this part; a wheel's rust is -1)
          float any = max(max(vWear.x, vWear.y), max(max(vWear.z, vWear.w), vWearB));
          vec3 wx = dFdx(vWearP), wy = dFdy(vWearP), an = abs(vWearN.xyz);
          if (any > 0.01) {
            vec4 W = vWear; bool lTy = W.w < -0.5; vec3 n = normalize(vWearN.xyz); float ao = vWearN.w, y = vWearX.z, xl = vWearX.w; vec2 X = vWearX.xy;${WHERE}
            if (lTy) { dust = W.x; mud = W.y; rust = -1.0; }
            // (the side it lies on: from above, along, or across; down a side is down the tile)
            bool T = an.y > max(an.x, an.z), S = an.z > an.x;
            vec2 q = T ? vWearP.xz : S ? vWearP.xy : vWearP.zy, qx = T ? wx.xz : S ? wx.xy : wx.zy, qy = T ? wy.xz : S ? wy.xy : wy.zy;
            if (!T) q.x += sign(S ? vWearN.z : vWearN.x) * 3.7;
            vec4 A = textureGrad(uWearTile, q * 0.37, qx * 0.37, qy * 0.37), B = textureGrad(uWearTile, q * 1.91 + 0.31, qx * 1.91, qy * 1.91);
            // (where the body turns from one side to the next the two run into each other, as strong as either alone; laid edge to edge the clouds broke off along the turn. Four
            // fetches more, on that band only. side: how much of it is not seen from above, for what runs down)
            float a1 = max(an.y, max(an.x, an.z)), a3 = min(an.y, min(an.x, an.z)), a2 = an.x + an.y + an.z - a1 - a3, side = T ? 0.0 : 1.0, lOn = 0.5 + 0.5 * smoothstep(0.0, 0.24, a1 - a2);
            if (lOn < 0.995) {
              bool T2 = !T && an.y > min(an.x, an.z), S2 = T ? S : !S;
              vec2 p = T2 ? vWearP.xz : S2 ? vWearP.xy : vWearP.zy, px = T2 ? wx.xz : S2 ? wx.xy : wx.zy, py = T2 ? wy.xz : S2 ? wy.xy : wy.zy; if (!T2) p.x += sign(S2 ? vWearN.z : vWearN.x) * 3.7;
              float lEven = 1.0 / sqrt(lOn * lOn + (1.0 - lOn) * (1.0 - lOn));
              A = clamp((mix(textureGrad(uWearTile, p * 0.37, px * 0.37, py * 0.37), A, lOn) - 0.5) * lEven + 0.5, 0.0, 1.0); B = clamp((mix(textureGrad(uWearTile, p * 1.91 + 0.31, px * 1.91, py * 1.91), B, lOn) - 0.5) * lEven + 0.5, 0.0, 1.0);
              side = mix(T2 ? 0.0 : 1.0, side, lOn);
            }
            // (past where a speck is narrower than a pixel, the share of it there is)
            float w = (length(qx) + length(qy)) * 60.0, e = clamp(w, 0.0, 1.0);
            vec3 c = diffuseColor.rgb; float laid = 0.0, lr = 0.95;
            // age: the sun has chalked it where it lies flat, and fine scratches have taken the edge off its shine
            float age = vWear.z, lCos = clamp(abs(dot(normalize(vViewPosition), normalize(vNormal))), 0.14, 1.0), chalk = smoothstep(0.45, 1.0, age) * (0.25 + 0.75 * smoothstep(0.5, 0.95, vWearN.y)) * smoothstep(0.1, 0.75, A.r);
            // (varnish makes a colour deeper; where it has gone a dark one is twice as light and a light one a third more, and reds go pink)
            vec3 bare = c * mix(vec3(2.3), vec3(1.25), sqrt(clamp(c, 0.0, 1.0))); bare = mix(vec3(dot(bare, vec3(0.3, 0.59, 0.11))), bare, 0.72) + 0.012;
            c = mix(c, bare, chalk);
            lWk.x *= 1.0 - 0.85 * chalk; lWk.y += 0.16 * smoothstep(0.3, 1.0, age) * (0.5 + 0.5 * B.g);
            // rust: dark where it is deepest, orange round that, a blistered rim under the paint
            float rs = clamp((A.r * 0.62 + B.r * 0.28 + B.g * 0.1 - 0.5) * 1.4 + 0.5, 0.0, 1.0), rc = clamp(rust, 0.0, 0.96), rw = mix(0.05, 0.5, e), rk = smoothstep(1.0 - rc - rw * 0.5, 1.0 - rc + rw * 0.5, rs) * step(0.01, rc);
            vec3 rcol = mix(vec3(0.33, 0.11, 0.028), vec3(0.085, 0.034, 0.016), smoothstep(0.3, 0.85, B.r * 0.7 + 0.3 * smoothstep(0.0, 0.25, rs - 1.0 + rc))) * (0.65 + 0.7 * B.g);
            float run = side * smoothstep(0.62, 0.98, B.a) * smoothstep(1.0 - rc * 1.5, 1.0 - rc * 0.6, A.r) * rc;
            c = mix(c, c * vec3(0.62, 0.36, 0.2) + vec3(0.03, 0.012, 0.004), 0.75 * run * (1.0 - rk));
            c = mix(c, rcol, rk); laid = rk; lWk.x *= 1.0 - rk;
            // dust: a film, thicker in clouds, washed away in runs
            float dc = clamp(dust, 0.0, 1.6), thick = max(dc * (0.3 + 0.95 * mix(A.r, 0.5, e * 0.5)) - 0.3 * side * dc * smoothstep(0.35, 0.95, A.a) + 0.12 * dc * (B.g - 0.5), 0.0),
              // (one looks through more of it the lower one looks along it: a thin film leaves a door its colour and takes the sky out of the bonnet)
              film = 1.0 - exp(-1.25 * thick / lCos);
            vec3 dcol = mix(vec3(0.36, 0.2, 0.105), vec3(0.42, 0.33, 0.215), clamp(0.55 * B.r + 0.6 * smoothstep(0.2, 1.1, vWearP.y), 0.0, 1.0));
            c = mix(c, dcol, film); lWk.x *= 1.0 - smoothstep(0.04, 0.7, film); lWk.y += 0.5 * film; laid = max(laid, film);
            // mud: splashed on, thick in drops, darker where it is wet yet
            float mc = clamp(mud, 0.0, 0.97), ms = clamp((B.b * 0.55 + A.b * 0.45 + 0.12 * (A.r - 0.5) - 0.5) * 1.35 + 0.5, 0.0, 1.0), mw = mix(0.06, 0.5, e), mk = smoothstep(1.0 - mc - mw * 0.5, 1.0 - mc + mw * 0.5, ms) * step(0.01, mc);
            c = mix(c, vec3(0.19, 0.105, 0.052) * (0.7 + 0.5 * B.g), mk); lWk.x *= 1.0 - mk; laid = max(laid, mk); lr = mix(lr, 0.72, mk);
            // burnt: the paint gone, soot over ash and the bare plates already turning
            float bt = vWearB, bn = clamp((A.r * 0.4 + B.r * 0.12 + B.g * 0.04 + 0.44 * clamp(0.5 + 0.28 * vWearP.x, 0.0, 1.0) - 0.5) * 1.5 + 0.5, 0.0, 1.0), bs = smoothstep(1.0 - bt - 0.14, 1.0 - bt + 0.1, bn) * step(0.01, bt);
            if (bt > 0.01) {
              // (ahead of the black the paint blisters and goes brown)
              float scorch = smoothstep(1.0 - bt - 0.42, 1.0 - bt - 0.02, bn + 0.1 * (B.r - 0.5)) * (1.0 - bs); c = mix(c, c * vec3(0.3, 0.2, 0.13) + vec3(0.02, 0.012, 0.007), scorch * 0.92); lWk.x *= 1.0 - scorch; lWk.y += 0.4 * scorch;
              bs = max(bs, smoothstep(0.75, 1.0, bt));
              // (after the photographs: bare plates in large soft clouds of pale grey and blue grey; rust up from the sills and the seams; black low down in front and where the fire began)
              float foot = 1.0 - smoothstep(0.2, 0.85, vWearP.y), fore = smoothstep(0.2, 1.9, vWearP.x), seam = rust;
              vec3 soot = mix(vec3(0.012, 0.011, 0.0105), vec3(0.036, 0.033, 0.031), B.g), ash = mix(vec3(0.088, 0.079, 0.07), vec3(0.2, 0.186, 0.17), smoothstep(0.15, 0.95, A.r)) * (0.84 + 0.2 * B.g + 0.12 * B.r), plate = mix(vec3(0.19, 0.082, 0.036), vec3(0.085, 0.045, 0.028), B.r) * (0.8 + 0.4 * B.g);
              vec3 b = mix(ash, soot, 0.94 * smoothstep(0.35, 0.95, 0.62 * (1.0 - A.r) + 0.42 * fore + 0.12 * foot + 0.14 * (B.r - 0.5) + (seam < -0.5 ? 0.45 : 0.0)));
              b = mix(b, plate, 0.9 * smoothstep(0.42, 0.95, 0.5 * foot + 0.36 * A.r + 0.18 * A.a + 0.12 * B.r + 0.3 * seam));
              // (burning yet, or only singed: black)
              b = mix(soot, b, smoothstep(0.6, 1.0, bt));
              c = mix(c, b, bs); lWk.x *= 1.0 - bs; laid = max(laid, bs); lr = mix(lr, 0.93, bs);
            }
            lWk.z = laid; lWk.w = lr;
            float hgt = rk * (0.6 * B.r + 0.8 * B.g) * 0.0016 + mk * (0.5 + 0.5 * B.b) * 0.003 + bs * B.g * 0.0012;
            lWd = vec3(dFdx(hgt), dFdy(hgt), 1.0 - e);
            diffuseColor.rgb = c;
          }
        }`;
export const WEAR_FORM = /* glsl */ `
        roughnessFactor = mix(roughnessFactor, lWk.w, lWk.z); metalnessFactor *= 1.0 - lWk.z; if (lEvenR >= 0.0) lEvenR = mix(lEvenR, lWk.w, lWk.z);
        if (abs(lWd.x) + abs(lWd.y) > 0.0) {
          // (the normal leant by the height's slope, as a bump map's: its two ways over the surface from the picture's)
          vec3 wX = dFdx(-vViewPosition), wY = dFdy(-vViewPosition), r1 = cross(wY, normal), r2 = cross(normal, wX); float det = dot(wX, r1);
          normal = normalize(abs(det) * normal - sign(det) * (lWd.x * r1 + lWd.y * r2) * lWd.z);
        }`;
/** after the coat's numbers (vehicleLook.ts COAT_FRAG) */
export const WEAR_COAT = /* glsl */ `
          material.clearcoat *= lWk.x; material.clearcoatRoughness = min(material.clearcoatRoughness + lWk.y, 1.0);`;


/** the windows' draw (one of its own on the near level): the same dust over them, but where the wipers go to and fro on the screen; soot on what a fire has left of them. In scope: lOut and
 *  lA, the light so far and how much of what is behind is hidden; lDif, the light that falls on the glass in its own colour. Two fetches where there is anything, one branch where not */
export const PANE_WEAR_CORNER = /* glsl */ `
          vWear = lWa; vWearP = position; vWearN = vec4(normal, uBox[lMk].y); vWearX = vec4(0.0, 0.0, position.y / max(uBox[lMk].z, 0.5), position.x / uBox[lMk].x); vWearB = lWb.x;`;
export const PANE_WEAR = /* glsl */ `
          if (max(max(vWear.x, vWear.y), vWearB) > 0.02) {
            vec3 n = normalize(vWearN.xyz), an = abs(n); bool T = an.y > 0.8, S = an.z > an.x; vec2 q = T ? vWearP.xz : S ? vWearP.xy : vWearP.zy;
            vec4 A = texture2D(uWearTile, q * 0.37), B = texture2D(uWearTile, q * 1.91 + 0.31);
            float y = vWearX.z, cs = max(lCos, 0.14), t = vWear.x * (0.34 + 0.35 * smoothstep(0.3, 0.9, n.y) + 0.45 * smoothstep(0.3, 0.9, -n.x) + 0.2 * (1.0 - smoothstep(0.45, 0.8, y))) * (0.45 + 0.9 * A.r) * (0.8 + 0.4 * B.g);
            // (two arms from the screen's foot, each clean from a hand's breadth out to its end, and a line of what they pushed there)
            if (n.x > 0.35) {
              float w = max(vWearN.w, 0.6), h = vWearP.y / max(y, 0.1);   // (the vehicle's height)
              vec2 a = vec2(vWearP.z + 0.12 * w, (y - 0.62) * h * 1.7), b = vec2(vWearP.z - 0.62 * w, a.y); float R = 0.62 * w, da = length(a), db = length(b), r = min(da, db), o = smoothstep(R, R * 0.95, r);
              t = mix(t * 1.1 + 0.25 * vWear.x * smoothstep(R * 1.07, R * 1.01, r) * smoothstep(R * 0.98, R * 1.01, r), t * 0.12, o);
            }
            float f = 1.0 - exp(-t / cs), m = clamp(vWear.y * (1.0 - smoothstep(0.5, 0.95, y)) * 0.6, 0.0, 0.9); f = max(f, smoothstep(1.0 - m - 0.06, 1.0 - m + 0.06, B.b * 0.55 + A.b * 0.45) * step(0.01, m));
            float s = smoothstep(0.1, 0.8, vWearB) * (0.55 + 0.45 * A.r); vec3 fall = lDif / max(diffuseColor.rgb, vec3(1e-3)), lay = mix(mix(vec3(0.4, 0.29, 0.18), vec3(0.2, 0.12, 0.06), m), vec3(0.016), s); f = max(f, s);
            lOut = mix(lOut, fall * lay, f); lA = mix(lA, 1.0, f);
          }`;
