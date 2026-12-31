/**
 * The asset library, scanned from the filesystem at build time.
 *
 * Every `.glb` under `src/sculptor/model-assets/**` and `src/assets/**` becomes
 * a library card. Drop a file into a folder and it appears in the panel, shelved
 * under that folder's name — there is no table to update, which is the point:
 * this repo has already watched one hand-written registry rot (`ui/toolDockTab.ts`),
 * and ~115 MB of models were sitting unreachable in the tree because reaching
 * them meant adding a row.
 *
 * WHY `?url` AND NOT AN IMPORT. The query hands back a *path string* and asks
 * Vite to emit the file as a build asset. So a manifest of 40 models costs 40
 * strings, and the bytes only cross the network when an author actually places
 * one (`useGLTF` fetches on demand). Importing them properly would pull every
 * model into the module graph and into the initial payload.
 *
 * WHY `.glb` ONLY. A `.gltf` references its `.bin` and textures as sibling
 * paths, which survive neither content-hashing nor the flat `dist/assets/`
 * layout. `.glb` is one self-contained file, so it is the only thing safe to
 * emit this way. `src/assets/buildings/large_low_poly_building/scene.gltf` is
 * deliberately not in the library for that reason.
 *
 * WHY `src/assets/**` IS SCANNED, NOT MOVED. The game imports those models by
 * relative path (`engine/environment/GroundSetup.ts`, `engine/pickupAssets.ts`,
 * `engine/aircraftScene.ts`). Moving them to tidy the editor would break the
 * game, so the editor reaches across instead.
 */
import { parseAssetPath, type ParsedAssetPath } from './assetPath';

/** A model the library can place: a parsed path plus the URL Vite emitted. */
export interface ManifestEntry extends ParsedAssetPath {
  readonly url: string;
  /** Source path, for debugging a surprising category. */
  readonly path: string;
}

/**
 * Vite rewrites these at build time; both are static string literals because
 * `import.meta.glob` is a compile-time transform and cannot take a variable.
 */
const MODEL_ASSETS = import.meta.glob('../../model-assets/**/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const SHARED_ASSETS = import.meta.glob('../../../assets/**/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/**
 * Merge globbed path->url maps into library entries.
 *
 * Split from the globs themselves so the merge rules — ordering, id collision
 * handling — are testable without Vite. Ids collide only when two folders slug
 * to the same category *and* hold the same filename; first writer wins and the
 * loser is dropped rather than silently shadowing, because two cards that place
 * different models under one id would corrupt any world that saved a reference.
 */
export function buildManifest(...maps: readonly Record<string, string>[]): ManifestEntry[] {
  const byId = new Map<string, ManifestEntry>();
  for (const map of maps) {
    for (const path of Object.keys(map).sort()) {
      const url = map[path];
      if (!url) continue;
      const parsed = parseAssetPath(path);
      if (byId.has(parsed.id)) continue;
      byId.set(parsed.id, { ...parsed, url, path });
    }
  }
  return [...byId.values()].sort(
    (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );
}

/** Every model the build found, sorted by category then name. */
export const MODEL_MANIFEST: readonly ManifestEntry[] = buildManifest(MODEL_ASSETS, SHARED_ASSETS);
