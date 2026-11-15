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
    blurb: 'Flat dummy people and animals on muscles under a nervous system: standing, pushes, falls, getting up, walking and running by motion capture, uneven ground, crowds, hits, holding on to walls, rails and posts, teetering at a ledge, struck by a car, riding a bicycle or a motorbike.',
    scenes: ['Standing', 'Pushes', 'Falls', 'Getting up', 'Walking', 'Ground', 'Crowd', 'Hit', 'Holding on', 'Car', 'Riding', 'Animals'],
    state: 'Stands and steps out of shoves; falls, catches itself, gets up; walks and runs by mocap and stumbles on when knocked, a runner diving when it falls; stands on slopes and kerbs, walks over kerbs and down stairs; crowds kinematic until touched; struck by a saloon or a van, wraps over it or is thrown ahead (throw distances as crash reconstructions); rides a bicycle or a motorbike, leaning into turns, thrown off when struck or riding into a car; shoved at a wall it takes it on its hands and pushes off, grabs a rail or a post, teeters at a ledge',
  },
  {
    title: 'Impacts',
    href: 'impact.html',
    blurb: 'Rigid bodies on a plain floor: materials bouncing and sliding, stacks, walls, dominoes, a wrecking ball, projectiles, explosions, a bridge that breaks.',
    scenes: ['Materials', 'Stack', 'Wall', 'Dominoes', "Newton's cradle", 'Wrecking ball', 'Projectiles', 'Explosion', 'Bridge', 'Friction ramp', 'Momentum'],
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
