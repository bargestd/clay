// The vehicles' look up close on High and Ultra (Kobina, 20 Oct 2026: "the current appearance looks flat and great for
// low to medium but looks toy-ish for high to ultra. let's add body reflections, specular highlights, window glass
// reflections, and translucence, side mirror reflections. let's use cheap reflections for the side mirror").
//
// What it adds, all in the programs the vehicles already have (src/npc/materials.ts vehicleMaterial), per part:
// - paint under a clear coat: a second, sharp specular lobe with its own Fresnel over the base (three's physical
//   clear coat), the base matt on solid paint and half metal on metallic paint, which near up shows its flakes
//   (band-limited: each flake fades to the base before it is under a pixel, so nothing sparkles from aliasing);
//   duller on the older cars and on the vehicles that work for a living, and dusty low on the body. The panels are
//   bowed a little in the normals (the model's own flat panels mirror a street as a flat sheet: toy-ish), with the
//   creases left crisp: the highlight runs along an edge as a line;
// - chrome, wheel discs and lamp lenses shine; the mirror glass on the door mirrors is a mirror: metal, the probe's
//   sharpest level in the reflected direction, its normals leaned out from its middle at packing (a convex mirror's
//   wider view; tools/npc/pack_models.py mirror_glass), in a dark rim; no render of its own;
// - the city in all of it: the lighting's reflection probe (one capture of the city per 400 m cell, rendered anyway
//   for the buildings' glass), read through its own uniforms as the buildings' glass reads it (src/render/surfaces.ts
//   CITY_PROBE, probeCity), so the programs keep the scene's environment as their envMap and a capture's arrival, of any
//   size, makes no new program (MAPS_FRAG); before a capture, the sky environment with a stand-in below the horizon,
//   as the authored glass has (src/render/heroMaterial.ts);
// - the windows (`pane`): the near level's glass is a blended draw of its own after the opaque scene, premultiplied
//   so the reflection is not dimmed by the tint: Fresnel reflection, the sun's glint, a film of dust that scatters a
//   few per cent of the light (glass never reads as a hole), and as much of the cabin behind as the tint lets through
//   (rear glass of private cars deeply tinted more often than not), closing before the end of its range
//   (Quality.lifeGlass);
// - the cabin (parts 10 to 12: trim, seats, dash and wheel; tools/npc/cabin.py) and the driver (src/npc/driver.ts)
//   are lit by the sun only where it reaches them through the glass: a ray to the sun from the vertex out of the
//   cabin's box, blocked by the roof and by what is below the belt line, per vertex (`cabinLight`).
//
// Cost (perf-gate): pixels of the near and middle vehicles only: one more GGX lobe for the sun and one more environment
// lookup (two taps) a pixel for the coat; the flakes a hash and a few dozen operations on metallic paint within a few
// metres; below the horizon a dozen operations. The windows: one draw per near model that has glass (at most 7), their
// pixels only; the cabins 250 to 2,500 triangles a near model. No texture, no pass, no render; uniforms per model set
// once at load. Off (Quality.lifeGloss 0): the plain programs, untouched. Measured 20 Oct, High 1920 x 1080, the
// vehicles drawn 8 times a frame and the difference divided (tools/npc/vehprof.mjs --repeat=8; the machine shared):
// the finish +0.03 to +0.05 ms a frame, with the windows and cabins +0.04 to +0.08 (docs/worklog/looks-session.md).
import * as THREE from 'three';
import { N_MODEL } from './layout';
import { EXT, LAMP_GROUPS, bowlsOf, reflectorSettings } from './reflectors';
import { MAT_NUMBERS } from '../render/surfaceMaterial';

/** what the vehicles' programs need of the look: Quality.lifeGloss (1 coat, reflections, mirrors; 2 and flakes), whether
 *  this is the windows' draw, their see-through range (m: Quality.lifeGlass, or the drivers' range while they are drawn,
 *  so the glass is closed where a driver would stop being drawn; a uniform, changed without a new program), and the
 *  per-model numbers below */
export interface VehicleLook {
  gloss: number;
  /** the number plates send light back to where it came from (Quality.retro; src/render/retro.ts) */
  retro?: boolean;
  /** dirt, rust, age and soot (Quality.carWear; src/npc/wear.ts): 0 none, 1 in the corners, 2 by the pixel on the near level */
  wear?: number;
  pane: boolean;
  glassR: { value: number };
  data: CabinData;
}

/** per model, set once at load from vehicles.json (`cabin`, tools/npc/cabin.py), or from the model's size where the pack
 *  has none: `box` half length, half width, height, how much the panels are bowed; `cabin` two vec4s: the cabin's
 *  front and rear x and the roof's front and rear x; the belt line's height, the roof's (inside), the half width inside,
 *  and the side glass's share of light let in; `seat` the driver's hip point (x forward, y up, z right) and 1 where the
 *  model has a driver drawn */
export interface CabinData { box: Float32Array; cabin: Float32Array; seat: Float32Array }

/** the materials the editor gave each model's surfaces (src/render/surfaceMaterial.ts; tools/npc/carpack.py packs
 *  them as vehicles.json `mats`, sixteen numbers a slot, slot 0 unused): a texture of four texels a slot and a row a
 *  model, which every near program reads where a vertex is marked as a material's (src/npc/materials.ts); after the
 *  slots, two texels for each of the model's lamps (src/npc/reflectors.ts: the large and the small bowl seen through
 *  an unlit lamp's lens, LAMP_FRAG). 40 KB; one for the game and the editor's viewer, which writes its model's row as
 *  its materials and lamps are edited */
export const MAT_SLOTS = 16;
const MAT_W = MAT_SLOTS * 4 + LAMP_GROUPS * 2;

