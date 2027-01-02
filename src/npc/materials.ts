// Materials of the street life: vehicles, people, dogs, the leash, birds, and the soft shadow under each. All of them
// take their instances from the simulation's snapshot texture (src/npc/layout.ts) by gl_InstanceID (from the group's
// first texel, an attribute, so every group of a kind draws with the same material): a record holds
// the entity's place at the last snapshot and at this one and the vertex shader moves it between the two (uAlpha), so
// nothing is written per instance on the main thread. People are skinned from a texture of baked clips; dogs, birds
// and wheels of fortune like wing beats are plain functions of the clock.
//
// Cost (perf-gate): per vertex three to five texel fetches for the record, and for people three a bone and frame
// (twelve at the far level, where one bone and one frame are used). Standard materials, so sun, shadows received,
// haze and the post chain treat them like everything else; nothing here casts a shadow or adds a pass.
//
// What is painted per pixel, and where (none of it in the far programs or the cast ones, none of it a draw):
// - near vehicles (lifeDetail 2 and up): one fetch from the vehicles' atlas where a part's colour is the atlas's (lamp
//   lenses, grilles, number plates, the truck's box side); paint, glass, tyres and trim stay vertex colour, no fetch.
// - the nearest people (the near level; the middle one where a preset has no near level): one fetch from the sheet of
//   painted faces, on the head only, gone by the distance where the next level takes over.
// - near and middle people: wax prints on the cloth of those who wear one, a few dozen instructions with no texture,
//   faded to the print's mean colour before a repeat is three pixels (the far level shows that mean from the vertex);
//   and the skin under their hairstyle's hair, from its scalp map (src/hair/scalp.ts; the far level has it per vertex).
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../render/materials';
import type { PeopleLook, VehicleWheels } from './assets';
import { PLATE_CD, PLATE_GV, N_MODEL, PANEL_AT, STEP } from './layout';
import { MAX_RINGS, heroRingUniform } from './heroRings';
import { HERO_GRIP_GLSL, heroGripUniform } from './heroGrip';
import { HERO_POOLS_MAX, HERO_STENCIL, heroPoolUniforms, heroClothTune, heroSweatUniform, heroWindUniform } from './hero';
import { BODY_SHAPE } from './bodyShape';
import { SHAPE, fingerGlsl } from './fingers';
import { ANIM_BAND } from './clips';
import { FACE_VEC4, faceTexture } from './faces';
import { HEAD_LMS, HEAD_Q, headGlsl } from './headMorph';
import { LIFT_UNIT, faceHairGlsl } from './faceHair';
import { SCALP_GLSL, SKEL_FITS, scalpUniforms } from '../hair/scalp';
import { EYE_FRAGMENT_GLSL, EYE_VERTEX_GLSL, eyesUniforms } from './eyes';
import { LAP_GLSL } from '../human/lap';
import { skirtUniform } from './clothing';
import { clothLookGlsl, clothMeanGlsl } from './clothLook';
import { BADGE_ATLAS, BADGE_FORM, BADGE_GLSL, badgeInk } from './badge';
import { RUBBER_FORM, RUBBER_GLSL } from './rubber';
import { PANE_WEAR, PANE_WEAR_CORNER, WEAR_ASH, WEAR_COAT, WEAR_CORNER, WEAR_FORM, WEAR_FRAG_PARS, WEAR_OF, WEAR_PAINT, WEAR_PARS, WEAR_STREET, wearTile, wearTry } from './wear';
import { CABIN_FRAG, CABIN_GLSL, COAT_FRAG, FLAKE_FRAG, PLATE_FORM, PLATE_INK, PLATE_PARS, LAMP_FRAG, LOOK_FRAG_PARS, LOOK_PARTS, MAPS_FRAG, PANE_FRAG, PANE_MAPS_FRAG, PANE_PARTS, lifeWarm, lookUniforms, vehicleMats, vehicleRole, paneMaterial, type VehicleLook } from './vehicleLook';
import { SHEETING, retroPatch } from '../render/retro';
import { INSIDE_AXES, INSIDE_LINED, INSIDE_LINING, INSIDE_SHADE, INSIDE_VERT_PARS, SKIN_PARS, insideForm, insideFragPars, insideKey, insideLight, insideLights, insidePaint, insideParts, insideUniforms, insideVertPars, type Insides } from './cabinShader';
import { PATTERN_GLSL } from '../render/surfaceMaterial';
import { ANTI_TILE_GLSL, AT_CELL } from '../render/antiTile';
import { FADE_GLSL, fadeUniform } from '../render/fade';
import { CITY_PROBE, SURFACE_GLSL } from '../render/surfaces';
import { MIRROR, MIRROR_GLSL } from '../render/lighting/street';

/** the steering wheel's turn for the road wheels' (wasm/accra-phys board.rs STEER_TURN), and its most either way (rad) */
export const STEER_TURN = 2.6, STEER_MAX = 1.75;
/** the share of police vehicles whose light bars flash (tools/npc/police.py SIREN_SHARE: keep in step) */
const SIREN_SHARE = '0.35';
/** the stencilled numbers' paint, linear (tools/npc/police.py STENCIL_INK: keep in step) */
const STENCIL_INK = '0.78';

/** the city probe's lookup of src/render/surfaces.ts (probeCity) without the walls' relief before it, whose sampler the
 *  vehicles do not bind */
const PROBE_GLSL = SURFACE_GLSL.slice(Math.max(0, SURFACE_GLSL.indexOf('uniform sampler2D uProbe;')));

export interface LifeUniforms {
  /** towards the sun (unit) */
  uSun: { value: THREE.Vector3 };
  uLife: { value: THREE.DataTexture | null };
  /** 0 .. 1 from the last snapshot to this one, and the simulation's clock at the frame */
  uAlpha: { value: number };
  uLifeTime: { value: number };
  /** where its vehicles' condition is (src/npc/wear.ts); none: the street's */
  uWearAt?: { value: THREE.Vector2 };
}

/** The trains' cars people may be aboard of (wasm/accra-sim board.rs), as they are drawn in this frame, from the street life's own origin: src/npc/life.ts. A rider's record holds their place
 *  in the car, 4096 m up for each: with the street's 20 places a second they trailed a metre behind their seat. One comparison a corner for everybody else */
export const RIDE_AT = { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) };
export const LIFE_RIDE = /* glsl */ `  uniform highp mat4 uRide[4];
  float gRide = 0.0;             // the car's own light on who is in it (the matrix's spare number: src/rail/city.ts aboardCar)
  void rideOf(inout vec4 a, inout vec4 b) {
    if (a.y < 2048.0) return;
    float k = floor((a.y + 1024.0) / 4096.0), up = k * 4096.0; mat4 m = uRide[int(k) - 1]; gRide = m[0].w; float yaw = atan(-m[0].z, m[0].x);
    a = vec4((m * vec4(a.x, a.y - up, a.z, 1.0)).xyz, a.w + yaw); b = vec4((m * vec4(b.x, b.y - up, b.z, 1.0)).xyz, b.w + yaw);
  }
`;
const READ = /* glsl */ `${LIFE_RIDE}
  uniform highp sampler2D uLife;
  attribute float aStart;        // the group's first texel: one value for all its instances, so groups share a material
  uniform float uAlpha;
  uniform float uLifeTime;
  uniform vec3 uSun;
  vec4 lifeAt(float i) { int k = int(i + 0.5); return texelFetch(uLife, ivec2(k & 255, k >> 8), 0); }
  // a colour packed into one float by the simulation (square-root encoded, 8 bits a channel)
  vec3 unpackRGB(float f) { float r = floor(f / 65536.0); float g = floor((f - r * 65536.0) / 256.0); float b = f - r * 65536.0 - g * 256.0; vec3 c = vec3(r, g, b) / 255.0; return c * c; }
  vec3 turnY(vec3 p, float c, float s) { return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  // how much the ground rises a metre along x and z under someone on foot: whole turns in their heading (wasm/accra-sim tilt.rs)
  vec2 lifeTilt(float w) { float k = floor(w * 0.15915494 + 0.5) + 480.0; return (vec2(floor(k / 31.0), mod(k, 31.0)) - 15.0) * 0.02; }
  // a unit normal whatever comes in: a reduced mesh can carry a zero one, and one NaN pixel is the whole frame once bloom has it
  vec3 safeN(vec3 n) { float l = dot(n, n); return l > 1e-8 ? n * inversesqrt(l) : vec3(0.0, 1.0, 0.0); }
  // a lamp's lens: its own colour, or where that is too dark to be a lens (a model whose lamps' look was a texture lost
  // in converting) the lens's usual tint: what it shows off, and the colour of its light on
  vec3 lensOf(vec3 c, vec3 d) { return dot(c, vec3(0.3, 0.59, 0.11)) < 0.06 ? d : c; }`;

const FRAG_PARS = /* glsl */ `
  varying vec3 vLCol;
  varying vec3 vLMat;      // roughness, glow, metalness
  varying vec3 vLWorld;
  uniform float uNight;
  ${STREETLIGHT_GLSL}`;

/** the fragment side all of them share: colour, roughness and glow from the vertex shader, the street lamps at night.
 *  `pars` and `paint`: declarations, and what a material does to the colour per pixel (a texture, a print) */
function fragment(sh: { fragmentShader: string }, pars = '', paint = ''): void {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}${pars}`)
    .replace('#include <color_fragment>', `diffuseColor.rgb = vLCol;${paint}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLMat.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLMat.z;')
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vLMat.y;
      if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vLWorld)) * 0.5;`);
}

function base(u: LifeUniforms, shared: SharedUniforms, extra: Record<string, { value: unknown }>): Record<string, { value: unknown }> {
  return { uLife: u.uLife, uRide: RIDE_AT, uAlpha: u.uAlpha, uLifeTime: u.uLifeTime, uSun: u.uSun, uNight: shared.uNight, ...streetLightUniforms(shared), ...extra };
}

// ---- cast shadows. The same models, drawn a second time flattened onto the ground along the sun's rays: the shape of
// the thing itself (a walking person's shadow walks), no shadow map, and none of the sun's cached cascades made to
// redraw. three's ShadowMaterial supplies the test against the city's shadows, turned round: the flattened shape darkens
// only ground the sun reaches, so a car under a building's shadow adds none of its own. A stencil bit keeps a pixel from
// being darkened twice where shapes overlap. Not drawn at night.
// Someone on foot's lies as the ground does under them (lifeTilt): level, its uphill end was under the sand, cut off along a line.
const FLATTEN = /* glsl */ `
        {
          vec3 lG = mix(lA.xyz, lB.xyz, uAlpha);
          vec2 lTilt = lifeTilt(lA.w), lRay = uSun.xz / max(uSun.y, 0.24);
          // along the rays; a low sun's shadow is cut off at about four times the height
          transformed.xz -= lRay * (max(transformed.y - lG.y - dot(lTilt, transformed.xz - lG.xz), 0.0) / max(1.0 - dot(lTilt, lRay), 0.5));
          transformed.y = lG.y + dot(lTilt, transformed.xz - lG.xz) + 0.04;
        }`;
/** a vehicle's on a climb: the ground goes up with it, as its body does (level, the uphill half of the shadow was under the
 *  ground, cut off along a line: the beach's quads, 25 Dec 2026). Across a slope the record says nothing */
const FLATTEN_CLIMB = /* glsl */ `
        {
          vec3 lG = mix(lA.xyz, lB.xyz, uAlpha);
          float lRise = floor(lM.z) / 4000.0 - 0.5;
          vec2 lFwd = vec2(lCs, -lSn), lRay = uSun.xz / max(uSun.y, 0.24);
          float lDown = max(transformed.y - lG.y - lRise * dot(transformed.xz - lG.xz, lFwd), 0.0) / max(1.0 - lRise * dot(lRay, lFwd), 0.5);
          transformed.xz -= lRay * lDown;
          transformed.y = lG.y + lRise * dot(transformed.xz - lG.xz, lFwd) + 0.04;
        }`;

/** How a cast shadow is laid on the ground, in the vertex shader. The street's things stand upright on it, so theirs is
 *  FLATTEN; the game's own jump, fall and roll over, and its ground is measured: src/game/shade.ts has the other. `pars`:
 *  what goes before main; `flat`: `transformed` put on the ground; `up`: the ground's normal in the mesh's axes; `patch`:
 *  the soft patch's place on it (shadowMaterial: `w` from the thing, `p` in the mesh's axes, the varyings), by whether it
 *  is a vehicle's */
export interface Laying { id: string; pars: string; flat: string; up: string; patch: (vehicle: boolean) => string }
const STREET: Laying = { id: '1', pars: '', flat: FLATTEN, up: 'vec3( 0.0, 1.0, 0.0 )', patch: () => '' };
const laying = (cast: true | Laying): Laying => (cast === true ? STREET : cast);

/** an instance's record where its group is a list of them, four record starts to a texel (layout.ts C: the vehicles'
 *  shadows, Quality.lifeCull) */
const LISTED = /* glsl */ `
  float listAt(float s) {
    float i = float(gl_InstanceID), t = floor(i * 0.25), k = i - t * 4.0;
    vec4 v = lifeAt(s + t);
    return k < 0.5 ? v.x : k < 1.5 ? v.y : k < 2.5 ? v.z : v.w;
  }`;
export function castMaterial(): THREE.ShadowMaterial {
  const m = new THREE.ShadowMaterial({ opacity: 0.44, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  m.stencilWrite = true;
  m.stencilRef = 0x80;
  m.stencilFunc = THREE.NotEqualStencilFunc;
  m.stencilFuncMask = 0x80;
  m.stencilWriteMask = 0x80;
  m.stencilZPass = THREE.ReplaceStencilOp;
  return m;
}

/** the share of the sun that casts a shadow: 1 a clear sky, 0 under full cloud, when the flattened shapes go and the soft
 *  patches stay (what they stand for is the sky a thing hides). One value for the street, the animals and the game's own
 *  things. The weather sets it (src/main.ts, with Quality.rainWet): gone from half the rain on */
export const castSun = { value: 1 };

export function castFragment(sh: { vertexShader: string; fragmentShader: string; uniforms: { [k: string]: THREE.IUniform } }, on: Laying = STREET): void {
  // the flattened shape lies on the ground: it asks the city's shadows about the ground's normal, not the model's (a
  // side or underside normal pushes the lookup into the ground, which then shades itself)
  sh.vertexShader = sh.vertexShader.replace('#include <defaultnormal_vertex>', `objectNormal = ${on.up};\n#include <defaultnormal_vertex>`);
  if (on.pars) sh.vertexShader = sh.vertexShader.replace('void main() {', `${on.pars}\nvoid main() {`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uCastSun;')
    .replace('( 1.0 - getShadowMask() )', `( getShadowMask() * ( 1.0 - uNight ) * uCastSun${on.pars ? ' * vCast' : ''} )`);
  // (how much of one there is: a craft's, and its rider's, goes as she comes afloat)
  if (on.pars) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCast;');
  sh.uniforms.uCastSun = castSun;
}

/** after normal_fragment_maps, in the near level's body where the finish is drawn: a material's texture
 *  (src/render/surfaceMaterial.ts), on the pixels of the surfaces that have one */
const MAT_FRAG = /* glsl */ `
        if (vLPat.x > 0.5) {
          // (the pattern and its turn in one number: its whole part and its fraction of a turn; then its size, relief, contrast)
          float lPw, lId = floor(vLPat.x);
          vec3 lPr = surfacePattern(lId, vLObj, normalize(vLNrmM), vLPat.y, (vLPat.x - lId) * 6.2832, lPw);
          diffuseColor.rgb *= max(0.0, 1.0 + (lPr.x - 1.0) * vLPat.w);
          roughnessFactor = clamp(roughnessFactor + lPr.y * vLPat.w, 0.02, 1.0);
          if (lPr.z != 0.0 && vLPat.z > 0.0) normal = surfaceBump(-vViewPosition, normal, lPr.z * vLPat.z);
        }`;

/** One for the near groups, one for the middle ones, one for the far one. `far`: the geometry holds every model's far
 *  level, and a vertex is drawn only for instances of its model. `atlas`: the near groups' texture (their geometry has
 *  `aUv`, tools/npc/pack_models.py): lamp lenses, grilles, the truck's box side and the number plates are the atlas's
 *  where a vertex has a coordinate; where it has none (0, 0: paint, glass, tyres, trim, all of the trotro and the okada
 *  but their plates) the colour is the vertex's and nothing is fetched. A plate (part 23) is one of four of its colour
 *  by the vehicle, and a taxi's are the yellow ones. `wheels` (Quality.lifeWheels, the nearest level a preset has):
 *  the vertices marked as a wheel's (bit 128 of the part, the axle in bits 32 and 64) are turned about their axle by
 *  how far the vehicle has come, and the front pair about their own uprights by its steering; a few instructions on
 *  those vertices, nothing elsewhere and nothing where it is off. `look` (Quality.lifeGloss, near and middle levels;
 *  src/npc/vehicleLook.ts): paint under a clear coat, the city's reflections, chrome, mirrors and the cabin's light,
 *  in a physical material; with `look.pane` this is the windows' own blended draw (the near level's glass alone). */
/** a door, a lid or a bumper of the near level as the vehicle has it (Quality.lifePanels; cut by tools/npc/carpack.py,
 *  whose PANEL_IDS a vertex carries in its part's bits 32 and 64 with the occlusion's lowest bit above them): where the
 *  vehicle has a panel slot (its record's flags float, 512 a slot) the state is four texels of row 0 from PANEL_AT
 *  (src/npc/layout.ts), and the hinges are the model's row of uPanel (src/npc/assets.ts setPanels). The window of a door
 *  winds down by closing onto the door's belt, so no glass shows below it; a bumper's half gone has its vertices on one
 *  point. `check`: every vehicle with everything open. Before the climb and the turn, on the model's own place */
/** a tyre's tread on the near level (the packer makes the tyres round: tools/npc/carpack.py round_tyres), per pixel and
 *  not modelled: two grooves round it each side of the middle and blocks across it, staggered side to side and slanted,
 *  their pitch the tyre's size (a lorry's blocks chunkier, wider apart); `vTread` is where on the tyre the pixel is in
 *  the wheel's own frame, so the pattern turns with it. Each groove fades out before it is narrower than a pixel, the
 *  ones across as the wheel spins fast (`vTreadS`), as the spokes blur. The gradients are taken before the branch */
const TREAD_FRAG = /* glsl */ `
        {
          vec2 lTx = dFdx(vTread.xy), lTy = dFdy(vTread.xy);
          float lDw = length(vec2(dFdx(vTread.z), dFdy(vTread.z)));
          if (vTread.w > 0.01) {
            float lR = max(length(vTread.xy), 1e-3);
            float lArc = atan(vTread.y, vTread.x) * lR;
            // (the arc's change across a pixel, from the gradients of the place: atan's own jumps at the back of the tyre)
            float lDa = length(vec2(vTread.x * lTx.y - vTread.y * lTx.x, vTread.x * lTy.y - vTread.y * lTy.x)) / lR;
            float lA = abs(vTread.z), lG = 0.03 * lR, lP = mix(0.085, 0.11, smoothstep(0.42, 0.55, lR)) * lR;
            float lRound = max(1.0 - smoothstep(0.5 * lG, 0.5 * lG + lDw, abs(lA - 0.1 * lR)), 1.0 - smoothstep(0.5 * lG, 0.5 * lG + lDw, abs(lA - 0.27 * lR)));
            lRound *= 1.0 - smoothstep(0.3, 0.7, lDw / lG);
            float lU = lArc / lP + (vTread.z > 0.0 ? 0.5 : 0.0) + lA / (0.6 * lR);
            float lGap = (0.5 - abs(fract(lU) - 0.5)) * lP;
            float lW = mix(0.08, 0.16, smoothstep(0.42, 0.55, lR)) * lP;
            float lAcross = (1.0 - smoothstep(lW, lW + lDa, lGap)) * step(0.1 * lR + lG, lA);
            lAcross *= (1.0 - smoothstep(0.25, 0.6, lDa / lP)) * (1.0 - vTreadS);
            diffuseColor.rgb *= 1.0 - 0.6 * vTread.w * max(lRound, lAcross);
          }
        }`;

/** what is left of its wheels (wasm/accra-phys health.rs; src/game/draw.ts packs them in the second of its wear's texels: three bits a wheel, and a bit that the bare rim is on the road;
 *  five bits a wheel how far it leans, 16 none), before one is turned and after. A wheel gone leaves its brake's disc: its own corners drawn in to one, so nothing more is drawn */
const HURT_OF = /* glsl */ `
        float lGone = 0.0; vec2 lHb = vec2(0.0);
        if (aPM.x > 127.5) { float lS = (lBase - uWearAt.y) / 3.0; lHb = uWearAt.x < -1.5 ? uWearTry[1].zw : uWearAt.x > -0.5 && lS < 127.5 ? lifeAt(uWearAt.x + lS * 2.0 + 1.0).zw : vec2(0.0); }`;
