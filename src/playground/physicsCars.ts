// The game's own vehicles over the weights the materials page strikes with (src/playground/physics.tsx): the same models the street
// draws near by (vehicles0g.bin), in plain paint, glass and rubber, one drawn for each kind of weight. The weight under it is a box
// with four wheels: how the game's cars themselves are dented and driven is theirs, and stays theirs when this is wired in.
import * as THREE from 'three';
import { DATA_ROOT } from '../data/manifest';
import type { LodRec } from '../npc/assets';
import type { Call } from '../matter/doc';
import { matterUniforms } from '../matter/material';
import { built, loadShore } from '../shore/kernel';

/** which model stands for which vehicle, and its paint */
const MODEL: Record<string, [name: string, paint: number]> = { saloon: ['lp-bmw-m3-e46', 0x8f9aa0], car: ['lp-vw-golf-gti', 0x7c2f2a], trotro: ['lp-sprinter-minibus', 0xdedad0], tipper: ['lp-rubbish-truck', 0xb98421], okada: ['lp-moto-standard', 0x8a1717] };
interface Pack { models: { name: string; g?: LodRec }[]; vertex0: number; atlas: { file: string } }
let pack: Promise<Pack> | null = null, atlas: Promise<THREE.Texture> | null = null;
const made = new Map<string, Promise<THREE.Mesh | null>>();

/** a surface that shows what was done to it: paint scraped to its primer and grey where the metal was moved, a windscreen crazed, a
 *  broken window gone, a broken lamp dark. `how`: 0 paint, 1 glass, 2 the rest */
function hurtable(m: THREE.MeshStandardMaterial, how: number): THREE.Material {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGrain = matterUniforms.uGrain;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 hurt; varying vec2 vHurt; varying vec3 vHp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHurt = hurt * vec2(1.0, 255.0); vHp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; varying vec2 vHurt; varying vec3 vHp; float hurtRough;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        hurtRough = 0.0;
        if (vHurt.y > 1.5 && vHurt.y < 2.5) discard;
        if (vHurt.y > 0.5 && vHurt.y < 1.5) diffuseColor.rgb *= 0.16;
        if (vHurt.x > 0.02) {
          vec4 g = texture2D(uGrain, vHp.zy * 0.83 + vHp.x * 0.37), h = texture2D(uGrain, vec2(vHp.z * 0.41, vHp.y * 5.3 + vHp.x * 3.1));
          ${how === 0 ? 'float s = smoothstep(0.5, 0.66, min(vHurt.x, 0.7) * 0.34 + g.r * 0.26 + h.r * 0.34); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.24, 0.23, 0.22), vec3(0.09, 0.08, 0.075), g.b), s * 0.7); hurtRough = s * 0.5 + 0.12;'
        : how === 1 ? 'vec2 q = vec2(vHp.z, vHp.y + vHp.x * 0.5) * 15.0 + (g.rg - 0.5) * 2.6, c = floor(q); float a = 9.0, b = 9.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 k = c + vec2(i, j), o = fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))) * 43758.5); float d = length(k + o - q); if (d < a) { b = a; a = d; } else b = min(b, d); } float l = (1.0 - smoothstep(0.0, 0.05, b - a)) * smoothstep(0.3, 0.6, h.g + vHurt.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.68), l * 0.75 * smoothstep(0.02, 0.12, vHurt.x)); hurtRough = l * 0.5;'
        : 'diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.1, 0.6, vHurt.x) * g.r;'}
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + hurtRough);');
  };
  m.customProgramCacheKey = () => `hurt${how}`;
  return m;
}

