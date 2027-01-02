// The designed insides' part of the vehicles' own program (materials.ts vehicleMaterial, `inside`): what a pixel of one is made of. Its colour and shine come off
// its design's sheet and its form from the relief beside it (tools/npc/cabinsheet.py), so a door card or a seat is a few hundred triangles with its seams, stitches
// and vents drawn in the light; the grain of its cloth, vinyl or plastic is worked out by the pixel from the car's own metres (GRAIN: nothing to repeat, nothing to pixelate),
// gone before it is finer than a pixel. The shadow in its corners was worked out once (wasm/accra-cabin) and comes with the vertex.
//
// Cost (perf-gate): on the pixels of an inside alone: one texture read (relief 0), two (1), and within about 3 m the grain (2; 0.1 ms or less of a
// frame on High at the driver's eye, and the same read off a baked tile, which was tried and left out); two gradients on the rest of a near
// vehicle's pixels. No draw, pass or light. Off (`inside` null): the program is as it was, letter for letter.
import * as THREE from 'three';
import { BADGE_ATLAS, BADGE_GLSL, badgeMarch } from './badge';
import { N_MODEL, PANEL_AT } from './layout';

export interface Insides {
  /** colour and roughness; relief: the way it leans, how shut in it is, which grain. A layer a design (one, for a vehicle's own) */
  colour: THREE.Texture; relief: THREE.Texture | null;
  /** 0 colour alone, 1 and its relief, 2 and its grain */
  depth: number;
  /** per model: the colour its body shows from inside over the windows' foot, and its design's layer (-1: none, the model's own cabin as packed) */
  of: Float32Array;
  /** per model: Ahenfie Motors' badge on its steering wheel: its middle on the sheet, how tall it is there (0: none) */
  badge: Float32Array;
  /** the program of what is under a bonnet, and of nothing else (`bayOf`): how many steps its relief is marched in, and how many towards the sun */
  bay?: readonly [number, number];
  /** the program of an inside and of nothing else (`cabinOf`) */
  own?: boolean;
  /** the inside of the one the player is in: its screens may be live (`LIVE`) */
  screens?: boolean;
  /** a body's program that has no inside of its own to draw, only its skin's back lined as its design is (`skinOf`) */
  skin?: boolean;
  /** where the two sheets stand for the programs, when they come after them (cabin.ts InsidePool) */
  live?: { colour: { value: THREE.Texture }; relief: { value: THREE.Texture } };
}
/** The screens of the vehicle the player drives, as they are now (src/ui/instruments.ts): their picture (sRGB as it comes, its colour times its alpha) and where on the sheet they
 *  are (its corner and its size; width 0: none, the painted ones show). One read a pixel on the screens' own pixels, in that one vehicle's inside alone */
export const LIVE = { picture: { value: null as THREE.Texture | null }, at: { value: new THREE.Vector4(0, 0, 0, 0) } };
const LIVE_PAINT = /* glsl */ `
          if (uInScrAt.z > 0.0) {
            vec2 lSc = (vLUv.xy - uInScrAt.xy) / uInScrAt.zw;
            if (all(greaterThan(lSc, vec2(0.0))) && all(lessThan(lSc, vec2(1.0)))) { vec4 lSg = textureLod(uInScr, lSc, 0.0); vec3 lSp = lSg.rgb / max(lSg.a, 0.004); diffuseColor.rgb = mix(diffuseColor.rgb, pow(lSp, vec3(2.2)), lSg.a); }
          }`;
/** The bay's own program. What is under a bonnet and the bonnet's own back are two flat sheets (wasm/accra-cabin kit.rs `bay`, about a hundred triangles the two):
 *  the engine stands under the one, the pressed ribs out of the other, by the relief's height map, marched through a pixel at a time, with the sun's shadow in it.
 *  Cost (perf-gate): drawn only while a bonnet is open, by a program of its own: a shut one draws nothing and the vehicles' program has none of this in it. On an
 *  open one's pixels: at most 16 + 5 + 5 reads (relief 2: High, Ultra), 10 + 4 (1: Medium), none (0: Low, the flat picture) */