const HURT_WHEEL = /* glsl */ `
          float lBits = 0.0, lLn = 0.0;
          if (lAi < 1.5 && lHb != vec2(0.0)) {
            float lWn = lWh.y < 0.1 ? lAi : (lAi < 0.5 ? 0.0 : 2.0) + (position.z > 0.0 ? 1.0 : 0.0);
            lBits = mod(floor(lHb.x * (lWn < 0.5 ? 1.0 : lWn < 1.5 ? 0.125 : lWn < 2.5 ? 0.015625 : 0.001953125)), 8.0);
            lLn = mod(floor(lHb.y * (lWn < 0.5 ? 1.0 : lWn < 1.5 ? 0.03125 : lWn < 2.5 ? 0.0009765625 : 0.000030517578125)), 32.0);
            lLn = lLn > 0.5 ? (lLn - 16.0) * 0.0266667 : 0.0;
            if (lBits > 3.5) {
              // (the tyre's two sides, which are whole rings, are the disc's faces and its tread the edge; the rim and its spokes the hub, a little proud)
              lGone = 1.0; lBits = 0.0;
              vec2 lDq = lp.xy - lC; float lDr = length(lDq) / lWh.x, lDo = sign(lPz), lDs1 = (position.z - lPz) * lDo > 0.0 ? 1.0 : -1.0;
              bool lTy = mod(aPM.x, 32.0) > 4.5 && mod(aPM.x, 32.0) < 5.5;
              lDq /= max(length(lDq), 1e-4);
              lp = vec3(lC + lDq * lWh.x * (lTy ? mix(0.13, 0.46, clamp((lDr - 0.7) * 4.0, 0.0, 1.0)) : lDr * 0.2), lPz * 0.93 + lDo * (lTy ? 0.012 * lDs1 : 0.035));
              lN = lTy && lDr > 0.975 ? vec3(lDq, 0.0) : vec3(0.0, 0.0, lTy ? lDo * lDs1 : lDo);
            }
            else if (mod(floor(lBits * 0.5), 2.0) > 0.5) {
              // (the rim pushed in where it was hit)
              float lDt = dot(lp.xy - lC, vec2(0.6, 0.8)) - 0.7 * lWh.x;
              if (lDt > 0.0) { lp.xy -= vec2(0.6, 0.8) * lDt * 0.7; lp.z += lDt * 0.55 * sign(lPz); }
            }
          }`;
const HURT_TURNED = /* glsl */ `
          if (mod(lBits, 2.0) > 0.5 && mod(aPM.x, 32.0) > 4.5 && mod(aPM.x, 32.0) < 5.5) {
            // (a flat tyre: flat on the road under the rim, out to its sides)
            float lOv = -lWh.x * (lHb.x > 4095.5 ? 0.755 : 0.87) - (lp.y - lC.y);
            if (lOv > 0.0) { lp.y += lOv; lp.z += (lp.z - lPz) * lOv / lWh.x * 3.5; }
          }
          // (bent: it leans, and wobbles as it turns)
          if (lLn != 0.0) { vec2 lQb = lp.xy - lC; lp.z += lQb.y * lLn * sign(lPz) + dot(lQb, vec2(lC1, lS1)) * abs(lLn) * 0.4; }`;

function panelGlsl(check: boolean): string {
  return /* glsl */ `
        {
          float lPs = ${check ? '1.0' : 'floor(lM.y / 512.0)'};
          if (lPs > 0.5 && aPM.x > 31.5 && aPM.x < 127.5) {
            float lHi = mod(floor(aCol.a * 255.0 + 0.5), 2.0);
            int lK = int(floor(aPM.x / 32.0) - 1.0 + 3.0 * lHi), lSd = position.z > 0.0 ? 1 : 0;
            vec4 lPick = vec4(equal(ivec4(0, 1, 2, 3), ivec4((lK & 1) * 2 + lSd)));
            float lAt = ${PANEL_AT.toFixed(1)} + (lPs - 1.0) * 4.0;
            float lOpen = ${check ? '1.0' : 'dot(lifeAt(lAt + (lK < 2 ? 0.0 : lK < 4 ? 2.0 : 3.0)), lPick)'};
            float lWin = lK < 2 ? ${check ? '1.0' : 'dot(lifeAt(lAt + 1.0), lPick)'} : 0.0;
            // (an outside mirror broken off: wasm/accra-phys lids.rs. Its triangles are marked by the second bit, src/editor/carPanels.ts)
            bool lNone = lWin > 1.5 && mod(floor(aCol.a * 255.0 + 0.5), 4.0) > 1.5; if (lWin > 1.5) lWin -= 2.0;
            // (and a bonnet or a boot torn off: health.rs lid_off)
            if (lK > 1 && lK < 4 && lOpen > 1.5) lNone = true;
            if (lNone) lp = vec3(0.0);
            else if (lOpen > 0.0 || lWin > 0.0) {
              int lPm = int(lKind + 0.5), lT = (lK * 2 + lSd) * 3;
              vec4 lH0 = texelFetch(uPanel, ivec2(lT, lPm), 0), lH1 = texelFetch(uPanel, ivec2(lT + 1, lPm), 0), lH2 = texelFetch(uPanel, ivec2(lT + 2, lPm), 0);
              if (lH0.w != 0.0) {
                float lPp = mod(aPM.x, 32.0);
                if (lWin > 0.0 && lH1.w > 0.0 && lPp > 2.5 && lPp < 3.5) lp.y = lH1.w + (lp.y - lH1.w) * (1.0 - lWin);
                if (lH2.z > 1.5 && lOpen > 1.5) lp = lH0.xyz;
                else if (lH2.z > 0.5 && lH2.z < 1.5) {
                  // a van's side door: out, then back along the side
                  lp.z += lH2.y * clamp(lOpen * 6.0, 0.0, 1.0);
                  lp.x += lH2.x * clamp((lOpen - 0.12) / 0.88, 0.0, 1.0);
                } else if (lOpen > 0.0) {
                  // about its hinge (a bumper's half drops about its middle)
                  float lA = min(lOpen, 1.0) * lH0.w, lCa = cos(lA), lSa = sin(lA);
                  vec3 lAx3 = lH1.xyz, lQ3 = lp - lH0.xyz;
                  lp = lH0.xyz + lQ3 * lCa + cross(lAx3, lQ3) * lSa + lAx3 * dot(lAx3, lQ3) * (1.0 - lCa);
                  lN = lN * lCa + cross(lAx3, lN) * lSa + lAx3 * dot(lAx3, lN) * (1.0 - lCa);
                }
              }
            }
          }
        }`;
}

