/**
 * Bridge classes — the structural + material model every other file here reads.
 *
 * Roads got a class model (`roads/roadClasses.ts`) precisely so that "markings
 * follow lane count" could be true *by construction* rather than by a lookup
 * table someone has to keep in sync. Bridges get the same treatment, with one
 * extra axis:
 *
 *  - **Structure** — beam / arch / truss / suspension / cable-stayed. This is
 *    the load path, and it is what decides how far apart the piers go, how deep
 *    the deck is, whether there are towers, and what is drawn above or below the
 *    deck. It is *not* a colour.
 *  - **Material** — wood / concrete / steel / stone. Colour, yes, but also a
 *    span multiplier: a timber beam bridge does not reach as far between piers
 *    as a steel one, and that difference should fall out of the model rather
 *    than be authored per bridge.
 *
 * The third input is the thing the bridge *carries*. A road-carrying bridge
 * takes its deck width, lane markings and surface bands from the
 * {@link RoadProfile} of the road class it carries — see
 * {@link bridgeDeckSection}. Nothing in the geometry files is allowed to invent
 * a deck width; if the carried road gains a lane, the deck, the piers, the
 * abutments and the railings all widen together because they are all derived
 * from the same half-width.
 *
 * Pure arithmetic on plain data: no Three.js, no store, no React.
 */
import type { RoadMarking, RoadProfile, SurfaceBand } from '../../../roads/roadClasses';
import { markingLayout, surfaceBands } from '../../../roads/roadClasses';

export const BRIDGE_STRUCTURE_IDS = ['beam', 'arch', 'truss', 'suspension', 'cable-stayed'] as const;

export type BridgeStructureId = (typeof BRIDGE_STRUCTURE_IDS)[number];

export const BRIDGE_MATERIAL_IDS = ['wood', 'concrete', 'steel', 'stone'] as const;

export type BridgeMaterialId = (typeof BRIDGE_MATERIAL_IDS)[number];

/** Where a structure carries its load relative to the deck. */
export type Superstructure = 'none' | 'truss' | 'arch';

/** Tower family, or `none` for a bridge that has no towers at all. */
export type TowerKind = 'none' | 'suspension' | 'cable-stayed';

export interface BridgeStructureSpec {
  readonly id: BridgeStructureId;
  readonly label: string;
  /** Distance between piers this structure wants, before the material factor. */
  readonly preferredSpan: number;
  /** Hard ceiling on one span. Exceed it and another pier is inserted. */
  readonly maxSpan: number;
  /** Below this a span is not worth a pier; spans are merged instead. */
  readonly minSpan: number;
  /**
   * Deck depth as a fraction of the span it crosses. A girder's depth-to-span
   * ratio is the single most visible cue that a bridge is the right *kind* of
   * bridge: a beam deck is chunky (~1/18), a suspension deck is a thin ribbon
   * because the cables carry it (~1/70).
   */
  readonly deckDepthRatio: number;
  readonly minDeckDepth: number;
  readonly maxDeckDepth: number;
  /** Edge beam + parapet, per side, outside the paved surface it carries. */
  readonly edgeBeamWidth: number;
  readonly railHeight: number;
  /** Rail post/beam thickness. Kept inside the deck edge, never overhanging. */
  readonly railThickness: number;
  readonly superstructure: Superstructure;
  /** Arch rise as a fraction of the arch's own span. */
  readonly archRiseRatio: number;
  readonly towers: TowerKind;
  /** Tower height above the deck, as a fraction of the main span. */
  readonly towerRiseRatio: number;
  /** Main-cable sag as a fraction of the main span (suspension only). */
  readonly cableSagRatio: number;
  /** Spacing of hangers / stays along the deck. */
  readonly hangerSpacing: number;
  /** Longitudinal girders under the deck (beam and truss decks have them). */
  readonly girders: number;
}

/**
 * Spans are the real-world ones: a 30 m concrete beam span, a 1100 m
 * suspension main span. World units are metres everywhere else in the editor
 * (heightfield, road lane widths, vegetation scatter), so they are here too.
 */
