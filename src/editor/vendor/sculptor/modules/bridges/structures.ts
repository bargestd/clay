/**
 * Structural geometry, one emitter per bridge class.
 *
 * Everything shared — deck slab, running surface, markings, railings, piers and
 * abutments — is emitted once in {@link emitCommon}; each structure then adds
 * only what makes it that structure. That split is the point of the class
 * model: an arch is not "a beam bridge with different colours", it is a beam
 * bridge's deck with an arch ring under it, and the code says exactly that.
 *
 * Every dimension here is derived from the deck the bridge carries. Pier
 * section, truss depth, tower height, cable lateral offset, girder spacing — all
 * of them scale off `profile.deck.halfWidth`, which is itself
 * `carriedRoad.surfaceHalfWidth + edgeBeam`. Add a lane to the road and the
 * whole structure grows with it.
 */
import type { MeshBuilder } from '../../../roads/three/meshBuilder';
import { frameAt } from '../../../roads/three/roadPath';
import type { BridgeSite } from './bridgeEntity';
import type { Pier } from './spanLayout';
import type { Vec3 } from './bridgeGeometry';
import {
  emitBeam,
  emitDeckBand,
  emitDeckMarking,
  emitDeckMember,
  emitDeckSlab,
} from './bridgeGeometry';
import { catenaryProfile, planHangers, planStays } from './catenary';
import { MAX_MEMBERS, cappedCount } from './limits';

/** Deck markings sit a hair above the running surface, as on a road. */
const MARKING_LIFT = 0.02;
/** Foundations continue below the drawn ground so no gap opens on a slope. */
const FOOTING_DEPTH = 1.4;

export interface StructureTarget {
  readonly surfaces: MeshBuilder;
  readonly markings: MeshBuilder;
  /** Along-deck sampling step, from the ground drape. */
  readonly step: number;
}

const towerPiers = (site: BridgeSite): Pier[] => site.spans.piers.filter((pier) => pier.kind === 'tower');

/** World point on the deck centreline plane at a station, lateral offset and height. */
const at = (site: BridgeSite, s: number, lateral: number, y: number): Vec3 => {
  const frame = frameAt(site.frames, s);
  return { x: frame.x + frame.nx * lateral, y, z: frame.z + frame.nz * lateral };
};

/** Deck tangent at a station, as an up-hint that orients a vertical member. */
const tangentHint = (site: BridgeSite, s: number): Vec3 => {
  const frame = frameAt(site.frames, s);
  return { x: frame.tx, y: 0, z: frame.tz };
};

/**
 * Deck, surface, paint, railings and supports — the parts every bridge has.
 */
const emitCommon = (site: BridgeSite, target: StructureTarget): void => {
  const { surfaces, markings } = target;
  const { deck, structure, material } = site.profile;
  const heightAt = site.alignment.heightAt;

  emitDeckSlab(surfaces, site.frames, deck.halfWidth, site.spans.deckDepth, heightAt, material.deckColor);
  for (const band of deck.bands) emitDeckBand(surfaces, site.frames, band, heightAt, 0.01);
  for (const marking of deck.markings) {
    emitDeckMarking(markings, site.frames, marking, heightAt, MARKING_LIFT, target.step);
  }

  // Railings: a top rail and a kerb rail, both inset so the deck stays the
  // widest thing on the bridge (which is what makes the width assertion in the
  // tests a statement about the deck rather than about the parapet).
  for (const offset of deck.railOffsets) {
    emitDeckMember(
      surfaces,
      site.frames,
      offset,
      heightAt,
      deck.railHeight,
      deck.railThickness / 2,
      deck.railThickness / 2,
      material.railColor,
      2,
    );
    emitDeckMember(
      surfaces,
      site.frames,
      offset,
      heightAt,
      0.2,
      deck.railThickness / 2,
      0.2,
      material.railColor,
      2,
    );
  }

  const archy = structure.superstructure === 'arch';
  for (const pier of site.spans.piers) {
    // A tower is a support too, but it is drawn by its own structure emitter —
    // legs and cross beams, not a single shaft.
    if (pier.suppressed || pier.kind === 'tower') continue;
    const hint = tangentHint(site, pier.s);
    const isAbutment = pier.kind === 'abutment';
    // An abutment is a wall the width of the deck; a pier is a column. Masonry
    // piers are chunkier than concrete ones, which is most of what makes an
    // arch viaduct read as masonry.
    const halfAcross = isAbutment
      ? deck.halfWidth * 0.98
      : site.profile.pierHalfWidth * (archy ? 1.15 : 1);
    const halfAlong = isAbutment
      ? Math.max(1.2, site.profile.pierHalfLength * 1.8)
      : site.profile.pierHalfLength * (archy ? 2.2 : 1);
    emitBeam(
      target.surfaces,
      at(site, pier.s, 0, pier.groundY - FOOTING_DEPTH),
      at(site, pier.s, 0, pier.topY),
      halfAcross,
      halfAlong,
      material.structureColor,
      hint,
    );
  }
};

