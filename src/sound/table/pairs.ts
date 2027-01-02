// What each pair should sound like when one thing meets another, and how near each sound set of the materials is to it: the words beside
// heard.json (what the physics really plays for every pair, tools/sound/table.mjs). From docs/research/physics-properties/
// 09-what-things-sound-like.md, sections 1 and 3; nearly all of it reasoned, not measured, as it says there.
import type { State } from './rows';

/** [ms, set, loudness in thousandths, 1 the harder recordings + 2 a scrape or a roll, pitch in hundredths] */
export type Heard = [ms: number, set: number, loud: number, how: number, pitch: number];
/** parts still in place, of how many, how many broke, litres run out, how far it caved in (cm), the striker's own front (cm) */
export type Left = [here: number, of: number, broke: number, litres: number, deep: number, mine: number];
export interface HeardFile {
  sound0: number;
  sets: { id: string; name: string; needs: string }[];
  mats: { id: string; name: string; group: string; set: number; pitch: number; loud: number }[];
  things: { id: string; name: string; group: string; mats: string[] }[];
  rams: { id: string; name: string; kg: number }[];
  /** what a foot is heard as on each ground: ground, 1 running, what plays */
  steps: [ground: string, run: number, heard: Heard[]][];
  drops: [thing: string, ground: string, left: Left, heard: Heard[]][];
  /** striker, thing, km/h (for the weight let go: metres above it), how it was left, what was heard */
  hits: [by: string, thing: string, speed: number, left: Left, heard: Heard[]][];
}

/** is a set's recording (softer, harder) of the stuff itself, or of something else, and of what */
export const SETS: Record<string, { soft: State; hard: State; is: string }> = {
  none: { soft: 'silent', hard: 'silent', is: 'Nothing' },
  masonry: { soft: 'standin', hard: 'standin', is: 'one knock out of a body falling on dirt' },
  stone: { soft: 'standin', hard: 'standin', is: 'the same knock as block, a little higher' },
  ceramic: { soft: 'standin', hard: 'standin', is: 'glass, played lower' },
  sheet: { soft: 'standin', hard: 'standin', is: 'a pole struck; harder, a car crash with it' },
  steel: { soft: 'own', hard: 'own', is: 'a steel pole; harder, a hoop\'s pipe' },
  container: { soft: 'standin', hard: 'standin', is: 'a car door shut; harder, a car crash' },
  wood: { soft: 'own', hard: 'own', is: 'a wooden box knocked, and smashed' },
  board: { soft: 'standin', hard: 'own', is: 'the same wooden box as timber' },
  glass: { soft: 'standin', hard: 'own', is: 'broken pieces for a tap; harder, glass smashed' },
  plastic: { soft: 'standin', hard: 'standin', is: 'a car door shut' },
  rubber: { soft: 'standin', hard: 'standin', is: 'a punch' },
  cloth: { soft: 'standin', hard: 'standin', is: 'a bush rustling' },
  card: { soft: 'standin', hard: 'standin', is: 'a shoe on the floor' },
  produce: { soft: 'standin', hard: 'standin', is: 'a punch' },
  flesh: { soft: 'own', hard: 'own', is: 'a punch; harder, a body falling' },
  ground: { soft: 'own', hard: 'standin', is: 'feet scuffing; harder, a punch' },
  sand: { soft: 'standin', hard: 'standin', is: 'feet scuffing; harder, a punch' },
  leaves: { soft: 'own', hard: 'own', is: 'a bush' },
  water: { soft: 'own', hard: 'own', is: 'water splashed, and plunged into' },
  vehicle: { soft: 'own', hard: 'own', is: 'a panel\'s clank; harder, a car crash' },
};

