// The sounds table as plain text, to hand to someone (or another assistant) who will look for recordings:
//   node tools/sound/tabletext.mjs      writes docs/research/physics-properties/sounds-to-find.txt
// The groups, footsteps and pairs come from src/sound/table; HITS below breaks the pairs into single sounds that somebody may have recorded
// ("a car into a gate" is a crunch, a gate booming and a gate falling), which is what the mixer puts together.
import { readFileSync, writeFileSync } from 'node:fs';
import { CATS, ROWS } from '../../src/sound/table/rows.ts';
import { CLASS, ITSELF, SHOULD } from '../../src/sound/table/pairs.ts';

const root = new URL('../../', import.meta.url), H = JSON.parse(readFileSync(new URL('src/sound/table/heard.json', root)));
const page = readFileSync(new URL('src/playground/sounds.tsx', root), 'utf8');
const STEP = new Function(`return ({${/const STEP[^{]*\{([\s\S]*?)\};/.exec(page)[1]}})`)();

/** thing: [what happens, what it sounds like][] */
const HITS = {
  'Vehicle crash': [['Car, light bump', 'One dull panel thump, no glass'], ['Car, hard crash', 'Crunch of steel, many small breaks over a second, no skid before it'], ['Lorry or bus, hard crash', 'As a car, much deeper and heavier'], ['Motorbike crash', 'Light metal clatter, no big panels'], ['Metal scraped along a wall or road', 'A steady harsh scrape, several seconds'], ['Car door or bonnet struck by hand', 'A hollow panel knock'], ['Car parts falling on the road', 'A bumper, a hubcap: clatter and a ring']],
  'Body': [['Punch or hard blow', 'A flat smack'], ['Body hit by something heavy', 'One dull low thud'], ['Body falls on hard ground', 'A thud, cloth and limbs after it'], ['Body falls on earth or sand', 'A soft thud']],
  'Sledgehammer': [['On concrete', 'A hard crack, a short clang from the hammer'], ['On steel', 'A heavy clang'], ['On wood', 'A deep knock']],
  'Stone': [['Small stone on concrete', 'A hard bright click, then it skips'], ['Small stone on sheet metal', 'A sharp tick and a rattle'], ['Boulder struck or rolled', 'A dull knock, a grind']],
  'Football': [['Kicked', 'A tight thump'], ['Bounces on hard ground', 'A hollow bounce'], ['Hits a wall, a fence, a metal gate', 'A slap; a rattle; a soft boom']],
  'Concrete block or brick': [['Knocked', 'A dull short knock, no ring'], ['Dropped on concrete', 'A thud with a crack in it'], ['Breaks', 'A crack, lumps falling'], ['Block wall comes down', 'A crack, then blocks landing one after another for a second or two'], ['Rubble settling', 'Small lumps and grit'], ['Dragged on concrete', 'A coarse grind'], ['Two bricks knocked together', 'A clink']],
  'Kerbstone, concrete bollard': [['Struck by stone', 'A dull hard knock'], ['Breaks', 'A deep crack']],
  'Floor tile': [['Tapped', 'A short clink'], ['Breaks on concrete', 'A bright crack into several clinks']],
  'Clay pot': [['Knocked', 'A hollow knock'], ['Breaks', 'A hollow crack, a few big pieces'], ['Lid put on', 'Clay on clay']],
  'Window glass': [['Tapped, holds', 'A short clear tick'], ['Breaks', 'A smash, then shards falling'], ['Shards landing', 'Bright tinkles, no smash first'], ['Walked or driven over', 'A gritty crunch']],
  'Shop front, car side window (toughened glass)': [['Knocked, holds', 'A low thud from a big pane'], ['Breaks', 'One burst, then a hiss of small lumps']],
  'Windscreen (laminated glass)': [['Cracks, holds', 'A dull crack, nothing falls'], ['Stone chips it', 'A sharp tick']],
  'Glass bottle': [['Tapped or set down', 'A clink'], ['Rolls on concrete', 'A light uneven roll'], ['Breaks', 'A small bright smash']],
  'Shipping container': [['Knocked by hand', 'A dull low boom'], ['Struck by a hammer', 'A loud deep boom with a rattle'], ['Hit by a vehicle, wall caves in', 'A deep boom and thick sheet buckling'], ['Dragged on concrete', 'A long low groaning scrape'], ['Door shut', 'A boom, then the bolts']],
  'Roofing sheet, metal booth (thin sheet)': [['Knocked', 'Short, bright, rattling'], ['Struck hard', 'A crash that buzzes on'], ['Crumples', 'Thin sheet bending and creasing'], ['Dropped on concrete', 'A wobbling crash'], ['Dragged', 'A thin screech']],
  'Steel gate': [['Knocked or shaken', 'A rattle at its hinges'], ['Struck by a hammer', 'A loud ring'], ['Falls flat', 'A big flat clang'], ['Dragged on concrete', 'A harsh scrape']],
  'Steel pole, street light, road sign': [['Struck', 'A clear ring'], ['Bends', 'A groan of steel'], ['Falls on the road', 'A long clang that bounces'], ['Sign plate rattles', 'A thin flat rattle'], ['Lamp breaks', 'A small pop of glass']],
  'Guard rail': [['Struck', 'A ring that runs along it'], ['Hit by a car', 'A clang and a buckle'], ['Car slides along it', 'A long steel scrape']],
  'Chain-link fence': [['Hit or shaken', 'A rattle that runs along it'], ['Torn', 'Wires snapping, a jangle']],
  'Manhole cover': [['Struck', 'A deep short clank'], ['Dropped into its frame', 'A heavy double clank'], ['Dragged', 'Iron on tar']],
  'Oil drum': [['Struck, empty', 'A boom and a ring'], ['Struck, full', 'A dull thud'], ['Dropped', 'A boom that bounces'], ['Rolls', 'A hollow rumble']],
  'Gas cylinder': [['Struck', 'Rings like a bell'], ['Dropped on concrete', 'A clear heavy ring'], ['Rolls', 'A ringing roll']],
  'Wood: plank, table, pallet': [['Knocked', 'One short knock'], ['Plank dropped flat', 'A slap and a bounce'], ['Breaks', 'A crack and splinters'], ['Creaks before it breaks', 'A long creak'], ['Dragged on concrete', 'A dry scrape']],
  'Plywood, wooden kiosk': [['Knocked', 'A hollow low knock'], ['Breaks', 'A flat crack, boards tearing'], ['Kiosk or shed comes down', 'Boards breaking, then the roof sheet landing']],
  'Bamboo': [['Knocked', 'A hollow, pitched tok'], ['Splits', 'A sharp crack'], ['Poles fall together', 'Hollow knocks, many']],
  'Tree': [['Trunk struck', 'A dead thud, leaves shaking'], ['Trunk cracks and falls', 'A long crack, a rush of leaves, a thud'], ['Branch snaps', 'A dry snap']],
  'Concrete electricity pole': [['Cracks', 'A deep crack, grit falling'], ['Falls', 'A very heavy thud, wires whipping']],
  'Plastic chair': [['Knocked over', 'A light clatter'], ['Breaks', 'A flat crack'], ['Dragged on concrete', 'A buzzing scrape']],
  'Polytank (big plastic water tank)': [['Struck, empty', 'A deep hollow boom'], ['Struck, full', 'A dull slap and thump'], ['Bursts', 'A crack, then hundreds of litres pouring out']],
  'Jerrycan, plastic bucket': [['Knocked or dropped, empty', 'A hollow tok'], ['Dropped, full', 'A heavy slosh and thud']],
  'Plastic bottle, water sachet': [['Dropped', 'A light tok and a crackle'], ['Crushed underfoot', 'A crackle'], ['Sachet bursts', 'A small wet pop']],
  'Tyre': [['Dropped or struck', 'A deep dead thud'], ['Bounces and rolls', 'Soft bounces, a rubber roll']],
  'Carton': [['Hit or dropped', 'A papery thump'], ['Crushed', 'A soft crunch'], ['Torn', 'Card ripping']],
  'Cloth, tarpaulin': [['Pulled tight suddenly', 'A snap of cloth'], ['Tears', 'A long rip'], ['Flaps', 'Heavy cloth in wind']],
  'Mattress, sack of rice': [['Hit or landed on', 'A soft thump'], ['Sack dropped', 'A heavy dead thud'], ['Sack splits', 'Grains pouring out']],
  'Yam, tomato, coconut': [['Yam dropped', 'A solid small thud'], ['Tomato bursts', 'A wet slap'], ['Coconut dropped', 'A hard hollow knock'], ['Fruit crushed under a wheel', 'A wet crush']],
  'Landing on soft ground': [['Something heavy lands on earth', 'A dull thud with grit'], ['Lands on sand', 'A soft puff'], ['Lands in mud', 'A wet slap'], ['Lands in a bush', 'A crash of leaves']],
  'Liquid let out': [['A tank or drum leaking', 'Steady pouring on concrete'], ['A bucket thrown', 'One splash on hard ground']],
};
/** already asked for by another line, or no sound at all */
const SAID = new Set(['car', 'cow', 'goat', 'dummy']);
/** the words an outsider will not know */
const WORDS = [['trotro', 'an old shared minibus, usually a worn diesel van'], ['okada', 'a small 125 to 150 cc motorbike taxi'], ['aboboyaa, pragya', 'a motor tricycle, for goods or for passengers'], ['mate', 'the trotro\'s conductor, who shouts the route'], ['polytank', 'a big black plastic water tank'], ['jerrycan', 'here a yellow plastic oil or water can'],
  ['roofing sheet', 'thin corrugated metal'], ['tar', 'an asphalt road'], ['skip', 'a large steel rubbish container (dumpster)'], ['speed ramp', 'a speed bump'], ['fufu', 'cassava and plantain pounded in a big wooden mortar with long pestles'], ['kelewele, bofrot', 'fried plantain, fried dough balls'], ['wawa, odum', 'a soft and a hard West African timber'],
  ['Circ', 'short for Kwame Nkrumah Circle, a bus stop'], ['the Odaw', 'a river in a concrete channel'], ['outdooring, Homowo', 'a baby-naming ceremony, a Ga festival'], ['Kotoka', 'Accra\'s airport'], ['the lights go off', 'a power cut']];

