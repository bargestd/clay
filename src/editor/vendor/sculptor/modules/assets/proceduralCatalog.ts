/**
 * The built-in prototypes: assets with no file behind them.
 *
 * Data only — the geometry lives in `proceduralAssets.tsx`. Splitting them means
 * `assetRegistry.ts` (and anything testing it) stays free of JSX and of three.js,
 * and it means the catalogue can be asserted against the renderer's switch so a
 * card can never advertise a prototype nothing draws.
 */
import type { AssetDef } from './assetRegistry';

type ProtoDef = Omit<AssetDef, 'kind' | 'tags'> & { tags?: readonly string[] };

const define = (list: readonly ProtoDef[]): AssetDef[] =>
  list.map((d) => ({
    ...d,
    kind: 'procedural' as const,
    tags: d.tags ?? `${d.category} ${d.name}`.toLowerCase().split(/\s+/),
  }));

export const PROCEDURAL_ASSETS: readonly AssetDef[] = define([
  /* -------------------------------- nature -------------------------------- */
  { id: 'proc/rock', name: 'Rock', category: 'Nature', icon: '🪨', proto: 'rock' },
  { id: 'proc/boulder', name: 'Boulder', category: 'Nature', icon: '⛰', proto: 'boulder' },
  { id: 'proc/driftwood', name: 'Driftwood', category: 'Nature', icon: '🪵', proto: 'driftwood' },
  { id: 'proc/log', name: 'Fallen Log', category: 'Nature', icon: '🪵', proto: 'log' },
  { id: 'proc/stump', name: 'Tree Stump', category: 'Nature', icon: '🪵', proto: 'stump' },
  { id: 'proc/hedge', name: 'Hedge', category: 'Nature', icon: '🌳', proto: 'hedge' },
  { id: 'proc/reeds', name: 'Reeds', category: 'Nature', icon: '🌾', proto: 'reeds' },

  /* --------------------------------- beach -------------------------------- */
  { id: 'proc/parasol', name: 'Parasol', category: 'Beach', icon: '⛱', proto: 'parasol' },
  { id: 'proc/deckchair', name: 'Deck Chair', category: 'Beach', icon: '🪑', proto: 'deckchair' },
  { id: 'proc/buoy', name: 'Mooring Buoy', category: 'Beach', icon: '🛟', proto: 'buoy' },
  { id: 'proc/jetty-post', name: 'Jetty Post', category: 'Beach', icon: '🪵', proto: 'jettyPost' },
  { id: 'proc/crab-pot', name: 'Crab Pot', category: 'Beach', icon: '🦀', proto: 'crabPot' },
  { id: 'proc/beach-umbrella-stand', name: 'Windbreak', category: 'Beach', icon: '🏖', proto: 'windbreak' },

  /* --------------------------------- props -------------------------------- */
  { id: 'proc/crate', name: 'Crate', category: 'Props', icon: '📦', proto: 'crate' },
  { id: 'proc/barrel', name: 'Barrel', category: 'Props', icon: '🛢', proto: 'barrel' },
  { id: 'proc/pallet', name: 'Pallet Stack', category: 'Props', icon: '🧱', proto: 'pallet' },
  { id: 'proc/lamp', name: 'Street Lamp', category: 'Props', icon: '🏮', proto: 'lamp' },
  { id: 'proc/bench', name: 'Bench', category: 'Props', icon: '🪑', proto: 'bench' },
  { id: 'proc/picnic-table', name: 'Picnic Table', category: 'Props', icon: '🪑', proto: 'picnicTable' },
  { id: 'proc/fence', name: 'Fence', category: 'Props', icon: '🚧', proto: 'fence' },
  { id: 'proc/barrier', name: 'Jersey Barrier', category: 'Props', icon: '🚧', proto: 'barrier' },
  { id: 'proc/bollard', name: 'Bollard', category: 'Props', icon: '🔴', proto: 'bollard' },
  { id: 'proc/planter', name: 'Planter', category: 'Props', icon: '🪴', proto: 'planter' },
  { id: 'proc/signpost', name: 'Signpost', category: 'Props', icon: '🪧', proto: 'signpost' },
  { id: 'proc/haybale', name: 'Hay Bale', category: 'Props', icon: '🌾', proto: 'haybale' },
  { id: 'proc/watertower', name: 'Water Tower', category: 'Buildings', icon: '🗼', proto: 'watertower' },
  { id: 'proc/silo', name: 'Grain Silo', category: 'Buildings', icon: '🏗', proto: 'silo' },
  { id: 'proc/shed', name: 'Shed', category: 'Buildings', icon: '🏚', proto: 'shed' },
]);

/** Every prototype key the catalogue advertises. The renderer is asserted against this. */
export const PROCEDURAL_PROTOS: readonly string[] = PROCEDURAL_ASSETS.map((a) => a.proto!).filter(Boolean);