/** each model's paint finish as the editor set it (src/npc/carEdits.ts `<id>:f`): gloss (0 dull .. 1 mirror), the clear
 *  coat's strength, the share of its cars that are metallic, the flakes' strength; -1 each: as by default (LOOK_PARTS).
 *  Uniforms the look programs read, written in place (no program made again): live in the game and the viewer */
export const vehiclePaint = { value: new Float32Array(N_MODEL * 4).fill(-1) };
export const vehicleMats = { value: new THREE.DataTexture(new Float32Array(MAT_W * 4 * N_MODEL), MAT_W, N_MODEL, THREE.RGBAFormat, THREE.FloatType) };
vehicleMats.value.minFilter = vehicleMats.value.magFilter = THREE.NearestFilter;
vehicleMats.value.generateMipmaps = false;

/** model `m`'s materials (sixteen numbers each, from slot 1) into the table */
export function setVehicleMats(m: number, mats: ArrayLike<number> | undefined): void {
  const d = vehicleMats.value.image.data as Float32Array, row = m * MAT_W * 4;
  d.fill(0, row, row + MAT_SLOTS * MAT_NUMBERS);
  if (mats) d.set(Array.from(mats).slice(0, (MAT_SLOTS - 1) * MAT_NUMBERS), row + MAT_NUMBERS);
  vehicleMats.value.needsUpdate = true;
}

const lampExt: (ArrayLike<number> | undefined)[] = new Array(N_MODEL), lampSet: (ArrayLike<number> | undefined)[] = new Array(N_MODEL);
function writeBowls(m: number): void {
  const d = vehicleMats.value.image.data as Float32Array, at = m * MAT_W * 4 + MAT_SLOTS * MAT_NUMBERS, ext = lampExt[m];
  d.fill(0, at, at + LAMP_GROUPS * 8);
  if (ext && ext.length >= LAMP_GROUPS * EXT) for (let g = 0; g < LAMP_GROUPS; g++) bowlsOf(ext, g * EXT, reflectorSettings(lampSet[m], g >> 1), d, at + g * 8);
  vehicleMats.value.needsUpdate = true;
}
/** model `m`'s lamps where they are (vehicles.json `lamps`, or the viewer's from its edited mesh) */
export function setLampExtents(m: number, ext: ArrayLike<number> | undefined): void { if (m < N_MODEL) { lampExt[m] = ext; writeBowls(m); } }
/** model `m`'s reflectors as the editor set them (src/npc/carEdits.ts `<id>:r`; undefined: as by default) */
export function setLampSettings(m: number, set: ArrayLike<number> | undefined): void { if (m < N_MODEL) { lampSet[m] = set; writeBowls(m); } }

export interface CabinJson {
  /** cabin: front x, rear x, roof front x, roof rear x, belt y, roof y (inside), half width inside */
  box: number[];
  /** the driver's hip point, x, y, z (z < 0: the left, where Ghana's drivers sit) */
  seat?: number[];
  /** how much the panels are bowed (0 flat: a truck's box) */
  bow?: number;
}

export function cabinData(models: readonly string[], recs: ({ len?: number; wid?: number; hgt?: number; cabin?: CabinJson; mats?: number[]; lamps?: number[] } | undefined)[]): CabinData {
  const box = new Float32Array(N_MODEL * 4), cabin = new Float32Array(N_MODEL * 8), seat = new Float32Array(N_MODEL * 4);
  models.forEach((name, m) => {
    const r = recs[m], len = r?.len ?? 4, wid = r?.wid ?? 1.8, hgt = r?.hgt ?? 1.5;
    setVehicleMats(m, r?.mats);
    setLampExtents(m, r?.lamps);
    const c = r?.cabin;
    // (bowed: the cars most; the trotro a little; a lorry's and a bus's sides are flat)
    const bow = c?.bow ?? (name === 'trotro' ? 0.08 : name === 'truck' || name === 'bus' || name === 'moto' ? 0.0 : 0.16);
    box.set([len / 2, wid / 2, hgt, bow], m * 4);
    const b = c?.box ?? [len * 0.2, -len * 0.25, len * 0.1, -len * 0.2, hgt * 0.62, hgt * 0.95, wid * 0.4];
    cabin.set([b[0], b[1], b[2], b[3], b[4], b[5], b[6], 0.6], m * 8);
    // (and a quarter more where the roof is under 0.89 m over the hip: no room for a cap there, src/npc/driver.ts)
    if (c?.seat) seat.set([c.seat[0], c.seat[1], c.seat[2], c.box && c.box[5] - c.seat[1] < 0.89 ? 1.25 : 1], m * 4);
  });
  return { box, cabin, seat };
}

/** the role each vehicle model slot plays (src/npc/assets.ts VehicleModels.role), shared by every vehicle program: the far
 *  level draws a model's role's built model, and the finish and the drivers dress the vehicles that work for a living */
export const vehicleRole = { value: new Float32Array(N_MODEL) };

/** 1 while street life loads (src/npc/life.ts): the vehicles' and drivers' draws are made with one instance and no
 *  triangle (every vertex sent off screen), so each program's first real draw (the GPU's pipeline for it) happens
 *  then, and not on the frame its first vehicle or driver comes near; 0 from the first snapshot on */
export const lifeWarm = { value: 0 };

export function lookUniforms(d: CabinData): Record<string, { value: unknown }> {
  return { uBox: { value: d.box }, uCabin: { value: d.cabin }, uPaintFin: vehiclePaint };
}