export function vehicleMaterial(u: LifeUniforms, shared: SharedUniforms, half: Float32Array, far: boolean, cast: boolean | Laying = false, atlas: THREE.Texture | null = null,
  wheels: VehicleWheels | null = null, look: VehicleLook | null = null, lamps = 0,
  panels: { table: THREE.DataTexture; check: boolean; inside: boolean } | null = null, treads = true, listed = false, insides: Insides | null = null): THREE.Material {
  const lk = !far && !cast && look && look.gloss > 0 ? look : null;
  // (Quality.carWear 1 where there is no finish, lifeGloss 0: Medium. In the corners alone, in the plain program)
  const film = !far && !cast && !insides && look && !look.gloss && !look.pane ? look.wear ?? 0 : 0, box = film ? look!.data.box : null;
  const pane = lk?.pane ?? false;
  // (the lamps when off, Quality.lifeLamps: 1 a glossy lens over a reflector; 2 and the bowls in parallax, where the
  // near level's finish is drawn: the atlas's program, with the look)
  const lampsOn = !far && !cast && !pane ? lamps : 0;
  // (a designed inside's own draw has none of a body's finish: cabinShader.ts cabinOf)
  const only = !!insides?.own && !!lk && !pane;
  const bowls = lampsOn >= 2 && !!lk && atlas !== null && !only;
  // (the surfaces given a material of the car's own, on the near level, whose vertices have the atlas coordinate: the
  // body's program and the windows'; their textures where the finish is drawn: src/render/surfaceMaterial.ts)
  const mats = !far && !cast && (atlas !== null || pane) && !only;
  const patterns = mats && !!lk && !pane;
  const objFrame = bowls || patterns;
  const mat = cast ? castMaterial() : lk && !pane && !only ? new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })
    : new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  if (pane) paneMaterial(mat as THREE.MeshStandardMaterial);
  const tex = atlas !== null && !far && !cast && !pane;
  // (the tyres' tread, the near level's body program with wheels)
  const tread = tex && !!wheels && treads && !only;
  // (the near level's doors, lids and bumpers: its body's program and its windows'; `inside`: both faces drawn, so an open
  // door, bonnet or boot shows its inside in the body's colour and the far side's skin closes the cabin from within: the
  // game's few vehicles and the check, never the street's hundreds)
  const panel = !far && !cast ? panels : null;
  if (panel?.inside && !pane) mat.side = THREE.DoubleSide;
  // (and a panel's inside is its lining, not its paint (Kobina, 12 Nov 2026: "except the glass part the inner side of a
  // door shows as inner lining"): the back of every panel triangle but its glass a dark matt trim, no coat, no glow.
  // Only in the program that draws both faces: one varying and four selects a pixel there, nothing on the street's)
  const lining = !!panel?.inside && !pane;
  // (the designed insides: cabinShader.ts; the near level's body program with its finish)
  // (`skin`: a body's program beside its inside's own draw, with no more of it than its lining)
  const laid = tex && lk ? insides : null, inn = laid?.skin ? null : laid, skin = lining && laid?.skin ? laid : null;
  // (flakes on the near level only: the middle one's cars are too small to have any)
  const flakes = !!lk && !pane && lk.gloss >= 2 && tex && !only;
  // (the number plates pressed and sharp, and sending light back: the near level's body with its finish)
  const plate = tex && !!lk && !only, retro = plate && !!lk.retro;
  // (dirt, rust, age and soot: wear.ts; the pixel's part on the near level alone)
  const wear = lk && !only ? pane ? ((lk.wear ?? 0) > 1 ? 2 : 0) : lk.wear ?? 0 : 0, worn = wear > 1 && tex && !pane, wiped = wear > 1 && pane;
  // (an inside burns with its vehicle: the game's own alone, no street car is ever a shell)
  const charred = only && !!u.uWearAt && (lk?.wear ?? 0) > 0;
  // (its wheels flat, bent or gone, its lamps flashing for its alarm: on every preset, the game's own alone: no street car's program has a line of it)
  const hurt = !!u.uWearAt && !!wheels && !far && !cast && !pane && !only;
  // (Quality.carWear 0, Low: nothing of dust or age, but a burnt-out car is no colour it was: one fetch a corner of the game's own)
  const ash = !!u.uWearAt && !wear && !film && !cast && !pane && !only;
  mat.onBeforeCompile = (sh, renderer) => {
    Object.assign(sh.uniforms, base(u, shared, { uHalf: { value: half }, uRole: vehicleRole, uLifeWarm: lifeWarm }));
    if (wheels) {
      Object.assign(sh.uniforms, { uAxle: { value: wheels.axle }, uWheel: { value: wheels.wheel }, uWheelAt: { value: wheels.at } });
      renderer.initTexture(wheels.at);
    }
    if (panel) {
      sh.uniforms.uPanel = { value: panel.table };
      renderer.initTexture(panel.table);
    }
    if (mats) sh.uniforms.uMats = vehicleMats;
    if (box) sh.uniforms.uBox = { value: box };
    if (wear || charred || hurt || ash || film) Object.assign(sh.uniforms, { uWearAt: u.uWearAt ?? WEAR_STREET, uWearTry: wearTry }, worn || wiped ? { uWearTile: wearTile } : {});
    if (lk) Object.assign(sh.uniforms, lookUniforms(lk.data), CITY_PROBE, MIRROR, pane ? { uGlassR: lk.glassR, uSeat: { value: lk.data.seat } } : {});
    if (tex) {
      sh.uniforms.uVehTex = { value: atlas };
      if (skin) Object.assign(sh.uniforms, insideUniforms(skin));
      if (inn) { Object.assign(sh.uniforms, insideUniforms(inn)); renderer.initTexture(inn.colour); if (inn.relief) renderer.initTexture(inn.relief); }
      renderer.initTexture(atlas);             // on the GPU with the program, at load: not on the frame the first car comes near
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${READ}${listed ? LISTED : ''}
        attribute vec4 aCol;
        attribute vec2 aPM;          // part (with a wheel's mark and its axle above it), model
        ${wheels ? `uniform vec4 uAxle[${N_MODEL}]; uniform vec4 uWheel[${N_MODEL}];   // per model: the axles' x; the wheel's radius, the front pair's centre from the middle, whether they steer
        uniform highp sampler2D uWheelAt;                // per model, the front left, front right, rear left, rear right wheel's centre where the editor moved it (w 1), the steering wheel's (a bicycle's head tube), a bicycle's cranks (assets.ts setBike)` : ''}
        ${panel ? 'uniform highp sampler2D uPanel;                  // per model, its panels\' hinges (assets.ts setPanels)' : ''}
        ${lining ? 'varying float vLIn;                              // 1 on a panel\'s triangles but its glass: their backs are lining' : ''}
        ${tread ? 'varying vec4 vTread; varying float vTreadS;      // where on a tyre (TREAD_FRAG), how fast it spins' : ''}
        ${tex ? 'attribute vec2 aUv; varying vec3 vLUv;      // where in the atlas, and whether' : mats ? 'attribute vec2 aUv;' : ''}
        ${mats ? `uniform highp sampler2D uMats;               // the cars' own materials (vehicleLook.ts vehicleMats)${patterns ? '\n        varying vec4 vLPat;' : ''}` : ''}
        ${lk ? `${CABIN_GLSL}\n        varying vec4 vLCoat; varying vec3 vLObj;${pane ? `\n        uniform vec4 uSeat[${N_MODEL}];` : ''}` : ''}
        ${objFrame ? 'varying vec3 vLEye; varying vec3 vLNrmM; varying vec2 vLYaw;   // for the lamps\' bowls and the materials\' textures: the eye and the normal in the model\'s frame, its turn' : ''}
        ${inn ? insideVertPars(inn) : skin ? INSIDE_VERT_PARS : ''}${box ? `uniform vec4 uBox[${N_MODEL}];` : ''}${wear || charred || hurt || ash || film ? WEAR_PARS(worn || wiped) : ''}${charred ? '\n  varying float vBurn;' : ''}
        uniform float uHalf[${N_MODEL}];
        uniform float uRole[${N_MODEL}];  // the role each model plays (layout.ts MODELS): the far level is the role's
        uniform float uLifeWarm;     // (1 while street life loads: drawn, and nothing of it on screen: vehicleLook.ts lifeWarm)
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        float lBase = ${listed ? 'listAt(aStart)' : 'aStart + float(gl_InstanceID) * 3.0'};
        vec4 lA = lifeAt(lBase), lB = lifeAt(lBase + 1.0), lM = lifeAt(lBase + 2.0);
        // the models face +X; the record's yaw turns +Z onto the way of travel
        float lYaw = mix(lA.w, lB.w, uAlpha) - 1.5707963;
        float lCs = cos(lYaw), lSn = sin(lYaw);
        float lKind = mod(floor(lM.y / 8.0), 64.0), lFl = mod(lM.y, 8.0), lRole = uRole[int(lKind + 0.5)];
        // (a vehicle is drawn whole from the frame it is there: where it may appear is the simulation's care)
        vec3 lp = position, lN = safeN(normal);
        float lTurn = 0.0;${hurt ? HURT_OF : ''}                                    // how fast its wheels turn (radians a second)${tread ? '\n        vTread = vec4(0.0); vTreadS = 0.0;' : ''}${lk ? /* glsl */ `
        int lMk = int(lKind + 0.5);
        vec3 lSunM = turnY(uSun, lCs, -lSn);                  // the way to the sun in the model's frame
        ${pane ? '' : /* glsl */ `{
          // painted panels a little bowed, as a body is: the normal leans out from the model's middle by where it is
          // (the creases between panels stay, and a highlight runs along them as a line)
          float P0 = mod(aPM.x, 32.0);
          vec4 lBx = uBox[lMk];
          if (((P0 > 0.5 && P0 < 1.5) || (P0 > 23.5 && P0 < 25.5)) && lBx.w > 0.0) {
            vec3 q = (position - vec3(0.0, lBx.z * 0.5, 0.0)) / vec3(lBx.x, lBx.z * 0.5, lBx.y);
            lN = normalize(lN + lBx.w * (q - lN * dot(q, lN)));
          }
        }`}` : ''}
        ${wheels ? /* glsl */ `
        // (a turning vertex's model's steering wheel or, w 2, a bicycle's steering axis, w 3 a quad bike's: read for those alone)
        vec4 lBk = aPM.x > 127.5 ? texelFetch(uWheelAt, ivec2(4, int(lKind + 0.5)), 0) : vec4(0.0);
        if (aPM.x > 127.5 && floor(mod(aPM.x, 128.0) / 32.0) > 2.5) {
          // the steering wheel (tools/npc/carpack.py WHEEL_TURNS, the fourth axle's mark): turned about its column as
          // the steering turns the wheels, clockwise to the right as its driver sees it, as far as the hands at it take
          // it (wasm/accra-phys board.rs STEER_TURN, STEER_MAX; the record's steering is to the left). A bicycle's fork,
          // stem and bars (tools/npc/bikes.py): about the head tube, as far as the wheels are turned
          vec4 lSc = lBk, lSx = texelFetch(uWheelAt, ivec2(5, int(lKind + 0.5)), 0);
          if (lSc.w > 0.5) {
            float lA = lSc.w > 1.5 ? (fract(lM.z) - 0.5) * 1.4 : clamp((fract(lM.z) - 0.5) * 1.4 * ${STEER_TURN.toFixed(2)}, -${STEER_MAX.toFixed(2)}, ${STEER_MAX.toFixed(2)});
            float lCa = cos(lA), lSa = sin(lA);
            vec3 lQ3 = lp - lSc.xyz;
            lp = lSc.xyz + lQ3 * lCa + cross(lSx.xyz, lQ3) * lSa + lSx.xyz * dot(lSx.xyz, lQ3) * (1.0 - lCa);
            lN = lN * lCa + cross(lSx.xyz, lN) * lSa + lSx.xyz * dot(lSx.xyz, lN) * (1.0 - lCa);
          }
        } else if (aPM.x > 127.5 && lBk.w > 1.5 && lBk.w < 2.5 && floor(mod(aPM.x, 128.0) / 32.0) > 1.5) {
          // a bicycle's cranks and chainring (the third axle's mark): turned about the bottom bracket by the crank's angle
          // (the game's record has it where the street's has the last yaw: src/game/draw.ts), forwards clockwise from the
          // right as a wheel turns; a pedal (part 14) carried round the pedals' circle, level
          vec4 lCk = texelFetch(uWheelAt, ivec2(6, int(lKind + 0.5)), 0);
          float lCr = -lA.w;
          if (abs(mod(aPM.x, 32.0) - 14.0) < 0.5) {
            float lB0 = lCk.w + (position.z < 0.0 ? 0.0 : 3.14159265);
            lp.xy += lCk.z * (vec2(cos(lB0 + lCr), sin(lB0 + lCr)) - vec2(cos(lB0), sin(lB0)));
          } else {
            float lC1 = cos(lCr), lS1 = sin(lCr);
            vec2 lQ = lp.xy - lCk.xy;
            lp.xy = lCk.xy + vec2(lQ.x * lC1 - lQ.y * lS1, lQ.x * lS1 + lQ.y * lC1);
            lN.xy = vec2(lN.x * lC1 - lN.y * lS1, lN.x * lS1 + lN.y * lC1);
          }
        } else if (aPM.x > 127.5) {
          // a wheel: turned about its axle by how far the vehicle has come (the record has it at this snapshot; the
          // way since the last one brings it back to now), and a front one about its own upright by the steering
          int lMi = int(lKind + 0.5);
          vec4 lAx = uAxle[lMi], lWh = uWheel[lMi];
          float lAi = floor(mod(aPM.x, 128.0) / 32.0);
          vec2 lC = vec2(lAi < 0.5 ? lAx.x : lAi < 1.5 ? lAx.y : lAi < 2.5 ? lAx.z : lAx.w, lWh.x);
          float lPz = sign(position.z) * lWh.y;
          if (lAi < 1.5) {
            // (a wheel the editor moved turns about its own centre, and steers about it: src/npc/carEdits.ts, '<id>:v')
            vec4 lWa = texelFetch(uWheelAt, ivec2(int(lAi) * 2 + (position.z > 0.0 ? 1 : 0), lMi), 0);
            if (lWa.w > 0.5) { lC = lWa.xy; lPz = lWa.z; }
          }${hurt ? HURT_WHEEL : ''}${tread ? `
          // (a tyre: where on it, before it turns; the tread band its outside)
          if (mod(aPM.x, 32.0) > 4.5 && mod(aPM.x, 32.0) < 5.5) {
            vec2 lTq = lp.xy - lC;
            vTread = vec4(lTq, abs(lp.z) - abs(lPz), smoothstep(0.955, 0.985, length(lTq) / lWh.x));
          }` : ''}
          float lDs = length(lB.xz - lA.xz);
          float lTh = (1.0 - uAlpha) * lDs / lWh.x - lM.w;
          float lC1 = cos(lTh), lS1 = sin(lTh);
          vec2 lQ = lp.xy - lC;
          lp.xy = lC + vec2(lQ.x * lC1 - lQ.y * lS1, lQ.x * lS1 + lQ.y * lC1);
          lN.xy = vec2(lN.x * lC1 - lN.y * lS1, lN.x * lS1 + lN.y * lC1);
${hurt ? HURT_TURNED : ''}
          lTurn = lDs / (${STEP.toFixed(3)} * lWh.x);${tread ? '\n          vTreadS = smoothstep(8.0, 25.0, lTurn);' : ''}
          if (lAi < 0.5 && lBk.w > 1.5 && lBk.w < 2.5) {
            // (a bicycle's front wheel: turned with its fork about the head tube)
            vec3 lSx = texelFetch(uWheelAt, ivec2(5, lMi), 0).xyz;
            float lSt = (fract(lM.z) - 0.5) * 1.4, lC2 = cos(lSt), lS2 = sin(lSt);
            vec3 lQ3 = lp - lBk.xyz;
            lp = lBk.xyz + lQ3 * lC2 + cross(lSx, lQ3) * lS2 + lSx * dot(lSx, lQ3) * (1.0 - lC2);
            lN = lN * lC2 + cross(lSx, lN) * lS2 + lSx * dot(lSx, lN) * (1.0 - lC2);
          } else if (lAi < 0.5 && lWh.z > 0.5) {
            float lSt = (fract(lM.z) - 0.5) * 1.4;
            float lC2 = cos(lSt), lS2 = sin(lSt);
            vec2 lPv = vec2(lC.x, lPz);
            vec2 lR = lp.xz - lPv;
            lp.xz = lPv + vec2(lR.x * lC2 + lR.y * lS2, lR.y * lC2 - lR.x * lS2);
            lN.xz = vec2(lN.x * lC2 + lN.z * lS2, lN.z * lC2 - lN.x * lS2);
          }
        }` : ''}${panel ? panelGlsl(panel.check) : ''}
        vec3 objectNormal = turnY(lN, lCs, lSn);`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 lp0 = lp;                                        // (the place on the model, before the climb: the lamps' bowls and the textures stay put)
        lp.y += lp.x * (floor(lM.z) / 4000.0 - 0.5);          // nose up on a climb (the fraction is the steering)
        vec3 transformed = turnY(lp, lCs, lSn) + mix(lA.xyz, lB.xyz, uAlpha);
        ${far ? 'bool lHide = abs(aPM.y - lRole) > 0.5;' : 'bool lHide = false;'}
        {
          float P = mod(aPM.x, 32.0);
          vec3 c = aCol.rgb * aCol.rgb;
          vec3 paint = unpackRGB(lM.x);
          bool brake = mod(lFl, 2.0) > 0.5, taxi = mod(floor(lFl * 0.5), 2.0) > 0.5, night = lFl > 3.5;
          // (flashing its lights to wave another through, Kobina's "go ahead": the flag word's fraction, a quarter while
          // they are lit; wasm/accra-sim mind.rs flashing. By day the lamps lit as they are at night and more; at night,
          // when they are lit already, the main beam: a wider bloom off the lens)
          bool flash = fract(lM.y) > 0.125;${tex ? /* glsl */ `
          vec2 lUv = aUv;
          bool lRub = aUv.y > 0.99999;   // (an edge's rubber: rubber.ts)
          bool lTex = aUv.x + aUv.y > 0.0 && !lRub && !(aUv.x > 0.99998 && aUv.y < 0.00025)${hurt ? ' && lGone < 0.5' : ''};   // (x at 1, y a slot: a material's mark, not the atlas)
          // (the atlas's colour, under the vertex's shade; but numbers stencilled on the body (part 21, tools/npc/police.py)
          // keep the body's colour, the atlas's cell a mask of the paint laid over it)
          // (and Ahenfie Motors' badge, on a patch of the skin itself or on its disc: badge.ts; wasm/accra-cabin mend.rs, hang)
          bool lBdg = aUv.x > 0.0 && aUv.x < 0.5 && aUv.y > 0.5 && aUv.y < 0.5762, lStencil = (P > 20.5 && P < 21.5) || lBdg;
          if (lTex && !lStencil) c = vec3(1.0);
          if (P > 22.5 && P < 23.5) {
            // a number plate: its tile is the first of four of its colour (two by two); which, by the vehicle
            float k = mod(mod(lM.x, 4.0) + mod(floor(lM.x / 256.0), 4.0) + floor(lM.x / 65536.0) + lKind, 4.0);
            lUv += vec2(0.25 * mod(k, 2.0), 0.0625 * floor(k * 0.5));
            if (taxi && aUv.y > 0.5) lUv.y -= 0.8125;          // white (low in the atlas) to yellow (at its top)
            else if (aUv.y > 0.5) {
              // a private vehicle's white plate: on a few, a diplomat's (red) or the government's (green), Kobina's ask
              // (7 Nov 2026: "make them rare"); their tiles a step left of the white ones (tools/npc/pack_models.py A_CD, A_GV)
              float lPk = fract(lM.x * 0.0000277 + lKind * 0.1731);
              if (lPk < ${PLATE_CD}) lUv.x -= 0.5;
              else if (lPk < ${PLATE_CD + PLATE_GV}) lUv += vec2(-0.5, -0.125);
            }
          }
          vLUv = vec3(lUv, lTex ? (lStencil ? 2.0 : ${plate ? 'P > 22.5 && P < 23.5 ? 3.0 : ' : ''}1.0) : 0.0);` : ''}
${tex ? `          if (lRub) vLUv = vec3(aUv.x, 0.0, 0.25);
          if (lBdg) vLUv = ${plate ? 'vec3((aUv - vec2(aUv.x > 0.25 ? 0.375 : 0.125, 0.538)) / vec2(0.12, 0.036), aUv.x > 0.25 ? 2.45 : 2.4)' : 'vec3(0.0)'};\n` : ''}          float rough = 0.55, glow = 0.0, metal = 0.0;
          if (P < 0.5) rough = 0.5;
          else if (P < 1.5 || (P > 23.5 && P < 25.5)) {
            // paint; a Ghanaian taxi's four wings (part 24) are yellow; a police vehicle's paint (part 25) is its own
            // colour always, dark blue or a motorbike's white (tools/npc/police.py)
            c *= P > 24.5 ? vec3(1.0) : taxi && P > 23.5 ? vec3(0.86, 0.44, 0.02) : paint; rough = 0.3;
          }
          else if (P < 2.5) { rough = 0.36; metal = 0.7; }
          else if (P < 3.5) { c = vec3(0.012, 0.016, 0.02); rough = 0.05; }
          else if (P < 4.5) {
            // a turn signal: amber, blinking on the side the vehicle steers to (past a gentle curve's steering: the
            // record's fraction; Ghana's left is the model's -Z), each vehicle at its own phase
            float lSg = (fract(lM.z) - 0.5) * 1.4;
            bool lOn = abs(lSg) > 0.16 && (lSg > 0.0) == (position.z < 0.0) && fract(uLifeTime * 1.45 + lKind * 0.37 + lM.x * 0.0000071) < 0.55${hurt ? ' || flash' : ''};
            rough = 0.2; c = lensOf(c, vec3(0.85, 0.42, 0.06));
            if (lOn) { c = vec3(1.0, 0.27, 0.0); glow = 1.5; }    // (amber, not so bright it washes to white)
          }
          else if (P < 5.5) rough = 0.95;
          else if (P < 6.5) rough = 0.62;
          else if (P < 7.5) { c = lensOf(c, vec3(0.9, 0.91, 0.93)); rough = 0.2; glow = flash ? (night ? 24.0 : 14.0) : night ? 7.0 : 0.0; }
          else if (P < 8.5) {
            // a tail lamp; lit, the light through its red lens whatever the model's lens is by day (a deep red that
            // passes next to no green), and at night no brighter than the tone mapper keeps red: past that the whole
            // lens went orange-pink and read as paint (10 Dec 2026). The hot core and the glare are the coronas'.
            c = lensOf(c, vec3(0.6, 0.04, 0.03)); rough = 0.3; glow = brake ? (night ? 1.3 : 6.0) : night ? 0.5 : 0.0;
            if (glow > 0.0) c = vec3(0.6, 0.012, 0.008);
          }
          else if (P < 9.5) { c = vec3(0.012, 0.016, 0.02); rough = 0.05; }   // a door mirror's glass: dark glass here, a mirror with the finish (vehicleLook.ts)
          else if (P > 12.5 && P < 13.5) {
            // a fog lamp: lit at night on about a third of the vehicles, white ahead and red behind by its lens
            c = lensOf(c, position.x > 0.0 ? vec3(0.9, 0.9, 0.8) : vec3(0.6, 0.04, 0.03)); rough = 0.2;
            glow = night && fract(lM.x * 0.0000419 + lKind * 0.71) < 0.33 ? (position.x > 0.0 ? 4.0 : 3.0) : 0.0;
          }
          else if (P > 16.5 && P < 17.5) {
            // a rider's shirt: its own colour from the paint's, where the model has it white (a police rider's uniform
            // is its own: blender/npc/riders.py)
            if (aCol.r > 0.9) {
              float h = fract(lM.x * 0.000137) * 6.2832;
              c = 0.42 + 0.38 * cos(h + vec3(0.0, 2.1, 4.2));
            }
          }
          // a rider's helmet (Kobina's full-face one, blender/npc/helmet.py): its shell glossy paint, its visor dark glass
          else if (P > 18.5 && P < 19.5) rough = 0.22;
          else if (P > 25.5 && P < 26.5) rough = 0.04;
          else if (P > 19.5 && P < 20.5) {
            // a police light bar's lens (tools/npc/police.py): on ${SIREN_SHARE} of the police vehicles flashing, red
            // and blue by turns, twice each, every vehicle at its own phase; a glossy lens of its colour when off
            bool lRed = aCol.r > aCol.b;
            float lPh = fract(uLifeTime * 1.1 + fract(lM.x * 0.0000317 + lKind * 0.29));
            bool lOn = fract(lM.x * 0.0000531 + lKind * 0.43) < ${SIREN_SHARE} && (lRed == (lPh < 0.5)) && fract(lPh * 4.0) < 0.62;
            rough = 0.2; c = lRed ? vec3(0.45, 0.02, 0.015) : vec3(0.015, 0.05, 0.5);
            if (lOn) { c = lRed ? vec3(1.0, 0.04, 0.02) : vec3(0.04, 0.2, 1.0); glow = night ? 10.0 : 7.0; }
          }
          ${lampsOn ? /* glsl */ `// a lamp that is off: a glossy lens over a reflector, tinted by the lens (Quality.lifeLamps)
          if (((P > 3.5 && P < 4.5) || (P > 6.5 && P < 8.5) || (P > 12.5 && P < 13.5)) && glow < 0.01) { rough = 0.36; metal = 0.85; c *= 0.5; }   // (soft: sharp, it was a flat mirror with the clouds in it once it had the street to mirror. The lens over it has the sharp picture, faint as glass has it)` : ''}
          ${wheels ? '// a wheel turning fast is a blur: its spokes run together\n          if (aPM.x > 127.5 && (P < 0.5 || (P > 1.5 && P < 2.5))) c = mix(c, vec3(0.2), smoothstep(12.0, 30.0, lTurn));' : ''}${lk ? /* glsl */ `
          ${hurt ? 'if (lGone > 0.5) { c = vec3(0.24, 0.225, 0.21); rough = 0.44; metal = 0.9; glow = 0.0; }' : ''}
          float lCoat = 0.0, lCoatR = 0.1, lFlake = 0.0, lIn = 2.0;${wear || charred ? WEAR_OF : ''}
          ${pane ? PANE_PARTS : LOOK_PARTS.replace('WEAR_FINISH', wear ? 'lWb.y' : '0.0')}${inn ? insideParts(inn) : ''}
          ${mats ? /* glsl */ `${patterns ? 'vLPat = vec4(0.0);' : ''}
          if (aUv.x > 0.99998 && aUv.y < 0.00025) {
            // a surface given a material of the car's own (the editor's: tools/npc/carpack.py marks its vertices with the
            // atlas coordinate (1, slot)): its colour and finish from the car's row of the table; paint keeps the
            // vehicle's colour, a lamp's light is its colour
            int lSl = int(aUv.y * 65535.0 + 0.5), lMi = int(lKind + 0.5);
            vec4 lM0 = texelFetch(uMats, ivec2(lSl * 4, lMi), 0), lM1 = texelFetch(uMats, ivec2(lSl * 4 + 1, lMi), 0);
            if (!((P > 0.5 && P < 1.5) || (P > 23.5 && P < 25.5))) c = lM0.rgb;
            ${pane ? 'lCoat = 0.65 * lM0.a; rough = 0.02 + 0.2 * lM1.x; lIn = 2.0 + lM1.w;'
              : `rough = lM1.x; metal = lM1.y; lCoat = lM1.z; lCoatR = 0.03 + 0.25 * lM1.x; lIn = 2.0 + lM1.w; lFlake = min(lFlake, 0.0);
              vec4 lM3 = texelFetch(uMats, ivec2(lSl * 4 + 3, lMi), 0);
              glow = max(glow, lM3.y);${patterns ? `
              vec4 lM2 = texelFetch(uMats, ivec2(lSl * 4 + 2, lMi), 0);
              vLPat = vec4(lM2.x + fract(lM2.z / 6.2832) * 0.999, lM2.y, lM2.w, lM3.x);` : ''}`}
          }` : ''}
          ${pane ? '' : `// (the walls of a shut line, baked darker than any skin: wasm/accra-cabin mend.rs WALL. They have the next panel before them, not the sky: paint, and the black trim and rubber beside it, which shone pale under every spoiler)
          if (${inn ? '!lInd && ' : ''}(P < 1.5 || P > 4.5) && P < 6.5 && aCol.a < 0.41) { lCoat *= 0.1; rough = metal > 0.9 ? 0.6 : 0.9; metal = metal > 0.9 ? metal : 0.0; lFlake = min(lFlake, 0.0); lIn = min(lIn, 1.55); }   // (metallic paint is metal in the shade too: matt, a silver's sills were flat blue plastic)`}
${charred ? '          vBurn = smoothstep(0.15, 0.7, lWb.x); rough = mix(rough, 0.95, vBurn);' : ''}${!wear ? '' : pane ? PANE_WEAR_CORNER : WEAR_CORNER(worn, !!wheels)}
          vLCoat = vec4(lCoat, lCoatR, lFlake, lIn);
          vLObj = lp0;` : ''}${mats && !lk ? /* glsl */ `
          if (aUv.x > 0.99998 && aUv.y < 0.00025) {
            int lSl = int(aUv.y * 65535.0 + 0.5), lMi = int(lKind + 0.5);
            vec4 lM0 = texelFetch(uMats, ivec2(lSl * 4, lMi), 0), lM1 = texelFetch(uMats, ivec2(lSl * 4 + 1, lMi), 0);
            if (!((P > 0.5 && P < 1.5) || (P > 23.5 && P < 25.5))) c = lM0.rgb;
            rough = lM1.x; metal = lM1.y; glow = max(glow, texelFetch(uMats, ivec2(lSl * 4 + 3, lMi), 0).y);
          }` : ''}${film ? `
          int lMk = int(lKind + 0.5); float lCoat = 0.0, lCoatR = 0.1;${WEAR_OF}${WEAR_CORNER(false, !!wheels)}` : ''}${objFrame ? /* glsl */ `
          vLNrmM = lN; vLYaw = vec2(lCs, lSn);
          vLEye = turnY(cameraPosition - mix(lA.xyz, lB.xyz, uAlpha), lCs, -lSn);` : ''}
          vLCol = c * mix(1.0, ${hurt ? 'lGone > 0.5 ? 1.0 : ' : ''}aCol.a, 0.6);${inn ? INSIDE_SHADE : ''}
          vLMat = vec3(rough, glow, metal);${ash ? WEAR_ASH : ''}
        }
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;${cast ? cast === true ? FLATTEN_CLIMB : cast.flat : ''}${lining ? '\n        vLIn = aPM.x > 31.5 && aPM.x < 127.5 && abs(mod(aPM.x, 32.0) - 3.0) > 0.5 ? 1.0 : 0.0;' : ''}${lining && (inn || skin) ? INSIDE_LINED : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (lHide || uLifeWarm > 0.5' + (only ? ' || uInside[int(lKind + 0.5)].w < -0.5' : '') + ') gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');   // (an inside whose sheet has not come: none of it)
    if (cast) castFragment(sh, laying(cast));
    else {
      // the gradients are taken outside the branch (they are undefined inside one), the fetch only where there is a coordinate
      const atlasPars = (tex ? '\nuniform sampler2D uVehTex; varying vec3 vLUv;' : '') + (tread ? '\nvarying vec4 vTread; varying float vTreadS;' : '');
      const atlasPaint = (inn ? insidePaint(inn) : '') + (tex && !only ? /* glsl */ `
        {
          vec2 lGx = dFdx(vLUv.xy), lGy = dFdy(vLUv.xy);${plate ? '\n          lPlA = dFdx(vViewPosition); lPlB = dFdy(vViewPosition); lPlX = lGx; lPlY = lGy;' + badgeInk(lk.gloss >= 2 ? 9 : 0) : ''}
          if (vLUv.z > 0.5${inn ? ' && vLUv.z < 3.5' : ''}) {
            vec3 lAt = textureGrad(uVehTex, vLUv.xy, lGx, lGy).rgb;
            // (a stencil's cell is a mask: its paint over the body's colour, shaded as the body; else the atlas's colour)
${plate ? PLATE_INK : ''}
            diffuseColor.rgb = vLUv.z > 1.5${plate ? ' && vLUv.z < 2.5' : ''} ? mix(diffuseColor.rgb, vec3(${STENCIL_INK}), lAt.g) : diffuseColor.rgb * lAt;
          }
        }${tread ? TREAD_FRAG : ''}` : '');
      const liningPaint = lining ? '\n        bool lLine = vLIn > 0.5 && !gl_FrontFacing;\n        if (lLine) diffuseColor.rgb = vec3(0.022);' + (inn || skin ? INSIDE_LINING : '') : '';
      fragment(sh, atlasPars + (lk ? `${LOOK_FRAG_PARS}${pane ? '\nuniform float uGlassR;' : ''}` : '') + (objFrame ? '\nvarying vec3 vLEye; varying vec3 vLNrmM; varying vec2 vLYaw;' : '') + (bowls ? '\nuniform highp sampler2D uMats;' : '')
        + (patterns ? `\nvarying vec4 vLPat;\n${PATTERN_GLSL}` : '') + (lining ? '\nvarying float vLIn;' : '') + (worn || wiped ? WEAR_FRAG_PARS : '') + (charred ? '\nvarying float vBurn;' : '') + (inn ? insideFragPars(inn) : skin ? `\n${SKIN_PARS}` : '') + (plate ? `\nvec3 lPlA, lPlB; vec2 lPlX, lPlY;${PLATE_PARS}${BADGE_GLSL}${BADGE_ATLAS}${RUBBER_GLSL}` : ''), atlasPaint + liningPaint + (worn ? (lining ? `\n        if (!lLine) ${WEAR_PAINT.trim()}`   : WEAR_PAINT) : '') + (charred ? '\n        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.011, 0.01, 0.009) + 0.022 * diffuseColor.rgb, vBurn);' : ''));
      if (lk) {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${bowls ? LAMP_FRAG : ''}${patterns ? MAT_FRAG : ''}${plate ? PLATE_FORM + BADGE_FORM + RUBBER_FORM : ''}${flakes ? FLAKE_FRAG : ''}${worn ? WEAR_FORM : ''}${inn ? INSIDE_AXES + insideForm(inn) : ''}${charred ? '\n        roughnessFactor = mix(roughnessFactor, 1.0, vBurn); metalnessFactor *= 1.0 - vBurn;' : ''}`)
          .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${COAT_FRAG.replace('WEAR_COAT_AT', worn ? WEAR_COAT : '')}${charred ? '\n        material.specularColor *= 1.0 - 0.85 * vBurn; material.specularF90 *= 1.0 - 0.85 * vBurn;' : ''}`)
          .replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${PROBE_GLSL}\n${MIRROR_GLSL}`)
          .replace('#include <lights_fragment_maps>', pane ? PANE_MAPS_FRAG : MAPS_FRAG)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${inn ? insideLight(inn, lining) : ''}${pane ? '' : CABIN_FRAG}`);
        if (only && !inn?.bay) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', insideLights());
        if (plate) sh.fragmentShader = sh.fragmentShader.replace('material.clearcoat = vLCoat.x;', 'material.clearcoat = vLCoat.x;\n          material.clearcoat *= (1.0 - bgM) * bgO;');
        if (pane) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', PANE_FRAG.replace('PANE_WEAR_AT', wiped ? PANE_WEAR : ''));
        if (retro) { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nrtFilm = lPlFilm;'); retroPatch(sh, SHEETING); }
      }
      if (lining) {
        sh.fragmentShader = sh.fragmentShader
          .replace('float roughnessFactor = vLMat.x;', 'float roughnessFactor = lLine ? 0.9 : vLMat.x;')
          .replace('float metalnessFactor = vLMat.z;', 'float metalnessFactor = lLine ? 0.0 : vLMat.z;')
          .replace('material.clearcoat = vLCoat.x;', 'material.clearcoat = lLine ? 0.0 : vLCoat.x;')
          .replace('float lSk = vLCoat.w > 1.5 ? vLCoat.w - 1.0 : 1.0;', `float lSk = vLCoat.w > 1.5 ? vLCoat.w - 1.0 : 1.0;${inn || skin ? ' if (lLine && lLnK < 0.5) lSk *= 0.25;' : ''}`)
          .replace('totalEmissiveRadiance += diffuseColor.rgb * vLMat.y;', 'totalEmissiveRadiance += diffuseColor.rgb * (lLine ? 0.0 : vLMat.y);');
      }
    }
  };
  mat.customProgramCacheKey = () => `life-veh5-${listed ? 'x' : ''}${far ? 1 : 0}-${cast ? laying(cast).id : 0}-${tex ? 1 : 0}-${wheels ? 1 : 0}-${lk ? `${pane ? 'p' : 'b'}${flakes ? 1 : 0}` : 'n'}-l${lampsOn}${bowls ? 'b' : ''}${mats ? 'm' : ''}${patterns ? 't' : ''}${panel ? (panel.check ? 'P' : 'p') : ''}${lining ? 'I' : ''}${tread ? 'g' : ''}${plate ? 'n' : ''}${retro ? 'r' : ''}${ash ? 'z' : ''}${film ? 'd' : ''}${wear ? `w${wiped ? 3 : worn ? 2 : 1}` : ''}${charred ? 'c' : ''}${hurt ? 'h' : ''}${insideKey(inn ?? skin)}`;
  return mat;
}

/** where the head turns on the neck in the rest pose (the rig's head bone, tools/npc/people/rig.py) */
const HEAD_JOINT = [0.0, 1.5109, 0.005];

/** the pose code's steps (wasm/accra-sim out.rs POSE_YAW, POSE_LEAN: keep in step) */
const POSE_YAW = 0.0203, POSE_LEAN = 0.035;
/** a step of the head's turn of one who sits (rad; wasm/accra-sim gaze.rs GAZE: keep in step) */
const GAZE = 0.0123;

/** A pose laid under a person's clip, in the rest pose (Kobina's list, 7 Nov 2026: tracking a car with the head, the look
 *  right, left and right again, leaning forward to show they are about to cross, bracing with the arms up before a hit
 *  that cannot be escaped). The street simulation sends it as a code of 13 bits above the build in the record's last
 *  float (wasm/accra-sim out.rs POSE_*): the head's yaw (7 bits, POSE_YAW radians a step about 64; left of their facing
 *  is plus) and pitch (2: level, up a little, down, down far), the lean forward from the spine (3: POSE_LEAN a step) and
 *  the brace (1: the elbows bent up, the arms raised forward and in about the shoulders, the hands before the face).
 *  Each bone's turn about its joint (the rig's: the Sketchfab people's are near them, as a child's head is grown about
 *  the rig's joint), blended by the vertex's own weights, before the skinning. Cost: none where the code is 0 (a branch
 *  per vertex on the person's number); else a few 4x4 products a vertex. */
const POSE_GLSL = /* glsl */ `
        const vec3 P_HJ = vec3(${HEAD_JOINT.map((x) => x.toFixed(4)).join(', ')});
        const vec3 P_SJ = vec3(0.0, 1.0559, 0.0);
        mat3 pRotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        mat3 pRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
        mat3 pRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
        mat4 pAbout(mat3 r, vec3 p) { return mat4(vec4(r[0], 0.0), vec4(r[1], 0.0), vec4(r[2], 0.0), vec4(p - r * p, 1.0)); }
        mat4 layerBone(float bf, float yaw, float pitch, float roll, float lean, bool brace) {
          int b = int(bf + 0.5);
          if (b >= 18) b = b < 33 ? 7 : 10;   // (a finger with its hand)
          mat4 t = mat4(1.0);
          bool arm = b >= 5 && b <= 10 || b == 17;
          if (brace && arm) {
            float sx = b <= 7 ? 1.0 : -1.0;
            mat4 sh = pAbout(pRotY(-0.4 * sx) * pRotX(-1.75), vec3(0.185 * sx, 1.3809, -0.01));
            t = b == 5 || b == 8 ? sh : sh * pAbout(pRotX(-1.9), vec3(0.212 * sx, 1.1059, -0.035));
          }
          if (b == 3 || b == 4) {
            float k = b == 4 ? 1.0 : 0.5;
            t = pAbout(pRotY(yaw * k) * pRotX(pitch * k) * pRotZ(roll * k), P_HJ) * t;
          }
          if (lean > 0.0 && (b >= 1 && b <= 10 || b == 17)) t = pAbout(pRotX(lean * (b == 1 ? 0.5 : 1.0)), P_SJ) * t;
          return t;
        }
        // (gaze: the head of one who sits, turned to whom they look at, gazeOf, in the code's place)
        mat4 poseLayer(float code, vec3 gaze, vec4 si, vec4 sw) {
          float yaw = (mod(code, 128.0) - 64.0) * ${POSE_YAW.toFixed(5)};
          float pc = mod(floor(code / 128.0), 4.0);
          float pitch = pc < 0.5 ? 0.0 : pc < 1.5 ? -0.12 : pc < 2.5 ? 0.22 : 0.45;
          float lean = mod(floor(code / 512.0), 8.0) * ${POSE_LEAN.toFixed(4)};
          bool brace = code > 4095.5;
          float roll = 0.0;
          if (code < 0.5) { yaw = gaze.x; pitch = gaze.y; roll = gaze.z; lean = 0.0; }
          POSE_BLEND
        }`;


/** what short hair looks like close to: a grain worked out from the place on the head, no texture (`kind` 0 curls) */
const GRAIN_GLSL = /* glsl */ `
  float lHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
  float lNoise(vec2 x) {
    vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lHash(i), lHash(i + vec2(1.0, 0.0)), f.x), mix(lHash(i + vec2(0.0, 1.0)), lHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float lGrain(vec3 p, float kind) {
    float th = atan(p.x, p.z + (abs(p.z) < 1e-5 ? 1e-5 : 0.0));
    float curl = 0.65 + 1.4 * lNoise(vec2(p.x * 700.0 + p.y * 310.0, p.z * 700.0 - p.y * 420.0)) * lNoise(vec2(p.x * 260.0 - p.z * 90.0, p.y * 260.0 + p.z * 120.0));
    if (kind < 0.5) return curl;
    if (kind < 1.5) return curl * (0.8 + 0.35 * sin(length(vec3(p.x, (p.y - 1.745) * 1.3, p.z + 0.03)) * 640.0 + 2.0 * lNoise(vec2(th * 6.0, p.y * 30.0))));
    if (kind < 2.5) return 0.7 + 0.6 * lNoise(vec2(th * 240.0 + p.y * 40.0, (p.y - 0.4 * p.z) * 26.0));
    return 0.75 + 0.5 * abs(sin((p.y - 0.5 * p.z) * 520.0 + floor(th * 2.2282 + 0.13) * 1.7));
  }`;

/** the people's rig's bones (tools/npc/people/rig.py): a frame of a skeleton's clips is this many bones' matrices */
const NB = 18;

/** a bone's matrix at a whole row of the clips, and its pose at the clock (`blend`: between two frames) */
/** `legsAt`: the first row of the legs of who sits (src/npc/clips.ts; 0: the rows are whole poses, as the game's live ones
 *  are). A record's C goes through legsOf as it is read: it takes those legs' row out of C.x and keeps it for poseBone */
export const poseGlsl = (frames: number, blend: boolean, bandW = 0, legsAt = 0): string => /* glsl */ `${legsAt > 0 ? `float gLegs = 0.0;
        vec4 legsOf(vec4 C) { gLegs = floor(C.x / 65536.0); return vec4(C.x - gLegs * 65536.0, C.yzw); }
        // (who sits never goes from one motion to another: their record's D has the head's turn there, three angles of 8 bits,
        // now and at the last snapshot, the last below -10, a time long past: wasm/accra-sim gaze.rs)
        vec3 gazeRead(float w) { return w < 0.5 ? vec3(0.0) : (mod(floor(vec3(w, w / 256.0, w / 65536.0)), 256.0) - 128.0) * ${GAZE.toFixed(4)}; }
        vec3 gazeOf(vec4 D, float at) { return gLegs > 0.5 ? mix(gazeRead(-10.0 - D.w), gazeRead(D.x), at) : vec3(0.0); }
        // (still, whole for each skeleton: three texels, nothing to blend)
        mat4 legRow(float row, float b) {
          int fr = ${legsAt - 1} + int(gLegs + 0.5), sk = int(floor((row + 0.5) / ${frames.toFixed(1)}));
          ivec2 c = ivec2(fr / ${ANIM_BAND} * ${bandW} + sk * 18 + (int(b + 0.5) - 11) * 3, fr % ${ANIM_BAND});
          vec4 r0 = texelFetch(uAnim, c, 0), r1 = texelFetch(uAnim, c + ivec2(1, 0), 0), r2 = texelFetch(uAnim, c + ivec2(2, 0), 0);
          return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        }` : 'vec4 legsOf(vec4 C) { return C; }\n        vec3 gazeOf(vec4 D, float at) { return vec3(0.0); }'}
        mat4 boneRow(float row, float b) {
          // (rows past the clips' frames are another skeleton's, the Sketchfab people's: the bone turns as on the rig, and
          // where it is comes from that skeleton's own texel, after the rig's bones: tools/npc/pack_models.py)
          float sk = floor((row + 0.5) / ${frames.toFixed(1)});
          int bi = int(b + 0.5);
          int fr = int(row + 0.5 - sk * ${frames.toFixed(1)});
          // (a frame past the first band of ${ANIM_BAND} rows is in a band of columns beside it: src/npc/assets.ts)
          ${bandW > 0 ? `int band = fr / ${ANIM_BAND}; fr -= band * ${ANIM_BAND}; int x0 = band * ${bandW};` : 'const int x0 = 0;'}
          ivec2 c = ivec2(x0 + bi * 3, fr);
          vec4 r0 = texelFetch(uAnim, c, 0), r1 = texelFetch(uAnim, c + ivec2(1, 0), 0), r2 = texelFetch(uAnim, c + ivec2(2, 0), 0);
          if (sk > 0.5) { vec3 t = texelFetch(uAnim, ivec2(x0 + ${NB * 3} + (int(sk) - 1) * ${NB} + bi, c.y), 0).xyz; r0.w = t.x; r1.w = t.y; r2.w = t.z; }
          return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
        }
        // C: clip row, frames, rate, start. D.x: the pose being left, D.w: when the change began
        mat4 poseBone(vec4 C, vec4 D, float b) {${legsAt > 0 ? `
          if (gLegs > 0.5 && b > 10.5 && b < 16.5) return legRow(C.x, b);` : ''}
          float fr = mod((uLifeTime - C.w) * C.z * 30.0, C.y);
          float f0 = min(floor(fr), C.y - 1.0);
          ${blend ? 'float f1 = f0 + 1.0 >= C.y ? 0.0 : f0 + 1.0; float ft = fr - f0;\n          mat4 m = boneRow(C.x + f0, b) * (1.0 - ft) + boneRow(C.x + f1, b) * ft;' : 'mat4 m = boneRow(C.x + f0, b);'}
          float w = clamp((uLifeTime - D.w) * 4.0, 0.0, 1.0);
          if (w < 1.0) m = boneRow(floor(D.x), b) * (1.0 - w) + m * w;
          return m;
        }`;

/** The people's skinning (their baked clips' rows, or the game's live rows laid out as they are): a bone's matrix at a
 *  row, a clip's pose of a bone at the clock, and a vertex's blend of its bones (four at `level` 0, two at 1, one at 2;
 *  frames blended below 2). `frames`: a skeleton's rows; the next skeleton's start this many on, in the next columns */
function skinGlsl(frames: number, level: number, bandW = 0, fingers: readonly [number, number][] | null = null, hands = false, legsAt = 0): string {
  const bones = level === 0 ? 4 : level === 1 ? 2 : 1;
  // (finger bones, 18 on, at the near and close levels: their hand's matrix over their place in the hand's shape, the
  // grip while the clip holds something in that hand: src/npc/fingers.ts)
  const fb = !!fingers && level === 0;
  // (finger bones with the shapes off: each with its hand, rigid, as before)
  const B = (b: string) => (fb ? `boneM(C, D, ${b})` : hands && level === 0 ? `poseBone(C, D, ${b} > 17.5 ? (${b} < 32.5 ? 7.0 : 10.0) : ${b})` : `poseBone(C, D, ${b})`);
  return /* glsl */ `
        ${poseGlsl(frames, level < 2, bandW, legsAt)}${fb ? `
        ${fingerGlsl(fingers!, frames)}
        mat4 boneM(vec4 C, vec4 D, float b) {
          int sk = int(floor((C.x + 0.5) / ${frames.toFixed(1)}));
          if (b < 17.5) {
            // (the hand that holds a drink is turned a little about its wrist, for the rim to come to the lips)
            if (b < 9.5 || b > 10.5) return poseBone(C, D, b);
            int h = fingerGrips(C.x);
            return h > 3 ? poseBone(C, D, b) * fingerShape(sk, heldShape(D.y, h), 31) : poseBone(C, D, b);
          }
          int f = int(b + 0.5) - 18, side = f / 15, g = fingerGrips(C.x);
          int k = ((g >> side) & 1) == 0 ? ${SHAPE.relaxed} : g > 3 ? heldShape(D.y, g) : ${SHAPE.grip};
          return poseBone(C, D, side == 0 ? 7.0 : 10.0) * fingerShape(sk, k, f);
        }` : ''}
        mat4 skin(vec4 C, vec4 D) {
          ${bones === 1 ? 'return poseBone(C, D, aSI.x);'
    : bones === 2 ? 'float w1 = aSW.y / max(aSW.x + aSW.y, 1e-4);\n          mat4 m = poseBone(C, D, aSI.x) * (1.0 - w1);\n          if (w1 > 0.01) m += poseBone(C, D, aSI.y) * w1;\n          return m;'
      : `mat4 m = ${B('aSI.x')} * aSW.x;\n          if (aSW.y > 0.0) m += ${B('aSI.y')} * aSW.y;\n          if (aSW.z > 0.0) m += ${B('aSI.z')} * aSW.z;\n          if (aSW.w > 0.0) m += ${B('aSI.w')} * aSW.w;\n          return m;`}
        }`;
}

/** Adam's fabrics on the close level's garments (Kobina, 6 Dec 2026: "the clothing looked like shit ... pls get me the
 *  high quality as I asked"): each garment's own fabric from Adam's library (a layer of uDmCloth: its colour, sRGB,
 *  and roughness; of uDmClothN: its normal's x and y), at the garment's own scale (aUV: its UV over the fabric's tile,
 *  street_pack.mjs clothOf), read through the anti-tiling sampler with the hex grid on the garment's UV. A fabric dyed
 *  the person's colour keeps that colour as its mean (the scan's brightness over its mean's), so nothing changes where
 *  the near level takes over; one in its own colours (the top bit of its number) is drawn as it is, its mean the
 *  outfit's colour for that part (adam.py). Its roughness is the scan's; its normal bends the surface by a frame from
 *  the UVs' change across the pixel (three's own, getTangentFrame). All of it fades out by the fade's `cloth` reach. */
const dmPars = (cloth: boolean, marks: boolean) => /* glsl */ `
flat varying float vDmFab; varying vec2 vDmUv;
vec3 lDmN = vec3(0.0); float lDmK = 0.0;${cloth ? `
uniform highp sampler2DArray uDmCloth; uniform highp sampler2DArray uDmClothN;
${ANTI_TILE_GLSL}
${FADE_GLSL}` : ''}${marks ? `
uniform sampler2D uDmMarks; uniform vec4 uDmMarkBox;` : ''}`;
/** An Adam face's brows and lips (adam.py marks_table), in its skin's hm08 UV at the close level: the lips' vermilion
 *  darker and redder than the skin round it (Adam's own tint over its skin, skin.ts VERMILION, on a darker point of
 *  the skin), wetter; the brows in the person's hair colour, as thick as they are (vDmFab: -1 - their threshold on how
 *  near the brow's middle line), matt. Darker and warmer than the hair (a grey head's brows as a neutral grey were slate
 *  blue under the sky beside the warm skin; salt and pepper reads warmer) */
const DM_MARKS = /* glsl */ `
          if (vDmFab < -0.5) {
            vec2 lMu = (vDmUv - uDmMarkBox.xy) * uDmMarkBox.zw;
            if (lMu.x > 0.0 && lMu.x < 1.0 && lMu.y > 0.0 && lMu.y < 1.0) {
              vec4 lMk = textureGrad(uDmMarks, lMu, lUx * uDmMarkBox.zw, lUy * uDmMarkBox.zw);
              float lT = -vDmFab - 1.0, lBrow = 0.85 * lMk.r * smoothstep(lT - 0.1, lT + 0.2, lMk.g);
              diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.64, 0.68), lMk.b);
              diffuseColor.rgb = mix(diffuseColor.rgb, vPHair.rgb * vec3(0.6, 0.5, 0.42) * vPArt.y, lBrow);
              lRoughK = mix(mix(lRoughK, 0.8, lMk.b), 1.3, lBrow);
              lSpecK = mix(lSpecK, 0.25, lBrow);
            }
          }`;
const dmPaint = (cloth: boolean, marks: boolean) => /* glsl */ `
        {
          // (the UVs' change across the pixel outside the branch: undefined inside one)
          vec2 lUx = dFdx(vDmUv), lUy = dFdy(vDmUv);${cloth ? DM_CLOTH_FABRIC : ''}${marks ? DM_MARKS : ''}
        }`;
const DM_CLOTH_FABRIC = /* glsl */ `
          float lFab = floor(vDmFab + 0.5);
          float lK = lFab > 0.5 ? fadeK(uFade[FADE_CLOTH], length(vViewPosition), 0.5) : 0.0;
          if (lK > 0.0) {
            // (its layer: the low six bits; 64 a model's own map, 128 in its own colours)
            float lL = mod(lFab, 64.0) - 1.0;
            vec3 lC; float lRough; vec2 lNxy;
            if (mod(floor(lFab / 64.0), 2.0) > 0.5) {
              // a shoe's look (adam.py fabric_table): its maps on its own UV as they are, no tile to break up
              vec4 lT = textureGrad(uDmCloth, vec3(vDmUv, lL), lUx, lUy);
              lC = lT.rgb * vPArt.y;
              lRough = clamp(lT.a, 0.3, 1.0);
              lNxy = textureGrad(uDmClothN, vec3(vDmUv, lL), lUx, lUy).xy * 2.0 - 1.0;
            } else {
              AtS lA = atAt(atHex(vDmUv / ${AT_CELL.toFixed(2)}), vDmUv, vec2(0.0), true);
              vec4 lT1 = vec4(0.0), lT2 = vec4(0.0), lT3 = vec4(0.0);
              if (lA.w.x >= AT_MIN) lT1 = AT_G(uDmCloth, lA.q1, lA.r1, lL, lUx, lUy);
              if (lA.w.y >= AT_MIN) lT2 = AT_G(uDmCloth, lA.q2, lA.r2, lL, lUx, lUy);
              if (lA.w.z >= AT_MIN) lT3 = AT_G(uDmCloth, lA.q3, lA.r3, lL, lUx, lUy);
              vec4 lTm = textureLod(uDmCloth, vec3(0.5, 0.5, lL), 16.0);
              vec3 lCol = atMix(lA, lT1.rgb, lT2.rgb, lT3.rgb, lTm.rgb);
              // (the scans' roughness read matter: under the game's sky a cotton knit at its scan's 0.56 shone like
              // leather; satin still the glossiest)
              lRough = clamp(0.45 + 0.5 * dot(lA.w, vec3(lT1.a, lT2.a, lT3.a)), 0.5, 1.0);
              vec4 lNm;
              AT_NRM3(lNm, lA, uDmClothN, lL, lUx, lUy);
              lNxy = lNm.xy;
              const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
              lC = lFab > 127.5 ? lCol * vPArt.y : diffuseColor.rgb * mix(1.0, dot(lCol, LUM) / max(dot(lTm.rgb, LUM), 0.02), 0.85);
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, lC, lK);
            lRoughK = mix(1.0, lRough / max(vLMat.x, 0.05), lK);
            lDmN = vec3(lNxy * lK, 1.0);
            lDmK = lK;
          }`;
const DM_CLOTH_NORMAL = /* glsl */ `
        {
          // (an Adam fabric's normal: the frame from the view position's and the UVs' change across the pixel, outside
          // the branch)
          vec3 lQ0 = dFdx(-vViewPosition), lQ1 = dFdy(-vViewPosition);
          vec2 lS0 = dFdx(vDmUv), lS1 = dFdy(vDmUv);
          if (lDmK > 0.0) {
            vec3 lN = normal, lQ1p = cross(lQ1, lN), lQ0p = cross(lN, lQ0);
            vec3 lTt = lQ1p * lS0.x + lQ0p * lS1.x, lBb = lQ1p * lS0.y + lQ0p * lS1.y;
            float lDet = max(dot(lTt, lTt), dot(lBb, lBb)), lSc = lDet == 0.0 ? 0.0 : faceDirection * inversesqrt(lDet);
            vec2 lXy = lDmN.xy;
            normal = normalize(lTt * (lSc * lXy.x) + lBb * (lSc * lXy.y) + lN * sqrt(max(1.0 - dot(lXy, lXy), 0.04)));
          }
        }`;

/** `level`: 0 near (four bones, frames blended), 1 middle (two bones, blended), 2 far (one bone, the nearest frame).
 *  `look`: the sheet of painted faces where the preset draws it and the level that samples it, whether prints are
 *  drawn. A person's skin, hair, footwear and build come in their record (six texels); their hairstyle is his hair
 *  project's cards (src/hair/street.ts), and their head's skin takes its hair's colour from the style's scalp map
 *  (src/hair/scalp.ts). `cut`: the Sketchfab people's beards, brows and lashes, a draw of their own (assets.ts
 *  cutGeometry): what of them is not hair is cut away (faceHair.ts hairCut), as the body's draw, which cuts nothing,
 *  cannot */
export function peopleMaterial(u: LifeUniforms, shared: SharedUniforms, anim: THREE.Texture, level: number, cast: boolean | Laying = false, look: PeopleLook | null = null,
  cut = false): THREE.Material {
  // (3: the close level, which skins as the near one does; Adam's has its fabrics and its faces' marks besides)
  const close = level === 3;
  if (close) level = 0;
  const bones = level === 0 ? 4 : level === 1 ? 2 : 1;
  const mat = cast ? castMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  const prints = look?.prints ?? true;
  // work per pixel: prints, the skin under the hair, and the faces at the level that shows them
  const art = !cast && level < 2 && prints;
  const sheet = look?.sheet ?? null;
  const faces = art && sheet && level === (look?.faceLevel ?? 0) ? look?.faces ?? null : null;
  // the faces' second sheet: the sculpted surface's direction, which lights the head's pixels in place of the mesh's
  const forms = faces ? look?.forms ?? null : null;
  const faceFar = look?.faceFar ?? 13;
  const childUnit = look?.childUnit ?? 0;
  // (the Sketchfab people's brows, lashes and beards: faceHair.ts; a pack with their data, childUnit's, has them)
  const faceHair = childUnit > 0;
  // the near levels lay a skirt on the lap of who sits (the levels past them have it on the legs already)
  const LAP = level === 0 && (look?.legsAt ?? 0) > 0;
  const skirtUnit = childUnit > 0 ? look?.skirtUnit ?? 0 : 0;
  // (a skeleton's clips are its frames' rows; the rows of the next skeleton's start this many on, in the next columns)
  const frames = look?.frames ?? 1e6;
  // the face library's shapes of the Sketchfab heads (src/npc/headMorph.ts): at the near (and close) and middle levels;
  // the grooves per pixel where the art is drawn. Not in the cast shadow, nor at the far level
  const heads = childUnit > 0 && !cast && level < 2 ? look?.heads ?? null : null;
  const grooves = !!heads && art && !!look?.grooves;
  const FACE_AT = 'uniform highp sampler2D uFaceTex;\n        vec4 faceAt(int fi, int k) { return texelFetch(uFaceTex, ivec2(k, fi), 0); }';
  // what is drawn on the Sketchfab people's brows, lashes and beards (src/npc/faceHair.ts)
  const FACE_HAIR = faceHair && art ? faceHairGlsl(look?.hair) : '';
  // what people wear (wasm/accra-sim ped.rs OUTFITS): garments switched per person, a tunic's or a skirt's length (from
  // the pack: a pack without them draws everything as made), the cloth looks (src/npc/clothLook.ts)
  const lens = look?.lengths;
  // Adam's people's own (assets.ts DmLook): their face presets at the close (near) and middle levels, two blended a
  // person by who they are; and at the close level (Adam's LOD 0) the fabrics their
  // garments are made of, through the anti-tiling sampler, gone by the fade's `cloth` reach
  const dm = look?.dm ?? null;
  const dmFaces = !cast && !cut && level < 2 && !!dm?.faces ? dm.facePresets : 0;
  const dmCloth = !cast && !cut && close && art && !!dm?.cloth && !!dm?.clothN;
  // (and their brows and lips, in the close level's skin: assets.ts DmLook.marks)
  const dmMarks = !cast && !cut && close && art && !!dm?.marks, dmUv = dmCloth || dmMarks;
  const DM_FACE = dmFaces ? /* glsl */ `
        // an Adam face: two of the ${dmFaces} face presets (Adam's face library, MakeHuman's faces), the share of each
        // and which two from a hash of who this is (their look, colours and skin: the same all their life). Each preset's
        // move and its normal's change at this vertex: aFace's row in uDmFace (adam.py face_table), faded to nothing
        // over the scalp and down the neck. The eyes and the scalp keep to the face as made (they read position)
        if (aFace > 0.5 && !lHide) {
          uint lQ = dmHash(floatBitsToUint(lD.y) ^ dmHash(floatBitsToUint(lE.x) ^ dmHash(floatBitsToUint(lE.y) ^ dmHash(floatBitsToUint(lF.x) ^ 0x9e3779b9u))));
          int lP1 = int(lQ % ${dmFaces}u), lP2 = (lP1 + 1 + int((lQ >> 8u) % ${dmFaces - 1}u)) % ${dmFaces};
          float lW = 0.25 + 0.5 * float((lQ >> 16u) & 255u) / 255.0;
          int lR = (int(aFace + 0.5) - 1) * ${dmFaces * 2}, lT1 = lR + lP1 * 2, lT2 = lR + lP2 * 2;
          vec4 lM1 = texelFetch(uDmFace, ivec2(lT1 & 4095, lT1 >> 12), 0), lN1 = texelFetch(uDmFace, ivec2((lT1 + 1) & 4095, (lT1 + 1) >> 12), 0);
          vec4 lM2 = texelFetch(uDmFace, ivec2(lT2 & 4095, lT2 >> 12), 0), lN2 = texelFetch(uDmFace, ivec2((lT2 + 1) & 4095, (lT2 + 1) >> 12), 0);
          lPos += lM1.xyz * lW + lM2.xyz * (1.0 - lW);
          lNrm += lN1.xyz * lW + lN2.xyz * (1.0 - lW);
        }` : '';
  const LENGTHS = lens ? /* glsl */ `
        const float L_TUNIC[4] = float[4](${lens.tunic.map((x) => x.toFixed(4)).join(', ')});
        const float L_SKIRT[4] = float[4](${lens.skirt.map((x) => x.toFixed(4)).join(', ')});` : '';
  mat.onBeforeCompile = (sh, renderer) => {
    Object.assign(sh.uniforms, base(u, shared, { uAnim: { value: anim }, uFaceTex: { value: faceTexture() }, uFingers: { value: look?.fingers?.tex ?? null }, uSkirt: skirtUniform,
      ...(cast ? {} : { ...scalpUniforms(), ...eyesUniforms() }) }));
    if (faces) {
      sh.uniforms.uFaces = { value: faces };
      renderer.initTexture(faces);             // on the GPU with the program, at load
    }
    if (dmFaces && dm?.faces) {
      sh.uniforms.uDmFace = { value: dm.faces };
      renderer.initTexture(dm.faces);
    }
    if (dmCloth && dm?.cloth && dm.clothN) {
      sh.uniforms.uDmCloth = { value: dm.cloth };
      sh.uniforms.uDmClothN = { value: dm.clothN };
      sh.uniforms.uFade = fadeUniform;
      renderer.initTexture(dm.cloth);
      renderer.initTexture(dm.clothN);
    }
    if (dmMarks && dm?.marks) {
      sh.uniforms.uDmMarks = { value: dm.marks };
      sh.uniforms.uDmMarkBox = { value: dm.markBox };
      renderer.initTexture(dm.marks);
    }
    if (forms) {
      sh.uniforms.uFaceForms = { value: forms };
      renderer.initTexture(forms);
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${READ}
        attribute vec4 aSI; attribute vec4 aSW; attribute vec4 aRA;     // bones, weights, (region, occlusion, optional-part bit, a face part's data)
        attribute float aHair;                                          // a face part's kind in the high byte (the top bit: a Sketchfab person's)
        ${heads ? headGlsl(heads) : FACE_AT}                // the faces' numbers (src/npc/faces.ts), a row a face
        uniform float uSkirt;                                             // a Sketchfab dress's skirt length (src/npc/clothing.ts)
        ${cast ? '' : SCALP_GLSL + EYE_VERTEX_GLSL}
        ${childUnit > 0 ? 'attribute vec3 aChild;                                          // where the vertex moves to on a child, in steps of childUnit' : ''}
        ${dmFaces ? `attribute float aFace;                                          // an Adam face vertex's row in uDmFace (0 none)
        uniform highp sampler2D uDmFace;
        uint dmHash(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }` : ''}
        ${dmUv ? `attribute vec2 aUV;                                             // its place on its fabric's tile (its fabric: aRA.w), or the skin's on hm08's UV
        flat varying float vDmFab; varying vec2 vDmUv;` : ''}
        uniform highp sampler2D uAnim;
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;
        ${art ? `varying vec3 vPRest; varying vec4 vPArt; varying vec3 vPSkin; varying vec4 vPHair; varying vec4 vPScalp;${faceHair ? ' varying vec4 vPHairK; varying vec4 vPFace;' : ''} varying vec4 vPCloth;` : cast || !prints ? '' : clothMeanGlsl()}
        ${LENGTHS}
        ${cut ? 'varying float vLCut;' : ''}
        ${forms ? 'varying vec3 vPB0; varying vec3 vPB1;       // the rest pose\'s x and y axes as the eye sees them, for the face\'s forms' : ''}
        vec4 iM;                 // the build, where spiderbench's bodyShape reads it
        // (its bones with a finger read as its hand: the build widens a hand and its fingers alike. bodyShape.ts is
        // spiderbench's, copied as it is, so the bones it reads are renamed here rather than edited there)
        vec4 lSIh;
        #define aSI lSIh
        ${BODY_SHAPE}
        #undef aSI
        ${skinGlsl(frames, level, look?.animW ?? 0, look?.fingers ? look.fingers.grips : null, !!look?.fingerBones, look?.legsAt ?? 0)}${LAP ? LAP_GLSL : ''}
        ${POSE_GLSL.replace('POSE_BLEND', bones === 1 ? 'return layerBone(si.x, yaw, pitch, roll, lean, brace);'
    : bones === 2 ? 'float w1 = sw.y / max(sw.x + sw.y, 1e-4);\n          return layerBone(si.x, yaw, pitch, roll, lean, brace) * (1.0 - w1) + (w1 > 0.01 ? layerBone(si.y, yaw, pitch, roll, lean, brace) * w1 : mat4(0.0));'
      : 'mat4 t = layerBone(si.x, yaw, pitch, roll, lean, brace) * sw.x;\n          if (sw.y > 0.0) t += layerBone(si.y, yaw, pitch, roll, lean, brace) * sw.y;\n          if (sw.z > 0.0) t += layerBone(si.z, yaw, pitch, roll, lean, brace) * sw.z;\n          if (sw.w > 0.0) t += layerBone(si.w, yaw, pitch, roll, lean, brace) * sw.w;\n          return t;')}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        float lBase = aStart + float(gl_InstanceID) * 6.0;
        vec4 lA = lifeAt(lBase), lB = lifeAt(lBase + 1.0), lC = lifeAt(lBase + 2.0), lD = lifeAt(lBase + 3.0), lE = lifeAt(lBase + 4.0), lF = lifeAt(lBase + 5.0);
        rideOf(lA, lB);
        lC = legsOf(lC);
        // who this is: face (5 bits), hairstyle (4), optional parts (8), print (3) and where worn (2), hair colour (2)
        float lLook = lD.y;
        float lHairId = mod(floor(lLook / 32.0), 16.0), lMask = mod(floor(lLook / 512.0), 256.0);
        // parts this person does not have collapse to a point: the footwear not worn, a cap, gold, a head load, and (the
        // Sketchfab people's: the high byte of aHair) every face but theirs (the top bit: a Sketchfab person's vertex)
        float lKind = floor(aHair / 256.0);
        bool lOwn = lKind > 127.5;
        if (lOwn) lKind -= 128.0;
        // (a Sketchfab person's face hair carries data where others have their optional part and ramp (pack_models.py):
        // a beard's height over the face, a brow's or a lash strip's place on it)
        bool lData = lOwn && lKind > 0.5;
        bool lHide = (aRA.z > 0.5 && !lData && mod(floor(lMask / aRA.z), 2.0) < 0.5);
        // a garment worn by some (tools/npc/people/lowpoly.py worn): its kind is 32 + 2 x its switch, + 1 where it is worn
        // with the switch on; the switches are this person's (look2 from bit 10: ped.rs G_*)
        float lGarm = mod(floor(lF.y / 1024.0), 64.0), lLenF = mod(floor(lF.y / 65536.0), 4.0);
        if (lOwn && lKind > 31.5 && lKind < 47.5) {
          float lGk = lKind - 32.0, lGb = floor(lGk * 0.5);
          lHide = lHide || ((mod(floor(lGarm / exp2(lGb)), 2.0) > 0.5) != (lGk - lGb * 2.0 > 0.5));
        }
        // (her legs under a skirt: kind 48 + the length they are drawn under, whole from inside its hem down)
        if (lOwn && lKind > 47.5 && lKind < 50.5) lHide = lHide || abs(lKind - 48.0 - lLenF) > 0.5;
        // a face part of the Sketchfab people's (its kind: src/npc/faces.ts K) is worn as their face has it: lashes,
        // liner, and which of his beards (the skin drawn in under none, or round a goatee)
        int lFi = int(min(mod(lLook, 32.0), 15.0));
        if (lKind > 3.5 && lKind < 9.5) {
          vec4 lF2 = faceAt(lFi, 2);
          float lBeard = floor(lF2.x + 0.5), lFlags = lF2.y;
          // (lashes are everyone's: the flag makes them long)
          lHide = lHide || (lKind < 4.5 ? false : lKind < 5.5 ? mod(lFlags, 2.0) < 0.5
            : lKind < 8.5 ? lBeard != lKind - 5.0 : !(lBeard < 0.5 || lBeard > 1.5 && lBeard < 2.5));
        }
        mat4 lSk = lHide ? mat4(0.0) : skin(lC, lD);
${LAP ? `        // (who sits in a skirt, look2's bit 22, has it on their lap, laid as Adam lays it: src/human/lap.ts)
        vec3 lLapP = position, lLapN = normal;
        if (gLegs > 0.5 && !lHide && aRA.x > 0.5 && aRA.x < 2.5 && mod(floor(lF.y / 4194304.0), 2.0) > 0.5) {
          float lK;
${skirtUnit > 0 ? `          // (as long as it is drawn, not as it was made: a short one's hem lay on the lap as cloth below the knee, went with the
          // shins and stood out past the knees; the length itself is put on further down, with everybody's)
          float lDrop = ${LENGTHS ? `lKind > 10.5 && lKind < 11.5 ? aChild.y * ${skirtUnit.toFixed(4)} * (uSkirt * L_SKIRT[int(lLenF + 0.5)] - 1.0) : lKind > 38.5 && lKind < 39.5 ? aChild.y * ${skirtUnit.toFixed(4)} * (L_TUNIC[int(lLenF + 0.5)] - 1.0) : 0.0`
    : `lKind > 10.5 && lKind < 11.5 ? aChild.y * ${skirtUnit.toFixed(4)} * (uSkirt - 1.0) : 0.0`};
          lLapP.y += lDrop;
` : ''}          vec4 lLw = lapOf(lLapP, lLapN, lK);
${skirtUnit > 0 ? '          lLapP.y -= lDrop;\n' : ''}          if (lK > 0.001) {
            mat4 lLm = mat4(0.0);
            if (lLw.x > 0.0) lLm += poseBone(lC, lD, 0.0) * lLw.x;
            if (lLw.y > 0.0) lLm += poseBone(lC, lD, 11.0) * lLw.y;
            if (lLw.z > 0.0) lLm += poseBone(lC, lD, 14.0) * lLw.z;
            if (lLw.w > 0.0) lLm += (poseBone(lC, lD, 12.0) * lapLeft + poseBone(lC, lD, 15.0) * (1.0 - lapLeft)) * lLw.w;
            lSk = lSk * (1.0 - lK) + lLm * lK;
          }
        }
        if (gLegs > 0.5 && !lHide && aRA.x > 0.5 && aRA.x < 1.5) lLapP = overLap(lLapP, normal);
` : ''}        // the pose laid under the clip (POSE_GLSL), its code above the build in the record's last float
        float lCode = floor((lF.w + 1.0) * 0.5);
        vec3 lGaze = gazeOf(lD, uAlpha);
        mat4 lPose = (lCode > 0.5 || lGaze != vec3(0.0)) && !lHide ? poseLayer(lCode, lGaze, aSI, aSW) : mat4(1.0);
        float lYaw = mix(lA.w, lB.w, uAlpha);
        float lCs = cos(lYaw), lSn = sin(lYaw);
        vec3 lNrm = ${LAP ? 'lLapN' : 'normal'}, lMo = vec3(0.0), lPos = ${LAP ? 'lLapP' : 'position'};${DM_FACE}${heads ? /* glsl */ `
        // a Sketchfab head in its face's shape (headMorph.ts), and the normal through it; a beard as the face under it
        // goes (aRA.z: how far over it it stands), so it keeps to it
        if (lOwn && !lHide && lPos.y > headLow(lFi > 7)) {
          vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}];
          headLoad(lFi, lFi > 7, lHL, lHQ);
          bool lOver = lKind > 5.5 && lKind < 8.5;
          lMo = headMorphN(lPos - (lOver ? normal * aRA.z * ${LIFT_UNIT} : vec3(0.0)), normal, lHL, lHQ, lNrm);
        }` : ''}
        vec3 objectNormal = lHide ? vec3(0.0, 1.0, 0.0) : turnY(safeN(mat3(lSk) * (mat3(lPose) * lNrm)), lCs, lSn);`)
      .replace('#include <begin_vertex>', /* glsl */ `
        float R = aRA.x;
        vec3 lRest = lPos + lMo;
        ${childUnit > 0 ? /* glsl */ `
        if (lKind > 0.5 && lKind < 5.5) {
          // the face's shape (faces.ts shapeFace): an eye, its lashes and liner, a brow, the lips, each about its own
          // centre (aChild holds the offset from it: they are never children)
          // (the eyes' and lips' sizes are fields over the head, the skin round them included: headMorph.ts)
          vec4 lF0 = faceAt(lFi, 0), lF1 = faceAt(lFi, 1);
          vec3 lOff = aChild * ${childUnit.toFixed(5)};
          // (the brows are drawn per pixel from the face's numbers: hairLook.ts hairBrow)
          ${heads ? '' : `if (lKind > 2.5 && lKind < 3.5) lRest.xy += lOff.xy * (lF1.zw - 1.0);
          else if (lKind < 1.5 || lKind > 3.5) { lRest.xy += lOff.xy * (lF0.xy - 1.0); lRest.y += lF0.z; }`}
        }` : ''}
        ${skirtUnit > 0 ? /* glsl */ `
        // a Sketchfab dress's skirt, as long as the clothing library has it (clothing.ts: aChild.y its drop from the waist)
        ${LENGTHS ? /* glsl */ `// (and drawn up to this person's length: look2's bits 16 and 17, as a tunic is: a shirt worn out, a smock, a kaftan)
        int lLen = int(lLenF + 0.5);
        if (lKind > 10.5 && lKind < 11.5) lRest.y += aChild.y * ${skirtUnit.toFixed(4)} * (uSkirt * L_SKIRT[lLen] - 1.0);
        if (lKind > 38.5 && lKind < 39.5) lRest.y += aChild.y * ${skirtUnit.toFixed(4)} * (L_TUNIC[lLen] - 1.0);`
    : `if (lKind > 10.5 && lKind < 11.5) lRest.y += aChild.y * ${skirtUnit.toFixed(4)} * (uSkirt - 1.0);`}` : ''}
        if (R > 12.5 && R < 13.5) {
          // a face's own shape: the jaw a very little wider or narrower, the chin a very little longer or shorter (the
          // heads are fitted to Kobina's references: more than this and a face is no longer one of them)
          float lJaw = (mod(floor(lF.y / 4.0), 8.0) - 3.5) / 3.5, lChin = (mod(floor(lF.y / 32.0), 8.0) - 3.5) / 3.5;
          float lFront = smoothstep(-0.02, 0.05, lRest.z);
          lRest.x *= 1.0 + 0.028 * lJaw * (1.0 - smoothstep(1.545, 1.615, lRest.y)) * lFront;
          lRest.y -= 0.0028 * lChin * (1.0 - smoothstep(1.52, 1.60, lRest.y)) * lFront;
        }
        if (mod(floor(lF.y / 256.0), 2.0) > 0.5) {
          // a child: the same models drawn small, their vertices moved to a child's shape (a child's own head and neck,
          // narrow shoulders, a flat chest: tools/npc/people/build.py ChildShape), with a child's head for its body
          // (grown about its joint, more the smaller the child: a five-year-old's head is five sixths of a grown one
          // on a body two thirds the height)
          ${childUnit > 0 ? `lRest += aChild * ${childUnit.toFixed(5)};` : ''}
          float lHw = (abs(aSI.x - 4.0) < 0.5 ? aSW.x : 0.0) + (abs(aSI.y - 4.0) < 0.5 ? aSW.y : 0.0) + (abs(aSI.z - 4.0) < 0.5 ? aSW.z : 0.0) + (abs(aSI.w - 4.0) < 0.5 ? aSW.w : 0.0);
          const vec3 lHj = vec3(${HEAD_JOINT.map((x) => x.toFixed(4)).join(', ')});
          lRest = mix(lRest, lHj + (lRest - lHj) * clamp(1.0 + (0.9 - lD.z) * 1.25, 1.0, 1.4), lHw);
        }
        lRest = (lPose * vec4(lRest, 1.0)).xyz;
        iM = vec4(0.0, 0.0, (lF.w - 2.0 * lCode + 0.2) * 100.0 + 0.5, 0.0);
        lSIh = vec4(aSI.x >= 17.5 ? (aSI.x < 32.5 ? 7.0 : 10.0) : aSI.x, aSI.y >= 17.5 ? (aSI.y < 32.5 ? 7.0 : 10.0) : aSI.y,
          aSI.z >= 17.5 ? (aSI.z < 32.5 ? 7.0 : 10.0) : aSI.z, aSI.w >= 17.5 ? (aSI.w < 32.5 ? 7.0 : 10.0) : aSI.w);
        vec3 transformed = turnY((lSk * vec4(bodyShape(lRest), 1.0)).xyz * lD.z, lCs, lSn) + mix(lA.xyz, lB.xyz, uAlpha);
        {
          // the pattern (src/npc/clothLook.ts PAT: look's three print bits, look2's bits 18 and 19 the high ones) and where
          // it is worn (1 the top and what is tied in it, 2 the bottom, 3 both); look2's bits 20 and 21 the bottom's finish:
          // 1 jeans, 2 chinos. This vertex's cloth: the top's pattern where the top wears it; the bottom's, the top's in
          // one cloth, else its finish; a jacket's own. And a seed of the person's for the pattern's own choices
          float patI = mod(floor(lLook / 131072.0), 8.0) + 8.0 * mod(floor(lF.y / 262144.0), 4.0), patW = mod(floor(lLook / 1048576.0), 4.0);
          float lFin = mod(floor(lF.y / 1048576.0), 4.0);
          // (a plain collared shirt is pattern 15: its buttons alone)
          float lPat = R > 0.5 && R < 1.5 ? (mod(patW, 2.0) > 0.5 ? patI : lOwn && mod(floor(lF.y / 4096.0), 2.0) > 0.5 ? 15.0 : 0.0)
            : R > 1.5 && R < 2.5 ? (patW > 1.5 ? patI : lFin > 0.5 ? 23.0 + lFin : 0.0)
            : R > 4.5 && R < 5.5 && lOwn && mod(floor(lF.y / 16384.0), 2.0) > 0.5 ? 16.0 : 0.0;
          float lSeed = fract(lLook * 0.0001373 + lE.y * 0.00000917 + lD.z * 13.7);
          bool lPrint = ${prints ? 'lPat > 0.5' : 'false'};
          vec3 sk = unpackRGB(lF.x);
          float c_ = floor(lLook / 4194304.0);
          vec3 hr = ${cast ? 'vec3(0.0)' : 'hairTint(c_)'};
          float lSole = mod(lF.y, 4.0);
          vec3 c = vec3(0.5); float rg = 0.85, mt = 0.0;
          // (how much of a Sketchfab beard's surface is hair: none at its edge, where it is skin in all but name, coloured,
          // shaded and lit as the skin it lies on; -1 for everything else)
          float lCover = -1.0;
          bool lHead = R > 12.5 && R < 13.5;
          if (R < 0.5 || lHead) { c = sk; rg = 0.62; }
          else if (R < 1.5) c = unpackRGB(lE.x);
          else if (R < 2.5) c = unpackRGB(lE.y);
          // (the far level has one plain foot: bare where a sandal is worn)
          else if (R < 3.5) { c = unpackRGB(lF.z); rg = 0.5;${level === 2 ? ' if (mod(floor(lMask / 16.0), 2.0) > 0.5) { c = sk; rg = 0.62; }' : ''} }
          // (a Sketchfab beard's surface comes down to the skin's colour at its edge, and is the darker colour of the roots
          // under its hairs; brows and lashes are hair as they are)
          else if (R < 4.5) { c = hr; rg = 0.78;
            if (lOwn && ((lKind > 5.5 && lKind < 8.5) || lKind > 1.5 && lKind < 2.5 || lKind > 3.5 && lKind < 4.5)) {
              lCover = lKind > 5.5 ? smoothstep(0.0, 0.7, aRA.w / 255.0) : 1.0;
              c = mix(sk, hr * 0.7, lCover); rg = mix(0.62, 0.78, lCover);
            } }
          else if (R < 5.5) c = unpackRGB(lE.z);
          else if (R < 6.5) { c = unpackRGB(lE.w); rg = 0.5; }
          else if (R < 7.5) { c = vec3(0.012); rg = 0.5; }
          else if (R < 8.5) { c = vec3(0.72); rg = 0.6; }
          else if (R < 9.5) { c = vec3(0.05, 0.08, 0.12); rg = 0.15; }
          else if (R < 10.5) { c = vec3(0.02); rg = 0.3; }
          // (the Sketchfab people's lips and eyes, which are shapes of their own)
          else if (R < 11.5) { c = mix(sk * vec3(0.72, 0.5, 0.48), vec3(0.11, 0.025, 0.035), faceAt(lFi, 2).w); rg = 0.42; }
          else if (R < 12.5) { c = mix(vec3(0.022, 0.012, 0.007), vec3(0.11, 0.06, 0.02), faceAt(lFi, 2).z); rg = 0.15; }
          else if (R < 14.5) { c = lSole < 0.5 ? vec3(0.70, 0.69, 0.66) : lSole < 1.5 ? vec3(0.02, 0.02, 0.022) : vec3(0.30, 0.19, 0.10); rg = 0.7; }
          else if (R < 15.5) { c = vec3(0.86, 0.58, 0.17); rg = 0.32; mt = 0.45; }                // gold
          else if (R < 16.5) { c = sk * 1.35 + 0.02; rg = 0.6; }                                   // the palm of a hand
          else { c = vec3(0.36, 0.33, 0.3); rg = 0.3; }                                            // the white of an eye (the Sketchfab people's)
          // (skin is shaded less deeply than cloth: a face in a hollow is still a face)
          float lShade = (R < 0.5 || R > 12.5 ? 0.5 : 0.35) + (R < 0.5 || R > 12.5 ? 0.5 : 0.65) * aRA.y / 255.0;
          // (where the art is drawn, the skin's shade: the pixel takes the hair's deeper one where it is hair, faceHair.ts)
          if (lCover >= 0.0) lShade = ${art ? '0.5 + 0.5 * aRA.y / 255.0' : 'mix(0.5 + 0.5 * aRA.y / 255.0, lShade, lCover)'};
          ${cast ? '' : /* glsl */ `
          // the skin under their hairstyle's hair (src/hair/scalp.ts): the head's skin (the bone that carries it), at its
          // rest place on the head the style was grown on (a built head fitted to it: uScalpFit). Per pixel where the
          // art is drawn, from here elsewhere
          float lHeadW = (abs(aSI.x - 4.0) < 0.5 ? aSW.x : 0.0) + (abs(aSI.y - 4.0) < 0.5 ? aSW.y : 0.0) + (abs(aSI.z - 4.0) < 0.5 ? aSW.z : 0.0) + (abs(aSI.w - 4.0) < 0.5 ? aSW.w : 0.0);
          // (an Adam person's head is their skeleton's own, fitted to the style's as scalp.ts skelFits; a woman's styles are
          // the upper eight, as her face is: Adam's people have no face number)
          int lSkel = int(min(floor((lC.x + 0.5) / ${frames.toFixed(1)}), ${(SKEL_FITS - 1).toFixed(1)}));
          bool lDm = !lOwn && skelOwnHead(lSkel), lWoman = lFi > 7 || lHairId > 7.5;
          bool lSkin = (R < 0.5 && (lOwn || lDm)) || lHead;
          // (an Adam minor's base layer, the knit vest and shorts every one under 18 wears on the skin (Adam
          // baseLayer.ts, nothing turns it off): Adam's own knit, a soft heathered grey, matt; as WHITE it was a white
          // patch in a vest's or a dress's neckline)
          if (lDm && R > 7.5 && R < 8.5) { c = vec3(0.337, 0.323, 0.301); rg = 0.92; }
          vec3 lScalpP = lOwn ? position : lDm ? skelFit(position, lSkel) : scalpFit(position, lFi > 7);
          // (an Adam person's lashes: strips with no cut-out here, so drawn black they were a band over the eye and a
          // bag under it. The upper ones a darker line of the lid, the lower ones a shade of it, matt)
          if (lDm && R > 6.5 && R < 7.5 && lHeadW > 0.5) {
            vec4 lL = dmEye(position, lSkel, 2.0);
            if (lL.w > 0.5 && dot(lL.xyz, lL.xyz) > uSkelEye[lSkel].w * uSkelEye[lSkel].w * 1.21) { c = sk * (lL.y > 0.0 ? 0.42 : 0.8); rg = 0.75; }
          }
          // (the inside of an Adam mouth: skin no light reaches (its occlusion under 24), 4 to 10 cm under the eyes and
          // behind the lips' front; as skin, never shaded under half, it was a pale line between the lips)
          if (lDm && R < 0.5 && aRA.y < 24.0 && lHeadW > 0.3) {
            vec3 lM = position - uSkelEye[lSkel].xyz * vec3(0.0, 1.0, 1.0);
            if (abs(lM.x) < 0.03 && lM.y > -0.1 && lM.y < -0.04 && lM.z < 0.03) { c = sk * vec3(0.32, 0.2, 0.2); lShade = 0.25; rg = 0.95; }
          }${dmUv ? `
          // (the fabric an Adam garment's vertex is made of; -1 - the brows' threshold on an Adam head's skin, its
          // marks drawn there: a man's brows full to medium, a woman's medium to groomed thin; the full ones out to two
          // thirds of the brow's drawn half-width, a groomed thin one to a third)
          float lBt = fract(lSeed * 7.31 + 0.17);
          vDmFab = lOwn ? 0.0 : lDm && R < 0.5 && lHeadW > 0.5 ? -1.0 - (lWoman ? 0.42 + 0.3 * lBt : 0.28 + 0.25 * lBt) : aRA.w;` : ''}`}
          ${art ? /* glsl */ `
          vPRest = ${LENGTHS ? '(lKind > 10.5 && lKind < 11.5) || (lKind > 38.5 && lKind < 39.5) ? vec3(position.x, lRest.y, position.z) : position' : 'position'};    // (a skirt's or a tunic's where drawn up, so its pattern is not squeezed)
          // (x: a built head 1, hair 2 (a Sketchfab person's hairstyle or beard 2.4, how much of it is hair in vPHair.w,
          // what it is in vPHairK), a Sketchfab person's skin 3, which may have the face's grooves)
          vPArt = vec4(lHead ? 1.0 : R > 3.5 && R < 4.5 ? (lCover >= 0.0 ? 2.4 : 2.0) : lOwn && R < 0.5 ? 3.0 : 0.0, lShade, lPrint ? 1.0 : 0.0, 8.0 * mod(lLook, 32.0));
          // (the cloth's pattern, the seed, the garments and whether a woman, the region: src/npc/clothLook.ts)
          vPCloth = vec4(lPrint ? lPat : 0.0, lSeed, mod(floor(lF.y / 1024.0), 64.0) + 64.0 * mod(floor(lF.y / 512.0), 2.0), R);
          vPSkin = sk;
          vPHair = vec4(hr, lCover >= 0.0 ? lCover : lHairId);
          // (the skin under the hair: its rest place on the style's head; 32 + the style + 16 for a woman, the same at every
          // vertex of a person, so it survives the interpolation whole; and in its fraction how much of the skin here the
          // head carries, 0 off the head's skin)
          vPScalp = vec4(lScalpP, 32.0 + lHairId + 16.0 * float(lWoman) + (lSkin ? 0.98 * smoothstep(0.5, 0.9, lHeadW) : 0.0));
          // (an Adam eyeball's white or iris: its place from the ball's centre, for the iris drawn per pixel, src/npc/eyes.ts)
          if (lDm && (R > 16.5 || (R > 6.5 && R < 7.5))) { vec4 lEy = dmEye(position, lSkel, 1.1); if (lEy.w > 0.5) vPScalp = vec4(lEy.xyz, -1.0); }${faceHair ? `
          // (a face hair's kind and its coordinates: a brow along it -0.25 .. 1.25, across it m; a lash strip along, out)
          vPHairK = vec4(lKind, lKind > 1.5 && lKind < 2.5 ? aRA.z / 255.0 * 1.5 - 0.25 : aRA.z / 255.0,
            lKind > 1.5 && lKind < 2.5 ? (aRA.w - 128.0) * 0.00025 : aRA.w / 255.0, lHairId);
          // (the face's brows: thickness, raised, arched; long lashes)
          { vec4 lF0 = faceAt(lFi, 0), lF1 = faceAt(lFi, 1); vPFace = vec4(lF0.w, lF1.x, lF1.y, mod(floor(faceAt(lFi, 2).y / 2.0), 2.0)); }` : ''}${forms ? `
          { mat3 lM = mat3(lSk); vPB0 = normalMatrix * turnY(lM[0], lCs, lSn); vPB1 = normalMatrix * turnY(lM[1], lCs, lSn); }` : ''}`
    : cast ? '' : /* glsl */ `
          if (lSkin && lHeadW > 0.5) c = mix(c, hr, hairScalp(lScalpP, lHairId, lWoman) * smoothstep(0.5, 0.9, lHeadW));   // the skin under the hair, per vertex
          ${prints ? 'if (lPrint) c = clothMean(c, lPat, lSeed, 1.0);        // the far level: the mean colour of the pattern' : ''}`}
          vLCol = c * lShade;
          vLMat = vec3(rg, gRide * (0.62 + 0.38 * objectNormal.y), mt);      // (from the ceiling)${cut ? '\n          vLCut = lCover >= 0.0 ? lCover : 1.0;' : ''}
        }
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;${cast ? laying(cast).flat : ''}${dmUv ? `
        vDmUv = aUV;` : ''}`);
    if (cast) castFragment(sh, laying(cast));
    else if (art) {
      const S = sheet;
      fragment(sh, `\nvarying vec3 vPRest; varying vec4 vPArt; varying vec3 vPSkin; varying vec4 vPHair; varying vec4 vPScalp; float lRoughK = 1.0; float lSpecK = 1.0;${faceHair ? `\nvarying vec4 vPHairK; varying vec4 vPFace;${FACE_HAIR}` : ''}${grooves && heads ? headGlsl(heads) : ''}\nvarying vec4 vPCloth;${clothMeanGlsl()}${clothLookGlsl(look?.cloth)}${SCALP_GLSL}${EYE_FRAGMENT_GLSL}${GRAIN_GLSL}${faces ? '\nuniform sampler2D uFaces;' : ''}${forms ? '\nuniform sampler2D uFaceForms; varying vec3 vPB0; varying vec3 vPB1; vec4 lForm = vec4(0.0);' : ''}${dmUv ? dmPars(dmCloth, dmMarks) : ''}`, /* glsl */ `${dmUv ? dmPaint(dmCloth, dmMarks) : ''}
        {
          // gradients outside the branches (they are undefined inside one); the work only where there is something to paint
          vec3 lDx = dFdx(vPRest), lDy = dFdy(vPRest);${faceHair ? '\n          vec2 lUx = dFdx(vPHairK.yz), lUy = dFdy(vPHairK.yz);' : ''}
          float lFoot = length(lDx) + length(lDy);                 // metres of the model a pixel covers
          float lId = floor(vPArt.w + 0.5);
          bool lHead = vPArt.x > 0.5 && vPArt.x < 1.5;
          ${prints ? `if (vPCloth.x > 0.5${dmCloth ? ' && lDmK <= 0.0' : ''}) diffuseColor.rgb = clothLook(diffuseColor.rgb, vPRest, lDx, lDy, vPCloth, vPArt.y);` : ''}
          ${faces && S ? /* glsl */ `
          // the painted face: a cell of the sheet laid round the head, its columns closer together at the front. It is
          // gone just short of where the next level, which has none, takes over
          float lTh = atan(vPRest.x, vPRest.z + (abs(vPRest.z) < 1e-5 ? 1e-5 : 0.0));
          vec2 lFuv = vec2(0.5 + 0.5 * asinh(lTh * ${(Math.sinh(S.warp) / S.thMax).toFixed(5)}) / ${S.warp.toFixed(4)}, (${S.yTop.toFixed(4)} - vPRest.y) / ${(S.yTop - S.yBot).toFixed(4)});
          vec2 lGx = dFdx(lFuv) / vec2(${S.cols.toFixed(1)}, ${S.rows.toFixed(1)}), lGy = dFdy(lFuv) / vec2(${S.cols.toFixed(1)}, ${S.rows.toFixed(1)});
          float lNear = 1.0 - smoothstep(${(faceFar * 0.7).toFixed(1)}, ${(faceFar * 0.96).toFixed(1)}, length(vViewPosition));
          if (lHead && lNear > 0.0 && abs(lTh) < ${S.thMax.toFixed(4)} && lFuv.y > 0.0 && lFuv.y < 1.0) {
            float lFace = floor(lId * 0.125);
            vec2 lCell = vec2(mod(lFace, ${S.cols.toFixed(1)}), floor(lFace / ${S.cols.toFixed(1)}));
            vec4 lT = textureGrad(uFaces, (lCell + clamp(lFuv, vec2(${(0.5 / S.px).toFixed(5)}), vec2(${(1 - 0.5 / S.px).toFixed(5)}))) / vec2(${S.cols.toFixed(1)}, ${S.rows.toFixed(1)}), lGx, lGy);
            // the sheet is painted in one skin: what is skin takes this person's, what is not (an eye, a lash) keeps its own
            vec3 lC = lT.rgb * mix(vec3(1.0), vPSkin / vec3(${S.ref.map((x) => x.toFixed(4)).join(', ')}), lT.a) * vPArt.y;
            diffuseColor.rgb = mix(diffuseColor.rgb, lC, lNear);${forms ? `
            // the forms: the sculpture's direction here and how matt it is, for the lighting below; all of it but at
            // the sheet's edge, where the mesh's own takes over
            vec4 lN = textureGrad(uFaceForms, (lCell + clamp(lFuv, vec2(${(1 / S.px).toFixed(5)}), vec2(${(1 - 1 / S.px).toFixed(5)}))) / vec2(${S.cols.toFixed(1)}, ${S.rows.toFixed(1)}), lGx, lGy);
            vec2 lE = min(lFuv, 1.0 - lFuv);
            lForm = vec4(lN.xyz * 2.0 - 1.0, lNear * smoothstep(0.0, 0.07, min(lE.x, lE.y)));
            lRoughK = mix(1.0, lN.a * ${(S.gloss ?? 1.25).toFixed(3)}, lForm.w);
            // (what is painted matt, a brow, a lash, a beard, is hair: it has no shine to speak of)
            lSpecK = 1.0 - 0.8 * lForm.w * smoothstep(1.01, 1.08, lN.a * ${(S.gloss ?? 1.25).toFixed(3)});` : ''}
          }` : ''}
          if (fract(vPScalp.w) > 0.002) {
            // the skin under the hair (src/hair/scalp.ts): its colour where the style's hair covers it, with a grain of
            // short hair that fades before it is finer than a pixel
            float lSw = floor(vPScalp.w) - 32.0;
            float lCov = hairScalp(vPScalp.xyz, mod(lSw, 16.0), lSw > 15.5) * min(fract(vPScalp.w) / 0.98, 1.0);
            if (lCov > 0.0) {
              float lG = mix(1.0, lGrain(vPRest, 0.0), 1.0 - smoothstep(0.0008, 0.003, lFoot));
              diffuseColor.rgb = mix(diffuseColor.rgb, vPHair.rgb * lG * vPArt.y, lCov);
              lRoughK = mix(lRoughK, 1.25, lCov);
              lSpecK = mix(lSpecK, 0.2, lCov);
            }
          } else if (vPScalp.w < -0.5) {
            // an Adam eye (src/npc/eyes.ts): the iris per pixel; the ball wet, the iris behind the cornea shining less,
            // what the lids shade shining less
            float lIr, lAo;
            diffuseColor.rgb = dmEyeColour(vPScalp.xyz, lFoot, vPArt.y, lIr, lAo);
            lRoughK = mix(0.3, 0.12, lIr) / max(vLMat.x, 0.05);
            lSpecK = lAo * lAo * mix(0.8, 0.6, lIr);
          }${faceHair ? /* glsl */ ` else if (vPArt.x > 2.35 && vPArt.x < 2.45) {
            // a Sketchfab brow, lash strip or beard (faceHair.ts): how much is hair here, its shade; the skin where it is not
            float lK = vPHairK.x;
            vec4 lH = faceHairPixel(lK, vPRest, vPHairK.yz, lUx, lUy, vPHair.w, lFoot, vPFace, floor(lId * 0.125) > 7.5);${cut ? `
            // (what of it is not hair is cut away: no skin round a brow, between the lashes, at a beard's edge)
            if (hairCut(lH.x, gl_FragCoord.xy)) discard;` : ''}
            diffuseColor.rgb = mix(vPSkin * vPArt.y, vPHair.rgb * 0.7 * lH.y * (1.3 * vPArt.y - 0.3), lH.x);
            lRoughK = mix(1.0, lH.z, lH.x);
            lSpecK = mix(1.0, lH.w, lH.x);
          }` : ''} else if (vPArt.x > 1.5 && vPArt.x < 2.5) {
            diffuseColor.rgb *= mix(1.0, lGrain(vPRest, 0.0), 1.0 - smoothstep(0.0008, 0.003, lFoot));
            lSpecK = 0.2;
          }
        }`);
      sh.fragmentShader = sh.fragmentShader.replace('float roughnessFactor = vLMat.x;', 'float roughnessFactor = clamp(vLMat.x * lRoughK, 0.05, 1.0);')
        // hair, brows and beards do not mirror the sky as skin and cloth do: black hair in the sun was a grey cap
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n        material.specularColor *= lSpecK; material.specularColorBlended *= lSpecK; material.specularF90 *= lSpecK;');
      if (dmCloth) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${DM_CLOTH_NORMAL}`);
      if (grooves) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          // a Sketchfab face's grooves (headMorph.ts headBump): the philtrum's and a cleft chin's, per pixel (the
          // derivatives outside the branch: they are undefined inside one)
          vec3 lQx = dFdx(vPRest), lQy = dFdy(vPRest), lVx = dFdx(-vViewPosition), lVy = dFdy(-vViewPosition);
          int lFi = int(min(floor(floor(vPArt.w + 0.5) * 0.125), 15.0));
          vec4 lHL[${HEAD_LMS}]; vec4 lHQ[${HEAD_Q}];
          if (vPArt.x > 2.5) {
            headLoad(lFi, lFi > 7, lHL, lHQ);
            if (headFineHere(vPRest, lHL)) normal = headBump(normal, vPRest, lQx, lQy, lVx, lVy, faceDirection, lHL, lHQ);
          }
        }`);
      }
      if (forms) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (lForm.w > 0.0) {
          // (the head turns as one piece: its third axis is the cross of the two the vertices sent)
          vec3 lB0 = normalize(vPB0), lB1 = normalize(vPB1);
          vec3 lFn = lB0 * lForm.x + lB1 * lForm.y + cross(lB0, lB1) * lForm.z;
          normal = normalize(mix(normal, lFn, lForm.w) + vec3(0.0, 0.0, 1e-5));       // (never nothing: a NaN pixel is the whole frame once bloom has it)
        }`);
      }
    } else fragment(sh, cut ? '\nvarying float vLCut;' : '', cut ? '\n        if (vLCut < 0.5) discard;' : '');
  };
  mat.customProgramCacheKey = () => `life-ped11${look?.fingers && level === 0 ? 'f' : look?.fingerBones && level === 0 ? 'h' : ''}-${cut ? 1 : 0}-${childUnit > 0 ? 1 : 0}-${level}-${cast ? laying(cast).id : 0}-${faces ? 1 : 0}-${forms ? 1 : 0}-${art ? 1 : 0}-${prints ? 1 : 0}-${heads ? 1 : 0}-${grooves ? 1 : 0}-dm${dmFaces}${dmCloth ? 1 : 0}${dmMarks ? 1 : 0}-r${frames}.${look?.animW ?? 0}.${look?.legsAt ?? 0}`;
  return mat;
}

/** The main character (src/npc/hero.ts; tools/npc/hero/build.py), a model of his own drawn in the player's record of
 *  the game's (src/game/draw.ts: at the origin, unturned, its clip the player's live row of `anim`, `frames` rows a
 *  skeleton; the editor's People window places and turns its record as the street's are), skinned as the near people
 *  are and lit as they are, his colours from his atlas (`map`, sRGB). A garment's vertex first goes with its rings as
 *  the editor has sized them (aRI, aRW, the shared heroRingUniform: src/npc/heroRings.ts). A vertex's material (aMat):
 *  0 skin, 1 cloth, 2 shoe, 3 eye, 4 a hair card, cut where the atlas is clear, 5 teeth: its roughness. His skin is
 *  his own picture on his own UVs (`skin`, its shine in the alpha: the skin's roughness), and where there is one its
 *  surface's direction (`skinN`, tangent space, its frame from the UVs' change across the pixel). `rest`: his rest
 *  pose, no clip (the People window's sizing).
 *  `sweat` (Quality.heroSweat): his sweat drawn, from each vertex's place in its order (aSweat: src/npc/hero.ts
 *  sweatOrder) against how much he sweats (heroSweatUniform: x his skin, y his top). His skin shines (its roughness
 *  towards 0.3) and darkens a tenth, softly, the face first; his top darkens and saturates where it is wet (and is
 *  less rough), with a sharp edge that moves out as it soaks; at 2 the edge is broken up by noise from his rest pose
 *  (no seams: not from the UVs). Nothing of it where he is dry (one uniform test a pixel).
 *  His clothes and shoes are drawn from both sides (a garment's inside lit by the side seen:
 *  tools/npc/hero/uncover.py winds each triangle as its normals face), his skin and the rest from the front only.
 *  `pools` (Quality.heroPools): at night he adds up that many of the shop and lobby lights himself (heroPoolUniforms:
 *  the ones that light him most), each as the night light pass draws it (the same fall-off and cone) but on his own
 *  colours and his own smooth surface, with their shine; and he marks his pixels in the stencil (HERO_STENCIL) so the
 *  pass, which would add the same grey to all of him by flat triangles, leaves them alone.
 *  Cost: the near people's skinning (four bones, twelve texel fetches a vertex), on a garment's vertex four ring
 *  matrices more (uniforms); a pixel two fetches (the atlas and his skin, one kept), and on his skin a third for its
 *  surface where it has one; his sweat: a varying (at 2, four), and on his skin's and top's pixels while he sweats a
 *  dozen instructions (at 2, sixteen hashes more); his lights: at night, on each of his pixels, a loop over those within
 *  reach (at most `pools`): a square root, the fall-off and one of three's direct-light sums each; by day one uniform
 *  test; his clothes in the wind (`cloth`, Quality.heroCloth; only where his geometry has aLoose): on a loose vertex
 *  a square root, three sines, two cosines and some fifty operations; `hands` (Quality.heroHands): his hands close round what he
 *  holds (src/npc/heroGrip.ts) */
/** the main character's pictures (src/npc/hero.ts HeroModel) */
export interface HeroTextures { map: THREE.Texture; skin: THREE.Texture | null; skinN: THREE.Texture | null; /** his geometry has aLoose */ loose?: boolean }

export function heroMaterial(u: LifeUniforms, shared: SharedUniforms, anim: THREE.Texture, tex: HeroTextures, frames: number,
  rest: { value: number } = { value: 0 }, animW = 0, sweat = 0, pools = 0, cloth = 0, cast: Laying | null = null, hands = false): THREE.Material {
  const { map, skin, skinN } = tex;
  // (his shadow: the same skinning and rings, laid on the ground; nothing of his look, so none of what follows it)
  if (cast) sweat = pools = cloth = 0;
  const noisy = sweat >= 2;
  pools = Math.max(0, Math.min(HERO_POOLS_MAX, Math.round(pools)));
  // (both sides drawn, for his clothes and shoes: the fragment shader leaves the rest's back faces out)
  const mat = cast ? castMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  if (pools > 0) {
    // (his pixels marked for the night light pass: one bit, wherever he is drawn)
    mat.stencilWrite = true;
    mat.stencilRef = HERO_STENCIL;
    mat.stencilFunc = THREE.AlwaysStencilFunc;
    mat.stencilWriteMask = HERO_STENCIL;
    mat.stencilZPass = THREE.ReplaceStencilOp;
  }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, base(u, shared, { uAnim: { value: anim }, uHeroMap: { value: map }, uHeroSkin: { value: skin ?? map }, uHeroSkinN: { value: skinN },
      uRings: heroRingUniform, uHeroRest: rest, ...(hands ? { uHeroGrip: heroGripUniform } : {}), ...(cloth > 0 ? { uHeroWind: heroWindUniform, uHeroCloth: heroClothTune } : {}), ...(sweat > 0 ? { uHeroSweat: heroSweatUniform } : {}), ...(pools > 0 ? heroPoolUniforms : {}) }));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${READ}
        attribute vec4 aSI; attribute vec4 aSW; attribute float aMat; attribute vec2 aUv; attribute vec4 aRI; attribute vec4 aRW;
        uniform highp sampler2D uAnim;
        uniform vec4 uRings[${MAX_RINGS * 3}];
        uniform float uHeroRest;
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld; varying vec2 vHUv; varying float vHMat;
        ${sweat > 0 ? `attribute float aSweat; varying float vHSw;${noisy ? ' varying vec3 vHRest;' : ''}` : ''}
        ${cloth > 0 ? 'attribute float aLoose; uniform vec4 uHeroWind; uniform vec4 uHeroCloth;' : ''}
        ${skinGlsl(frames, 0, animW)}${hands ? HERO_GRIP_GLSL : ''}
        // a ring's move of a point (w 1) or a direction (w 0)
        vec3 ringMove(float k, vec4 p) { int i = int(k + 0.5) * 3; return vec3(dot(uRings[i], p), dot(uRings[i + 1], p), dot(uRings[i + 2], p)); }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec4 lA = lifeAt(aStart), lB = lifeAt(aStart + 1.0), lC = lifeAt(aStart + 2.0), lD = lifeAt(aStart + 3.0);
        mat4 lSk = uHeroRest > 0.5 ? mat4(1.0) : skin(lC, lD);
        // (a garment's vertex as its rings have it)
        vec3 lPos = position, lNrm = normal;${hands ? '\n        heroGrip(lPos, lNrm, aSI, aSW);' : ''}
        if (aRW.x > 0.0) {
          vec4 lP4 = vec4(position, 1.0), lN4 = vec4(normal, 0.0);
          lPos = ringMove(aRI.x, lP4) * aRW.x + ringMove(aRI.y, lP4) * aRW.y + ringMove(aRI.z, lP4) * aRW.z + ringMove(aRI.w, lP4) * aRW.w;
          lNrm = ringMove(aRI.x, lN4) * aRW.x + ringMove(aRI.y, lN4) * aRW.y + ringMove(aRI.z, lN4) * aRW.z + ringMove(aRI.w, lN4) * aRW.w;
        }
        float lYaw = mix(lA.w, lB.w, uAlpha), lCs = cos(lYaw), lSn = sin(lYaw);
        vec3 objectNormal = turnY(safeN(mat3(lSk) * lNrm), lCs, lSn);`)
      .replace('#include <begin_vertex>', /* glsl */ `
        // (the game's record stands at the origin, unturned: its mesh's matrix places him; the People window's turns)
        vec3 transformed = turnY((lSk * vec4(lPos, 1.0)).xyz, lCs, lSn) + mix(lA.xyz, lB.xyz, uAlpha);
        ${cloth > 0 ? /* glsl */ `
        // His clothes in the wind he feels (uHeroWind: m/s in his frame, the clock in w), by how loose the cloth hangs
        // (aLoose). Only ever outwards along its own direction, so it never goes into him: it billows where it faces
        // down the wind and is pressed flat where it faces into it, ripples run over it down the wind, faster and
        // deeper as it blows harder (half a centimetre in a breeze, four at a hem in a gale or a sprint into the wind),
        // and what faces down the wind or across it trails a little after it.
        if (aLoose > 0.0 && uHeroRest < 0.5) {
          vec3 lW = uHeroWind.xyz;
          float lS = length(lW), lK = min(lS, 14.0);
          vec3 lWd = lW / max(lS, 1e-3);
          float lLee = dot(objectNormal, lWd), lL = aLoose * aLoose;
          float lPh = dot(transformed, lWd) * 17.0 + position.y * 9.0 + position.x * 5.0 - uHeroWind.w * (5.0 + 1.1 * lK) * uHeroCloth.w;
          float lRip = 0.5 + 0.3 * sin(lPh) + 0.2 * sin(lPh * 2.3 + 1.7);
          float lGust = 0.75 + 0.25 * sin(uHeroWind.w * 0.9 + position.y * 2.0);
          float lAmp = lL * lK * lGust * mix(0.2, 1.0, smoothstep(-0.4, 0.5, lLee)) * uHeroCloth.x;
          float lDeep = 0.0032 * uHeroCloth.y;
          transformed += objectNormal * (lAmp * (0.0012 + lDeep * lRip))
            + lWd * (lL * lK * lGust * 0.0024 * uHeroCloth.z * (1.0 - max(0.0, -lLee)));
          // (and it is lit as it ripples: its direction leant by the ripples' slope down the wind)
          #ifndef FLAT_SHADED
            vNormal = normalize(vNormal - normalMatrix * ((lWd - objectNormal * lLee) * (lAmp * lDeep * 17.0 * (0.3 * cos(lPh) + 0.46 * cos(lPh * 2.3 + 1.7)))));
          #endif
        }` : ''}
        vHUv = aUv;
        vHMat = aMat;
        ${sweat > 0 ? `vHSw = aSweat;${noisy ? ' vHRest = position;' : ''}` : ''}
        vLCol = vec3(1.0);
        // (roughness by material: skin, cloth, a shoe's leather and mesh, an eye's wet, a hair card, teeth)
        vLMat = vec3(aMat < 0.5 ? 0.55 : aMat < 1.5 ? 0.9 : aMat < 2.5 ? 0.6 : aMat < 3.5 ? 0.15 : aMat < 4.5 ? 0.8 : 0.35, 0.0, 0.0);
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;${cast ? cast.flat : ''}`);
    if (cast) { castFragment(sh, cast); return; }
    const sweatPars = sweat <= 0 ? '' : /* glsl */ `
        uniform vec2 uHeroSweat; varying float vHSw;${!noisy ? '' : /* glsl */ ` varying vec3 vHRest;
        // (value noise in his rest pose's space: a patch's edge wanders the same on him wherever he stands)
        float heroHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float heroNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(heroHash(i), heroHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(heroHash(i + vec3(0.0, 1.0, 0.0)), heroHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
            mix(mix(heroHash(i + vec3(0.0, 0.0, 1.0)), heroHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(heroHash(i + vec3(0.0, 1.0, 1.0)), heroHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
        }`}`;
    // his sweat: how wet this pixel is (lWetK), from its place in the order against how much he sweats; his skin eased
    // in over most of the range (his face shines a little from the first, all of him only when drenched), his top with
    // an edge
    const sweatPaint = sweat <= 0 ? '' : /* glsl */ `
        float lWetK = 0.0;
        {
          bool lOnSkin = vHMat < 0.5;
          float lLv = lOnSkin ? uHeroSweat.x : uHeroSweat.y;
          if (lLv > 0.0 && vHSw > 0.0 && vHMat < 1.5) {
            float lO = vHSw;
            // (the edge wanders by a few centimetres, in blobs of seven and two and a half: finer and it reads as pixels)
            ${noisy ? 'if (!lOnSkin) lO += (heroNoise(vHRest * 14.0) * 0.6 + heroNoise(vHRest * 40.0) * 0.4 - 0.5) * 0.16;' : ''}
            // (his top: an edge a centimetre wide, a little damper than the soaked cloth a hand in from it; softer than
            // that and a patch reads as a shadow)
            lWetK = lOnSkin ? smoothstep(lO - 0.1, lO + 0.75, lLv) : smoothstep(lO - 0.012, lO + 0.012, lLv) * (0.82 + 0.18 * smoothstep(lO, lO + 0.12, lLv));
            // (wet cloth is darker and its colour deeper: the dark channels darken most; wet skin a tenth darker)
            diffuseColor.rgb *= lOnSkin ? vec3(1.0 - 0.1 * lWetK) : mix(vec3(1.0), 0.36 + 0.36 * diffuseColor.rgb, lWetK);
          }
        }`;
    fragment(sh, `\nuniform sampler2D uHeroMap; uniform sampler2D uHeroSkin;${skinN ? ' uniform sampler2D uHeroSkinN;' : ''} varying vec2 vHUv; varying float vHMat;${sweatPars}`, /* glsl */ `
        // (both fetched outside a branch, one kept: a fetch in a branch has no mip level to go by)
        vec4 lAtlas = texture2D(uHeroMap, vHUv), lSkinC = texture2D(uHeroSkin, vHUv);
        bool lSkin = vHMat < 0.5${skin ? '' : ' && false'};
        vec4 lTex = lSkin ? lSkinC : lAtlas;
        if (vHMat > 3.5 && vHMat < 4.5 && lTex.a < 0.5) discard;
        // His clothes and shoes have an inside (Kobina, 18 Nov 2026: "tears between their neck and shirt collar, upper
        // arm and sleeve, ankle and footwear": with one side drawn, every opening of a garment, the collar round his
        // neck, a sleeve's end, a trouser leg's, showed the world through it). The inside is lit as the side seen is
        // turned (three's two-sided normal), in the cloth's own colour: a shade of its own for it would need to know
        // which side is the inside, and a garment's faces are not all wound alike.
        // His skin's, his eyes', his teeth's and his hair cards' back faces are still left out (heroBack, the first
        // thing main does): where his clothes hide his skin it is not drawn, and a look down his collar should find the
        // shirt's far side, not the inside of him.
        diffuseColor.rgb *= lTex.rgb;${sweatPaint}`);
    // (the back faces that are not cloth or a shoe go before anything is fetched or worked out: half of his skin's
    // faces are turned away in any view, and with both sides drawn each of their pixels would otherwise run to the
    // fetches first: 18 Nov 2026)
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n\tif (!gl_FrontFacing && (vHMat < 0.5 || vHMat > 2.5)) discard;');
    if (skin) {
      // his skin's shine (the alpha) as its roughness: shinier where the picture is brighter (the face's oil, the lips)
      sh.fragmentShader = sh.fragmentShader.replace('float roughnessFactor = vLMat.x;', 'float roughnessFactor = lSkin ? mix(0.72, 0.38, lSkinC.a) : vLMat.x;');
    }
    if (sweat > 0) {
      // (sweat shines: his skin's roughness towards 0.3, most of the way: lower and he is polished bronze; his wet
      // top's towards 0.5)
      sh.fragmentShader = sh.fragmentShader.replace('float metalnessFactor = vLMat.z;', /* glsl */ `float metalnessFactor = vLMat.z;
        roughnessFactor = mix(roughnessFactor, vHMat < 0.5 ? 0.3 : 0.5, lWetK * (vHMat < 0.5 ? 0.7 : 0.85));`);
    }
    if (pools > 0) {
      // The shop and lobby lights on him, as the night light pass adds them to everything else (nightLights.ts FRAG:
      // a windowed inverse square, a cone), here through three's own direct-light sum: his colours, his surface as
      // shaded (its picture's direction too), his shine. No shadow, as the pass has none. The list ends at a range of 0.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uPoolP[${HERO_POOLS_MAX}]; uniform vec4 uPoolD[${HERO_POOLS_MAX}]; uniform vec4 uPoolC[${HERO_POOLS_MAX}];`)
        .replace('#include <lights_fragment_begin>', /* glsl */ `#include <lights_fragment_begin>
        if (uNight > 0.0) {
          for (int lI = 0; lI < ${pools}; lI++) {
            vec4 lPl = uPoolP[lI];
            if (lPl.w <= 0.0) break;
            vec3 lTo = lPl.xyz - vLWorld;
            float lD2 = dot(lTo, lTo);
            if (lD2 < lPl.w * lPl.w) {
              vec3 lL = lTo * inversesqrt(max(lD2, 1e-6));
              float lQ = lD2 / (lPl.w * lPl.w), lW = 1.0 - lQ * lQ;
              vec4 lDr = uPoolD[lI];
              float lCone = dot(lDr.xyz, lDr.xyz) > 0.0 ? smoothstep(lDr.w - 0.15, lDr.w + 0.15, dot(-lL, lDr.xyz)) : 1.0;
              IncidentLight lInc;
              lInc.color = uPoolC[lI].rgb * (lW * lW / (lD2 + 1.0) * lCone * uNight);
              lInc.direction = (viewMatrix * vec4(lL, 0.0)).xyz;
              lInc.visible = true;
              RE_Direct(lInc, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            }
          }
        }`);
    }
    if (skinN) {
      // his skin's surface: its picture's direction in the frame the UVs make across the pixel (three's perturbNormal2Arb,
      // which a mirrored half's UVs turn round as they should); the derivatives outside the branch
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 lQ0 = dFdx(-vViewPosition), lQ1 = dFdy(-vViewPosition);
          vec2 lS0 = dFdx(vHUv), lS1 = dFdy(vHUv);
          vec3 lMap = texture2D(uHeroSkinN, vHUv).xyz * 2.0 - 1.0;
          if (lSkin) {
            // (the picture's rows run down where its v ran up: its green turned round)
            lMap.y = -lMap.y;
            vec3 lN = normal, lQ1p = cross(lQ1, lN), lQ0p = cross(lN, lQ0);
            vec3 lT = lQ1p * lS0.x + lQ0p * lS1.x, lBt = lQ1p * lS0.y + lQ0p * lS1.y;
            float lDet = max(dot(lT, lT), dot(lBt, lBt));
            float lSc = lDet == 0.0 ? 0.0 : faceDirection * inversesqrt(lDet);
            vec3 lP = lT * (lMap.x * lSc) + lBt * (lMap.y * lSc) + lN * lMap.z;
            normal = dot(lP, lP) > 1e-8 ? normalize(lP) : lN;
          }
        }`);
    }
  };
  mat.customProgramCacheKey = () => `life-hero10-${frames}-${skin ? 1 : 0}-${skinN ? 1 : 0}-${sweat > 0 ? (noisy ? 2 : 1) : 0}-${pools}-${cloth > 0 ? 1 : 0}${hands ? 'g' : ''}${cast ? `-${cast.id}` : ''}`;
  return mat;
}

/** rigid parts swung about their pivots in the vertex shader: legs in diagonal pairs with the gait, the tail, the head */
export function dogMaterial(u: LifeUniforms, shared: SharedUniforms, parts: Record<string, number>, pivots: Record<string, number[]>, cast = false): THREE.Material {
  const v = (k: string) => `vec3(${pivots[k].map((x) => x.toFixed(4)).join(', ')})`;
  const P = (k: string) => parts[k].toFixed(1);
  const mat = cast ? castMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, base(u, shared, {}));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${READ}
        attribute vec4 aSI; attribute vec4 aRA;
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;
        vec3 dogPose(vec3 p, float part, float ph, float amp, float wag) {
          bool leg = part == ${P('legFL')} || part == ${P('legFR')} || part == ${P('legBL')} || part == ${P('legBR')};
          if (leg) {
            vec3 pv = part == ${P('legFL')} ? ${v('legFL')} : part == ${P('legFR')} ? ${v('legFR')} : part == ${P('legBL')} ? ${v('legBL')} : ${v('legBR')};
            float o = (part == ${P('legFL')} || part == ${P('legBR')}) ? 0.0 : 3.14159;
            float a = sin(ph + o) * 0.5 * amp;
            vec3 q = p - pv; float c = cos(a), s = sin(a);
            q = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
            q.y += max(0.0, cos(ph + o)) * 0.03 * amp;
            return pv + q;
          }
          if (part == ${P('tail')}) {
            vec3 pv = ${v('tail')}; vec3 q = p - pv;
            float a = sin(wag * 9.0) * 0.45; float c = cos(a), s = sin(a);
            return pv + vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z);
          }
          p.y += sin(ph * 2.0) * 0.012 * amp;
          if (part == ${P('head')}) {
            vec3 pv = ${v('head')}; vec3 q = p - pv;
            float a = sin(wag * 0.7) * 0.3 * (1.0 - amp); float c = cos(a), s = sin(a);
            p = pv + vec3(c * q.x + s * q.z, q.y - 0.06 * (1.0 - amp) * (0.5 + 0.5 * sin(wag * 0.31)), -s * q.x + c * q.z);
          }
          return p;
        }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        float lBase = aStart + float(gl_InstanceID) * 6.0;       // (a dog's record is the size of a person's)
        vec4 lA = lifeAt(lBase), lB = lifeAt(lBase + 1.0), lC = lifeAt(lBase + 2.0), lD = lifeAt(lBase + 3.0), lE = lifeAt(lBase + 4.0);
        float lYaw = mix(lA.w, lB.w, uAlpha);
        float lCs = cos(lYaw), lSn = sin(lYaw);
        vec3 objectNormal = turnY(safeN(normal), lCs, lSn);`)
      .replace('#include <begin_vertex>', /* glsl */ `
        float lWag = uLifeTime + lC.z * 40.0;
        vec3 transformed = turnY(dogPose(position, floor(aSI.x + 0.5), uLifeTime * lC.x + lC.z * 6.2832, lC.y, lWag) * -lD.z, lCs, lSn) + mix(lA.xyz, lB.xyz, uAlpha);
        {
          float R = aRA.x; vec3 fur = unpackRGB(lE.x); vec3 c = fur;
          // nose and eyes; the collar (a stray has none); the paler belly
          if (R > 6.5 && R < 7.5) c = vec3(0.012); else if (R > 5.5 && R < 6.5) c = lC.w > 0.5 ? fur : vec3(0.3, 0.03, 0.03); else if (R > 7.5 && R < 8.5) c = mix(fur, vec3(0.6, 0.55, 0.48), 0.5);
          vLCol = c * (0.35 + 0.65 * aRA.y / 255.0);
          vLMat = vec3(0.85, 0.0, 0.0);
        }
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;${cast ? FLATTEN : ''}`);
    if (cast) castFragment(sh); else fragment(sh);
  };
  mat.customProgramCacheKey = () => `life-dog-${cast ? 1 : 0}`;
  return mat;
}

/** a thin strip from the walker's hand to the dog's collar, sagging a little: the geometry runs 0 .. 1 along Y */
export function leashMaterial(u: LifeUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, base(u, shared, {}));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${READ}\nvarying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `
        float lBase = aStart + float(gl_InstanceID) * 4.0;
        vec3 lH = mix(lifeAt(lBase).xyz, lifeAt(lBase + 1.0).xyz, uAlpha), lK = mix(lifeAt(lBase + 2.0).xyz, lifeAt(lBase + 3.0).xyz, uAlpha);
        vec3 lAlong = lK - lH;
        vec3 lSide = normalize(cross(lAlong, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
        vec3 transformed = lH + lAlong * position.y + lSide * position.x - vec3(0.0, 0.1 * sin(3.14159 * position.y), 0.0);
        vLCol = vec3(0.012); vLMat = vec3(0.6, 0.0, 0.0);
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    fragment(sh);
  };
  mat.customProgramCacheKey = () => 'life-leash';
  return mat;
}

/**
 * Birds, wholly in the vertex shader. A record is a flock's numbers plus the bird's own seed: on the ground it pecks,
 * shuffles and now and then flutters up and down again; startled, it climbs out, circles and comes back to its spot;
 * crossing the sky it holds its place in the flock; a kite turns on a thermal. Far birds are drawn larger than life
 * so that they stay a couple of pixels (they would vanish below one).
 */
export function birdMaterial(u: LifeUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, base(u, shared, {}));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${READ}
        attribute vec3 color;
        attribute float aTag;          // 0 body, 1 head, 2 left wing, 3 right wing
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;
        float bh(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        // where a bird is at time t (relative to the flock's point), and how open its wings are (w)
        vec4 birdAt(float t, vec4 F, vec4 M, vec4 S) {
          float u = F.w;
          if (M.x < 0.5) {
            // on the ground: a spot in the patch, changed every few seconds by a short walk or a flutter
            float period = 3.0 + 4.0 * bh(u * 7.0);
            float k = floor(t / period + u * 9.0), f = fract(t / period + u * 9.0);
            float a0 = bh(k + u * 31.0) * 6.2832, a1 = bh(k + 1.0 + u * 31.0) * 6.2832;
            vec2 p0 = vec2(cos(a0), sin(a0)) * sqrt(bh(k * 1.7 + u)) * M.w, p1 = vec2(cos(a1), sin(a1)) * sqrt(bh(k * 1.7 + 1.7 + u)) * M.w;
            float mv = smoothstep(0.72, 1.0, f);
            bool flutter = bh(k * 3.1 + u * 5.0) > 0.72;
            vec2 p = mix(p0, p1, mv);
            float hop = sin(3.14159 * mv) * (flutter ? 0.9 : 0.05 + 0.04 * abs(sin(mv * 25.0)));
            vec3 g = vec3(p.x, hop, p.y);
            float open = flutter ? step(0.01, mv) * step(mv, 0.99) : 0.0;
            // startled: up and out, round, and back down to the spot
            float tt = t - M.y - u * 0.4, back = M.z + u * 1.5;
            if (M.y > -1e4 && tt > 0.0 && t < back + 3.5) {
              float out_ = 1.0 - exp(-tt * 0.9);
              float ang = a0 + tt * (0.8 + 0.5 * bh(u * 3.0)) * (bh(u) > 0.5 ? 1.0 : -1.0);
              vec3 air = vec3(cos(ang) * (2.0 + 11.0 * out_), 3.0 + 7.0 * out_ + 2.0 * sin(tt * 0.7 + u * 6.0), sin(ang) * (2.0 + 11.0 * out_));
              float up = smoothstep(0.0, 1.2, tt), down = smoothstep(back, back + 3.5, t);
              g = mix(mix(g, air, up), g, down);
              open = step(0.02, up) * step(down, 0.97);
            }
            return vec4(g, open);
          }
          if (M.x < 1.5) {
            // crossing: along the flock's heading at its speed, in its place across and behind
            vec2 d = vec2(sin(S.x), -cos(S.x));
            vec2 r = vec2(-d.y, d.x);
            float along = S.y * (t - M.y) - M.w;
            vec2 p = d * along + r * M.z;
            return vec4(p.x, (u - 0.5) * 5.0 + 0.7 * sin(t * 1.7 + u * 20.0), p.y, 1.0);
          }
          // soaring: a wide circle, rising and falling slowly
          float ang = M.y * 0.1 + t * 9.0 / M.z + M.w;
          return vec4(cos(ang) * M.z, M.w * 2.0 + 8.0 * sin(t * 0.13 + u * 6.0), sin(ang) * M.z, 0.25);
        }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `
        float lBase = aStart + float(gl_InstanceID) * 3.0;
        vec4 lF = lifeAt(lBase), lM = lifeAt(lBase + 1.0), lS = lifeAt(lBase + 2.0);
        vec4 lAt = birdAt(uLifeTime, lF, lM, lS), lNext = birdAt(uLifeTime + 0.12, lF, lM, lS);
        vec3 lDir = lNext.xyz - lAt.xyz;
        float lMoving = step(0.004, length(lDir.xz));
        // facing the way it moves; a bird standing still keeps a heading of its own
        float lYaw = mix(lF.w * 40.0 + floor(uLifeTime * 0.2 + lF.w * 5.0), atan(lDir.x, lDir.z), lMoving);
        float lSpecies = floor(lS.w), lSize = fract(lS.w) * 4.0 * (lSpecies < 0.5 ? 1.0 : lSpecies < 1.5 ? 1.45 : lSpecies < 2.5 ? 1.7 : 2.7);
        float lOpen = lAt.w;
        vec3 p = position;
        float beat = lSpecies < 0.5 ? 17.0 : lSpecies < 1.5 ? 10.0 : lSpecies < 2.5 ? 7.0 : 1.3;
        if (aTag > 1.5) {
          float s = aTag < 2.5 ? 1.0 : -1.0;
          // folded along the body, or open and beating about the shoulder
          float a = s * lOpen * (0.75 * sin(uLifeTime * beat + lF.w * 6.2832) * (lSpecies > 2.5 ? 0.12 : 1.0) + 0.12);
          vec2 q = vec2(p.x - s * 0.03, p.y - 0.15);
          float fold = 1.0 - min(1.0, lOpen * 4.0);
          q.x *= mix(1.0, 0.18, fold) * (lSpecies > 1.5 ? 1.5 : 1.0);
          p.z = mix(p.z, p.z - abs(q.x) * 1.2 - 0.02, fold);
          float c = cos(a), sn = sin(a);
          p.xy = vec2(s * 0.03, 0.15) + vec2(c * q.x - sn * q.y, sn * q.x + c * q.y);
        } else if (aTag > 0.5) {
          // the head: pecking when it stands, stretched forward in flight
          float peck = (1.0 - min(1.0, lOpen * 4.0)) * (1.0 - lMoving) * step(0.45, bh(floor(uLifeTime * 0.7 + lF.w * 50.0))) * max(0.0, sin(uLifeTime * 7.0 + lF.w * 40.0));
          vec2 q = p.zy - vec2(0.08, 0.14);
          float c = cos(peck * 1.1), sn = sin(peck * 1.1);
          p.zy = vec2(0.08, 0.14) + vec2(c * q.x + sn * q.y, -sn * q.x + c * q.y);
        }
        // level in flight (the body tips forward), legs tucked: lower it so the wings sit on the path
        p.y -= 0.12 * min(1.0, lOpen * 4.0);
        vec3 lWorld = lF.xyz + lAt.xyz;
        float lDist = length((modelMatrix * vec4(lWorld, 1.0)).xyz - cameraPosition);
        float lCs = cos(lYaw), lSn = sin(lYaw);
        // (and smaller to nothing within a few metres of the eye: a bird across the lens is the whole screen to shade)
        vec3 transformed = turnY(p * lSize * max(1.0, lDist / 170.0) * smoothstep(1.5, 7.0, lDist), lCs, lSn) + lWorld;
        {
          vec3 c = color * unpackRGB(lS.z) * 2.0;
          // the pied crow's white breast and collar; an egret's yellow bill; a kite's paler head
          if (lSpecies > 0.5 && lSpecies < 1.5 && aTag < 1.5 && position.z > 0.02 && position.y < 0.19) c = vec3(0.7);
          if (lSpecies > 1.5 && lSpecies < 2.5 && aTag > 0.5 && aTag < 1.5 && position.z > 0.13) c = vec3(0.75, 0.5, 0.05);
          vLCol = c; vLMat = vec3(0.8, 0.0, 0.0);
        }
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    fragment(sh);
  };
  mat.customProgramCacheKey = () => 'life-bird';
  return mat;
}