export const BRIDGE_STRUCTURES: Readonly<Record<BridgeStructureId, BridgeStructureSpec>> = {
  beam: {
    id: 'beam',
    label: 'Beam',
    preferredSpan: 28,
    maxSpan: 45,
    minSpan: 10,
    deckDepthRatio: 1 / 18,
    minDeckDepth: 0.8,
    maxDeckDepth: 3.2,
    edgeBeamWidth: 0.55,
    railHeight: 1.1,
    railThickness: 0.28,
    superstructure: 'none',
    archRiseRatio: 0,
    towers: 'none',
    towerRiseRatio: 0,
    cableSagRatio: 0,
    hangerSpacing: 0,
    girders: 4,
  },
  arch: {
    id: 'arch',
    label: 'Arch',
    preferredSpan: 34,
    maxSpan: 60,
    minSpan: 12,
    deckDepthRatio: 1 / 30,
    minDeckDepth: 0.7,
    maxDeckDepth: 2.2,
    edgeBeamWidth: 0.7,
    railHeight: 1.05,
    railThickness: 0.34,
    superstructure: 'arch',
    // A masonry arch is a segmental arc, not a semicircle: rise about a third of
    // the span reads as a viaduct, a half reads as an aqueduct.
    archRiseRatio: 0.34,
    towers: 'none',
    towerRiseRatio: 0,
    cableSagRatio: 0,
    hangerSpacing: 0,
    girders: 0,
  },
  truss: {
    id: 'truss',
    label: 'Truss',
    preferredSpan: 55,
    maxSpan: 90,
    minSpan: 20,
    deckDepthRatio: 1 / 40,
    minDeckDepth: 0.6,
    maxDeckDepth: 1.6,
    edgeBeamWidth: 0.5,
    // The truss itself is the parapet, so the rail is low kerb rail.
    railHeight: 0.7,
    railThickness: 0.22,
    superstructure: 'truss',
    archRiseRatio: 0,
    towers: 'none',
    towerRiseRatio: 0,
    cableSagRatio: 0,
    hangerSpacing: 6,
    girders: 2,
  },
  suspension: {
    id: 'suspension',
    label: 'Suspension',
    preferredSpan: 300,
    maxSpan: 1400,
    minSpan: 90,
    deckDepthRatio: 1 / 70,
    minDeckDepth: 0.7,
    maxDeckDepth: 4,
    edgeBeamWidth: 0.6,
    railHeight: 1.2,
    railThickness: 0.24,
    superstructure: 'none',
    archRiseRatio: 0,
    towers: 'suspension',
    towerRiseRatio: 0.11,
    cableSagRatio: 0.1,
    hangerSpacing: 9,
    girders: 2,
  },
  'cable-stayed': {
    id: 'cable-stayed',
    label: 'Cable-stayed',
    preferredSpan: 180,
    maxSpan: 500,
    minSpan: 60,
    deckDepthRatio: 1 / 55,
    minDeckDepth: 0.7,
    maxDeckDepth: 3,
    edgeBeamWidth: 0.6,
    railHeight: 1.15,
    railThickness: 0.24,
    superstructure: 'none',
    archRiseRatio: 0,
    towers: 'cable-stayed',
    towerRiseRatio: 0.2,
    cableSagRatio: 0,
    hangerSpacing: 11,
    girders: 2,
  },
};

export interface BridgeMaterialSpec {
  readonly id: BridgeMaterialId;
  readonly label: string;
  /** Deck soffit / edge beam. */
  readonly deckColor: string;
  /** Piers, towers, arch rings, truss members. */
  readonly structureColor: string;
  readonly railColor: string;
  readonly cableColor: string;
  /** Running surface when the bridge carries nothing (no road attached). */
  readonly runningColor: string;
  /**
   * Multiplier on the structure's preferred span. Timber cannot reach as far
   * between piers as steel, so a wooden beam bridge gets more piers for the
   * same length without anyone authoring a pier count.
   */
  readonly spanFactor: number;
  /** Which structures this material is offered for, in the panel. */
  readonly structures: readonly BridgeStructureId[];
}