const o = [], put = (...l) => o.push(...l), ids = new Set();
const row = (...c) => { if (ids.has(c[0])) throw new Error(`twice: ${c[0]}`); ids.add(c[0]); put(c.map((s) => String(s).replaceAll('|', '/')).join(' | ')); };
const pad = (n) => String(n).padStart(2, '0');
const parts = []; let part = 0;
const head = (name, cols, say) => { part++; parts.push(name); put('', '', `=== PART ${part}: ${name.toUpperCase()} ===`, ...(say ? [say] : []), '', cols); };

head('Hits, breaks and scrapes', 'ID | Thing | What happens | What it should sound like', 'One sound on each line. The game mixes these itself for bigger moments, so a car into a gate needs no recording of its own.');
let n = 0; for (const [thing, l] of Object.entries(HITS)) for (const [when, like] of l) row(`HIT-${pad(++n)}`, thing, when, like);
const hits = n;
head('Things by themselves or in use', 'ID | Thing | What it should sound like'); n = 0;
for (const t of H.things) { const s = ITSELF[t.id]; if (!SAID.has(t.id) && s !== 'Nothing') row(`USE-${pad(++n)}`, t.name, s); }
const uses = n;
head('Footsteps', 'ID | Ground | Pace | What each step should sound like', 'Shoes unless it says otherwise. Single clean steps, at least six different ones for each line. Bare feet and flip-flops (charley-wote) as extras if found.'); n = 0;
for (const [g, run] of H.steps) row(`STEP-${pad(++n)}`, H.mats.find((m) => m.id === g).name, run ? 'Running' : 'Walking', STEP[g]);
const steps = n;
const CODE = { vehicles: 'CAR', boats: 'BOAT', people: 'PPL', hands: 'GUN', animals: 'ANI', water: 'SWIM', weather: 'WTH', nature: 'NAT', street: 'STR', market: 'MKT', home: 'HOME', power: 'PWR', gather: 'GATH', music: 'MUS', rail: 'RAIL', air: 'AIR', fire: 'FIRE', menus: 'MENU' };
let rows = 0;
for (const c of CATS) {
  if (!CODE[c.id]) continue;
  head(c.name, 'ID | Thing | When | What it should sound like', c.id === 'vehicles' ? 'For engines: a steady idle and steady running at low, middle and high revs, recorded separately, with no gear changes, horns or voices.' : '');
  ROWS.filter((r) => r.cat === c.id && !r.id.startsWith('menus/a-graph')).forEach((r, i) => { row(`${CODE[c.id]}-${pad(i + 1)}`, r.thing, r.when, r.like); rows++; });
}
put('', '', '=== FOR INFORMATION ONLY: DO NOT SEARCH FOR ANYTHING BELOW THIS LINE ===', 'The game makes these itself, from the sounds above.', '', '--- What hits what ---', 'Things struck | By a vehicle | By a person or animal | By a stone, block or hammer | By a football');
const by = Map.groupBy(H.things, (t) => CLASS[t.id]); let pairs = 0;
for (const [k, l] of by) { const s = SHOULD[k]; put([l.map((t) => t.name).join(', '), s.vehicle, s.body, s.hard, s.ball].join(' | ')); pairs += l.length; }
for (const id of ['hits', 'place']) { put('', `--- ${CATS.find((c) => c.id === id).name.replace(' today', '')} ---`, 'Thing | When | What it should sound like'); for (const r of ROWS) if (r.cat === id) put([r.thing, r.when, r.like].join(' | ')); }