export type By = 'vehicle' | 'body' | 'hard' | 'ball';
export const BY: Record<string, By> = { stone: 'hard', block: 'hard', hammer: 'hard', container: 'hard', ball: 'ball', person: 'body', animal: 'body', okada: 'vehicle', saloon: 'vehicle', trotro: 'vehicle', tipper: 'vehicle' };
type Four = Record<By, string>;
const four = (vehicle: string, body: string, hard: string, ball: string): Four => ({ vehicle, body, hard, ball });
/** what is struck, by its kind: what each striker should draw out of it */
export const SHOULD: Record<string, Four> = {
  container: four('A deep boom and the car\'s crunch together, then a rattle', 'A dull boom, the body under it', 'A brighter boom, a tick from the striker', 'A soft boom'),
  sheet: four('Sheet crumpling and the crunch at once, a rattle after', 'Sheet leads, the body under it', 'Short, bright, and it rattles', 'Sheet only'),
  gate: four('A crunch, the gate booming, then its leaf falling', 'A rattle of the gate, the body under it', 'The gate rings; lower for a sledgehammer', 'A rattle'),
  rail: four('A crunch, the rail clanging, then a long scrape', 'The body; the rail hardly moves', 'The rail rings', 'A dull tap'),
  pole: four('A crunch, the pole ringing, its plate or lamp rattling', 'The body, the pole faintly', 'The pole rings clear', 'The pole, quiet'),
  concrete: four('The car alone, with a thump. Concrete does not ring', 'The body alone', 'The striker: a stone\'s knock, iron\'s clang', 'The ball'),
  wall: four('The crunch, then blocks landing one after another', 'The body; the wall says nothing', 'A dull knock; lumps after it if it breaks', 'The ball'),
  masonry: four('A dull knock, then it tumbles', 'The body', 'A short knock, no ring', 'The ball'),
  window: four('Glass bursting, the car under it, shards after', 'A low thud if it holds; glass if it breaks', 'A tap if it holds; a smash and shards if it breaks', 'As a stone, without the ball\'s own sound'),
  toughened: four('One burst, then a hiss of small lumps', 'A low thud from the big pane', 'A tap; or one burst and a hiss of lumps', 'A low thud'),
  windscreen: four('A dull crack, nothing falling', 'The body, then a crack', 'A crack', 'A thud, no crack'),
  kiosk: four('Boards breaking, the crunch, then the roof landing', 'A panel, the body under it', 'A panel\'s knock; a hammer goes through', 'A panel, quiet'),
  wood: four('A crack and splinters, the car under it', 'The body, a knock', 'A knock; a crack if it goes', 'A light knock'),
  tank: four('Full: a dull thump, then seconds of water. Empty: a hollow boom', 'The body on a full tank; a boom from an empty one', 'Short and dull when full', 'A quiet boom'),
  drum: four('A boom and a ring, then it rolls', 'The drum, the body under it', 'The drum rings; full, it only thuds', 'The drum, quiet'),
  bell: four('A clear bell note, then it rolls', 'The body, a faint ring', 'Rings like a bell', 'A faint ring'),
  iron: four('A heavy double clank', 'The body', 'A deep short clank', 'Nothing much'),
  pot: four('A crunch of clay', 'A dull knock', 'A hollow knock; or it breaks into a few big pieces', 'A hollow knock'),
  bottle: four('A pop of glass under the wheel', 'A clink', 'A clink; or a small bright smash', 'A clink'),
  plastic: four('A clatter, or a flat crack', 'A clatter', 'A hollow tok', 'A light tok'),
  tyre: four('The car\'s panel; the tyre only thuds', 'Two dull thuds', 'A thud. Rubber keeps the striker silent', 'A thud'),
  soft: four('The car, muffled', 'A soft thump', 'A soft thump: no clang, no knock', 'Nearly nothing'),
  food: four('A wet crush', 'A soft thud', 'A thud; a slap if it bursts', 'Nearly nothing'),
  cloth: four('Cloth pulled tight, a rip, poles cracking', 'A flap of cloth', 'A flap', 'A flap'),
  body: four('A dull heavy thud, a panel under it, another on landing', 'Two bodies, one thud', 'A flat smack', 'A slap'),
  vehicle: four('Lightly, a panel. Hard, one crunch for the two, and glass', 'The body, the panel, a second thud on landing', 'A panel, and a tick', 'A panel, quiet'),
};
/** what a thing is dragged on, where that is not its first part */
export const RUBS: Record<string, string> = { container_shop: 'container', windscreen: 'laminated', window: 'glass', shop_glass: 'tempered', tarpaulin: 'cloth', polytank: 'polytank' };
export const CLASS: Record<string, keyof typeof SHOULD> = {
  block_wall: 'wall', block: 'masonry', brick: 'masonry', kerb: 'concrete', tile: 'pot', stone: 'masonry', rock: 'concrete', window: 'window', shop_glass: 'toughened', windscreen: 'windscreen',
  container_shop: 'container', wood_kiosk: 'kiosk', booth: 'sheet', gate: 'gate', road_sign: 'pole', bollard: 'concrete', fence: 'gate', manhole: 'iron', tyre: 'tyre', roof_sheet: 'sheet',
  plank: 'wood', odum_plank: 'wood', bamboo: 'wood', table: 'wood', chair: 'plastic', bottle: 'bottle', pot: 'pot', polytank: 'tank', drum: 'drum', gas: 'bell', jerrycan: 'plastic', water_bottle: 'plastic',
  carton: 'soft', yam: 'food', tomatoes: 'food', coconut: 'food', tarpaulin: 'cloth', mattress: 'soft', rice: 'soft', car: 'vehicle', cow: 'body', dummy: 'body', goat: 'body',
  lamp_post: 'pole', concrete_pole: 'concrete', guard_rail: 'rail',
};
/** what a thing says by itself or in use: none of it is in the game */
export const ITSELF: Record<string, string> = {
  block_wall: 'Nothing', block: 'Grates as it is set on another', brick: 'A clink against another', kerb: 'A grind when it is levered', tile: 'A clink in the stack', stone: 'Skips and rolls',
  rock: 'Grinds when it is rolled', window: 'Slides in its frame; rattles in wind', shop_glass: 'Its door\'s sweep and thud', windscreen: 'Rain and wipers on it', container_shop: 'Its doors: a bolt, a squeal, a boom',
  wood_kiosk: 'Its hatch propped open; it creaks', booth: 'Its flap let down', gate: 'Squeals on its hinges, bangs, bolts', road_sign: 'Hums and rattles in wind', bollard: 'Nothing',
  fence: 'Rattles in wind and when climbed', manhole: 'Clanks twice under a wheel', tyre: 'Rolls; bounces', roof_sheet: 'Booms and flaps in wind, ticks in heat', plank: 'Slides on another; bends and creaks',
  odum_plank: 'As a plank, deeper', bamboo: 'Knocks against others, hollow', table: 'Its legs dragged', chair: 'Scrapes; creaks when sat in', bottle: 'Opened, poured, set down, rolled', pot: 'Its lid; water in it',
  polytank: 'Fills, overflows, creaks in the sun', drum: 'Rolls on its rim; sloshes', gas: 'Its valve hisses; it rolls', jerrycan: 'Sloshes; glugs as it pours', water_bottle: 'Crackles in the hand; its cap',
  carton: 'Opened, folded, torn, taped', yam: 'Peeled, cut', tomatoes: 'Nothing', coconut: 'Water moves in it; cut open', tarpaulin: 'Flaps; rain drums on it', mattress: 'A sigh when sat on',
  rice: 'Shifts as it is lifted; pours', car: 'Its engine: see Vehicles', cow: 'Lows; its bell', dummy: 'Nothing: it is a dummy', goat: 'Bleats', lamp_post: 'Its lamp hums', concrete_pole: 'Its wires hum',
  guard_rail: 'Ticks as it cools',
};

