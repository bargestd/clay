/**
 * Turning a model file's path into a library entry — the pure half of the asset
 * manifest.
 *
 * The library is folder-scanned (`assetManifest.ts`), so *this* is where a path
 * becomes a name, a category and — most importantly — an **id**. The id is what
 * a saved world stores, so it has to be stable across runs, machines and builds.
 * The importer this replaces used `'imp_' + file.name + '_' + Date.now()`, which
 * meant every reload minted a new id and every previously-placed asset lost its
 * model. Ids here are derived from the path alone.
 *
 * Kept free of `import.meta.glob` (and therefore of Vite) so it can be tested
 * under Node, which is the whole reason it is a separate file.
 */

/** A library entry as derived from a file path — no URL, no bytes. */
export interface ParsedAssetPath {
  /** Stable, path-derived id: `<category-slug>/<file-slug>`. Never random. */
  readonly id: string;
  /** Display name: `coconut_palm.glb` -> `Coconut Palm`. */
  readonly name: string;
  /** Display category: the containing folder, prettified. */
  readonly category: string;
  /** Lowercased search terms — category words plus name words. */
  readonly tags: readonly string[];
}

/**
 * Folders whose name is not a good shelf label.
 *
 * A *display* alias only: an unlisted folder falls back to its own title-cased
 * name, so adding `model-assets/lighthouses/` needs no entry here and simply
 * shelves as "Lighthouses". That safe default is what stops this table rotting
 * the way `TOOL_TAB` did (see `ui/toolDockTab.ts`) — a missing row costs a nicer
 * label, never a missing asset.
 */
const CATEGORY_ALIASES: Readonly<Record<string, string>> = {
  ground: 'Nature',
  'airport-props': 'Airport',
  aeroplanes: 'Aircraft',
  aviation: 'Aircraft',
  'model-assets': 'Models',
  assets: 'Misc',
  pickups: 'Pickups',
};

/**
 * Trailing words that describe the *file* rather than the thing: marketplace
 * boilerplate on downloaded models. Stripped from the display name only — the
 * id keeps the raw stem, so `x.glb` and `x_compressed.glb` stay two entries
 * rather than colliding into one.
 */
const NAME_NOISE = [
  'game ready',
  'game ready asset',
  'low poly',
  'png realistic',
  'compressed',
  'asset',
  'free',
  'download',
];

/** `Mazda RX-7` reads better than `Mazda Rx 7`: a short alphabetic run glued to
 *  digits is a model designation (rx7, l200, rc8, ki105), not a word. */
const DESIGNATION = /^[a-z]{1,3}\d+$/;

/** Path/filename -> lowercase hyphenated slug. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

/** `low_poly_cars_pack` -> `Low Poly Cars Pack`; `mazda_rx7` -> `Mazda RX7`. */
export function titleCase(stem: string): string {
  const words = stem
    .replace(/[_\-.]+/g, ' ')
    // splitCamel: `fishingBoat` -> `fishing Boat`
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
  return words
    .map((w) => (DESIGNATION.test(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

/** Drop marketplace boilerplate from the *end* of a display name. */
function stripNoise(name: string): string {
  let out = name;
  // Longest phrases first, and repeat: `..._low_poly_game_ready` sheds both.
  const ordered = [...NAME_NOISE].sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed) {
    changed = false;
    for (const noise of ordered) {
      const tail = new RegExp(`[\\s-]${noise.replace(/ /g, '[\\s-]')}$`, 'i');
      if (tail.test(out) && out.replace(tail, '').trim().length > 0) {
        out = out.replace(tail, '').trim();
        changed = true;
      }
    }
  }
  return out;
}

/**
 * Read a model path into a library entry.
 *
 * `path` may be absolute, relative or glob-relative — only the last two
 * segments are consulted, so `../../model-assets/beach/x.glb` and
 * `/src/sculptor/model-assets/beach/x.glb` parse identically. That matters
 * because Vite hands `import.meta.glob` keys back relative to the importing
 * module, which is not the shape anything else in the codebase uses.
 */
export function parseAssetPath(path: string): ParsedAssetPath {
  const segments = path.split('/').filter((s) => s.length > 0 && s !== '.' && s !== '..');
  const file = segments[segments.length - 1] ?? 'asset.glb';
  const folder = segments[segments.length - 2] ?? '';
  const stem = file.replace(/\.(glb|gltf)$/i, '');

  const categorySlug = slugify(folder);
  const category = CATEGORY_ALIASES[categorySlug] ?? (categorySlug ? titleCase(folder) : 'Misc');
  const name = stripNoise(titleCase(stem)) || titleCase(stem);

  const id = `${categorySlug || 'misc'}/${slugify(stem)}`;
  const tags = Array.from(
    new Set(
      `${category} ${name} ${stem.replace(/[_\-.]+/g, ' ')}`
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 1),
    ),
  );

  return { id, name, category, tags };
}

/** `4105436` -> `3.9 MB`. Shown on cards so an author can see what a drop costs. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
