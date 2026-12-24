// The goods within arm's reach (Quality.tradeClose; High and Ultra): clear plastic and what is in it, close enough to read a
// label (Kobina, 20 Dec 2026: "the bottles don't look like bottles ... the sachet water ... not like water in transparent
// plastic. we should have chilled (refrigerated) option at various degrees"). The meshes and pictures are
// tools/trade/hawkers/close.py's. What stands here and not in trade.ts's glass: the light that comes through a full bottle or
// a pillow of water is bent by it, so a pixel works out where its view goes in, how far it runs in the drink and which way it
// leaves, and takes the sky or the ground from there; the drink dims it by its own colour over that length; a cloudy drink
// gives back light of its own; the sun shines through. The label or the print is ink on that wall, and on a cold one water
// stands over both.
//
// How cold (2 bits of the instance's number, 8192 and up): 0 as warm as the day, 1 cool, a breath of mist; 2 cold, beaded,
// some run down; 3 from the bottom of the ice chest: beads, frost, the core gone cloudy.
//
// One draw a mesh; its triangles come lowest and innermost first, depth is written, so nothing is sorted at run time.
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';

interface Maps { albedo: THREE.Texture; normal: THREE.Texture | null; orm: THREE.Texture | null }

/** the beads' layer in the close pictures */
const WET = 3;

const BODY = /* glsl */ `
        // ---- what is behind a point of the skin, bent through it
        vec3 tcSky(vec3 d, float rough) {   // d in the world
          #ifdef USE_ENVMAP
            #ifdef ENVMAP_TYPE_CUBE_UV
              vec3 c = textureCubeUV(envMap, envMapRotation * d, rough).rgb * envMapIntensity;
            #else
              vec3 c = vec3(0.6);
            #endif
          #else
            vec3 c = vec3(0.6);
          #endif
          return c;
        }`;