async function make(id: string, kind: number, call: Call): Promise<THREE.Mesh | null> {
  const m = MODEL[id];
  if (!m) return null;
  const json = await (pack ??= fetch(`${DATA_ROOT}npc/vehicles.json`).then((r) => r.json() as Promise<Pack>)), slot = json.models.findIndex((x) => x.name === m[0]), L = json.models[slot]?.g;
  if (!L) return null;
  const [{ carArrays, carKernel }] = await Promise.all([import('../npc/carLevels'), loadShore()]);
  const size = json.vertex0, ni = L.ni!, from = Math.min(L.v, L.i), to = Math.max(L.v + L.nv * size, L.i + ni * (L.i32 ? 4 : 2));
  const r = await fetch(`${DATA_ROOT}npc/vehicles0g.bin`, { headers: { Range: `bytes=${from}-${to - 1}` } }), b = await r.arrayBuffer(), at = r.status === 206 ? from : 0;
  const v = carArrays(await carKernel(), b, [{ L: { ...L, v: L.v - at, i: L.i - at }, slot }], size, 0), n = v.pm.length / 2, withs = new Float32Array(n * 5), nrm = new Float32Array(n * 3), part = new Uint8Array(n), idx = Uint32Array.from(v.idx), of = new Uint8Array(idx.length / 3);
  // (what of it is paint, glass, metal, a colour of its own, or on the atlas)
  let who = n; if (id === 'okada') for (let i = 0; i < n; i++) { const p = v.pm[i * 2] % 32; if (p > 15 && p < 20) { who = i; break; } }
  const group = (i: number): number => { if (i >= who) return 5; const p = v.pm[i * 2] % 32; return p === 1 || p === 24 ? 0 : p === 3 ? 1 : p === 2 ? 2 : v.uv && (v.uv[i * 2] || v.uv[i * 2 + 1]) ? 4 : 3; };
  for (let i = 0; i < n; i++) {
    part[i] = i < who ? v.pm[i * 2] : 127;
    for (let k = 0; k < 3; k++) { withs[i * 5 + k] = (v.col[i * 4 + k] / 255) ** 2.2; nrm[i * 3 + k] = v.nrm[i * 3 + k] / 127; }
    if (v.uv) { withs[i * 5 + 3] = v.uv[i * 2] / 65535; withs[i * 5 + 4] = v.uv[i * 2 + 1] / 65535; }
  }
  for (let t = 0; t < of.length; t++) of[t] = group(idx[t * 3]);
  const s = built.by_group(idx, Uint8Array.from({ length: n }, (_, i) => group(i)), 6), sorted = s.slice(6), order = new Uint8Array(sorted.length / 3);
  for (let k = 0, o = 0; k < 6; o += s[k++] / 3) order.fill(k, o, o + s[k] / 3);
  // (the engine halves its long edges, keeps it to bend, and hands back what is drawn)
  const f = await call('dress', kind, v.pos, nrm, withs, part, sorted, order) as Float32Array, nv = f[0], nc = f[1], w = f.subarray(10 + nv * 6, 10 + nv * 11), g = new THREE.BufferGeometry(), five = new THREE.InterleavedBuffer(w, 5);
  g.setAttribute('position', new THREE.BufferAttribute(f.subarray(10, 10 + nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f.subarray(10 + nv * 3, 10 + nv * 6), 3));
  g.setAttribute('color', new THREE.InterleavedBufferAttribute(five, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(five, 2, 3)); g.setAttribute('hurt', new THREE.BufferAttribute(new Uint8Array(nv * 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(f.subarray(10 + nv * 11, 10 + nv * 11 + nc)), 1));
  for (let k = 0, o = 0; k < 6; o += f[2 + k++]) if (f[2 + k]) g.addGroup(o, f[2 + k], k);
  atlas ??= new THREE.TextureLoader().loadAsync(`${DATA_ROOT}npc/${json.atlas.file}`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t; });
  const std = (o: THREE.MeshStandardMaterialParameters, how: number): THREE.Material => hurtable(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), how);
  const o = new THREE.Mesh(g, [std({ color: m[1], roughness: 0.3, metalness: 0.15 }, 0), std({ color: 0x0b0f10, roughness: 0.05 }, 1), std({ color: 0xa8a8a8, metalness: 0.7, roughness: 0.32 }, 2), std({ vertexColors: true, roughness: 0.5 }, 2), std({ map: await atlas, roughness: 0.55 }, 2), std({ vertexColors: true, roughness: 0.8 }, 2)]);
  o.castShadow = o.receiveShadow = true; o.name = m[0];
  return o;
}
/** a vehicle's model by the weight's or the kind's name, handed to the engine (which bends it) and ready to be drawn; null for what has none */
export function carFor(id: string, kind: number, call: Call): Promise<THREE.Mesh | null> {
  if (!made.has(id)) made.set(id, make(id, kind, call).catch((e: unknown) => { console.warn('no model for', id, e); return null; }));
  return made.get(id)!;
}
