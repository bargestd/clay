// What differs between two copies of an edit file (world.json, city-edits.json), as a list: what a Save puts onto a file
// somebody else has saved since, and how work that was never saved comes back (src/data/kept.ts). Finding them and laying them
// over another copy is Rust's (wasm/clay-doc, through src/data/editFile.ts); here is what one is, and how it is said in words.
//
// A change is one part of the file: at most three steps in ("blocks", "43,9", "kerbs"), a thing of a list by its own id
// ("bridges", id=city-12), never by its place in the list, which moves. Two sets of changes clash only where they give one
// part different values.

/** a step in: an object's key, or the thing of a list whose `by` is `id` */
export type Step = string | { by: string; id: string | number };
export interface Change {
  path: Step[];
  /** what was there (absent: nothing) and what is there now (absent: taken out) */
  was?: unknown;
  now?: unknown;
  /** a thing new to a list: what it comes after (absent: the first) */
  after?: string | number;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const NAMES: Record<string, string> = {
  settings: 'Settings', blocks: 'Block', landmarks: 'Landmark', roads: 'Road', bridges: 'Bridge', drains: 'Drain', hedges: 'Hedge', sculpt: 'Sculpted ground',
  paint: 'Painted ground', grass: 'All grass', grassPatches: 'Grass area', assets: 'Placed asset', assetFiles: 'Imported model', powerLines: 'Power line',
  waterFeatures: 'Water feature', trees: 'Tree of your own', cars: 'Car', people: 'Person', walks: 'Walking path', paths: 'Road path', vegAreas: 'Planted area', heads: 'Traffic light', boards: 'Junction board', bins: 'Bin', stands: 'Selling point', fuel: 'Fuel station',
  layers: 'Groups in the list', fx: 'Effect', sounds: 'Sound', poles: 'Street light', signs: 'Road sign', flags: 'Flag', lights: 'Light', triggers: 'Trigger area', hooks: 'Scripts on',
  structures: 'Structure', areas: 'Named area', surfaces: 'Road surface', nodes: 'Road nodes', signals: 'Signals', water: 'Water body', cityWater: 'City water',
};
/** a change in words: what it is, which one, what was done */
export function sayChange(c: Change): { what: string; which: string; did: 'added' | 'deleted' | 'changed' } {
  const [top, ...rest] = c.path;
  const v = (isObj(c.now) ? c.now : isObj(c.was) ? c.was : {}) as Obj;
  const word = String(top ?? 'Everything'), named = typeof v.name === 'string' && v.name ? v.name : '';
  const plain = word.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return {
    what: NAMES[word] ?? plain[0].toUpperCase() + plain.slice(1),
    which: named || rest.map((s) => (typeof s === 'string' ? s : String(s.id))).join(' · '),
    did: c.now === undefined ? 'deleted' : c.was === undefined ? 'added' : 'changed',
  };
}