/** GLSL for the vertex stage: the per-model numbers, and how much sun reaches a point in the cabin (`p` in the model's
 *  frame, `s` the way to the sun in the same frame): out of the cabin's box along the ray, lit where it leaves through a
 *  window or a screen (above the belt line, and through the top only ahead of or behind the roof), times the glass's
 *  share; nothing through the roof or a door. Per vertex: a dozen operations */
export const CABIN_GLSL = /* glsl */ `
  uniform vec4 uBox[${N_MODEL}];
  uniform vec4 uCabin[${N_MODEL * 2}];
  uniform vec4 uPaintFin[${N_MODEL}];   // the editor's paint finish per model (vehiclePaint): gloss, coat, metallic share, flakes; -1 as by default
  float cabinLight(vec3 p, int m, vec3 s) {
    vec4 A = uCabin[m * 2], B = uCabin[m * 2 + 1];
    if (s.y <= 0.02) return 0.0;
    float tx = ((s.x > 0.0 ? A.x : A.y) - p.x) / (abs(s.x) > 1e-4 ? s.x : 1e-4);
    float tz = ((s.z > 0.0 ? B.z : -B.z) - p.z) / (abs(s.z) > 1e-4 ? s.z : 1e-4);
    float ty = (B.y - p.y) / s.y;
    float t = max(min(tx, min(ty, tz)), 0.0);
    vec3 e = p + s * t;
    // (through the top: the windscreen ahead of the roof, the rear screen behind it)
    float top = smoothstep(A.z - 0.04, A.z + 0.04, e.x) + 1.0 - smoothstep(A.w - 0.04, A.w + 0.04, e.x);
    float lit = ty <= min(tx, tz) ? clamp(top, 0.0, 1.0) : smoothstep(B.x - 0.04, B.x + 0.04, e.y);
    return lit * B.w;
  }`;

/** GLSL for the vertex stage of the body's program, after the part's colour and finish are chosen (in scope: P the part,
 *  c the colour, rough, metal, lKind, lM the record's third texel, taxi, lp the model-space place, lSunM the way to the
 *  sun in the model's frame, lMk the model). Sets lCoat, lCoatR, lFlake, lIn */
export const LOOK_PARTS = /* glsl */ `
        {
          float lH1 = fract(lM.x * 0.0001373 + lKind * 0.3183), lH2 = fract(lM.x * 0.00009173 + lKind * 0.618);
          bool lCom = lRole > 3.5 && lRole < 6.5;                  // trotro, lorry, bus
          if ((P > 0.5 && P < 1.5) || (P > 23.5 && P < 25.5)) {
            // paint: about half the private cars metallic; a coat crisp on most, duller on one in five (older) and on
            // the vehicles that work for a living; the road's dust low on the body takes the coat's shine
            vec4 lPf = uPaintFin[lMk];
            // (its finish: a respray's (lWb.y: 1 solid, 2 metallic, 3 pearl, 4 matt; 0 as it came); how the coat has held: by its age, where that is known)
            bool lMet = !lCom && !taxi && lH1 < (lPf.z >= 0.0 ? lPf.z : 0.55), lOld = lH2 < 0.2; float lKd = WEAR_FINISH;
            // (a silver or a grey is never without its metal: plain, it is a primer's colour. By the vehicle's own paint, not the corner's colour: a sill in its own shade was too dark to count, and came out flat blue)
            float lHi = max(paint.r, max(paint.g, paint.b)), lTo = min(paint.r, min(paint.g, paint.b)); if (!lCom && !taxi && lPf.z != 0.0 && lHi - lTo < 0.16 * lHi && lHi > 0.07 && lHi < 0.62) lMet = true;
            if (lKd > 0.5) lMet = lKd > 1.5 && lKd < 3.5;
            lCoat = lCom ? 0.55 : taxi ? 0.8 : lOld ? 0.7 : 1.0;
            lCoatR = lCom ? 0.16 : taxi ? 0.09 : lOld ? 0.2 : 0.03 + 0.05 * lH2;
            // metal under varnish: nothing but small plates, a soft mirror in the paint's own colour, bright toward the light and dark away from it (it was 0.55 metal and the rest matt
            // colour, by which silver read as white: docs/research/car-paint/README.md)
            rough = lMet ? 0.4 : 0.5; metal = lMet ? 0.96 : 0.0;
            lFlake = lMet ? 1.0 : 0.0;
            // (the editor's finish for this model, where it set one: gloss the coat's sharpness and the base's, the
            // coat's strength, the flakes')
            if (lPf.x >= 0.0) { lCoatR = mix(0.32, 0.012, lPf.x) + (lOld ? 0.06 : 0.0); rough = mix(rough + 0.25, rough * 0.7, lPf.x); }
            if (lPf.y >= 0.0) lCoat = lPf.y;
            if (lPf.w >= 0.0) lFlake = lMet ? lPf.w : 0.0;
            float lLow = 1.0 - smoothstep(0.12, 0.5, position.y / max(uBox[lMk].z, 0.5));
            lCoatR += 0.14 * lLow; lCoat *= 1.0 - 0.35 * lLow;
            if (lKd > 2.5 && lKd < 3.5) { metal = 0.5; rough = 0.46; lFlake = 0.5; }
            if (lKd > 3.5) { lCoat = 0.0; rough = 0.56; metal = 0.25; }
            lIn = 2.35;
          }
          else if (P > 1.5 && P < 2.5) { rough = 0.2; metal = 0.95; float lGr = dot(c, vec3(0.3, 0.59, 0.11)); if (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)) < 0.3 * lGr + 0.01) c = mix(c, vec3(lGr) * vec3(0.97, 1.0, 1.02), 0.8); }   // (a chrome strip drawn bluish in its model shone pale blue, as plastic does)
                             // chrome, wheel discs
          else if (P > 2.5 && P < 3.5) { rough = 0.02; lIn = 3.5; }                      // glass (closed, in this draw)
          else if ((P > 3.5 && P < 4.5) || (P > 6.5 && P < 8.5) || (P > 12.5 && P < 13.5)) {
            // lamp lenses (turn signal, head, tail, fog): a crisp coat over the reflector; marked for LAMP_FRAG with
            // which lamp (0 head, 1 tail, 2 turn signal, 3 fog lamp) and which model, below zero (no flakes); its reflections
            // lifted as glass's are (MAPS_FRAG: the probe's sky is dimmer than the sky seen), the lens's coat more
            lCoat = 1.0; lCoatR = 0.02; lIn = 2.0; lFlake = -1.0 - (P < 4.5 ? 2.0 : P > 12.5 ? 3.0 : P < 7.5 ? 0.0 : 1.0) - 4.0 * float(lMk);
          }
          else if (P > 8.5 && P < 9.5) { c = vec3(0.62, 0.64, 0.66); rough = 0.02; metal = 1.0; }   // mirror glass
          // a rider's helmet (blender/npc/helmet.py): the shell a glossy paint under a clear coat, the visor glass
          else if (P > 18.5 && P < 19.5) { lCoat = 1.0; lCoatR = 0.035; rough = 0.38; lIn = 2.3; }
          else if (P > 25.5 && P < 26.5) { rough = 0.02; lCoat = 1.0; lCoatR = 0.015; lIn = 3.5; }
          else if (P > 9.5 && P < 12.5) {
            // the cabin: trim, seats, the dash and the wheel, lit by the sun only through the glass
            rough = P < 10.5 ? 0.85 : P < 11.5 ? 0.92 : 0.55;
            // the seats' cloth or vinyl, a colour each vehicle keeps: black, greys, beige, tan, navy, maroon
            if (P > 10.5 && P < 11.5) {
              float lS = fract(lM.x * 0.0000613 + lKind * 0.2357);
              c *= lS < 0.28 ? vec3(0.035) : lS < 0.48 ? vec3(0.13, 0.13, 0.135) : lS < 0.64 ? vec3(0.36, 0.3, 0.22) : lS < 0.76 ? vec3(0.19, 0.1, 0.05)
                : lS < 0.88 ? vec3(0.04, 0.055, 0.12) : vec3(0.17, 0.035, 0.035);
              rough = lS < 0.28 ? 0.6 : 0.92;
            }
            lIn = cabinLight(lp, lMk, lSunM);
          }
        }`;

