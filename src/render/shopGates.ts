// Shop gates on High and Ultra (Quality.shopGates; Kobina, 24 Oct 2026: "the one you used across the city seems like the
// building shader. Let's make it better"). The building detail job (src/gen/buildingDetail.ts) puts a record on every
// shopfront bay of the mixed and market buildings, where the facade shader draws its opening: the gate's kind (the
// building's, from its seed or the editor's BuildingEdit.shopGate), shut or open, and the opening's width; here they are
// the kit's models (src/render/kit/shopGates.ts) stood in the openings, in their paint. Within Quality.shopGateFar m the
// facade shader draws every shop's inside behind its opening (FACADE.uShopR) and the model closes it or not; beyond, the
// shader's own shutters stay, for nothing.
//
// Cost (perf-gate): one program (the kit's, with the paint, the punched slats and the glass); a draw per archetype in use
// (5 kinds x shut or open x two levels, 18 at most). The gates of the loaded building-detail chunks within the far range
// sorted into near (the full model, within Quality.shopGates m, a shadow caster with the props) and far (the curtain, the
// leaves or the panes as boxes, no shadow) when the chunks change or the camera has moved REFRESH m; nothing a frame
// otherwise. Models made once, the first time an archetype is needed, one a frame at most.
import * as THREE from 'three';
import { kitMaterial, kitMeans } from './kit/material';
import { GLASS, KINDS, OPEN_Y0, OPEN_Y1, PAINTED, PERF, SHOP_W, shopGate } from './kit/shopGates';
import type { SharedUniforms } from './materials';
import { PROP } from './props';
import { hash32 } from '../core/hash';
import { memory } from '../stream/memory';
import { CopyStore } from '../core/scene/copies';

const REFRESH = 20;
const C = new THREE.Color();
/** the paints a kind's gates come in (sRGB): the perforated grilles charcoal, the shutters greys and off-white, the
 *  lattices galvanised (unpainted: white here), the ribbed doors maroon, green, blue, charcoal */
const PAINTS: number[][] = [[0x2b2d30, 0x34363a, 0x3d3a36], [0x9ea2a6, 0xb6b9bb, 0xd8d6cf, 0x8c9196], [0xffffff], [0xffffff], [0x4a1c1c, 0x23402c, 0x22324f, 0x2b2d30, 0x5a2a18]];

/** the kit's material with the shops' paint, the grille's punched slats (the shop's inside through the holes, lit at
 *  night) and the glass (dark, smooth, the inside lit at night) */
function shopMaterial(shared: SharedUniforms, clear = false): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInst;      // the paint (linear rgb)')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aKit.z > ${PAINTED - 0.5} && aKit.z < ${PERF + 0.5}) vColor.rgb *= aInst.rgb;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('float roughnessFactor = clamp(kO.g, 0.04, 1.0);', /* glsl */ `float roughnessFactor = clamp(kO.g, 0.04, 1.0);
        // (the marker in the metal byte: 247 the punched slats, 248 the glass)
        float sMark = vKit.z * 255.0, sHole = 0.0, sGlass = 0.0;
        if (abs(sMark - ${PERF}.0) < 0.5) {
          // slats 100 mm deep, their seams; oblong holes 105 by 40 mm every 150 mm, staggered row by row (metres: the
          // plastic layer's tile is a metre)
          vec2 q = vKUv;
          float row = floor(q.y / 0.1), yr = fract(q.y / 0.1);
          float hx = fract((q.x + mod(row, 2.0) * 0.075) / 0.15);
          vec2 fw = fwidth(q) * vec2(1.0 / 0.15, 1.0 / 0.1);
          float inX = smoothstep(0.15 - fw.x, 0.15 + fw.x, hx) * (1.0 - smoothstep(0.85 - fw.x, 0.85 + fw.x, hx));
          float inY = smoothstep(0.3 - fw.y, 0.3 + fw.y, yr) * (1.0 - smoothstep(0.7 - fw.y, 0.7 + fw.y, yr));
          // (fading out as the holes get smaller than a pixel: then the slats' average)
          float far = smoothstep(0.25, 0.6, max(fw.x, fw.y));
          sHole = inX * inY * (1.0 - far) + 0.28 * far;
          float seam = (1.0 - smoothstep(0.0, 0.08 + fw.y, yr)) * (1.0 - far);
          diffuseColor.rgb *= 1.0 - 0.45 * seam;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), sHole);
        } else if (abs(sMark - ${GLASS}.0) < 0.5) {
          // (dark tinted glass that mirrors the street: its metalness below)
          sGlass = 1.0;
          diffuseColor.rgb = vec3(0.05, 0.06, 0.065);
          roughnessFactor = 0.04;${clear ? `
          // (seen through, Quality.shopRoom: more of the street in it the flatter it is looked along)
          diffuseColor.a = mix(0.3, 0.92, pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.0));` : ''}
        }`)
      .replace('float metalnessFactor = vKit.z * (1.0 - kPaint);', 'float metalnessFactor = sGlass > 0.5 ? 0.65 : sHole > 0.0 ? 0.0 : vKit.z * (1.0 - kPaint);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // the shop's lights inside, through the grille's holes and the glass, at night
        totalEmissiveRadiance += uNight * vec3(1.0, 0.74, 0.44) * (sHole * 0.28 + sGlass * 0.03);`);
  };
  if (clear) { m.transparent = true; m.depthWrite = false; }
  m.customProgramCacheKey = () => (clear ? 'propskit-shopglass' : 'propskit-shopgate');
  return m;
}