export const bayOf = (i: Insides): Insides => ({ ...i, own: true, bay: !i.relief || !i.depth ? [0, 0] : i.depth > 1 ? [16, 5] : [10, 0] });
/** An inside's own program, for the draw that has the cabin alone: with none of what a body has and a dash never does (the coat over the paint with its second
 *  reflection and light, flakes, lamps, the atlas, tread, the surfaces' patterns). Drawn by the body's program a cabin cost 1.2 to 1.4 ms at the driver's eye on High */
export const cabinOf = (i: Insides): Insides => ({ ...i, own: true });
/** The body drawn from both sides (the game's own vehicles) beside its inside's own draw: it needs the lining's colour of the design and none of the sheets */
export const skinOf = (i: Insides): Insides => ({ ...i, skin: true });
export const SKIN_PARS = 'varying vec4 vInL; varying vec2 vInM;';
/** a place on the sheet: its corner and its size, 3 of 2,048 in from its edges as the kit has it */
const LAID = { engine: [1408, 1584, 640, 464], lid: [1088, 1896, 320, 152] };   // (one place in every design: wasm/accra-cabin design.rs BOTH, tools/npc/cabinsheet.py BOTH)
const placed = (name: keyof typeof LAID): string => { const [x, y, w, h] = LAID[name]; return `vec4(${[x + 3, y + 3, w - 6, h - 6].map((v) => (v / 2048).toFixed(7)).join(', ')})`; };
/** how deep the bay's relief goes, and the bonnet's back's (m; tools/npc/cabinsheet.py DEEP, `lid`) */
const DEEP = 0.3, BACK = 0.022;
export const noInsides = (): Float32Array => { const a = new Float32Array(N_MODEL * 4); for (let m = 0; m < N_MODEL; m++) a[m * 4 + 3] = -1; return a; };
/** with a badge on its wheel to draw: Medium and up */
const badged = (i: Insides): boolean => !i.bay && !!i.relief && i.depth > 0;
const grained = (i: Insides): boolean => !i.bay && !!i.relief && i.depth > 1;
export const insideKey = (i: Insides | null): string => (i ? `-i${i.relief ? i.depth : 0}${i.bay ? `y${i.bay.join('.')}` : ''}${i.own ? 'o' : ''}${i.screens && !i.bay ? 'l' : ''}${i.skin ? 's' : ''}` : '');
export const insideUniforms = (i: Insides): Record<string, { value: unknown }> => (i.skin ? { uInside: { value: i.of } } : { uInside: { value: i.of }, uInC: i.live?.colour ?? { value: i.colour }, ...(i.screens && !i.bay ? { uInScr: LIVE.picture, uInScrAt: LIVE.at } : {}), ...(badged(i) ? { uInBdg: { value: i.badge } } : {}), ...(i.relief && i.depth ? { uInN: i.live?.relief ?? { value: i.relief } } : {}) });

export const INSIDE_VERT_PARS = `\n        uniform vec4 uInside[${N_MODEL}];           // the designed insides (cabinShader.ts)\n        varying vec4 vInL; varying vec2 vInM;`;
/** the bay's: the way up out of it and how far under its top a corner lies; the way along it and how deep it goes; the vehicle's paint and its half width; the way
 *  to the sun in its own axes and its length */
const BAY_VARY = '\nvarying vec4 vBayN, vBayX, vBayC, vBayS;';
export const insideVertPars = (i: Insides): string => INSIDE_VERT_PARS + (i.bay ? BAY_VARY : '') + (badged(i) ? `\n        uniform vec4 uInBdg[${N_MODEL}]; varying vec3 vInB;` : '');
const BAY_PARTS = /* glsl */ `
          {
            bool lBk = aCol.r > 0.9945;
            vec3 lBu = safeN(lN), lBl = cross(lBu, vec3(0.0, 0.0, 1.0));
            vBayN = vec4(turnY(lBu, lCs, lSn), lBk ? 0.0 : aCol.r * ${DEEP});
            vBayX = vec4(turnY(lBl, lCs, lSn), lBk ? ${BACK} : ${DEEP});
            vBayC = vec4(lBk && aCol.r < 0.998 ? vec3(0.055, 0.058, 0.062) : paint, aCol.g * 2.55);   // (a livery's bonnet has no paint to take: primer)
            vBayS = vec4(dot(lSunM, vec3(0.0, 0.0, 1.0)), dot(lSunM, lBl), dot(lSunM, lBu), aCol.b * 2.55);
          }`;