/** GLSL for the fragment stage of the body's program: the coat's numbers into three's physical material, the flakes,
 *  the cabin's light, and the stand-in below the horizon where the environment is the sky alone */
export const LOOK_FRAG_PARS = /* glsl */ `
  varying vec4 vLCoat;          // the coat, its roughness, the flakes; the sun in the cabin (0 .. 1), or outside it 1 + how
                                // much the reflections are lifted (paint 1.35, glass 2.5: see LOOK_PARTS)
  varying vec3 vLObj;           // the place on the model (m), for the flakes and the lamps' bowls
  float lFlakeK = 0.0;
  vec3 lEven = vec3(0.0); float lEvenR = -1.0;       // the skin's own normal and roughness where flakes have leant it
  float lCoatSee = 0.05;        // how sharp the coat's picture is
  uint lHashU(uvec3 q) { uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2741598923u; h ^= h >> 16; h *= 2246822519u; h ^= h >> 13; return h; }`;

/** after normal_fragment_maps: metallic flakes, about 0.55 mm across, as tiny mirrors tilted at random in the base
 *  layer under the coat; gone before one is narrower than a pixel (they then are the metallic base itself) */
/** The number plates (part 23, vLUv.z 3): the atlas gives 2 mm a pixel, so close up the ink's edge is drawn sharp from it, a pixel of the screen wide; ink and rim stand a
 *  millimetre out of the plate, as they are pressed; the film between them sends light back (`film`: src/render/retro.ts), the ink does not (Kobina, 31 Dec 2026: "no
 *  depth ... they should be reflective"). Four fetches a pixel of a plate, nothing on any other. PLATE_INK runs where the atlas is read, PLATE_FORM where the normal is */
export const PLATE_PARS = /* glsl */ `
  vec2 lPlD = vec2(0.0); float lPlOn = 0.0; vec3 lPlFilm = vec3(0.0);
  // how much of a plate's own ground shows at a place of the atlas (0 ink), by the colour of that part of it
  vec3 lPlGround(vec2 p) { return p.y < 0.1484 ? vec3(0.905, 0.552, 0.007) : p.y < 0.2891 ? vec3(0.013, 0.061, 0.352) : p.x < 0.5 ? (p.y > 0.8125 ? vec3(0.617, 0.0144, 0.0395) : vec3(0.013, 0.392, 0.371)) : vec3(0.888, 0.888, 0.84); }
  float lPlShow(vec3 c, vec3 g) { vec3 k = dot(g, vec3(0.3, 0.6, 0.1)) > 0.45 ? vec3(0.006) : vec3(0.95); vec3 d = g - k; return clamp(dot(c - k, d) / dot(d, d), 0.0, 1.0); }
`;
export const PLATE_INK = /* glsl */ `
            if (vLUv.z > 2.5) {
              vec3 g = lPlGround(vLUv.xy), k = dot(g, vec3(0.3, 0.6, 0.1)) > 0.45 ? vec3(0.006) : vec3(0.95);
              float w = max(length(lGx), length(lGy)) * 1024.0, s = sqrt(lPlShow(lAt, g)), near = 1.0 - smoothstep(0.8, 2.0, w);
              // (the flag is the one thing of another colour: left as it is)
              vec3 off = lAt - mix(k, g, lPlShow(lAt, g)); float flag = smoothstep(0.002, 0.008, dot(off, off));
              float e = clamp((s - 0.6) / clamp(w, 0.2, 1.0) + 0.5, 0.0, 1.0);
              lAt = mix(lAt, mix(k, g, e), near * (1.0 - flag));
              if (near > 0.0) {
                float a = sqrt(lPlShow(textureGrad(uVehTex, vLUv.xy + vec2(0.0009, 0.0), lGx, lGy).rgb, g)), b = sqrt(lPlShow(textureGrad(uVehTex, vLUv.xy + vec2(0.0, 0.0009), lGx, lGy).rgb, g));
                lPlD = vec2(a - s, b - s) * (near * (1.0 - flag)); lPlOn = 1.0;
              }
              lPlFilm = lAt;   // (dark ink gives next to nothing back by its own colour)
            }`;