export function closeClearMaterial(shared: SharedUniforms, maps: Maps, carry?: { pars: string; place: string; uniforms: Record<string, { value: unknown }> }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.FrontSide, transparent: true, depthWrite: true });
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uAlb: { value: maps.albedo }, uNrm: { value: maps.normal }, uNight: shared.uNight }, streetLightUniforms(shared), carry?.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aA;      // layer, what (0 a bottle, 1 a sachet) + 2 x its own number, thickness (0.1 m / 255), murk
        attribute vec4 aCol;    // what light is left after 5 cm of it (sRGB), alpha: how open it lies (0..127), + 128 dry
        attribute vec2 aDrop;   // its place on the wet skin, 0..16 tiles of beads
        attribute vec4 aInst;   // the stand's: trade.ts; w's bits 13 and 14 how cold
        varying vec2 vUvT; varying vec2 vDrop; varying vec3 vCol; varying vec3 vPW; varying vec3 vNW; varying float vThick; varying float vOpen;
        flat varying vec4 vA; flat varying float vDry; flat varying float vCold;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int trW = int(abs(aInst.w) + 0.5);
        float tcOwn = floor(aA.y / 2.0) / 127.0, trA = floor(aCol.a * 255.0 + 0.5);
        vDry = trA > 127.5 ? 1.0 : 0.0; vOpen = (trA - 128.0 * vDry) / 127.0;
        vA = vec4(aA.x, mod(aA.y, 2.0), tcOwn, aA.w / 255.0); vThick = aA.z / 2550.0;
        // (one of a basin colder than the next: they went in at different times)
        float tcLv = float((trW >> 13) & 3);
        vCold = tcLv < 0.5 ? 0.0 : clamp(tcLv / 3.0 + (fract(tcOwn * 7.31 + float((trW >> 6) & 63) * 0.618) - 0.5) * 0.26, 0.08, 1.0);
        vUvT = uv; vDrop = aDrop * 16.0; vCol = pow(aCol.rgb, vec3(2.2));
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vNW = normalize(mat3(modelMatrix * instanceMatrix) * normal);`)
      ;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb, uNrm;
        uniform float uNight;
        varying vec2 vUvT; varying vec2 vDrop; varying vec3 vCol; varying vec3 vPW; varying vec3 vNW; varying float vThick; varying float vOpen;
        flat varying vec4 vA; flat varying float vDry; flat varying float vCold;
        vec4 tcInk = vec4(0.0); vec3 tcWall = vec3(0.0, 1.0, 0.0); float tcBead = 0.0, tcFrost = 0.0, tcMist = 0.0;
        // a picture's normal laid on a surface by the derivatives
        vec3 tcBump(vec3 n, vec2 uv, vec2 xy) {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, n), q0p = cross(n, q0);
          vec2 dx = dFdx(uv), dy = dFdy(uv);
          vec3 T = q1p * dx.x + q0p * dy.x, B = -(q1p * dx.y + q0p * dy.y);
          float s = max(dot(T, T), dot(B, B));
          return s > 0.0 ? normalize((T * xy.x + B * xy.y) * inversesqrt(s) + n * sqrt(max(0.05, 1.0 - dot(xy, xy)))) : n;
        }
        ${STREETLIGHT_GLSL}`)
      .replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${BODY}`)
      .replace('#include <map_fragment>', `
        tcInk = texture(uAlb, vec3(vUvT, vA.x));
        diffuseColor = vec4(0.0, 0.0, 0.0, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        tcWall = tcBump(normal, vUvT, texture(uNrm, vec3(vUvT, vA.x)).xy * 2.0 - 1.0);
        normal = tcWall;
        vec4 tcW = texture(uAlb, vec3(vDrop, ${WET}.0)), tcN = texture(uNrm, vec3(vDrop, ${WET}.0));
        // (the drink's own face inside the bottle has one place on the skin for all of it: nothing gathers there)
        float tcFoot = max(length(dFdx(vDrop)), length(dFdy(vDrop))), tcSkin = step(1e-7, tcFoot);
        if (vCold > 0.02) {
          // (more of them the colder it is: each bead has its own moment; a track that ran is wiped clear, its drop at its foot)
          float born = smoothstep(tcW.r - 0.02, tcW.r + 0.05, vCold * 0.84);
          tcBead = born * smoothstep(0.08, 0.42, tcN.b);
          float ran = smoothstep(1.0 - tcW.b, 1.04 - tcW.b, vCold) * step(0.05, tcW.b);
          // (a bead smaller than a pixel is a part of the mist)
          float tcFine = 1.0 - smoothstep(0.0025, 0.0080, tcFoot);
          tcBead *= tcFine * tcSkin;
          tcMist = tcSkin * smoothstep(0.12, 0.80, vCold) * (1.0 - 0.45 * smoothstep(0.75, 1.0, vCold)) * (1.0 - 0.85 * ran) * (0.75 + 0.5 * tcW.g);
          tcFrost = tcSkin * smoothstep(0.74, 1.0, vCold) * smoothstep(0.30, 0.95, tcW.g) * (1.0 - 0.7 * ran);
          tcBead *= 1.0 - 0.6 * tcFrost;
          normal = normalize(mix(normal, tcBump(tcWall, vDrop, tcN.xy * 2.0 - 1.0), tcBead));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.08;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      // (the skin's gloss: film and plastic near a mirror, mist and frost not, a bead of water one)
      .replace('#include <lights_physical_fragment>', `
        roughnessFactor = mix(mix(tcInk.a > 0.5 && vA.y < 0.5 ? 0.24 : 0.10, 0.62, max(tcMist * 0.75, tcFrost)), 0.05, tcBead);
        #include <lights_physical_fragment>
        // (a white card, for the lamps' light on it below: what three makes of its diffuse light is used for nothing else)
        material.diffuseContribution = vec3(1.0);`)
      // (the local lights' loop is laid into this chunk, src/render/lights/glsl.ts: what it adds to the sun's is theirs)
      .replace('#include <lights_fragment_end>', 'vec3 tcLamps = reflectedLight.directDiffuse;\n#include <lights_fragment_end>\ntcLamps = reflectedLight.directDiffuse - tcLamps;')
      .replace('#include <opaque_fragment>', `
        {
          vec3 V = normalize((vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz), N = normalize((vec4(tcWall, 0.0) * viewMatrix).xyz);
          vec3 Nb = normalize((vec4(normal, 0.0) * viewMatrix).xyz), Ns = normalize(vNW);
          if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));
          // the sun as three left it: the last light, its shadow in its colour
          vec3 sun = vec3(0.0), sunDir = vec3(0.0, 1.0, 0.0);
          #if NUM_DIR_LIGHTS > 0 || NUM_SUN_LIGHTS > 0
            sun = directLight.color; sunDir = normalize((vec4(directLight.direction, 0.0) * viewMatrix).xyz);
          #endif
          float open = 0.25 + 0.75 * vOpen;
          vec3 sky = (tcSky(Ns, 1.0) * 0.7 + tcSky(vec3(0.0, 1.0, 0.0), 1.0) * 0.3) * open;
          float nl = dot(N, sunDir), wrap = max(0.0, nl * 0.65 + 0.35);
          vec3 lit = sun * max(nl, 0.0) * 0.3183 + sky;                       // what a white card here would give back
          // ---- through it
          vec3 go = refract(-V, N, 0.75), away; float len;
          if (vA.y < 0.5) {
            // a round bottle, its axis up: across it to the far wall
            vec3 U = vec3(0.0, 1.0, 0.0);
            vec3 nh = normalize(Ns - U * Ns.y + vec3(1e-4, 0.0, 0.0)), h = go - U * go.y;
            float hl = max(length(h), 0.08);
            h /= hl;
            float chord = 2.0 * vThick * max(0.04, -dot(h, nh));
            len = min(chord / hl, 0.16);
            away = normalize(nh * vThick + h * chord);
          } else {
            len = vThick / max(0.35, -dot(go, Ns));
            away = -normalize(mix(Ns, N, 0.6));
          }
          if (dot(go, away) < 0.0) away = -away;
          vec3 far = refract(go, -away, 1.33);
          if (dot(far, far) < 0.01) far = reflect(go, -away);
          vec3 T = pow(max(vCol, vec3(1e-3)), vec3(len / 0.05));
          float murk = vA.w;
          // (frozen through: the core goes white first)
          float ice = smoothstep(0.84, 1.0, vCold) * smoothstep(0.010, 0.050, len) * 0.42;
          // what a ray meets: the sky, or below the horizon the lit ground and the goods about (the sky's own map is dark there)
          vec3 earth = vec3(0.34, 0.30, 0.25) * (sun * 0.3183 * max(sunDir.y, 0.0) * 0.7 + sky);
          vec3 behind = mix(earth, tcSky(far, 0.12) * open, smoothstep(-0.22, 0.12, far.y));
          behind += sun * (pow(max(dot(far, sunDir), 0.0), 28.0) * 0.55 + pow(max(dot(go, sunDir), 0.0), 5.0) * 0.10);
          // a cloudy drink: light let in on the sun's side comes out all round, dyed
          vec3 own = mix(vCol, vec3(1.0), 0.04);
          vec3 cloud = own * (sun * 0.3183 * (wrap + 0.25 * max(-nl, 0.0)) + sky * 0.95);
          vec3 drink = mix(behind * T, cloud, murk);
          drink = mix(drink, vec3(0.86, 0.92, 0.96) * (sun * 0.3183 * wrap + sky), ice);
          float nv = clamp(dot(N, V), 0.0, 1.0), rim = pow(1.0 - nv, 3.0);
          // how much of what truly lies behind it shows: through a flat pillow of water most, through a round bottle its middle
          float see = (1.0 - murk) * (1.0 - ice) * min(T.r, min(T.g, T.b)) * (vA.y < 0.5 ? 0.62 * smoothstep(0.1, 0.9, nv) : 0.72 * smoothstep(0.15, 0.8, nv));
          float a = 1.0 - see;
          if (vDry > 0.5) { drink = mix(sky * 0.6, behind, 0.5); a = 0.10 + 0.55 * rim; }
          vec3 c = drink * a;
          // (its edge, where the light is bent right round and little of it comes: the line that draws clear plastic)
          c *= 1.0 - (vA.y < 0.5 ? 0.42 : 0.25) * smoothstep(0.50, 0.92, 1.0 - nv) * (1.0 - murk * 0.6);
          // ---- ink on the wall; on film a little light comes through it
          vec3 ink = tcInk.rgb * (lit + (vA.y > 0.5 ? (sun * 0.3183 * max(-nl, 0.0) + sky * 0.2) * 0.5 : vec3(0.0)));
          float ia = smoothstep(0.02, 0.98, tcInk.a) * (vA.y > 0.5 ? 0.93 : 1.0);
          c = mix(c, ink, ia); a = mix(a, 1.0, ia);
          // ---- the cold on it: mist, frost, beads (each a lens: the sky low in it, the ground high)
          vec3 white = sun * 0.3183 * wrap + sky;
          float veil = tcMist * 0.085 * (0.6 + 0.4 * rim) * (1.0 - tcBead);
          c = mix(c, vec3(0.93, 0.96, 1.0) * white, veil); a = mix(a, 1.0, veil);
          // (thinner where it lies on print, so a frozen one still says what it is)
          float fr = tcFrost * 0.32 * (1.0 - 0.5 * tcBead) * (1.0 - 0.45 * ia);
          c = mix(c, vec3(0.94, 0.97, 1.0) * white, fr); a = mix(a, 1.0, fr);
          if (tcBead > 0.0) {
            // (a lens on the wall: dark on the side the light comes from, bright on the other, the same on the whole)
            float turn = clamp(dot(Nb - N, normalize(sunDir + vec3(0.0, 0.6, 0.0))), -0.9, 0.9);
            vec3 lens = refract(-V, Nb, 0.75);
            vec3 drop = (c * 0.88 + 0.12 * mix(earth, tcSky(lens, 0.2) * open, smoothstep(-0.3, 0.2, lens.y))) * (1.04 - mix(0.55, 0.30, murk) * turn);
            drop += sun * pow(max(dot(lens, sunDir), 0.0), 6.0) * 0.10;
            c = mix(c, drop, tcBead); a += 0.12 * (1.0 - a) * tcBead;
          }
          // (water takes the plastic's grey, a deep red drink little of it: it would be chalk)
          float pale = min(own.r, min(own.g, own.b)) / max(own.r, max(own.g, own.b));
          vec3 card = mix(mix(own, vec3(0.5), 0.05 + 0.25 * pale) * a, tcInk.rgb, ia);
          if (uNight > 0.0) c += uNight * streetLit(card, streetLight(vPW)) * 0.5;
          // (a bar's bulb, a street lamp, a car's beam: without this what is in a bottle was black at night, 22 Dec 2026)
          c += card * tcLamps;
          // the shine on its skin, as three has it; less down among the others
          // (the drink's own level face is under the bottle's shoulder, which spreads the sun before it gets there: no mirror)
          vec3 shine = reflectedLight.directSpecular * mix(0.06, 1.0, tcSkin) + reflectedLight.indirectSpecular * open;
          outgoingLight = c + shine;
          diffuseColor.a = clamp(a + max(shine.r, max(shine.g, shine.b)) * 0.5, 0.0, 1.0);
        }
        #include <opaque_fragment>`);
    if (carry) {
      sh.vertexShader = sh.vertexShader
        .replace('attribute vec4 aInst;   // the', `${carry.pars}\n        // in place of the instance's: the`)
        .replace('#include <beginnormal_vertex>', `${carry.place}\n        vec3 objectNormal = turnY(normal, cyCs, cySn);`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n        vec4 aInst = cyInst;')
        .replace('vUvT = uv;', 'vUvT = uv; transformed = cyGone ? vec3(0.0) : turnY(transformed * cySize, cyCs, cySn) + cyAt;')
        .replace('modelMatrix * instanceMatrix * vec4', 'modelMatrix * vec4')
        .replace('mat3(modelMatrix * instanceMatrix) * normal', 'mat3(modelMatrix) * objectNormal');
    }
  };
  m.customProgramCacheKey = () => `tradeClose${carry ? 'H' : ''}`;
  return m;
}
