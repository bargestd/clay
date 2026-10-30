// The engine's playground pages, for the homes that list them: the engine's own (index.html, the library's) and a game's
// (Accra Flight's /playground.html imports this list). Each scene opens on its own as <page>#<scene's slug>.

export interface PlaygroundPage {
  title: string;
  /** relative to this directory */
  href?: string;
  blurb: string;
  /** its scenes, as the page names them (a link each) */
  scenes: string[];
  /** where it stands, in a line */
  state: string;
}

export const PAGES: PlaygroundPage[] = [
  {
    title: 'Ragdoll',
    href: 'ragdoll.html',
    blurb: 'Flat dummy people and animals on muscles under a nervous system: standing, pushes, falls, getting up, walking by motion capture, crowds, hits.',
    scenes: ['Standing', 'Pushes', 'Falls', 'Getting up', 'Walking', 'Crowd', 'Hit', 'Animals'],
    state: 'Stands and steps out of shoves; falls, catches itself, gets up; walks by mocap and staggers when knocked; crowds kinematic until touched',
  },
  {
    title: 'Impacts',
    href: 'impact.html',
    blurb: 'Rigid bodies on a plain floor: materials bouncing and sliding, stacks, walls, dominoes, a wrecking ball, projectiles, explosions, a bridge that breaks.',
    scenes: ['Materials', 'Stack', 'Wall', 'Dominoes', 'Wrecking ball', 'Projectiles', 'Explosion', 'Bridge', 'Friction ramp', 'Momentum'],
    state: 'Done: bounce, friction and momentum checked against their formulas',
  },
  {
    title: 'Vehicle crashes',
    blurb: 'Flat dummy bicycles, motorcycles, cars and trucks: crumple zones, what breaks off, riders thrown, people struck.',
    scenes: [],
    state: 'Planned (stage S6)',
  },
];

/** a scene's name as it goes in the address: "Getting up" -> "getting-up" */
export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** the scene the address names (#walking), or the first */
export function sceneFromHash<T extends { name: string }>(scenes: T[]): T {
  const h = decodeURIComponent(location.hash.slice(1));
  return scenes.find((s) => slug(s.name) === h) ?? scenes[0];
}

/** the address follows the scene chosen, so a reload or a shared link opens it again */
export function hashScene(name: string): void {
  history.replaceState(null, '', `#${slug(name)}`);
}