const GLASS_DOORS = 2;
/** a gate's triangles with its glass last, the metal and the panes a group each (the kit's models have no index). Once a
 *  model, some hundred triangles */
function panesLast(g: THREE.BufferGeometry): void {
  const kit = g.getAttribute('aKit'), solid: number[] = [], panes: number[] = [];
  for (let i = 0; i < kit.count; i += 3) {
    const z = kit.getZ(i);
    (Math.abs((z <= 1 ? z * 255 : z) - GLASS) < 0.5 ? panes : solid).push(i, i + 1, i + 2);
  }
  const order = [...solid, ...panes];
  for (const at of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const from = at.array.slice(), n = at.itemSize;
    order.forEach((v, k) => { for (let c = 0; c < n; c++) at.array[k * n + c] = from[v * n + c]; });
  }
  g.clearGroups();
  g.addGroup(0, solid.length, 0);
  g.addGroup(solid.length, panes.length, 1);
}
export class ShopGates {
  readonly material: THREE.MeshStandardMaterial;
  private readonly store = new CopyStore('shopgates', { own: 4, step: REFRESH });
  readonly group = this.store.group;
  private readonly nears: number[] = [];
  private readonly fars: number[] = [];

  /** `near`: Quality.shopGates (m of full models), `far`: Quality.shopGateFar (m of any; the facade shader draws the
   *  insides within it); `rooms`: the glass doors' panes are seen through to the shop's shelves (Quality.shopRoom), else dark panes that show nothing */
  constructor(scene: THREE.Scene, shared: SharedUniforms, near: number, far: number, rooms = false) {
    void kitMeans();
    const s = this.store, material = this.material = shopMaterial(shared), glass = rooms ? shopMaterial(shared, true) : null, h = OPEN_Y1 - OPEN_Y0;
    const model = (kind: number, open: boolean, full: boolean) => (): THREE.BufferGeometry => {
      const g = shopGate(kind, open, full).done().single!; if (glass && kind === GLASS_DOORS) panesLast(g); memory.add('shopgates', g.getAttribute('position').count * 36); return g;
    };
    for (let kind = 0; kind < KINDS; kind++) for (const open of kind === GLASS_DOORS ? [false] : [false, true]) {
      const look = { material: glass && kind === GLASS_DOORS ? [material, glass] : material, own: { aInst: [0, 4] as [number, number] } };
      // (near: a shadow caster with the props; far: the curtain, the leaves or the panes as boxes, no shadow. The shutters' far one now, for the program)
      const a = s.mesh({ ...look, geometry: model(kind, open, true), name: 'props', casts: true }), f = model(kind, open, false), b = s.mesh({ ...look, geometry: kind === 0 && !open ? f() : f, name: 'detail_shopgates' });
      this.nears.push(a); this.fars.push(b);
      // (its ball about the middle of its opening: half its width and what stands out of the wall)
      s.kind(kind * 2 + (open ? 1 : 0), { levels: [[a, near], [b, far]], lift: OPEN_Y1 / 2, ball: SHOP_W / 2 + h / 2 + 0.5, high: OPEN_Y1 + 0.3 });
    }
    scene.add(s.group);
  }

  /** the shop gates among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    if (props) for (let i = 0; i < props.length; i += 6) {
      if (props[i] !== PROP.shopGate) continue;
      const v = props[i + 5] | 0, kind = v & 7, open = (v & 8) !== 0 && kind !== GLASS_DOORS, w = ((v >> 4) & 127) / 20;
      // (the opening's height over its foot: 2 m and tenths of a metre in bits 11 to 15; 0 the city's shops' 2.41 m)
      const hc = (v >> 11) & 31, h = hc ? 2 + hc * 0.1 : OPEN_Y1 - OPEN_Y0;
      // (the building's paint for its kind, by its first bay's place: the variant's high bits carry the building's seed)
      const pal = PAINTS[kind] ?? PAINTS[1], hp = hash32(((v >> 16) * 2654435761) >>> 0); C.setHex(pal[hp % pal.length]);
      this.store.put(props[i + 1], props[i + 2], props[i + 3], props[i + 4], w / SHOP_W, h / (OPEN_Y1 - OPEN_Y0), 1, kind * 2 + (open ? 1 : 0), C.r, C.g, C.b);
    }
    this.store.end(chunkKey);
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void { this.store.setShown(on); }
  /** gates in the lists now, near and far */
  get shown(): [number, number] { return [this.store.counts(this.nears), this.store.counts(this.fars)]; }
  get draws(): number { return this.store.draws; }
}
