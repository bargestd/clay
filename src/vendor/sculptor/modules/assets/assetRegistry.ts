/**
 * The asset library: what the browser panel lists and what `placeAsset` looks up.
 *
 * Three sources feed it, in this order:
 *   1. built-in procedural prototypes (`proceduralAssets.tsx`) — no files, no fetch
 *   2. every `.glb` the build found (`assetManifest.ts`) — folder-scanned
 *   3. group arrangements (`assetGroups.ts`) — a card that places several assets
 *   4. models the author imports at runtime, session-scoped
 *
 * A tiny external store (rather than zustand) because the library is *content*,
 * not editor state: it is not undoable, not serialised, and not part of a world.
 * `useSyncExternalStore` is all the panel needs to re-render when an import lands.
 */
import { MODEL_MANIFEST } from './assetManifest';
import { PROCEDURAL_ASSETS } from './proceduralCatalog';
import { groupAssetDefs } from './assetGroups';

export type AssetKind = 'procedural' | 'gltf' | 'group';

export interface AssetDef {
  /** Stable across runs — a saved world stores this. See `assetPath.ts`. */
  id: string;
  name: string;
  category: string;
  /** Emoji shown until (or unless) a rendered thumbnail exists. */
  icon: string;
  kind: AssetKind;
  /** Lowercased search terms. */
  tags: readonly string[];
  /** Procedural prototype key (`kind === 'procedural'`). */
  proto?: string;
  /** Model URL (`kind === 'gltf'`) — a build asset path, or an object URL for imports. */
  url?: string;
  /** Group arrangement key (`kind === 'group'`). */
  group?: string;
  /** Known byte size, when the source could tell us (imports can, builds cannot). */
  sizeBytes?: number;
  /** True for session-scoped imports: their object URL dies on reload. */
  ephemeral?: boolean;
}

/** Categories are listed in this order; anything unlisted follows, alphabetically. */
const CATEGORY_ORDER = [
  // ACCRA: the game's own props kit first (src/render/kit/models.ts)
  'Accra trade',
  'Accra events',
  'Accra utilities',
  'Accra signs',
  'Accra coast',
  'Groups',
  'Nature',
  'Beach',
  'Props',
  'Vehicles',
  'Buildings',
  'Airport',
  'Aircraft',
  'Pickups',
  'Models',
  'Misc',
];

const categoryRank = (c: string) => {
  const i = CATEGORY_ORDER.indexOf(c);
  return i === -1 ? CATEGORY_ORDER.length : i;
};

/** Sort assets the way the panel shows them: category order, then name. */
export function sortAssets(list: readonly AssetDef[]): AssetDef[] {
  return [...list].sort(
    (a, b) =>
      categoryRank(a.category) - categoryRank(b.category) ||
      a.category.localeCompare(b.category) ||
      a.name.localeCompare(b.name),
  );
}

/** Emoji shelf glyphs. A missing entry costs a generic box, never a missing card. */
const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  Beach: '🏖',
  Nature: '🌿',
  Props: '📦',
  Vehicles: '🚗',
  Aircraft: '✈️',
  Airport: '🛫',
  Buildings: '🏢',
  Pickups: '🛢',
  Groups: '🧩',
  Models: '📦',
  Misc: '📦',
};

export const iconForCategory = (category: string) => CATEGORY_ICONS[category] ?? '📦';

const fromManifest = (): AssetDef[] =>
  MODEL_MANIFEST.map((entry) => ({
    id: entry.id,
    name: entry.name,
    category: entry.category,
    icon: iconForCategory(entry.category),
    kind: 'gltf' as const,
    tags: entry.tags,
    url: entry.url,
  }));

let assets: AssetDef[] = sortAssets([...groupAssetDefs(), ...PROCEDURAL_ASSETS, ...fromManifest()]);
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export const assetStore = {
  list: () => assets,
  get: (id: string) => assets.find((a) => a.id === id),
  categories: () => Array.from(new Set(assets.map((a) => a.category))),
  /**
   * Add or replace by id. Replacement matters for group definitions, which
   * register after the store is first built.
   */
  add: (a: AssetDef) => {
    assets = sortAssets([...assets.filter((x) => x.id !== a.id), a]);
    emit();
  },
  addMany: (list: readonly AssetDef[]) => {
    const incoming = new Set(list.map((a) => a.id));
    assets = sortAssets([...assets.filter((x) => !incoming.has(x.id)), ...list]);
    emit();
  },
  /** ACCRA: out of the library (a file taken out of the project) */
  drop: (id: string) => {
    assets = assets.filter((a) => a.id !== id);
    emit();
  },
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/**
 * Filter the library the way the panel does: an "All" category plus a free-text
 * query matched against name *and* tags.
 *
 * Extracted so it can be tested without rendering, and so the assets and
 * materials panels can share one definition of "search".
 */
export function filterAssets(
  list: readonly AssetDef[],
  category: string,
  query: string,
): AssetDef[] {
  const q = query.trim().toLowerCase();
  return list.filter((a) => {
    if (category !== 'All' && a.category !== category) return false;
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || a.tags.some((t) => t.includes(q));
  });
}
