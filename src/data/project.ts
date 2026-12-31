// Which project this page has open, and where that project's files are (docs/research/studio, D6). The city is the one that needs no
// saying: its edits are public/edits, as they always were. Any other is a folder of its own (projects/<id>: its clay.project.json,
// world.json and assets/), named by project.html before anything reads a file. What a browser keeps for a project (work not saved
// yet, where the view was, where its files came from) is kept under the project's own name, so two never mix.
/** clay.project.json */
export interface ProjectFile {
  clay: 1;
  name: string;
  /** the version of Clay it was made with */
  engine: string;
  /** a block's side (m) and how many there can be each way */
  block: number;
  grid: [number, number];
}
interface Where { id: string; name: string; world: string; save: string; assets: string; asset(name: string): string }

const base = (): string => import.meta.env.BASE_URL;
const CITY: Where = { id: '', name: 'City', get world() { return `${base()}edits/world.json`; }, save: '/__world', get assets() { return `${base()}edits/assets/`; },
  asset: (n) => `/__asset?name=${encodeURIComponent(n)}` };
let open: Where = CITY;

export const PROJECT_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const project = (): Where => open;
export function openProject(id: string, name: string): void {
  if (!PROJECT_ID.test(id)) throw new Error(`not a project's name: ${id}`);
  const at = `/__projects/${id}`;
  open = { id, name, world: `${at}/world.json`, save: `${at}/world.json`, assets: `${at}/assets/`, asset: (n) => `${at}/assets/${encodeURIComponent(n)}` };
}
/** a name this browser keeps something under: the city's as it was, another project's its own */
export const ofProject = (key: string): string => (open.id ? `${key}@${open.id}` : key);