export const PLATE_FORM = /* glsl */ `
        if (lPlOn > 0.0) {
          vec3 qa = cross(lPlB, normal), qb = cross(normal, lPlA);
          vec3 tu = qa * lPlX.x + qb * lPlY.x, tv = qa * lPlX.y + qb * lPlY.y;
          float m = max(dot(tu, tu), dot(tv, tv));
          if (m > 0.0) normal = normalize(normal + (normalize(tu) * lPlD.x + normalize(tv) * lPlD.y) * 0.9);
        }`;
export const FLAKE_FRAG = /* glsl */ `
        {
          vec3 lFx = dFdx(vLObj), lFy = dFdy(vLObj);
          float lFw = (length(lFx) + length(lFy)) * 1800.0;
          float lShow = vLCoat.z * (1.0 - smoothstep(0.35, 1.0, lFw));
          if (lShow > 0.0) {
            uint lH = lHashU(uvec3(ivec3(floor(vLObj * 1800.0)) + 65536));
            vec3 lR = vec3(float(lH & 1023u), float((lH >> 10) & 1023u), float((lH >> 20) & 1023u)) / 1023.0 - 0.5;
            // (they answer the lamps and the sun; what the base mirrors of the street is read by the skin itself, or the sky came out of it in crumbs)
            lEven = normal; lEvenR = roughnessFactor;
            normal = normalize(normal + lR * 0.7 * lShow);
            lFlakeK = lShow * float((lH >> 30) & 1u);
            roughnessFactor = mix(roughnessFactor, 0.1, lFlakeK);
          }
        }`;

/** after normal_fragment_maps, in the near level's body (Quality.lifeLamps 2): an unlit lamp (LOOK_PARTS marks it, the
 *  flakes' slot below zero, with its kind and model) is a lens over a reflector, none modelled: in the lens's plane one
 *  or two bowls, a large and a small (src/npc/reflectors.ts, the table's texels after the materials': where they are and
 *  how large, from the lamp's extent and the editor's settings), each a chrome sphere's inside seen through the lens in
 *  parallax (the ray from the eye against it), duller plated housing round them, darker at a bowl's rim. The lens's
 *  coat is on top (its normal the surface's). None where the lamp's are off or unknown (unpacked): the lens alone;
 *  faded to it before a bowl is a few pixels across. Two fetches and a ray against two spheres a pixel of an unlit
 *  lamp; nothing elsewhere */