/** a screen or dials, lit from behind: how much comes in the colour's second byte (kit.rs `lit`; what is under the bonnet has its sizes there, and its own program). How
 *  bright by day, against the light in the car, and at night, when it is all there is to see by */
const LIT = [1.1, 0.4];
const LIT_PARTS = `
          if (lInd) glow = (1.0 - aCol.g) * (night ? ${LIT[1]} : ${LIT[0]});`;
/** where a corner is on the wheel's badge, in its heights (across, up), and how tall that is on the sheet: only the cushion's own piece of the sheet comes near it */
const BADGE_PARTS = `
          vInB = vec3(9.0, 9.0, 0.0);
          if (lInd && uInBdg[lMk].z > 0.0) vInB = vec3((aUv - uInBdg[lMk].xy) / uInBdg[lMk].z * vec2(1.0, -1.0), uInBdg[lMk].z);`;
export const insideParts = (i: Insides): string => INSIDE_PARTS + (i.bay ? BAY_PARTS : LIT_PARTS) + (badged(i) ? BADGE_PARTS : '');
/** after LOOK_PARTS: a vertex of a designed inside takes its sheet (vLUv.z 4 and over: its layer). The sun: through the glass as any cabin's; whole on what is out of
 *  the cabin, an open door's card, what is under the bonnet, the boot's floor with the lid up */
const INSIDE_PARTS = /* glsl */ `
          bool lInd = P > 9.5 && P < 12.5 && uInside[lMk].w > -0.5;
          if (lInd) {
            vec4 lCa = uCabin[lMk * 2], lCb2 = uCabin[lMk * 2 + 1];
            c = vec3(1.0); rough = 0.8; metal = 0.0; lCoat = 0.0; lFlake = 0.0;
            vLUv = vec3(aUv, 4.0 + uInside[lMk].w);
            lIn = cabinLight(lp, lMk, lSunM);
            // (over 1: under the open sky)
            lIn += (2.0 - lIn) * max(smoothstep(lCb2.z + 0.04, lCb2.z + 0.2, abs(lp.z)), smoothstep(lCa.x + 0.02, lCa.x + 0.12, lp.x));
            // (and the boot's, with its lid up)
            if (lM.y > 511.5) lIn += (1.7 - min(lIn, 1.7)) * clamp(lifeAt(${PANEL_AT.toFixed(1)} + 2.0).z, 0.0, 1.0) * smoothstep(lCa.w + 0.8, lCa.w + 0.1, lp.x);
          }`;
/** and its shadow, deeper than the packed cabins' */
export const INSIDE_SHADE = '\n          if (lInd) vLCol = vec3(aCol.a);';

export const insideFragPars = (i: Insides): string => `\nuniform highp sampler2DArray uInC; varying vec4 vInL; varying vec2 vInM;${i.screens && !i.bay ? '\nuniform sampler2D uInScr; uniform vec4 uInScrAt;' : ''}${i.relief && i.depth ? '\nuniform highp sampler2DArray uInN;' : ''}${i.bay ? BAY_VARY + BAY_AT : (badged(i) ? `\nvarying vec3 vInB;${BADGE_GLSL}${BADGE_ATLAS}` : '') + (grained(i) ? GRAIN : '')}`;
/** a place in the bay (across, along; 0 to 1) on the sheet; the bonnet's back is half drawn, the other half its mirror */
const BAY_AT = /* glsl */ `
const vec4 BAY_R = ${placed('engine')}, BAY_L = ${placed('lid')};
vec2 bayAt(vec2 q, bool back) { q = clamp(q, 0.0, 1.0); return back ? BAY_L.xy + BAY_L.zw * vec2(q.y, abs(2.0 * q.x - 1.0)) : BAY_R.xy + BAY_R.zw * q; }`;
/** in insidePaint's place: where the eye's way down into the bay meets what stands in it, its colour there (bare body metal takes the vehicle's paint), and whether
 *  the sun reaches it */
