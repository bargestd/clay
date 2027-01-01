// The packs' drawing code, each fetched where it is on and never else (src/data/packs.ts). One line a pack: the exported game leaves out the
// files that only the packs it does not use need, and finds them by these imports (tools/vite.player.config.ts).
export const loads = {
  sky: () => import('./sky'),
  water: () => import('./water'),
  plants: () => import('./plants'),
  cars: () => import('./cars'),
  people: () => import('./people'),
};