export const LAMP_FRAG = /* glsl */ `
        if (vLCoat.z < -0.5 && vLMat.y < 0.05) {
          int lI = int(-vLCoat.z - 0.5);
          float lEnd = vLObj.x < 0.0 ? -1.0 : 1.0, lSz = vLObj.z < 0.0 ? -1.0 : 1.0;
          int lG = (lI % 4) * 2 + (lEnd < 0.0 ? 1 : 0), lX = ${MAT_SLOTS * 4} + lG * 2;
          vec4 lBa = texelFetch(uMats, ivec2(lX, lI / 4), 0), lBb = texelFetch(uMats, ivec2(lX + 1, lI / 4), 0);
          if (lBa.z > 0.0) {
            // (the lens's frame, the lamp's: the axis it faces along, outwards, and two across it as reflectors.ts has them)
            vec3 lNm = lBa.w < 1.5 ? vec3(lEnd, 0.0, 0.0) : lBa.w < 2.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, lSz);
            vec3 lTu = lBa.w > 1.5 ? vec3(lEnd, 0.0, 0.0) : vec3(0.0, 0.0, lSz);
            vec3 lTv = lBa.w > 1.5 && lBa.w < 2.5 ? vec3(0.0, 0.0, lSz) : vec3(0.0, 1.0, 0.0);
            vec2 lQ = vec2(dot(vLObj, lTu), dot(vLObj, lTv));
            float lFw = length(fwidth(lQ));
            float lK = 1.0 - smoothstep(0.15, 0.4, lFw / lBa.z);
            if (lK > 0.0) {
              vec3 lDm = normalize(vLObj - vLEye);
              vec3 lRd = normalize(vec3(dot(lDm, lTu), dot(lDm, lTv), -dot(lDm, lNm)));      // into the lamp: +z
              // (the bowl the pixel is in, if any: its rim in the lens's plane, a sphere's cap 0.75 of its radius deep)
              vec2 lDa = lQ - lBa.xy, lDb = lQ - lBb.xy;
              bool lInB = lBb.z > 0.0 && length(lDb) * lBa.z < length(lDa) * lBb.z;
              vec3 lBw = lInB ? lBb.xyz : lBa.xyz;
              vec2 lD = lInB ? lDb : lDa;
              float lRim = lBw.z, lDep = 0.75 * lRim, lR = (lRim * lRim + lDep * lDep) / (2.0 * lDep);
              float lDd = length(lD), lAa = max(lFw, 1e-5);
              float lBowl = clamp((lRim - lDd) / lAa + 0.5, 0.0, 1.0);
              float lLip = clamp((1.1 * lRim - lDd) / lAa + 0.5, 0.0, 1.0) * (1.0 - lBowl);
              // (outside the bowls: the housing, dark, and a rounded chrome lip round each bowl. What it is: a normal in the
              // lens's frame, metal, roughness, its share of light (of the lens's hue), the light it shows by day)
              // (the lip's roundness, and the facets' seams below, only where they are a few pixels across: narrower, they
              // sparkle as dotted rings and lines)
              float lLs = clamp((lDd / lRim - 1.0) * 10.0, 0.0, 1.0), lLipK = 1.0 - smoothstep(0.25, 0.6, lAa / (0.1 * lRim));
              vec3 lN = normalize(mix(vec3(0.0, 0.0, -1.0), vec3(lD / max(lDd, 1e-6) * (2.0 * lLs - 1.0) * 0.8 * lLipK, -1.0), lLip));
              float lMet = mix(0.4, 1.0, lLip), lRgh = mix(0.45, 0.08, lLip), lCol = mix(0.14, 0.9, lLip), lEmi = mix(0.02, 0.05, lLip);
              if (lBowl > 0.0) {
                vec3 lO = vec3(lD * min(1.0, (lRim - 1e-4) / max(lDd, 1e-6)), 0.0), lC = vec3(0.0, 0.0, lDep - lR), lW = lO - lC;
                float lB = dot(lW, lRd), lDis = max(lB * lB - dot(lW, lW) + lR * lR, 0.0);
                vec3 lH = lO + lRd * (-lB + sqrt(lDis));          // the sphere's far side: the bowl from inside
                // (facets, as a reflector is pressed: three rings of 6, 12 and 18, each a flat mirror on the sphere tilted a
                // little its own way, thin seams between; one smooth bowl before a facet is a few pixels across)
                float lRh = length(lH.xy) / lRim, lAng = atan(lH.y, lH.x) / 6.2832 + 0.5;
                float lRing = min(floor(lRh * 3.0), 2.0), lNs = 6.0 * (lRing + 1.0), lSec = floor(lAng * lNs);
                float lRc = (lRing + 0.5) / 3.0 * lRim, lAc = ((lSec + 0.5) / lNs - 0.5) * 6.2832;
                vec3 lPf = vec3(lRc * cos(lAc), lRc * sin(lAc), lC.z + sqrt(max(lR * lR - lRc * lRc, 0.0)));
                vec2 lHf = fract(sin(vec2(lRing * 37.0 + lSec, lRing * 11.0 - lSec) * vec2(12.9898, 78.233)) * 43758.5453) - 0.5;
                float lFk = 1.0 - smoothstep(0.025, 0.06, lAa / lRim);
                vec3 lNf = normalize(mix(lC - lH, normalize(lC - lPf) * lR + vec3(lHf * 0.14 * lR, 0.0), lFk));
                float lFr = fract(lRh * 3.0), lFa = fract(lAng * lNs);
                float lSeamD = min(min(lFr, 1.0 - lFr) * lRim / 3.0, min(lFa, 1.0 - lFa) * 6.2832 / lNs * lRh * lRim);
                float lSeam = lFk * (1.0 - smoothstep(0.004, 0.012, lAa / lRim)) * (1.0 - clamp((lSeamD - 0.006 * lRim) / lAa + 0.5, 0.0, 1.0));
                // (the eye's ray off the facet: out through the lens it is the world's, three's reflections; where it meets
                // the bowl again first, the bowl's other side, lit by the day let in through the lens; where it passes the
                // bowl's focus, the bulb there, mirrored large and moving as the eye does: what makes a reflector read)
                vec3 lF = vec3(0.0, 0.0, lDep - 0.5 * lR);
                float lRb = 0.1 * lRim;
                vec3 lRr = reflect(lRd, lNf);
                float lOut = lRr.z < 0.0 ? smoothstep(lRim * 1.02, lRim * 0.9, length(lH.xy - lRr.xy * (lH.z / lRr.z))) : 0.0;
                vec3 lToF = lF - lH;
                float lAlong = dot(lToF, lRr), lMiss = length(lToF - lRr * lAlong);
                float lSeen = 0.3 * (1.0 - lOut) + (lAlong > 0.0 ? 1.0 - smoothstep(lRb, 2.2 * lRb, lMiss) : 0.0);
                // (the bulb at the focus, before the bowl: clear glass that mostly mirrors, its tip capped in chrome)
                vec3 lWf = lO - lF;
                float lBf = dot(lWf, lRd), lPerp = sqrt(max(dot(lWf, lWf) - lBf * lBf, 0.0));
                float lBulb = clamp((lRb - lPerp) / lAa + 0.5, 0.0, 1.0);
                vec3 lBn = normalize(lO + lRd * (-lBf - sqrt(max(lRb * lRb - lPerp * lPerp, 0.0))) - lF);
                float lCap = smoothstep(-0.5, -0.6, lBn.z);
                vec3 lNi = normalize(mix(lNf, lBn, lBulb));
                float lMi = mix(1.0, mix(0.5, 1.0, lCap), lBulb), lGi = mix(mix(0.04, 0.3, lSeam), mix(0.03, 0.12, lCap), lBulb);
                float lCi = mix(0.95 * (1.0 - 0.75 * lSeam), mix(0.6, 0.85, lCap), lBulb);
                float lEi = mix((0.04 + 0.6 * lSeen) * (1.0 - lSeam), mix(0.1, 0.05, lCap), lBulb);
                lN = normalize(mix(lN, lNi, lBowl));
                lMet = mix(lMet, lMi, lBowl); lRgh = mix(lRgh, lGi, lBowl); lCol = mix(lCol, lCi, lBowl); lEmi = mix(lEmi, lEi, lBowl);
              }
              // (from the lens's frame to the model's, the world's, the view's; the housing keeps the lens's own)
              vec3 lNmB = lTu * lN.x + lTv * lN.y - lNm * lN.z;
              vec3 lNv = normalize((viewMatrix * vec4(vLYaw.x * lNmB.x + vLYaw.y * lNmB.z, lNmB.y, -vLYaw.y * lNmB.x + vLYaw.x * lNmB.z, 0.0)).xyz);
              normal = normalize(mix(normal, lNv, lK * (lBowl + lLip)));
              // (all of it seen through the lens, so of its hue but not its darkness: a lens drawn dark in its model's
              // texture would make the chrome black)
              vec3 lTint = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.04));
              metalnessFactor = mix(metalnessFactor, lMet, lK);
              roughnessFactor = mix(roughnessFactor, lRgh, lK);
              diffuseColor.rgb = mix(diffuseColor.rgb, lTint * lCol, lK);
              // (the light that comes in through the lens and goes round inside, which the chrome shows where it mirrors
              // the bowl's other side or its bulb: what makes a reflector read bright in the day whatever is in front of
              // it; none at night, when the lamp's own light is the thing)
              totalEmissiveRadiance += lTint * lCol * (1.0 - uNight) * lK * lEmi;
              // (and the lens over it all: clear plastic that scatters a little of the day, a veil that says it is there)
              totalEmissiveRadiance += lTint * (1.0 - uNight) * lK * 0.025;
            }
          }
        }`;

