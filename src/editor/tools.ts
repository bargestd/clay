// Settings of the game's own editor tools (what the next placed plant or footbridge is, the road-surface brush) and
// the area being drawn. Kept beside Clay's store rather than in it: none of it is in the scene graph or its undo.
import { create } from 'zustand';
import type { FootbridgeStyle, SurfaceKind } from '../roads/types';
import { DRAIN_DEFAULTS, HEDGE_DEFAULT, type DrainKind } from '../data/worldEdits';
import type { DeckKind } from '../bridges/types';
import type { FeatureKind, WallStyle } from '../data/waterFeatures';

export interface ToolSettings {
  /** species index of the next plant (src/veg/species.ts VEG_SPECIES) */
  plantSpecies: number;
  /** size class 0-31 of the next plant (scale = VEG_S0 * 1.1^k) */
  plantSize: number;
  /** the trunk bend of the next plant placed (steps of src/veg/species.ts VEG_BEND_STEP degrees), or -1: its own */
  plantBend: number;
  /** a footbridge's design */
  bridgeStyle: FootbridgeStyle;
  /** the girder under the next bridge drawn, the structure of the next Clay bridge, and the next interchange's
   *  form: all kinds of the toolbox's Bridges (src/editor/frame/kinds.ts) */
  bridgeDeck: DeckKind;
  clayBridge: 'beam' | 'arch' | 'truss' | 'suspension' | 'cable-stayed';
  interForm: 'diamond' | 'trumpet' | 'cloverleaf';
  /** what the Power Line tool draws: street poles, or a kind of steel tower (src/render/grid/doc.ts TOWERS) */
  lineKind: string;
  /** what the Substation tool places (src/editor/modules/substations.tsx NEW) */
  yardKind: string;
  /** what the Railway tool puts down ('crossing', or a thing of src/rail/book.ts THINGS), and the track Railway Line lays */
  railKind: string;
  railTrack: string;
  /** the kind of building Place Building puts down (src/editor/modules/placedBuildings.tsx CATEGORIES) */
  buildingCategory: string;
  /** the library asset Place Asset puts down (Clay's asset library: src/editor/modules/placedAssets.tsx) */
  assetId: string;
  /** how smooth the sculpt brushes' strokes are, 0..1: each stamp's change is blurred over the lattice that many
   *  times four (src/gen/place/strokes.ts), so neither its edge nor a small brush's point is a step */
  sculptSmooth: number;
  /** the kind of effect the Effect tool puts down (src/gen/place/fx.ts FX_KINDS) */
  fxKind: string;
  /** the sound the Sound tool puts down (Clay's sound catalogue) */
  soundId: string;
  /** the ground class Paint Ground paints (src/gen/groundPaint.ts PAINT_CLASSES) */
  paintClass: number;
  /** the next wall Draw Wall lays: height (m) and material (src/data/worldEdits.ts WALL_MATS) */
  wallHeight: number;
  wallMat: number;
  /** the next drain Draw Drain lays: its kind (src/data/worldEdits.ts DRAIN_KINDS), width and depth (m) */
  drainKind: DrainKind;
  drainW: number;
  drainD: number;
  /** the next hedge Draw Hedge lays: height and width (m), plant (HEDGE_PLANTS) and shape (HEDGE_SHAPES) */
  hedgeH: number;
  hedgeW: number;
  hedgePlant: number;
  hedgeShape: number;
  /** the angle of the bays in the next car park Draw Car Park lays (Clay's: 90, 60 or 45 degrees) */
  parkAngle: 90 | 60 | 45;
  /** the kind of water feature the Water Feature tool makes (src/data/waterFeatures.ts FEATURE_KINDS), and a wall's style */
  featureKind: FeatureKind;
  featureWall: WallStyle;
  /** the road-surface tool's brush: a surface every click sets, 'auto' hands the street back to OSM and the
   *  classifier, null only selects */
  surfaceBrush: SurfaceKind | 'auto' | null;
  /** the Blocks map (a modal) is open */
  blocksOpen: boolean;
  /** the copyright and map data (a modal, from the Debug drop-up) is open */
  creditsOpen: boolean;
  /** the people library (a modal: src/editor/ui/PeopleLibrary.tsx) is open on this tab and face or hairstyle, or closed */
  peopleOpen: { tab: PeopleTab; slot: number } | null;
  /** bumped when a block's label or lock changes (they live in the world edits, outside any store) */
  blocksVersion: number;
  /** how the city's models are drawn while editing (src/editor/whitebox.ts): their own materials, white box (plain,
   *  without their materials' painting) or their normals */
  viewMode: ViewMode;
  /** the next bridge the Bridge tool lays (src/editor/modules/bridgePaths.tsx): its width (m), lanes, one way, and how
   *  far its deck clears the ground at its middle nodes (m) */
  bridgeW: number;
  bridgeLanes: number;
  bridgeOneway: boolean;
  bridgeClear: number;
  set(p: Partial<Omit<ToolSettings, 'set'>>): void;
}

/** the status bar's view modes: textured (the game's own look), white box, normals */
export type ViewMode = 'textured' | 'white' | 'normals';

/** the people library's tabs */
export type PeopleTab = 'faces' | 'hair' | 'clothing';

export const useTools = create<ToolSettings>((set) => ({
  plantSpecies: 1,
  plantSize: 18,
  plantBend: -1,
  bridgeStyle: 'arch',
  bridgeDeck: 'box',
  clayBridge: 'beam',
  interForm: 'diamond',
  lineKind: 'poles',
  yardKind: 'open',
  railKind: 'crossing',
  railTrack: 'new',
  buildingCategory: 'house',
  assetId: 'proc/crate',
  sculptSmooth: 0.5,
  fxKind: 'smoke',
  soundId: 'crowd',
  paintClass: 2,
  wallHeight: 2.2,
  wallMat: 1,
  drainKind: 'u',
  drainW: DRAIN_DEFAULTS.u.w,
  drainD: DRAIN_DEFAULTS.u.d,
  hedgeH: HEDGE_DEFAULT.h,
  hedgeW: HEDGE_DEFAULT.w,
  hedgePlant: HEDGE_DEFAULT.plant,
  hedgeShape: HEDGE_DEFAULT.shape,
  parkAngle: 90,
  featureKind: 'tiered',
  featureWall: 'both',
  surfaceBrush: null,
  blocksOpen: false,
  creditsOpen: false,
  peopleOpen: null,
  blocksVersion: 0,
  viewMode: 'textured',
  bridgeW: 7.3,
  bridgeLanes: 2,
  bridgeOneway: false,
  bridgeClear: 6.5,
  set: (p) => set(p),
}));