const bayPaint = ([N, M]: readonly [number, number]): string => /* glsl */ `
        const bool lInd = true;
        vec2 lBq = vLUv.xy, lIgx = dFdx(vLUv.xy), lIgy = dFdy(vLUv.xy);
        bool lBk = vBayX.w < 0.1;
        lIgx = lBk ? BAY_L.zw * vec2(lIgx.y, 2.0 * lIgx.x) : BAY_R.zw * lIgx; lIgy = lBk ? BAY_L.zw * vec2(lIgy.y, 2.0 * lIgy.x) : BAY_R.zw * lIgy;
        vec3 lBn = normalize(vBayN.xyz), lBx = normalize(vBayX.xyz), lBz = cross(lBx, lBn);
        float lIl = floor(vLUv.z - 3.5), lBh = vBayX.w, lBt = vBayN.w, lBsun = 1.0, lBwall = 0.0;${N ? /* glsl */ `
        // (one level of the sheet for the whole march, which is a good deal cheaper to read than by its slopes)
        float lBl2 = 0.5 * log2(max(dot(lIgx, lIgx), dot(lIgy, lIgy)) * float(textureSize(uInN, 0).x * textureSize(uInN, 0).x) + 1e-8);
        {
          vec3 lBd = normalize(vLWorld - cameraPosition);
          // (how far across and along for a metre down)
          vec2 lBs = vec2(-dot(lBd, lBz) / (2.0 * vBayC.w), dot(lBd, lBx) / vBayS.w) / max(-dot(lBd, lBn), 0.16);
          // (nothing stands in the bay's first 30 mm; and as many steps as the way across is long: few looking down into it, few behind the thin back)
          float lUp = max(-dot(lBd, lBn), 0.16);
          if (!lBk) lBt = max(lBt, 0.03);
          float lWay = (lBh - lBt) * sqrt(max(0.0, 1.0 - lUp * lUp)) / lUp, lNs = clamp(ceil(lWay / ${N > 12 ? '0.019' : '0.028'}), 4.0, ${N}.0);
          float lSt = (lBh - lBt) / lNs, lHi = vBayN.w, lLo = lBt; lBt = vBayN.w;
          for (int i = 0; i < ${N}; i++) {
            vec2 q = lBq + lBs * (lLo - lBt);
            // (out at a side of the bay: its wall)
            if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.5) { lBwall = 1.0; break; }
            if (lLo >= lBh * (1.0 - textureLod(uInN, vec3(bayAt(q, lBk), lIl), lBl2).a)) break;
            lHi = lLo; lLo += lSt;
          }
          for (int i = 0; i < ${M ? 5 : 4}; i++) {
            float m = 0.5 * (lHi + lLo); vec2 q = lBq + lBs * (m - lBt);
            if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.5 || m >= lBh * (1.0 - textureLod(uInN, vec3(bayAt(q, lBk), lIl), lBl2).a)) lLo = m; else lHi = m;
          }
          lBq = clamp(lBq + lBs * (lLo - lBt), 0.0, 1.0); lBwall *= smoothstep(0.0, 0.09, lLo - lBt); lBt = min(lLo, lBh);
        }` : ''}${M ? /* glsl */ `
        {
          vec2 lBs = vec2(-vBayS.x / (2.0 * vBayC.w), vBayS.y / vBayS.w) / max(vBayS.z, 0.16);
          float lCov = vBayS.z > 0.0 ? 0.0 : 1.0;
          for (int i = 0; i < ${M}; i++) {
            if (lCov >= 1.0 || lBwall > 0.0) break;
            float z = lBt * (1.0 - (float(i) + 0.6) / ${M}.0);
            vec2 q = lBq + lBs * (lBt - z);
            float h = lBh * (1.0 - textureLod(uInN, vec3(bayAt(q, lBk), lIl), lBl2).a);
            lCov = max(lCov, smoothstep(0.02, 0.10, (z - h) / lBh));
          }
          lBsun = 1.0 - lCov;
        }` : ''}
        vec3 lIa = vec3(bayAt(lBq, lBk), lIl);
        vec4 lIn4 = ${N ? 'textureGrad(uInN, lIa, lIgx, lIgy)' : 'vec4(0.5, 0.5, 1.0, 0.0)'};
        // (a wall has one row of the picture for all its height: read coarser and darker there, it is a side and not a smear)
        vec2 lBw = lIn4.xy * 2.0 - 1.0; float lBs1 = lBk ? 0.0 : max(smoothstep(0.35, 0.8, dot(lBw, lBw)), 2.0 * lBwall);
        vec4 lIc = textureGrad(uInC, lIa, lIgx * (1.0 + 7.0 * lBs1), lIgy * (1.0 + 7.0 * lBs1)); lIc.rgb *= 1.0 - 0.45 * min(lBs1, 1.0);
        float lInR = lIc.a, lBp = 1.0 - smoothstep(0.32, 0.42, lInR);
        diffuseColor.rgb = lIc.rgb * mix(vec3(1.0), vBayC.rgb / 0.72, lBp);
        lIn4.z *= 1.0 - 0.6 * lBwall; lBsun *= 1.0 - lBwall;`;