export const BRIDGE_MATERIALS: Readonly<Record<BridgeMaterialId, BridgeMaterialSpec>> = {
  wood: {
    id: 'wood',
    label: 'Timber',
    deckColor: '#7a5230',
    structureColor: '#6b4726',
    railColor: '#5a3d22',
    cableColor: '#4a3a28',
    runningColor: '#8a6440',
    spanFactor: 0.4,
    structures: ['beam', 'truss'],
  },
  concrete: {
    id: 'concrete',
    label: 'Concrete',
    deckColor: '#9a9a9e',
    structureColor: '#8e8e93',
    railColor: '#7d7d80',
    cableColor: '#b9b9bd',
    runningColor: '#8c8c90',
    spanFactor: 1,
    structures: ['beam', 'arch', 'cable-stayed'],
  },
  steel: {
    id: 'steel',
    label: 'Steel',
    deckColor: '#6a7078',
    structureColor: '#5a6068',
    railColor: '#3a3f46',
    cableColor: '#c3c7cc',
    runningColor: '#5d636b',
    spanFactor: 1.8,
    structures: ['beam', 'truss', 'arch', 'suspension', 'cable-stayed'],
  },
  stone: {
    id: 'stone',
    label: 'Stone',
    deckColor: '#9a8f7a',
    structureColor: '#8d8371',
    railColor: '#7d7468',
    cableColor: '#9a8f7a',
    runningColor: '#8f866f',
    spanFactor: 0.55,
    structures: ['arch', 'beam'],
  },
};

/**
 * The pre-class `data.type` vocabulary, mapped onto (structure, material).
 *
 * Bridges authored before this change stored one of these six strings. Keeping
 * the alias means an old project opens as the bridge it was drawn as, rather
 * than falling back to a default concrete beam.
 */
export const LEGACY_BRIDGE_TYPE: Readonly<
  Record<string, { structure: BridgeStructureId; material: BridgeMaterialId }>
> = {
  wooden: { structure: 'beam', material: 'wood' },
  concrete: { structure: 'beam', material: 'concrete' },
  steel: { structure: 'beam', material: 'steel' },
  suspension: { structure: 'suspension', material: 'steel' },
  stone: { structure: 'arch', material: 'stone' },
  truss: { structure: 'truss', material: 'steel' },
};

export const isBridgeStructureId = (value: unknown): value is BridgeStructureId =>
  typeof value === 'string' && (BRIDGE_STRUCTURE_IDS as readonly string[]).includes(value);

export const isBridgeMaterialId = (value: unknown): value is BridgeMaterialId =>
  typeof value === 'string' && (BRIDGE_MATERIAL_IDS as readonly string[]).includes(value);

/** Structure + material an entity payload names, tolerating the legacy `type`. */
export const bridgeClassOf = (
  data: Readonly<Record<string, unknown>>,
): { structure: BridgeStructureSpec; material: BridgeMaterialSpec } => {
  const legacy = typeof data.type === 'string' ? LEGACY_BRIDGE_TYPE[data.type] : undefined;
  const structureId = isBridgeStructureId(data.structure)
    ? data.structure
    : (legacy?.structure ?? 'beam');
  const materialId = isBridgeMaterialId(data.material) ? data.material : (legacy?.material ?? 'concrete');
  return { structure: BRIDGE_STRUCTURES[structureId], material: BRIDGE_MATERIALS[materialId] };
};

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Deck cross-section: the one place a deck width is decided.
 *
 * With a carried road the section is the road's own {@link surfaceBands} — every
 * lane, the median and both shoulders, in the road class's own colours — flanked
 * by an edge beam per side. Without one it is a plain running strip of
 * `fallbackWidth`, which is what the legacy `data.width` slider drives.
 *
 * Because `halfWidth` is `carried.surfaceHalfWidth + edgeBeamWidth`, adding a
 * lane widens the deck by exactly one lane width, and every consumer that sizes
 * off `halfWidth` (piers, abutments, railings, truss, towers, cable spacing)
 * follows without knowing anything about lanes.
 */
export interface BridgeDeckSection {
  readonly halfWidth: number;
  readonly width: number;
  /** Lateral colour bands of the running surface, low offset first. */
  readonly bands: readonly SurfaceBand[];
  /** Painted lines, from the carried road class. Empty when nothing is carried. */
  readonly markings: readonly RoadMarking[];
  /** Signed offset of each railing's centre. Inset so the deck stays widest. */
  readonly railOffsets: readonly [number, number];
  readonly railHeight: number;
  readonly railThickness: number;
}