/** after lights_physical_fragment: the coat per pixel (three's material has one coat for the whole draw) */
export const COAT_FRAG = /* glsl */ `
        #ifdef USE_CLEARCOAT
          material.clearcoat = vLCoat.x;
          // (a sun a quarter of a degree wide is never smaller than this in the best of coats; what the coat mirrors of the street is as sharp as the coat: street() widens it by the pixel)
          material.clearcoatRoughness = min(max(vLCoat.y, 0.075) + geometryRoughness, 1.0); lCoatSee = vLCoat.y;
          // (under varnish of its own kind a base has no second shine: its white sheen was what read as plastic)
          material.specularColor *= 1.0 - material.clearcoat; material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, material.metalness);WEAR_COAT_AT
        #endif`;

/** in place of three's lights_fragment_maps: the sky environment's irradiance as three has it; the reflections from the
 *  city's probe through its own uniforms (src/render/surfaces.ts CITY_PROBE, probeCity: one program reads a capture of
 *  any size, and its arrival changes no program), greyed below the horizon (captured 35 m up, it sees roofs there where
 *  a vehicle at the kerb mirrors the road); before a capture, the sky environment with the authored glass's stand-in
 *  below the horizon. A door mirror reads the sharpest level. Lifted on paint (1.35) and glass (2.5): the probe's sky
 *  is the dome's, dimmer than the sky as seen, and a street's reflections in a car keep it from reading as a toy */
export const MAPS_FRAG = /* glsl */ `
        #if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
          iblIrradiance += getIBLIrradiance( geometryNormal );
        #endif
        #if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
        {
          float lSk = vLCoat.w > 1.5 ? vLCoat.w - 1.0 : 1.0;
          bool lMir = vLMat.z > 0.99;
          float lRo = lMir ? 0.001 : lEvenR >= 0.0 ? min(lEvenR + geometryRoughness, 1.0) : material.roughness;
          vec3 lGn = dot(lEven, lEven) > 0.5 ? lEven : geometryNormal, lRv = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, lGn), lGn, pow4(lRo))), viewMatrix);
          // (the street from where a car stands, sharp, its sky real: src/render/lighting/street.ts. What is in the base layer is the paint's own sheen, not lifted)
          bool lSt = uStreetAt.w > 0.5;
          // (what it mirrors of the ground beside it the vehicle itself keeps the light from)
          float lNg = mix(0.28, 1.0, smoothstep(0.1, 1.5, max(vLObj.y, 0.0) * length(lRv.xz) / max(-lRv.y, 1e-3) + step(0.0, lRv.y) * 9.0));
          if (lSt) radiance += street(vLWorld, lRv, lRo) * envMapIntensity * (lSk > 1.9 ? lSk * 0.6 : lNg);
          else if (uProbeInfo.w > 0.5) {
            vec3 lE = probeCity(lRv, lRo) * envMapIntensity;
            radiance += mix(lE, vec3(dot(lE, vec3(0.3, 0.59, 0.11))) * 0.75, smoothstep(0.02, -0.12, lRv.y)) * lSk;
          } else {
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, lRo) * lSk
              * mix(mix(vec3(0.62, 0.6, 0.58), vec3(0.5, 0.44, 0.37), smoothstep(-0.02, -0.45, lRv.y)), vec3(1.0), smoothstep(-0.03, 0.06, lRv.y));
          }
          #ifdef USE_CLEARCOAT
          {
            const float lLens = 1.0;
            vec3 lRc = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, geometryClearcoatNormal), geometryClearcoatNormal, pow4(material.clearcoatRoughness))), viewMatrix);
            // (the usual sum for how much a varnish mirrors is a fifth short of the truth between 50 and 65 degrees, which is how one stands by a car)
            float lNv = saturate(dot(geometryClearcoatNormal, geometryViewDir)), lOm = 1.0 - lNv, lFr = 1.0 + 0.1 * lNv * lOm * lOm / (0.04 + 0.96 * pow4(lOm) * lOm);
            float lNc = mix(0.28, 1.0, smoothstep(0.1, 1.5, max(vLObj.y, 0.0) * length(lRc.xz) / max(-lRc.y, 1e-3) + step(0.0, lRc.y) * 9.0));
            if (lSt) clearcoatRadiance += street(vLWorld, lRc, lCoatSee) * envMapIntensity * (lSk > 1.9 ? lSk : uStreetK.w * mix(uStreetSide, 1.0, smoothstep(0.08, 0.5, lRc.y)) * lNc * lFr) * lLens;
            else if (uProbeInfo.w > 0.5) {
              vec3 lE = probeCity(lRc, material.clearcoatRoughness) * envMapIntensity;
              clearcoatRadiance += mix(lE, vec3(dot(lE, vec3(0.3, 0.59, 0.11))) * 0.75, smoothstep(0.02, -0.12, lRc.y)) * lSk * lLens;
            } else {
              clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * lSk * lLens
                * mix(mix(vec3(0.62, 0.6, 0.58), vec3(0.5, 0.44, 0.37), smoothstep(-0.02, -0.45, lRc.y)), vec3(1.0), smoothstep(-0.03, 0.06, lRc.y));
            }
          }
          #endif
        }
        #endif`;