/** in insideForm's place: the bay's own axes are the relief's, whatever way the sheet itself is bent */
const BAY_FORM = /* glsl */ `
        {
          roughnessFactor = mix(lInR, 0.5, lBp); metalnessFactor = 0.0;
          vec2 lIm = lIn4.xy * 2.0 - 1.0;
          vec3 lBa = lBk ? lBx : -lBz, lBb = lBk ? (lBq.x < 0.5 ? lBz : -lBz) : lBx;
          normal = normalize((viewMatrix * vec4(lBa * lIm.x + lBb * lIm.y + lBn * sqrt(max(0.05, 1.0 - dot(lIm, lIm))), 0.0)).xyz);
        }`;
/** in the colour's place, before the atlas (which leaves layers of 4 and over alone) */
export const insidePaint = (i: Insides): string => i.bay ? bayPaint(i.bay) : /* glsl */ `
        vec2 lIgx = dFdx(vLUv.xy), lIgy = dFdy(vLUv.xy);
        bool lInd = vLUv.z > 3.5;
        vec4 lIn4 = vec4(0.5, 0.5, 1.0, 0.0); float lInR = 0.8, lInLit = 1.0;
        if (lInd) {
          vec3 lIa = vec3(vLUv.xy, floor(vLUv.z - 3.5));
          vec4 lIc = textureGrad(uInC, lIa, lIgx, lIgy);
          diffuseColor.rgb = lIc.rgb;${i.screens ? LIVE_PAINT : ''}
          lIc.rgb = diffuseColor.rgb; lInR = lIc.a; lInLit = smoothstep(0.10, 0.32, max(lIc.r, max(lIc.g, lIc.b)));${i.relief && i.depth ? '\n          lIn4 = textureGrad(uInN, lIa, lIgx, lIgy);' : ''}
        }`;