export const bridgeDeckSection = (
  structure: BridgeStructureSpec,
  material: BridgeMaterialSpec,
  carried: RoadProfile | null,
  fallbackWidth: number,
): BridgeDeckSection => {
  const paved = carried ? carried.surfaceHalfWidth : Math.max(1.5, fallbackWidth / 2);
  const halfWidth = paved + structure.edgeBeamWidth;
  const bands: SurfaceBand[] = carried
    ? [...surfaceBands(carried)]
    : [{ from: -paved, to: paved, color: material.runningColor, kind: 'carriageway' }];
  // The edge beams are part of the deck surface, not an overhang: they take the
  // section out to `halfWidth` exactly, which is what the railing insets from.
  if (structure.edgeBeamWidth > 0) {
    bands.unshift({ from: -halfWidth, to: -paved, color: material.deckColor, kind: 'shoulder' });
    bands.push({ from: paved, to: halfWidth, color: material.deckColor, kind: 'shoulder' });
  }
  const railInset = halfWidth - structure.railThickness / 2;
  return {
    halfWidth,
    width: halfWidth * 2,
    bands,
    markings: carried ? markingLayout(carried) : [],
    railOffsets: [-railInset, railInset],
    railHeight: structure.railHeight,
    railThickness: structure.railThickness,
  };
};

/** Girder depth for a span, clamped to the structure's own band. */
export const deckDepthFor = (structure: BridgeStructureSpec, span: number): number =>
  Math.min(structure.maxDeckDepth, Math.max(structure.minDeckDepth, span * structure.deckDepthRatio));

/**
 * Distance this structure/material pair wants between piers, clamped into the
 * structure's legal band. The material factor is the whole reason a timber
 * trestle looks like a trestle and a steel one does not.
 */
export const preferredSpanFor = (structure: BridgeStructureSpec, material: BridgeMaterialSpec): number =>
  Math.min(structure.maxSpan, Math.max(structure.minSpan, structure.preferredSpan * material.spanFactor));

/**
 * A resolved bridge: every number the geometry needs, nothing left to look up.
 * The mirror of `roads/roadClasses.ts`'s `RoadProfile`.
 */
export interface BridgeProfile {
  readonly structure: BridgeStructureSpec;
  readonly material: BridgeMaterialSpec;
  /** The road class this deck carries, or `null` for a standalone deck. */
  readonly carried: RoadProfile | null;
  readonly deck: BridgeDeckSection;
  /** Pier spacing target, before the span layout rounds it to a whole count. */
  readonly preferredSpan: number;
  /** Half-thickness of a pier along the deck. Scales with the deck it holds up. */
  readonly pierHalfLength: number;
  /** Half-width of a pier across the deck. */
  readonly pierHalfWidth: number;
}

/**
 * Fold an entity payload (plus whatever road it carries) into a
 * {@link BridgeProfile}. The only entry point geometry code may use.
 */
export const resolveBridgeProfile = (
  data: Readonly<Record<string, unknown>>,
  carried: RoadProfile | null,
): BridgeProfile => {
  const { structure, material } = bridgeClassOf(data);
  const fallbackWidth = Math.max(3, finite(data.width) ?? 10);
  const deck = bridgeDeckSection(structure, material, carried, fallbackWidth);
  return {
    structure,
    material,
    carried,
    deck,
    preferredSpan: preferredSpanFor(structure, material),
    // A pier is sized off the deck it holds, never off a constant: a four-lane
    // deck on a two-metre pier reads as a table on a toothpick.
    pierHalfLength: Math.max(0.6, deck.halfWidth * 0.16),
    pierHalfWidth: Math.max(1, deck.halfWidth * 0.62),
  };
};

/**
 * Re-structure an existing bridge payload — the write side of
 * {@link bridgeClassOf}.
 *
 * Same trap as roads' `applyRoadClass`: `structure` and the legacy `type` must
 * move together, or a project saved now reopens as whatever `type` still says.
 * The material is coerced into one the new structure actually supports (a
 * timber suspension bridge is not a thing).
 */
export const applyBridgeStructure = (
  data: Readonly<Record<string, unknown>>,
  structureId: BridgeStructureId,
): Record<string, unknown> => {
  const current = bridgeClassOf(data).material;
  const material = current.structures.includes(structureId)
    ? current
    : BRIDGE_MATERIALS[
        BRIDGE_MATERIAL_IDS.find((id) => BRIDGE_MATERIALS[id].structures.includes(structureId)) ?? 'steel'
      ];
  return { ...data, structure: structureId, material: material.id, type: structureId };
};

/** Materials offered for a structure, in table order. */
export const materialsFor = (structureId: BridgeStructureId): BridgeMaterialSpec[] =>
  BRIDGE_MATERIAL_IDS.map((id) => BRIDGE_MATERIALS[id]).filter((material) =>
    material.structures.includes(structureId),
  );