/** Longitudinal ribs under the slab. Only visible from below — and it shows. */
const emitGirders = (site: BridgeSite, target: StructureTarget): void => {
  const { deck, structure, material } = site.profile;
  if (structure.girders <= 0) return;
  const usable = deck.halfWidth * 1.5;
  for (let index = 0; index < structure.girders; index += 1) {
    const lateral = -usable / 2 + (usable * (index + 0.5)) / structure.girders;
    emitDeckMember(
      target.surfaces,
      site.frames,
      lateral,
      site.alignment.heightAt,
      -(site.spans.deckDepth + 0.35),
      0.22,
      0.35,
      material.structureColor,
      3,
    );
  }
};

/**
 * Arch rings between consecutive supports.
 *
 * The ring springs from the support tops and rises to meet the deck soffit at
 * the crown, so the *opening* is the arch — which is how a masonry viaduct
 * actually reads. A ring drawn as a bulge below the deck reads as a pipe.
 */
const emitArches = (site: BridgeSite, target: StructureTarget): void => {
  const { deck, structure, material } = site.profile;
  const piers = site.spans.piers;
  const halfAcross = deck.halfWidth * 0.92;
  for (let index = 0; index + 1 < piers.length; index += 1) {
    const from = piers[index];
    const to = piers[index + 1];
    const span = to.s - from.s;
    if (span < 2) continue;
    const rise = Math.max(1.2, span * structure.archRiseRatio);
    const segments = Math.max(6, cappedCount(span / 3, MAX_MEMBERS, 'arch voussoirs'));
    let previous: Vec3 | null = null;
    for (let step = 0; step <= segments; step += 1) {
      const t = step / segments;
      const s = from.s + span * t;
      const soffit = site.alignment.heightAt(s) - site.spans.deckDepth;
      const y = soffit - rise * (1 - Math.sin(Math.PI * t));
      const point = at(site, s, 0, y);
      if (previous) emitBeam(target.surfaces, previous, point, halfAcross, 0.45, material.structureColor);
      previous = point;
    }
  }
};

/**
 * A through truss: two side frames of verticals and alternating diagonals under
 * a top chord, plus lateral bracing across the top so it does not read as two
 * unrelated fences.
 */
const emitTruss = (site: BridgeSite, target: StructureTarget): void => {
  const { deck, structure, material } = site.profile;
  const heightAt = site.alignment.heightAt;
  const depth = Math.min(9, Math.max(3, site.spans.spanLength / 8));
  const spacing = Math.max(4, structure.hangerSpacing);
  const bays = Math.max(2, cappedCount(site.length / spacing, MAX_MEMBERS, 'truss bays'));
  const sides: readonly number[] = [-deck.halfWidth + 0.35, deck.halfWidth - 0.35];

  for (const lateral of sides) {
    emitDeckMember(target.surfaces, site.frames, lateral, heightAt, depth, 0.24, 0.3, material.structureColor, 3);
    for (let bay = 0; bay <= bays; bay += 1) {
      const s = (site.length * bay) / bays;
      const foot = at(site, s, lateral, heightAt(s));
      const head = at(site, s, lateral, heightAt(s) + depth);
      emitBeam(target.surfaces, foot, head, 0.2, 0.2, material.structureColor, tangentHint(site, s));
      if (bay === bays) continue;
      const nextS = (site.length * (bay + 1)) / bays;
      // Alternating diagonals — a Warren truss. Same-direction diagonals would
      // be a Pratt, which needs verticals in tension and looks wrong without them.
      const lowS = bay % 2 === 0 ? s : nextS;
      const highS = bay % 2 === 0 ? nextS : s;
      emitBeam(
        target.surfaces,
        at(site, lowS, lateral, heightAt(lowS)),
        at(site, highS, lateral, heightAt(highS) + depth),
        0.16,
        0.16,
        material.structureColor,
      );
    }
  }

  for (let bay = 0; bay <= bays; bay += 2) {
    const s = (site.length * bay) / bays;
    const y = heightAt(s) + depth;
    emitBeam(target.surfaces, at(site, s, sides[0], y), at(site, s, sides[1], y), 0.18, 0.18, material.structureColor);
  }
};

/** Two legs and two cross beams, from the footing to the tower top. */
const emitTower = (site: BridgeSite, target: StructureTarget, pier: Pier, topY: number): void => {
  const { deck, material } = site.profile;
  const hint = tangentHint(site, pier.s);
  const legHalf = Math.max(0.6, deck.halfWidth * 0.11);
  // The leg *section* has a floor (a 0.3 m tower leg is a stick), so on a narrow
  // deck the proportional placement would push its outer face past the fascia.
  // Seat it against the deck edge instead: the deck stays the widest thing on
  // the bridge at every width, not just the wide ones.
  const lateral = Math.max(0, Math.min(deck.halfWidth * 0.88, deck.halfWidth - legHalf));
  for (const side of [-lateral, lateral]) {
    emitBeam(
      target.surfaces,
      at(site, pier.s, side, pier.groundY - FOOTING_DEPTH),
      at(site, pier.s, side, topY),
      legHalf,
      legHalf,
      material.structureColor,
      hint,
    );
  }
  for (const y of [topY - legHalf, site.alignment.heightAt(pier.s) + deck.railHeight + 1.2]) {
    emitBeam(
      target.surfaces,
      at(site, pier.s, -lateral, y),
      at(site, pier.s, lateral, y),
      legHalf * 0.8,
      legHalf * 0.8,
      material.structureColor,
    );
  }
};