const worst: Record<State, number> = { own: 0, made: 1, standin: 2, silent: 3 };
/** how good what was heard is: by what is loud enough in it to be noticed (a scrape is a knock said over again: no scrape has been recorded) */
export function stateOf(heard: readonly Heard[], sets: readonly { id: string }[]): State {
  if (!heard.length) return 'silent';
  const most = Math.max(...heard.map((h) => h[2]));
  let s: State = 'own';
  for (const h of heard) if (h[2] > most * 0.35) { const q = SETS[sets[h[1]].id], k = h[3] & 2 ? 'standin' : h[3] & 1 ? q.hard : q.soft; if (worst[k] > worst[s]) s = k; }
  return s;
}
/** what was heard in words: each set once, in the order they come, the first few */
export const BRIEF: Record<string, string> = {
  masonry: 'block', stone: 'stone', ceramic: 'tile', sheet: 'sheet', steel: 'steel', container: 'container', wood: 'timber', board: 'boards', glass: 'glass', plastic: 'plastic', rubber: 'rubber', cloth: 'cloth',
  card: 'card', produce: 'fruit', flesh: 'flesh', ground: 'earth', sand: 'sand', leaves: 'leaves', water: 'water', vehicle: 'car body',
};
export function wordsOf(heard: readonly Heard[], sets: readonly { id: string; name: string }[], most = 3): string {
  const seen = new Map<number, number>();
  for (const h of heard) seen.set(h[1], Math.max(seen.get(h[1]) ?? 0, h[2]));
  const top = [...seen].sort((a, b) => b[1] - a[1]).slice(0, most).map(([s]) => s);
  const o = [...seen.keys()].filter((s) => top.includes(s)).map((s) => BRIEF[sets[s].id]).join(', ');
  return o.charAt(0).toUpperCase() + o.slice(1);
}
