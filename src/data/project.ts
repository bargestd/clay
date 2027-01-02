// Which project this page has open, and where that project's files are (docs/research/studio, D6). The city is the one that needs no
// saying: its edits are public/edits, as they always were. Any other is a folder of its own (projects/<id>: its clay.project.json,
// world.json and assets/), named by project.html before anything reads a file. What a browser keeps for a project (work not saved
// yet, where the view was, where its files came from) is kept under the project's own name, so two never mix.
import { SERVED } from '../core/served';
import type { Packs } from './packs';
import type { TargetId } from './targets';

/** clay.project.json */
export interface ProjectFile {
  clay: 1;
  name: string;
  /** the version of Clay it was made with */
  engine: string;
  /** a block's side (m) and how many there can be each way */
  block: number;
  grid: [number, number];
  /** what it is built for (./targets.ts), each with only what differs there from the project; none said: the web */
  targets?: Partial<Record<TargetId, object>>;
  /** the engine's larger systems it has turned on (./packs.ts); none said: none */
  packs?: Packs;
  /** in an exported game: where it is looked at from as it opens, and the scripts there are */
  start?: { x: number; y: number; z: number; yaw: number; pitch: number };
}
interface Where { id: string; name: string; /** its folder, with a slash at the end */ root: string; world: string; /** the folder of its scripts */ scripts: string; save: string; assets: string; asset(name: string): string }

const base = (): string => import.meta.env.BASE_URL;
const CITY: Where = { id: '', name: 'City', root: '', get world() { return `${base()}edits/world.json`; }, get scripts() { return SERVED ? '/__city/scripts' : `${base()}edits/scripts`; }, save: '/__world', get assets() { return `${base()}edits/assets/`; },
  asset: (n) => `/__asset?name=${encodeURIComponent(n)}` };
let open: Where = CITY;

export const PROJECT_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const project = (): Where => open;
export function openProject(id: string, name: string): void {
  if (!PROJECT_ID.test(id)) throw new Error(`not a project's name: ${id}`);
  const at = `/__projects/${id}`;
  open = { id, name, root: `${at}/`, world: `${at}/world.json`, scripts: `${at}/scripts`, save: `${at}/world.json`, assets: `${at}/assets/`, asset: (n) => `${at}/assets/${encodeURIComponent(n)}` };
}
/** the project a game was exported from, in the folder beside its page: read, never written */
export function openShipped(name: string): void {
  const root = new URL('project/', document.baseURI).href;
  open = { id: 'game', name, root, world: `${root}world.json`, scripts: `${root}scripts`, save: '', assets: `${root}assets/`, asset: () => '' };
}
/** a name this browser keeps something under: the city's as it was, another project's its own */
export const ofProject = (key: string): string => (open.id ? `${key}@${open.id}` : key);