/** after normal_fragment_maps */
export const insideForm = (i: Insides): string => i.bay ? BAY_FORM : /* glsl */ `
        if (lInd) {
          roughnessFactor = lInR;
          // (copper, chrome, bare steel: smooth and with no grain; a screen is as smooth but black, and is glass)
          float lInK = floor(lIn4.a * 8.0 + 0.5);
          ${i.relief && i.depth ? /* glsl */ `metalnessFactor = lInK < 0.5 ? 0.75 * smoothstep(0.5, 0.36, lInR) * smoothstep(0.06, 0.2, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) : 0.0;
          vec2 lIm = lIn4.xy * 2.0 - 1.0;
          vec3 lIt = lInQ1p * lIgx.x + lInQ0p * lIgy.x, lIb = lInQ1p * lIgx.y + lInQ0p * lIgy.y;
          float lId = max(dot(lIt, lIt), dot(lIb, lIb));
          if (lId > 0.0) normal = normalize((lIt * lIm.x + lIb * lIm.y) * inversesqrt(lId) + normal * sqrt(max(0.05, 1.0 - dot(lIm, lIm))));` : 'metalnessFactor = 0.0;'}
          ${badged(i) ? /* glsl */ `if (max(abs(vInB.x), abs(vInB.y - 0.1)) < 0.68 && vInB.z > 0.0) {
            // Ahenfie Motors' badge (badge.ts), where this vehicle has it
            float w = max(length(lIgx), length(lIgy)) / vInB.z, lod = clamp(log2(max(w * 118.0, 1.0)), 0.0, 4.0); vec2 p = vInB.xy;
            vec3 bt = normalize(lIt), bu = -normalize(lIb), be = normalize(vViewPosition), v = vec3(dot(be, bt), dot(be, bu), abs(dot(be, normal)));${badgeMarch((q) => `bgAt(${q}, false, lod)`, i.depth > 1 ? 9 : 0)}
            normal = normalize(normal + (bt * bgN.x + bu * bgN.y) * bgM);
            // (half its light is the room's own: in here a mirror has only dark things to show, and chrome that shows them is not taken for chrome)
            diffuseColor.rgb = mix(diffuseColor.rgb * bgO, vec3(0.88, 0.89, 0.91), bgM); roughnessFactor = mix(roughnessFactor, 0.24, bgM); metalnessFactor = mix(metalnessFactor, 0.45, bgM);
            if (bgM > 0.5) lInK = 0.0;
          }
          ` : ''}${grained(i) ? /* glsl */ `if (lInK > 0.5) {
            // (laid by the car's own metres on the side the surface faces, before a door or the wheel turns: it goes with them, and is never pulled as a picture is)
            vec3 lIa = abs(lInGn); bool lIx = lIa.x >= lIa.y && lIa.x >= lIa.z, lIz = lIa.z >= lIa.y;
            vec2 lIq = lIx ? vLObj.zy : lIz ? vLObj.xy : vLObj.xz, lIqx = lIx ? lInGx.zy : lIz ? lInGx.xy : lInGx.xz, lIqy = lIx ? lInGy.zy : lIz ? lInGy.xy : lInGy.xz;
            float lIs = inGrainSize(lInK), lIfw = max(length(lIqx), length(lIqy)) / lIs * (lInK > 4.5 && lInK < 5.5 ? 4.0 : 1.0), lIk = 1.0 - smoothstep(0.3, 0.75, lIfw);
            if (lIk > 0.0) {
              vec4 lIg = inGrain(lInK, lIq / lIs); vec2 lIh = lIg.xy * lIk;
              diffuseColor.rgb *= mix(1.0, lIg.z, lIk);
              roughnessFactor = clamp(roughnessFactor + lIg.w * lIk, 0.05, 1.0);
              // (the slope is worked out, not read off the pixels beside: those come two by two, and show)
              float lIdet = dot(lInDx, lInQ1p);
              normal = normalize(abs(lIdet) * normal - sign(lIdet) * (dot(lIh, lIqx) * lInQ1p + dot(lIh, lIqy) * lInQ0p));
            }
          }` : ''}
        }`;
/** in CABIN_FRAG's place (vehicleLook.ts): the sun through the glass and what it throws back round the cabin, and the day let in at the windows, of the street's colour
 *  more than the sky's. The post's own shading of corners (AO) falls on it too, and is allowed for: its reach is a street's and takes a cabin for one dark corner */
const INSIDE_LIGHT = /* glsl */ `
        // (the skin's own back over the windows' foot is lit as the lining beside it is, and gets no sun)
        bool lLn = lLine && vInL.w > -0.5 && lLnK > 0.5;
        if (lInd || lLn) {
          float lK = lInd ? min(vLCoat.w, 1.0) : 0.0, lOut = lInd ? clamp(vLCoat.w - 1.0, 0.0, 1.0) : 0.0, lSh = lInd ? vLCol.r : 0.5;
          vec3 lDay = reflectedLight.indirectDiffuse, lAll = irradiance + iblIrradiance + 1e-4;
          float lGrey = dot(lAll, vec3(0.3, 0.59, 0.11));
          reflectedLight.directDiffuse *= lK; reflectedLight.directSpecular *= lK * lSh;
          reflectedLight.indirectDiffuse = lDay * mix(vec3(1.0), vec3(lGrey) / lAll, 0.7 - 0.5 * lOut) * mix(0.35 + 1.9 * lSh, 0.25 + 1.25 * lSh, lOut);
          reflectedLight.indirectSpecular *= mix(0.2, 1.0, lOut) * lSh;
        }
        else `;