/**
 * Suspension: towers, a true catenary main cable each side, backstays down to
 * the abutments, and hangers between cable and deck.
 */
const emitSuspension = (site: BridgeSite, target: StructureTarget): void => {
  const { deck, structure, material } = site.profile;
  const towers = towerPiers(site);
  if (towers.length < 2) return;
  const heightAt = site.alignment.heightAt;
  const rise = site.spans.towerRise;
  const topA = heightAt(towers[0].s) + rise;
  const topB = heightAt(towers[1].s) + rise;
  for (const tower of towers) emitTower(site, target, tower, heightAt(tower.s) + rise);

  const mainSpan = towers[1].s - towers[0].s;
  const halfSpan = mainSpan / 2;
  const sag = Math.max(1, mainSpan * structure.cableSagRatio);
  const segments = Math.max(24, cappedCount(mainSpan / 6, MAX_MEMBERS, 'cable segments'));
  const drop = catenaryProfile(halfSpan, sag, segments);
  const cableLateral = deck.halfWidth * 0.9;
  const cableRadius = Math.max(0.16, deck.halfWidth * 0.035);

  for (const side of [-cableLateral, cableLateral]) {
    let previous: Vec3 | null = null;
    for (let index = 0; index <= segments; index += 1) {
      const t = index / segments;
      const s = towers[0].s + mainSpan * t;
      const y = topA + (topB - topA) * t + drop[index];
      const point = at(site, s, side, y);
      if (previous) emitBeam(target.surfaces, previous, point, cableRadius, cableRadius, material.cableColor);
      previous = point;
    }
    // Backstays: tower top to the deck at the abutment, straight, as on a real
    // bridge where the side span cable is anchored rather than hung.
    emitBeam(
      target.surfaces,
      at(site, towers[0].s, side, topA),
      at(site, 0, side, heightAt(0) + deck.railHeight),
      cableRadius,
      cableRadius,
      material.cableColor,
    );
    emitBeam(
      target.surfaces,
      at(site, towers[1].s, side, topB),
      at(site, site.length, side, heightAt(site.length) + deck.railHeight),
      cableRadius,
      cableRadius,
      material.cableColor,
    );
  }

  const midS = towers[0].s + halfSpan;
  for (const hanger of planHangers({ halfSpan, sag, towerRise: rise, spacing: structure.hangerSpacing })) {
    const s = midS + hanger.x;
    const deckY = heightAt(s) + deck.railHeight * 0.6;
    for (const side of [-cableLateral, cableLateral]) {
      emitBeam(
        target.surfaces,
        at(site, s, side, deckY),
        at(site, s, side, deckY + hanger.length),
        cableRadius * 0.6,
        cableRadius * 0.6,
        material.cableColor,
        tangentHint(site, s),
      );
    }
  }
};

/** Cable-stayed: towers with a semi-fan of stays to deck-edge anchorages. */
const emitCableStayed = (site: BridgeSite, target: StructureTarget): void => {
  const { deck, structure, material } = site.profile;
  const towers = towerPiers(site);
  if (towers.length === 0) return;
  const heightAt = site.alignment.heightAt;
  const rise = site.spans.towerRise;
  const cableLateral = deck.halfWidth * 0.9;
  const radius = Math.max(0.12, deck.halfWidth * 0.025);

  for (const tower of towers) {
    const topY = heightAt(tower.s) + rise;
    emitTower(site, target, tower, topY);
    const reach = Math.min(tower.s, site.length - tower.s, site.spans.mainSpan / 2);
    for (const stay of planStays({ reach, towerRise: rise, spacing: structure.hangerSpacing })) {
      const s = Math.min(site.length, Math.max(0, tower.s + stay.x));
      const anchorY = heightAt(tower.s) + stay.anchorY;
      for (const side of [-cableLateral, cableLateral]) {
        emitBeam(
          target.surfaces,
          at(site, tower.s, side, anchorY),
          at(site, s, side, heightAt(s) + deck.railHeight),
          radius,
          radius,
          material.cableColor,
        );
      }
    }
  }
};

/** Emit one whole bridge. The only entry point `bridgeMeshes` calls. */
export const emitStructure = (site: BridgeSite, target: StructureTarget): void => {
  emitCommon(site, target);
  switch (site.profile.structure.id) {
    case 'beam':
      emitGirders(site, target);
      return;
    case 'arch':
      emitArches(site, target);
      return;
    case 'truss':
      emitGirders(site, target);
      emitTruss(site, target);
      return;
    case 'suspension':
      emitGirders(site, target);
      emitSuspension(site, target);
      return;
    case 'cable-stayed':
      emitGirders(site, target);
      emitCableStayed(site, target);
      return;
  }
};