/** the same for the windows' draw. The lift and the sharpest level are closed dark glass's; on a pane that is seen through (31 Dec 2026: the bus's, its designed inside behind it) they laid the
 *  capture's few pixels over the seats in red and white smears, so there the street is a soft sheen, by how much the pane lets through. Tinted glass and far glass as before */
export const PANE_MAPS_FRAG = MAPS_FRAG
  .replace('bool lMir = vLMat.z > 0.99;', 'bool lMir = vLMat.z > 0.99; float lClr = smoothstep(0.15, 0.4, vLCoat.x) * (1.0 - smoothstep(uGlassR * 0.72, uGlassR, length(vLWorld - cameraPosition)));')
  .replace('float lRo = lMir ? 0.001 : lEvenR >= 0.0 ? min(lEvenR + geometryRoughness, 1.0) : material.roughness;', 'float lRo = mix(material.roughness, 0.16, lClr); lSk = mix(lSk, 1.5, lClr);');

/** after lights_fragment_end: the cabin in the shade of its roof and doors, and dim inside (the street lamps' light at
 *  night too, which comes in through the glass) */
export const CABIN_FRAG = /* glsl */ `
        if (vLCoat.w < 1.5) {
          float lK = vLCoat.w;
          reflectedLight.directDiffuse *= lK; reflectedLight.directSpecular *= lK;
          reflectedLight.indirectDiffuse *= 0.5 + 0.3 * lK; reflectedLight.indirectSpecular *= 0.3 + 0.3 * lK;
          totalEmissiveRadiance *= 0.3;
        }`;

/** the windows' draw, in place of opaque_fragment: premultiplied (the target takes it as src + dst x (1 - a)), the
 *  reflection at full strength, the tint taking away what is behind, all of it closed glass by the end of the range */
export const PANE_FRAG = /* glsl */ `
        {
          float lD = length(vLWorld - cameraPosition);
          float lSee = 1.0 - smoothstep(uGlassR * 0.72, uGlassR, lD);
          float lCos = abs(dot(normalize(vViewPosition), normal));
          float lF = 0.04 + 0.96 * pow(1.0 - lCos, 5.0);
          float lA = 1.0 - vLCoat.x * lSee * (1.0 - lF);
          vec3 lDif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          // a film of dust and smears on every pane scatters a few per cent of the light that falls on it, whatever is
          // behind: glass never reads as an open hole (the light on the pane: its diffuse over the glass's own colour)
          vec3 lFilm = lDif / max(diffuseColor.rgb, vec3(1e-3)) * vec3(0.034, 0.032, 0.028);
          vec3 lOut = lDif * lA + lFilm + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;PANE_WEAR_AT
          gl_FragColor = vec4(lOut, lA);
        }`;

/** the windows' vertex stage, after the colour (in scope as for LOOK_PARTS, lN the model-space normal, uSeat the drivers'
 *  seats): how much light the glass lets through. A windscreen (it faces forward) is light, as the law has it, and so
 *  are a private car's front side windows (the driver is seen through them); its rear window and rear side windows
 *  (behind the driver's seat) are deeply tinted more often than not, as Accra's are; a trotro's, a bus's, a lorry's
 *  and a taxi's light all round */
export const PANE_PARTS = /* glsl */ `
        {
          float lH1 = fract(lM.x * 0.0002713 + lKind * 0.4142), lH2 = fract(lM.x * 0.0001931 + lKind * 0.2718);
          bool lCom = lRole > 3.5 && lRole < 6.5;
          float lWs = smoothstep(0.3, 0.6, lN.x);
          bool lBack = lN.x < -0.3 || lp.x < uSeat[lMk].x - 0.35;
          // (21 Oct 2026, Kobina: "the windows are too transparent": about half what they let through before)
          float lPriv = lBack ? (lH1 < 0.62 ? 0.05 + 0.07 * lH2 : 0.18 + 0.14 * lH2) : 0.34 + 0.12 * lH2;
          lCoat = mix(lCom || taxi ? 0.42 : lPriv, 0.52, lWs);
          rough = 0.02;
          lIn = 3.5;
        }`;

/** the material settings of the windows' draw (premultiplied over what is behind; the target's alpha, which the
 *  reflections pass reads, left as it is) */
export function paneMaterial(m: THREE.MeshStandardMaterial): void {
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;            // (a two-sided blended material is otherwise drawn twice and changes every frame)
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.fog = false;                       // (the haze starts at 900 m; the windows are drawn within 65)
}