export const insideLight = (i: Insides, lined: boolean): string => { const s = i.bay ? INSIDE_LIGHT.replace('min(vLCoat.w, 1.0) : 0.0', 'min(vLCoat.w, 1.0) * lBsun : 0.0').replace('? vLCol.r : 0.5', '? lIn4.z : 0.5') : INSIDE_LIGHT.replace('float lK =', 'if (lInd) totalEmissiveRadiance *= lInLit;\n          float lK ='); return lined ? s : s.replace('bool lLn = lLine && vInL.w > -0.5 && lLnK > 0.5;', 'const bool lLn = false;'); };
/** an inside's own lights (`cabinOf`): the sun's shadow is looked up only where the sun could come: in through the glass (vLCoat.w) and on a face turned to it. Anywhere
 *  else what it finds is multiplied by nothing. Half of what the program cost beyond a flat colour, 0.5 ms on High at the driver's eye */
export const insideLights = (): string => {
  const at = '( directLight.visible && receiveShadow ) ? getSunShadow(', chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(at)) throw new Error('cabinShader: three\'s sun light has changed');
  return chunk.replace(at, '( directLight.visible && receiveShadow && vLCoat.w > 0.002 && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getSunShadow(');
};
/** before it: the pixel's own axes (taken outside the branch) */
export const INSIDE_AXES = /* glsl */ `
        vec3 lInDx = dFdx(-vViewPosition), lInQ1p = cross(dFdy(-vViewPosition), normal), lInQ0p = cross(normal, lInDx);
        vec3 lInGx = dFdx(vLObj), lInGy = dFdy(vLObj), lInGn = cross(lInGx, lInGy);`;
/** The grains, by the number the relief has for them (tools/npc/cabinsheet.py): 1 moulded plastic, 2 cloth, 3 vinyl and leather, 4 a felt, 5 ribbed rubber (its ribs
 *  fore and aft), 6 carpet. `q` on the surface in grains. x, y: how it leans; z what it does to the colour; w to the shine. Pebbles are the nearest of a scatter of
 *  points and the crease the line half way to the next: nothing of it repeats, and nothing is square */
const GRAIN = /* glsl */ `
vec2 inScatter(ivec2 c) { uint h = lHashU(uvec3(uvec2(c + 65536), 7u)); return vec2(h & 65535u, h >> 16u) / 65535.0; }
float inGrainSize(float k) { return k < 1.5 ? 0.0009 : k < 2.5 ? 0.0011 : k < 3.5 ? 0.0017 : k < 4.5 ? 0.0010 : k < 5.5 ? 0.0100 : 0.0034; }
vec4 inGrain(float k, vec2 q) {
  if (k > 4.5 && k < 5.5) {
    float f = fract(q.y) - 0.5, t = abs(f) * 2.0, u = clamp((t - 0.5) / 0.32, 0.0, 1.0), h = 1.0 - u * u * (3.0 - 2.0 * u);
    return vec4(0.0, -0.16 * 6.0 * u * (1.0 - u) / 0.32 * 2.0 * sign(f), 0.62 + 0.45 * h, 0.12 * (1.0 - h));
  }
  if (k > 1.5 && k < 2.5) {
    vec2 c = floor(q), f = fract(q) - 0.5; bool w = mod(c.x + c.y, 2.0) < 1.0; vec2 g = w ? f : f.yx;
    float a = 1.0 - 4.0 * g.y * g.y, b = 1.0 - 2.0 * g.x * g.x, t = inScatter(ivec2(w ? c.y : c.x + 977.0, w ? 0 : 1)).x; vec2 d = vec2(-4.0 * g.x * a, -8.0 * g.y * b);
    return vec4((w ? d : d.yx) * 0.13, (0.72 + 0.36 * a * b) * (0.93 + 0.14 * t), 0.0);
  }
  ivec2 c = ivec2(floor(q)); vec2 f = q - vec2(c), r1 = vec2(9.0), r2 = r1; float d1 = 99.0, d2 = 99.0, id = 0.0;
  for (int i = 0; i < 9; i++) {
    ivec2 o = ivec2(i % 3 - 1, i / 3 - 1); vec2 h = inScatter(c + o), r = vec2(o) + 0.5 + 0.86 * (h - 0.5) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; id = fract(h.x * 7.0 + h.y); } else if (d < d2) { d2 = d; r2 = r; }
  }
  if (k > 3.5) { float h = 1.0 - min(d1 * 1.6, 1.0); bool far = k > 5.5; return vec4(2.0 * r1 * (far ? 0.42 : 0.10), far ? (0.45 + 0.75 * h) * (0.72 + 0.56 * id) : (0.84 + 0.2 * h) * (0.94 + 0.12 * id), 0.0); }
  float a = sqrt(d1), b = sqrt(d2), w = k < 1.5 ? 0.5 : 0.42, u = clamp((b - a) / w, 0.0, 1.0), h = u * u * (3.0 - 2.0 * u);
  return vec4((r1 / max(a, 0.02) - r2 / max(b, 0.02)) * (6.0 * u * (1.0 - u) / w) * (k < 1.5 ? 0.034 : 0.075), k < 1.5 ? 0.93 + 0.09 * h : 0.86 + 0.16 * h, (k < 1.5 ? 0.05 : 0.10) * (1.0 - h));
}`;
/** the body's own skin seen from inside, where a designed inside does not cover it: the design's lining over the windows' foot, dark under it (every part of the body but
 *  its glass and wheels, not a panel's alone); how pale, in vLIn's second whole (black trim in the middle is the mirror's and the camera's foot on
 *  the windscreen: it stays black) */
