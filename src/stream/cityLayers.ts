// The city's own layers, each shown or hidden as a whole: the rows under "City" in the editor's Layers
// (src/editor/modules/cityLayers.tsx; Kobina, 18 Oct 2026: "when I turn everything off I don't expect to see anything
// on canvas"). A layer is some of the streamed layers' objects (Streaming.setShown: out of the scene, and so are its
// chunks that stream in later), the props of its parts (Props.setShown), and the systems of its own that may load
// later (the trees, the grass blades, the signal heads: their roots taken out of the scene, now or when they come).
// A change is a click's work, walking what is loaded once; a frame pays nothing for it, shown or hidden.
import type * as THREE from 'three';
import type { PropPart, Props } from '../render/props';
import type { LayerKind } from '../workers/protocol';
import type { Streaming } from './streaming';

export type CityLayer = 'buildings' | 'roads' | 'detail' | 'trees' | 'walls' | 'power' | 'signals';

interface Spec {
  /** streamed objects: a layer's, by the start of their names ('' all of them; src/stream/layers.ts names them) */
  streamed: [LayerKind, string][];
  /** street furniture and building detail, by part (src/render/props.ts propPart) */
  props: PropPart[];
  /** the streamed layer whose chunks and things (buildings, plants, walls) it counts, if any */
  count: LayerKind | null;
  /** the streamed layers whose triangles and geometry it counts */
  geo: LayerKind[];
}

export const CITY_LAYERS: Readonly<Record<CityLayer, Spec>> = {
  // the buildings' shells (procedural and M5, with the buildings placed in the editor merged in), the authored ones
  // with their glass and small parts, and the M5 building detail (tanks, AC units, signs: props)
  // (and the pitched roofs' parts near the camera, Quality.roofParts; on Low and Medium the ones drawn open, Quality.openNear)
  buildings: { streamed: [['buildings', ''], ['hdetail', ''], ['rparts', ''], ['opens', '']], props: ['building'], count: 'buildings', geo: ['buildings', 'hdetail', 'rparts', 'opens'] },
  // the road surfaces and their markings (with the bridges the editor is changing, built apart from them)
  roads: { streamed: [['roads', ''], ['bridges', '']], props: [], count: 'roads', geo: ['roads', 'bridges'] },
  // kerbs, drains (with the masks that cut the ground over them), rails, and the street furniture but its poles and lights
  detail: { streamed: [['detail', 'detail_'], ['detail', 'drainmask_']], props: ['street'], count: 'detail', geo: ['detail'] },
  // the trees and plants, the grass blades, and the street palms
  trees: { streamed: [], props: ['trees'], count: 'veg', geo: [] },
  // the M5 compound walls and gates (with the walls drawn in the editor)
  walls: { streamed: [['walls', '']], props: [], count: 'walls', geo: ['walls'] },
  // the overhead cables and the utility poles
  power: { streamed: [['detail', 'cables_']], props: ['poles'], count: null, geo: [] },
  // the signal heads at the signalised junctions, and the traffic lights among the street furniture
  signals: { streamed: [], props: ['signals'], count: null, geo: [] },
};

/** what a city layer holds now, for its Properties */
export interface CityLayerStats {
  /** chunks of its streamed layer loaded (with something in them) */
  chunks: number;
  /** triangles of its streamed meshes (instanced props and plants are counted as things) */
  tris: number;
  /** what it holds by its own count: buildings, plants, walls, the signal heads in range */
  items: number;
  /** props of its parts in the instance buffers */
  props: number;
  /** its streamed geometry on the GPU (MB) */
  mb: number;
  /** shown in the view */
  shown: boolean;
}

export class CityLayers {
  private readonly off = new Set<CityLayer>();

  /** `own`: a layer's systems of their own: their roots in the scene as they are now (none: not loaded yet), and what
   *  they hold (the signal heads in range) */
  constructor(private readonly scene: THREE.Scene, private readonly streaming: Streaming, private readonly props: Props,
    private readonly own: Partial<Record<CityLayer, { roots(): THREE.Object3D[]; count?(): number }>>) {}

  set(name: CityLayer, shown: boolean): void {
    if (shown) this.off.delete(name); else this.off.add(name);
    const s = CITY_LAYERS[name];
    for (const [kind, prefix] of s.streamed) this.streaming.setShown(kind, prefix, shown);
    for (const p of s.props) this.props.setShown(p, shown);
    for (const r of this.own[name]?.roots() ?? []) {
      if (shown && !r.parent) this.scene.add(r);
      else if (!shown && r.parent === this.scene) this.scene.remove(r);
    }
  }

  /** a system of this layer has just come into the scene: out again if the layer is hidden */
  arrived(name: CityLayer): void {
    if (this.off.has(name)) this.set(name, false);
  }

  shown(name: CityLayer): boolean { return !this.off.has(name); }

  stats(name: CityLayer): CityLayerStats {
    const s = CITY_LAYERS[name], st = this.streaming.stats();
    const out: CityLayerStats = { chunks: 0, tris: 0, items: 0, props: 0, mb: 0, shown: this.shown(name) };
    const c = s.count ? st.layers[s.count] : undefined;
    if (c) { out.chunks = c.ready; out.items = c.items; }
    for (const k of s.geo) {
      const l = st.layers[k];
      if (l) { out.tris += l.tris; out.mb += l.geometryMB; }
    }
    for (const p of s.props) out.props += this.props.countOf(p);
    out.items += this.own[name]?.count?.() ?? 0;
    return out;
  }
}