const total = hits + uses + steps + rows;
const top = `SOUNDS TO FIND FOR A GAME SET IN ACCRA, GHANA
${total} sounds, in ${part} parts.

WHAT I NEED FROM YOU
Find free recordings for the sounds below. Do ONE PART AT A TIME, starting with Part 1, and stop after each part until I say "next". Do not skip a line.

For each line give me up to 3 choices, best first, as a table:
ID | Title | Direct link to the sound's own page | Author | Licence | Length | File type | Why it fits

RULES
1. Search the web and open each page. Only give links you have opened. Never make up a link, a title or a licence.
2. If you find nothing good, write "NONE FOUND" and the search words I should try. That is better than a bad match.
3. Licence: CC0 / public domain first, then CC BY 4.0 or CC BY 3.0. Nothing marked non-commercial (NC), no-derivatives (ND), share-alike (SA) or "personal use only".
4. The sound files will be downloadable by anyone who plays the game, because it runs in a web browser. If a site's licence forbids passing on the sound files themselves, say so on that line.
5. Real recordings only. No AI-made, synthesised or cartoon sounds, and nothing taken from films, games or YouTube.
6. Quality: WAV or FLAC, 44.1 kHz or higher. No clipping, and nothing else behind it (music, talking, wind on the microphone, room echo) unless that is the sound I asked for.
7. Hits, steps and other short sounds: recorded close, starting cleanly, ideally 4 or more different takes in one file or pack.
8. Sounds that go on (engines, rain, crowds, hums): at least 20 seconds, steady, so they can loop.
9. People, markets, worship, music and streets: recorded in Ghana first, then elsewhere in West Africa. Say where it was recorded.
10. If one pack covers many lines, tell me first and list which IDs it covers.

PLACES TO LOOK
Freesound.org, the Sonniss GDC game audio bundles, Kenney.nl, OpenGameArt.org, Wikimedia Commons, Internet Archive, xeno-canto.org (birds; many are non-commercial, so check each). Others are welcome if the licence passes.

WORDS YOU MAY NOT KNOW
${WORDS.map(([a, b]) => `${a}: ${b}`).join('\n')}

PARTS
${parts.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
const out = new URL('docs/research/physics-properties/sounds-to-find.txt', root);
writeFileSync(out, `${top}\n${o.join('\n')}\n`);
const left = ROWS.length - rows - ROWS.filter((r) => r.cat === 'hits' || r.cat === 'place').length;
console.log({ total, hits, uses, steps, rows, part, pairs, ofThings: H.things.length, tableRows: ROWS.length, leftOut: left, missing: H.steps.filter(([g]) => !STEP[g]).length });