export const INSIDE_LINED = /* glsl */ `
        vInL = uInside[int(lKind + 0.5)]; vInM = 0.5 * vec2(uCabin[int(lKind + 0.5) * 2].x + uCabin[int(lKind + 0.5) * 2].y, uCabin[int(lKind + 0.5) * 2 + 1].x + uCabin[int(lKind + 0.5) * 2 + 1].y);
        if (vInL.w > -0.5 && aPM.x < 127.5 && abs(mod(aPM.x, 32.0) - 3.0) > 0.5) {
          vec4 lBa = uCabin[int(lKind + 0.5) * 2], lBe = uCabin[int(lKind + 0.5) * 2 + 1]; bool lFoot = abs(aPM.x - 6.0) < 0.5 && abs(lp0.z) < 0.26 && (lp0.y < lBe.y - 0.05 || lp0.x > lBa.z - 0.10);   // (and the print on its glass there, up to the roof)
          if (aCol.a < 0.41) lFoot = true;   // (the walls of a shut line: dark in the gap from within too)
          if (aPM.x > 95.5) lFoot = true;   // (a bonnet's, round its back's own sheet, and the rear bumper's)
          vLIn = lFoot ? 1.0 : 1.0 + (abs(aPM.x - 6.0) < 0.5 ? smoothstep(0.06, 0.16, lp0.y - lBe.x) * (1.0 - smoothstep(0.03, 0.07, lp0.x - mix(lBa.x, lBa.z, clamp((lp0.y - lBe.x) / max(lBe.y - lBe.x, 0.1), 0.0, 1.0)))) : smoothstep(0.0, 0.05, lp0.y - lBe.x))
            * (1.0 - smoothstep(0.02, 0.06, lp0.y - lBe.y)) * smoothstep(-0.18, -0.12, lp0.x - mix(lBa.y, lBa.w, clamp((lp0.y - lBe.x) / max(lBe.y - lBe.x, 0.1), 0.0, 1.0)));
        }`;
/** (and never what is outside: trim whose face looks at the cabin has its back to the street, a spoiler's under its lip, and was a pale band there. `lLg` looks at the
 *  viewer, so the cabin's middle, vInM, is on its side only for one who sees the back from within; nor the roof over the lining, seen through a slit before a spoiler, nor what hangs out past the back window's slope, nor a wiper's foot ahead of the windscreen's) */
export const INSIDE_LINING = `
        vec3 lLg = cross(dFdx(vLObj), dFdy(vLObj));
        float lLnK = dot(lLg, vec3(vInM, 0.0) - vLObj) > 0.0 ? clamp(vLIn - 1.0, 0.0, 1.0) : 0.0;
        if (lLine && vInL.w > -0.5) diffuseColor.rgb = mix(vec3(0.022), vInL.rgb, lLnK) * 0.6;`;
