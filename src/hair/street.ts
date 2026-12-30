// The street people's hair (Kobina, 19 Nov 2026: "bring it in as our new hair system, by default, wire the hairstyles
// into the NPCs. choose the lowest fidelity for now"): his hair project's styles (src/hair/vendor, copied as it is) at
// two levels of detail, full for the nearest few and light for the rest (Quality.hairFull; 20 Dec 2026: in a crowd the
// full hair was most of what the people cost), baked onto the street's heads by tools/hair/bake.ts (public/data/v1/npc/
// hair.bin and hair2.bin), drawn
// as his cards are and lit by his hair shading (render/glsl.ts hairBsdf, Marschner after Karis), under the game's sun,
// sky, shadows and street lamps.
//
// A style is a draw (src/npc/life.ts, groups B.hair + style): its cards instanced over the people who wear it within
// Quality.hairCards (the simulation's list, wasm/accra-sim out.rs H_HAIR: their records' first texels, four to a
// texel), each card riding its person's head bone, the pose laid under their clip and their face's head size, as the
// head itself does (src/npc/materials.ts: the same GLSL). Out to the range's last fifth the cards dissolve by a dither,
// so a head does not pop from hair to its tinted scalp. Under the cards, and wherever no card is drawn (the far level,
// beyond the range, under a cap or a load), the people's skin takes the hair's colour from the style's scalp map
// (people's material: `scalp`), as his head material paints it.
//
// Cost (perf-gate): a draw a style and level in view with someone wearing it (32 at most); a vertex the people's middle-level
// skinning with one bone (six texel fetches for the record and the list, six for the bone at two frames), two more for
// the face's head size; a pixel one fetch of the atlas (1024 square, 5.6 MB with its mipmaps) and his shading (three
// lobes and the scattering, a few dozen instructions a light). Triangles a head: 7,382 to
// 63,420 full (his level 0), 1,532 to 8,324 light (his level 2).
// Nothing on the CPU a frame.
import * as THREE from 'three';
import type { SharedUniforms } from '../render/materials';
import { LIFE_READ, PEOPLE_HEAD_JOINT, PEOPLE_POSE_GLSL, lifeBase, lifeFragment, peopleSkinGlsl, type LifeUniforms } from '../npc/materials';
import type { PeopleLook } from '../npc/assets';
import { HEAD_LMS, HEAD_TEXEL0, headGlsl } from '../npc/headMorph';
import { faceTexture } from '../npc/faces';
import { hairBsdf } from './vendor/render/glsl';
import { HAIR_SLOTS, HAIR_VERTEX, PACK_VERSION, type HairPackMeta } from './slots';
import { scalpCentres, scalpMaps, scalpUniforms, SCALP_GLSL, SKEL_FITS } from './scalp';

export interface StreetHair {
  meta: HairPackMeta;
  /** a style's cards, by slot (null: none baked) */
  geoms: (THREE.InstancedBufferGeometry | null)[];
  /** the same styles light (his level 2, hair2.bin): for everybody but the nearest Quality.hairFull */
  light: (THREE.InstancedBufferGeometry | null)[];
  /** his strand atlas: R alpha, G a strand's own number, B and A its direction (tools/hair/atlas.py) */
  atlas: THREE.Texture;
  /** the styles' scalp maps, one under another (SCALP_SIZE square each, a slot's row of them by slot) */
  scalp: THREE.DataTexture;
  bytes: number; download: number;
}

/** each style's roughness, softness (his: 0 glossy fibres, 1 matte coils), specular and scatter, by slot */
const looks = { value: Array.from({ length: HAIR_SLOTS }, () => new THREE.Vector4(0.32, 0.2, 0.5, 0.75)) };

/** Fetch and build the street's hairstyles, the full ones (`full`: Quality.hairFull over 0; hair.bin) and the light
 *  (hair2.bin): null where a pack is not there (the street then draws scalps alone).
 *  `bust`: a query the editor adds when it has baked them again (src/npc/life.ts reloadHair) */