/**
 * The soft shadow under a vehicle, a person or a dog: one quad each from the same records, laid on the ground and
 * pushed away from the sun by the thing's height. It stands in for a cast shadow: moving casters would make the sun's
 * shadow cascades redraw every frame, which the static city never needs. `stride`: texels a record (3 vehicles, 5
 * people and dogs). A person's or a dog's runs from its feet out along the sun's way, and is darkest at the feet: a
 * round patch pushed out whole lay apart from them, and on the beaches' open sand everyone seemed to float (22 Dec 2026).
 * `on`: the game's own things' (src/game/shade.ts), whose place and ground are measured. `listed`: its instances are a
 * list's (LISTED) and not a run of records.
 */
export function shadowMaterial(u: LifeUniforms, night: { value: number },
  stride: number, half: Float32Array, halfW: Float32Array, height: Float32Array, day = 0.5, on: Laying = STREET, listed = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLife: u.uLife, uRide: RIDE_AT, uAlpha: u.uAlpha, uLifeTime: u.uLifeTime, uSun: u.uSun, uNight: night, uDay: { value: day },
      uHalf: { value: half }, uHalfW: { value: halfW }, uHeight: { value: height } },
    vertexShader: /* glsl */ `
      ${READ}${listed ? LISTED : ''}
      uniform float uNight; uniform float uHalf[${N_MODEL}]; uniform float uHalfW[${N_MODEL}]; uniform float uHeight[${N_MODEL}];
      varying vec2 vQ; varying float vFade; varying vec2 vShape; varying vec2 vFeet;
      ${on.pars}
      void main() {${on.patch(stride === 3) || /* glsl */ `
        float base = ${listed ? 'listAt(aStart)' : `aStart + float(gl_InstanceID) * ${stride.toFixed(1)}`};
        vec4 a = lifeAt(base), b = lifeAt(base + 1.0);${stride === 3 ? '' : ' rideOf(a, b);'}
        ${stride === 3
    ? 'vec4 m = lifeAt(base + 2.0); int k = int(mod(floor(m.y / 8.0), 64.0)); vec2 hs = vec2(uHalfW[k], uHalf[k]); float hgt = uHeight[k]; float yaw = mix(a.w, b.w, uAlpha); vShape = vec2(0.72, 0.6);'
    : 'vec4 m = lifeAt(base + 3.0); bool dog = m.z < 0.0; vec2 hs = dog ? vec2(0.2, 0.45) * -m.z : vec2(0.34, 0.3) * m.z; float hgt = dog ? 0.5 : 1.7 * m.z; float yaw = mix(a.w, b.w, uAlpha); vShape = vec2(0.0, 0.75);'}
        // away from the sun, by the height: long when the sun is low (to a limit), nothing to speak of at noon
        vec2 away = -uSun.xz / max(length(uSun.xz), 1e-4) * min(hgt * sqrt(max(1.0 - uSun.y * uSun.y, 0.0)) / max(uSun.y, 0.25), hgt * 2.2) * 0.5 * (1.0 - uNight);
        ${stride === 3 ? `float c = cos(yaw), s = sin(yaw);
        vec2 q = position.xz * (hs + 0.25);
        vec2 w = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) + away;`
    : `float far = min(length(away), hgt * 0.75);
        vec2 dir = far > 0.02 ? normalize(away) : vec2(sin(yaw), cos(yaw)), q = position.xz * vec2(min(hs.x, hs.y) + 0.16, far * 0.8 + max(hs.x, hs.y) + 0.12);
        vec2 w = vec2(dir.y, -dir.x) * q.x + dir * (q.y + far * 0.8);`}
        vFeet = w;
        vec3 p = mix(a.xyz, b.xyz, uAlpha) + vec3(w.x, 0.03${stride === 3 ? ' + (floor(m.z) / 4000.0 - 0.5) * dot(w, vec2(s, c))' : ' + dot(lifeTilt(a.w), w)'}, w.y);
        vFade = 1.0;`}
        vQ = position.xz;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFade *= 1.0 - smoothstep(350.0, 800.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform float uDay;
      varying vec2 vQ; varying float vFade; varying vec2 vShape; varying vec2 vFeet;
      void main() {
        // a rounded box (vehicles) or an ellipse (people), soft at the edge
        vec2 d = abs(vQ);
        float r = vShape.x > 0.0 ? length(max(d - vShape.x, 0.0)) / (1.0 - vShape.x) : length(vQ);
        float a = 1.0 - smoothstep(vShape.x > 0.0 ? 0.0 : 0.25, 1.0, r);
        ${stride === 3 ? '' : 'a = max(a, 1.0 - smoothstep(0.08, 0.4, length(vFeet)));'}
        a *= mix(uDay, 0.22, uNight) * vFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
}

// ---- what another of the people's draws reads a person with (src/hair/street.ts: the hairstyles' cards on the people
// wearing them): the record's reading, the uniforms, the fragment side's street lamps, their skinning and the pose laid
// under the clip, so the hair goes exactly as the head it is on
export { READ as LIFE_READ, base as lifeBase, fragment as lifeFragment, skinGlsl as peopleSkinGlsl, POSE_GLSL as PEOPLE_POSE_GLSL, HEAD_JOINT as PEOPLE_HEAD_JOINT };