export async function loadStreetHair(root: string, full: boolean, bust = ''): Promise<StreetHair | null> {
  const file = async (f: string) => { const r = await fetch(root + f + bust); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r; };
  const pack = async (n: string): Promise<[HairPackMeta, ArrayBuffer]> => Promise.all([file(n + '.json').then((r) => r.json() as Promise<HairPackMeta>), file(n + '.bin').then((r) => r.arrayBuffer())]);
  try {
    const [[meta, buf], big, img] = await Promise.all([
      pack('hair2'), full ? pack('hair') : null,
      fetch(root + 'hair_atlas.webp').then((r) => { if (!r.ok) throw new Error(`hair_atlas.webp: HTTP ${r.status}`); return r.blob(); }),
    ]);
    for (const m of big ? [meta, big[0]] : [meta]) if (m.v !== PACK_VERSION || m.vertex !== HAIR_VERTEX) throw new Error(`the hair pack is version ${m.v}, the game reads ${PACK_VERSION}`);
    const bmp = await createImageBitmap(img, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const atlas = new THREE.Texture(bmp);
    atlas.colorSpace = THREE.NoColorSpace;
    atlas.flipY = false;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;
    atlas.anisotropy = 4;
    atlas.needsUpdate = true;
    let bytes = Math.round((bmp.width * bmp.height * 4 * 4) / 3);
    const styles = (meta: HairPackMeta, buf: ArrayBuffer): (THREE.InstancedBufferGeometry | null)[] => {
    const geoms: (THREE.InstancedBufferGeometry | null)[] = Array(HAIR_SLOTS).fill(null);
    for (const s of meta.slots) {
      const vc = s.vertices;
      let o = s.vbyte!;
      const take = <T extends ArrayBufferView>(make: (b: ArrayBuffer, at: number, n: number) => T, n: number, size: number): T => { const a = make(buf, o, n); o += vc * size; return a; };
      const pos = take((b, at, n) => new Float32Array(b, at, n), vc * 3, 12);
      const nrm = take((b, at, n) => new Int8Array(b, at, n), vc * 4, 4);
      const tan = take((b, at, n) => new Int8Array(b, at, n), vc * 4, 4);
      const uv = take((b, at, n) => new Uint16Array(b, at, n), vc * 2, 4);
      const data = take((b, at, n) => new Uint8Array(b, at, n), vc * 4, 4);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const hN = new THREE.BufferAttribute(nrm, 4, true);
      g.setAttribute('hN', hN);
      // (and as three's normal, the same buffer: without one three shades the mesh flat, its normals from the pixels)
      g.setAttribute('normal', hN);
      g.setAttribute('hT', new THREE.BufferAttribute(tan, 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
      g.setAttribute('hD', new THREE.BufferAttribute(data, 4, true));
      g.setIndex(new THREE.BufferAttribute(s.wide ? new Uint32Array(buf, s.ibyte!, s.indices) : new Uint16Array(buf, s.ibyte!, s.indices), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 1);
      g.instanceCount = 0;
      geoms[s.slot] = g;
      bytes += vc * HAIR_VERTEX + s.indices * (s.wide ? 4 : 2);
      looks.value[s.slot].set(s.roughness, s.softness, 0.5, 0.75);
    }
    return geoms;
    };
    const light = styles(meta, buf), geoms = big ? styles(big[0], big[1]) : light.map(() => null);
    const n = meta.scalp.size;
    const scalp = new THREE.DataTexture(new Uint8Array(n * n * HAIR_SLOTS), n, n * HAIR_SLOTS, THREE.RedFormat, THREE.UnsignedByteType);
    meta.slots.forEach((s, k) => (scalp.image.data as Uint8Array).set(new Uint8Array(buf, meta.scalp.byte + k * n * n, n * n), s.slot * n * n));
    scalp.minFilter = scalp.magFilter = THREE.LinearFilter;
    scalp.generateMipmaps = false;
    scalp.needsUpdate = true;
    bytes += n * n * HAIR_SLOTS;
    scalpCentres.value[0].fromArray(meta.heads.m.centre);
    scalpCentres.value[1].fromArray(meta.heads.f.centre);
    // (the people's heads take their hair's colour from these from now on: src/hair/scalp.ts)
    scalpMaps.value = scalp;
    return { meta, geoms, light, atlas, scalp, bytes, download: buf.byteLength + (big?.[1].byteLength ?? 0) + img.size };
  } catch (e) {
    console.warn(`street hair: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** The cards' material, one for every style (a person's style picks its look): `look` as the people's (the clips'
 *  rows, the face library's head shapes where drawn), `reach` the range's end and where the dissolve starts (m). */
export function hairMaterial(u: LifeUniforms, shared: SharedUniforms, anim: THREE.Texture, look: PeopleLook, hair: StreetHair, reach: number): THREE.Material {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  // (alpha to coverage: an anti-aliased edge where the scene buffer has samples, a sharp cut where it has not, which
  // the post chain's FXAA then smooths; one pass, depth written, no sorting)
  mat.alphaToCoverage = true;
  const heads = look.heads;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lifeBase(u, shared, {
      ...scalpUniforms(), uAnim: { value: anim }, uHairAtlas: { value: hair.atlas }, uHairLook: looks,
      uHairReach: { value: new THREE.Vector2(reach, reach * 0.8) },
      // (the faces' numbers: the people's own texture, src/npc/faces.ts)
      ...(heads ? { uFaceTex: { value: faceTexture() } } : {}),
    }));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${LIFE_READ}
        ${SCALP_GLSL}
        ${heads ? headGlsl(heads) : ''}
        attribute vec4 hN; attribute vec4 hT; attribute vec4 hD;
        uniform highp sampler2D uAnim;
        uniform vec2 uHairReach;
        varying vec3 vLCol; varying vec3 vLMat; varying vec3 vLWorld;
        varying vec4 vHD; varying vec3 vHT; varying vec2 vHUv; varying vec3 vHLook; varying float vHFade;
        // (the head bone alone, all of it: what the people's skinning and pose read as the vertex's bones)
        vec4 aSI = vec4(4.0, 4.0, 4.0, 4.0), aSW = vec4(1.0, 0.0, 0.0, 0.0);
        ${peopleSkinGlsl(look.frames, 1, look.animW ?? 0, null, false, look.legsAt ?? 0)}
        ${PEOPLE_POSE_GLSL.replace('POSE_BLEND', 'return layerBone(si.x, yaw, pitch, roll, lean, brace);')}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        // this instance's person: the style's list holds their record's first texel, four to a texel
        float lI = float(gl_InstanceID), lI4 = floor(lI * 0.25);
        vec4 lIx = lifeAt(aStart + lI4);
        float lQ = lI - lI4 * 4.0;
        float lBase = lQ < 0.5 ? lIx.x : lQ < 1.5 ? lIx.y : lQ < 2.5 ? lIx.z : lIx.w;
        vec4 lA = lifeAt(lBase), lB = lifeAt(lBase + 1.0), lC = lifeAt(lBase + 2.0), lD = lifeAt(lBase + 3.0), lF = lifeAt(lBase + 5.0);
        rideOf(lA, lB);
        lC = legsOf(lC);
        float lLook = lD.y;
        int lFi = int(min(mod(lLook, 32.0), 15.0));
        vec3 lG = mix(lA.xyz, lB.xyz, uAlpha);
        // (dissolved out over the range's last fifth: the cards go a pixel at a time, not at once)
        vHFade = 1.0 - smoothstep(uHairReach.y, uHairReach.x, distance((modelMatrix * vec4(lG, 1.0)).xyz, cameraPosition));
        mat4 lSk = skin(lC, lD);
        float lCode = floor((lF.w + 1.0) * 0.5);
        vec3 lGaze = gazeOf(lD, uAlpha);
        mat4 lPose = lCode > 0.5 || lGaze != vec3(0.0) ? poseLayer(lCode, lGaze, aSI, aSW) : mat4(1.0);
        float lYaw = mix(lA.w, lB.w, uAlpha);
        float lCs = cos(lYaw), lSn = sin(lYaw);
        // (a person built here, on the rig: the style's head fitted to theirs, src/hair/scalp.ts; a child's head grown about
        // its joint as their head is, materials.ts)
        // (an Adam person: the style's head fitted to their body's, scalp.ts skelFits, each card kept at its height over
        // their scalp, skelOnto (a woman's styles are the upper eight); nothing of the Sketchfab heads')
        int lSkel = int(min(floor((lC.x + 0.5) / ${look.frames.toFixed(1)}), ${(SKEL_FITS - 1).toFixed(1)}));
        bool lBuilt = lSkel == 0, lDm = skelOwnHead(lSkel);
        vec3 lPos = lBuilt ? scalpUnfit(position, lFi > 7) : lDm ? skelUnfit(skelOnto(position, lSkel, mod(floor(lLook / 32.0), 16.0) > 7.5), lSkel) : position;
        if (lBuilt && mod(floor(lF.y / 256.0), 2.0) > 0.5) {
          const vec3 lHj = vec3(${PEOPLE_HEAD_JOINT.map((x) => x.toFixed(4)).join(', ')});
          lPos = lHj + (lPos - lHj) * clamp(1.0 + (0.9 - lD.z) * 1.25, 1.0, 1.4);
        }${heads ? /* glsl */ `
        if (!lBuilt && !lDm) {
          // the head in its face's size (headMorph.ts: wider from the middle, taller from the chin, a taller forehead),
          // which the hair on it goes with; above the crown it goes up with the crown
          bool lW = lFi > 7;
          int lb = lW ? ${HEAD_LMS} : 0;
          vec4 L0 = HEAD_LM[lb], L3 = HEAD_LM[lb + 3], L4 = HEAD_LM[lb + 4];
          vec4 Q0 = faceAt(lFi, ${HEAD_TEXEL0}), Q7 = faceAt(lFi, ${HEAD_TEXEL0 + 7});
          float top = L4.w, yMe = L3.z, yBr = L0.x + 0.016;
          lPos.x += (Q0.x - 1.0) * lPos.x;
          lPos.y += (Q0.y - 1.0) * max(min(position.y, top) - yMe, 0.0) + (Q7.x - 1.0) * clamp(position.y - yBr, 0.0, top - yBr);
        }` : ''}
        mat3 lM3 = mat3(lSk) * mat3(lPose);
        vec3 objectNormal = turnY(safeN(lM3 * hN.xyz), lCs, lSn);
        vHT = normalMatrix * turnY(lM3 * hT.xyz, lCs, lSn);`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = turnY((lSk * (lPose * vec4(lPos, 1.0))).xyz * lD.z, lCs, lSn) + lG;
        vHD = hD; vHUv = uv;
        // (the style, the person's hair colour, what the vertex is: hN.w)
        vHLook = vec3(mod(floor(lLook / 32.0), 16.0), floor(lLook / 4194304.0), hN.w * 127.0);
        vLCol = vec3(0.0); vLMat = vec3(0.8, gRide * 0.8, 0.0);
        vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    // his shading in place of the standard one for each light (three's direct lights are in view space, as the normal,
    // the view and the strand's direction are here), with the shadow three has put on the light's colour
    const bsdf = hairBsdf.replace('uniform float uSoftness;', 'float uSoftness;');
    lifeFragment(sh, /* glsl */ `
      uniform sampler2D uHairAtlas;
      uniform vec3 uHairBase[4];
      uniform vec4 uHairGrey;
      uniform vec4 uHairLook[${HAIR_SLOTS}];
      varying vec4 vHD; varying vec3 vHT; varying vec2 vHUv; varying vec3 vHLook; varying float vHFade;
      float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }
      ${bsdf}
      vec3 hT_; vec3 hBase_; vec4 hLk_; float hOcc_;
      // (the game's lamps set it: src/render/lights/glsl.ts)
      float hLamp_ = 1.0;
      #define LL_HAIR hLamp_
      float hHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`, /* glsl */ `
      {
        vec4 hA = texture2D(uHairAtlas, vHUv);
        float hKind = vHLook.z;
        bool hBody = hKind > 2.5;
        // (the mipmaps' alpha thins with distance: given back, as his material does; the derivatives outside a branch)
        vec2 hdx = dFdx(vHUv * 1024.0), hdy = dFdy(vHUv * 1024.0);
        float hMip = max(0.0, 0.5 * log2(max(dot(hdx, hdx), dot(hdy, hdy))));
        float hAlpha = hA.r * (1.0 + hMip * 0.25) * smoothstep(0.0, 0.14, vHD.x);
        // (short hair's card shows a part of a lock: its sides fade rather than end at a straight cut. His short hair is
        // all blended; drawn in one pass here, it is cut lower)
        bool hShort = hKind > 0.5 && hKind < 1.5;
        hAlpha *= hShort ? smoothstep(0.0, 0.16, vHD.w) * smoothstep(1.0, 0.84, vHD.w) : 1.0;
        float hCut = hShort ? 0.32 : 0.5, hW = fwidth(hAlpha);
        hAlpha = hBody ? 1.0 : (hAlpha - hCut) / max(hW, 1e-4) + 0.5;
        // (an afro's body ends on the hair's outline where it lies on the scalp: the bake's share kept, vHD.w)
        if (hAlpha <= 0.0 || hHash(gl_FragCoord.xy) > vHFade || (hBody && vHD.w < 0.5)) discard;
        diffuseColor.a = clamp(hAlpha, 0.0, 1.0);
        // the fibre's colour: the person's (one of four), a strand's own share of it, unpigmented strands, lighter tips
        float hId = hBody ? fract(vHD.y * 13.7) : hA.g;
        int hc = int(clamp(vHLook.y, 0.0, 3.0) + 0.5);
        hLk_ = uHairLook[int(vHLook.x + 0.5)];
        vec3 hb = uHairBase[hc] * mix(0.72, 1.22, hId);
        // (grey: each strand its own share of it, from none to all, so a grey head is greys and not black and white
        // strands; where a pixel holds several strands, their mean. 6 Dec 2026: a strand wholly white or wholly black
        // read as salt on an Adam's bun at a metre)
        float hGr = clamp((uHairGrey[hc] - fract(hId * 7.137 + 0.31)) * 2.5 + 0.5, 0.0, 1.0);
        hGr = mix(hGr, uHairGrey[hc], clamp(hMip * 0.5, 0.0, 1.0)) * step(0.001, uHairGrey[hc]);
        hb = mix(hb, vec3(0.6, 0.58, 0.55), hGr);
        hb = mix(hb, pow(hb, vec3(0.85)), vHD.x);
        hBase_ = clamp(hb, 0.0005, 0.98);
        // (an afro's body: the roots and hollows dark, seen through the coat on it)
        if (hBody) hBase_ *= 0.62 * clamp(1.3 * vHD.z - 0.3, 0.15, 1.0);
        hOcc_ = mix(0.5, 1.0, vHD.z);
        // ambient: the hair mass's colour under the sky (his: base^0.75 x 0.7), occluded
        diffuseColor.rgb = pow(hBase_, vec3(0.75)) * 0.7 * mix(1.0, vHD.z, 0.8);
      }`);
    sh.fragmentShader = sh.fragmentShader
      // the volume normal: both faces of a card shade as one mass of hair (not turned to the side seen), rounder across
      // the card; the strand's direction bent by the atlas's flow and a strand's own tilt
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = normalize(vNormal);
        {
          vec4 hA2 = texture2D(uHairAtlas, vHUv);
          vec3 T0 = vHLook.z > 2.5 ? normalize(normal * 0.8 + vHT * 0.35 + 1e-4) : normalize(vHT + 1e-5);
          vec3 B = normalize(cross(normal, T0) + 1e-5);
          vec2 fd = hA2.ba * 2.0 - 1.0;
          vec3 T = vHLook.z > 2.5 ? T0 : normalize(T0 * max(fd.y, 0.05) + B * fd.x);
          T = normalize(T + normal * ((hA2.g - 0.5) * 0.55 + (vHD.y - 0.5) * 0.12));
          if (vHLook.z < 2.5) normal = normalize(normal + B * (vHD.w - 0.5) * 0.25);
          hT_ = T;
        }
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_pars_fragment>', /* glsl */ `#include <lights_physical_pars_fragment>
        #undef RE_Direct
        #define RE_Direct RE_Direct_Hair
        void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          uSoftness = hLk_.y;
          vec3 S = hairShading(directLight.direction, geometryViewDir, hT_, geometryNormal, hBase_, hLk_.x, hLk_.z, hLk_.w, 1.0, 0.0);
          // (not through the head: src/human/hair/draw.ts)
          reflectedLight.directDiffuse += S * directLight.color * hOcc_ * hLamp_ * smoothstep(-0.45, 0.1, dot(geometryNormal, directLight.direction));
        }`)
      // (hair does not mirror the sky as a smooth surface does: its sheen is the lights' lobes above)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n        material.specularColor *= 0.12; material.specularColorBlended *= 0.12; material.specularF90 *= 0.12;');
  };
  mat.customProgramCacheKey = () => `street-hair1-${heads ? 1 : 0}-${look.animW ?? 0}-${look.frames}`;
  return mat;
}
