// Every tool of the world editor in one table: its name, how it is used and its icon, and the families the toolbox keeps
// them in (Kobina, 26 Dec 2026: the new frame). The toolbox, the options bar, Find any tool and the keymap all read this,
// so a tool is named the same everywhere. A tool an extension adds (src/editor/extensions.ts) that no family below
// names gets a button of its own at the end.
import { baseOf, kindInfo, kindsOf } from './kinds';
import type { ToolId } from '@sculptor/core/types';
import { hasIcon } from '@sculptor/ui/icons';
import { toolButtonList } from '../extensions';
import { game } from '../game';

export interface ToolInfo { name: string; icon?: string; hint?: string }

const INFO: Record<string, ToolInfo> = {
  select: { name: 'Select', hint: 'click selects · Ctrl/⌘-click adds or takes out · drag orbits · right-drag pans · wheel zooms' },
  move: { name: 'Move', hint: 'drag the arrows · click selects · Ctrl/⌘-click adds or takes out' },
  rotate: { name: 'Turn', hint: 'drag the ring · click selects · Ctrl/⌘-click adds or takes out' },
  scale: { name: 'Stretch', hint: 'drag the handles · click selects · Ctrl/⌘-click adds or takes out' },
  'sculpt.raise': { name: 'Raise' },
  'sculpt.toRoad': { name: 'Raise to Road',
    hint: 'raises the ground under a road above it until it meets the road' },
  'sculpt.lower': { name: 'Lower' },
  'sculpt.flatten': { name: 'Flatten',
    hint: 'levels the ground to the height where the stroke began' },
  'sculpt.smooth': { name: 'Smooth' },
  'sculpt.noise': { name: 'Noise' },
  'sculpt.erosion': { name: 'Erosion' },
  'mask.rect': { name: 'Rectangular Select', icon: 'marquee.rect',
    hint: 'drag on the ground · Ctrl/⌘ as you start adds, Alt takes away · Shift: a square, Alt while dragging: from the middle' },
  'mask.ellipse': { name: 'Elliptical Select', icon: 'marquee.ellipse',
    hint: 'drag on the ground · Ctrl/⌘ as you start adds, Alt takes away · Shift: a circle, Alt while dragging: from the middle' },
  'mask.poly': { name: 'Polygonal Select', icon: 'marquee.poly',
    hint: 'click its corners, a double-click closes it' },
  'road.edit': { name: 'Road' },
  'spline.road': { name: 'Paint Road' },
  'carpark.draw': { name: 'Car Park',
    hint: 'click its corners on the ground · Enter or a double-click closes it · its bays are laid out inside' },
  'drain.draw': { name: 'Drain',
    hint: 'click along the ground, Enter or a double-click ends it; an open U or V drain, a storm drain or a covered one' },
  'kerb.draw': { name: 'Kerb',
    hint: 'click along the road\'s edge (a point snaps to a kerb\'s corner), Enter or a double-click ends it · the carriageway is on the left of the way you draw (Properties turns it round)' },
  'marking.draw': { name: 'Marking',
    hint: 'its style and colour in the bar at the top · click along the road, Enter or a double-click ends it (a point snaps to a marking\'s node) · a hatched area: click round it, Enter or a double-click closes it · its width, wear and dashes in Properties' },
  'pavement.draw': { name: 'Pavement',
    hint: 'click its corners on the ground (a corner snaps to a pavement\'s or a kerb\'s within 1 m), Enter or a double-click closes it · a raised pavement of block paving; its paving in Properties' },
  'surface.draw': { name: 'Surface',
    hint: 'click its corners, Enter or a double-click closes it · a flat surface (asphalt to start with: laterite, gravel, concrete, paving, grass in Properties) that takes the city\'s away under it' },
  'place.drop': { name: 'Dropped Kerb',
    hint: 'click on a kerb: it is lowered to the road there, the pavement ramping down to it, with blister paving · its length, tapers, ramp and paving in Properties' },
  'place.structure': { name: 'Footbridge',
    hint: 'click a road to put a footbridge across it, then move, turn and stretch it with the gizmo' },
  'road.surface': { name: 'Road surface' },
  'place.streetlight': { name: 'Street Light',
    hint: 'click beside the road; turn it so its arm reaches over the road · its bracket, arms, lamp colour and solar panel in Properties' },
  'place.sign': { name: 'Road Sign',
    hint: 'click beside the road; it faces the traffic on that side · stop, give way, a speed limit, no entry, bus stop, a street name, a direction board on posts or over the road, and its lettering, in Properties' },
  'place.signal': { name: 'Traffic Light',
    hint: 'click at a junction or a crossing; turn it to face the traffic · it joins the signals there (or signals the junction), and vehicles stop for it · over the road or a corner post, and its heads, in Properties' },
  'streetpath.draw': { name: 'Street Path',
    hint: 'click along the road from one end to the other, Enter or a double-click ends it · an end on a junction joins it, an end on a road joins it there · vehicles drive it (two ways, one lane each: its lanes, standing and sidewalks in Properties) · the street paths show while Street life ▸ Street paths\' eye is open' },
  'walkpath.draw': { name: 'Walking Path',
    hint: 'click along the ground, Enter or a double-click ends it · people walk it, no vehicle drives it · its ends join a junction or a road as a street path\'s do' },
  'walkspot.draw': { name: 'Walking Spots',
    hint: 'click spots away from the roads where people go (a market, a yard), Enter or a double-click ends · each is linked to the one before; a click on a spot that is there links to it · their kind in Properties' },
  'bridge.draw': { name: 'Bridge', icon: 'place.bridge',
    hint: 'click along the ground from one end to the other, Enter or a double-click ends it · each node is a pier and its deck\'s height; an end on a road or another bridge takes its height · Ctrl/⌘-drag a node up or down; piers, walls, rails in Properties' },
  'place.bridge': { name: 'Clay Bridge',
    hint: 'click the ground: the bridge stands there, its piers down to the ground · its length, height and the road it carries in Properties' },
  'place.tunnel': { name: 'Tunnel' },
  'place.vegetation': { name: 'Plant Area', icon: 'vegetation',
    hint: 'click round it, Enter or a double-click closes it; trees and shrubs scattered inside (kept off water, buildings and roads)' },
  'place.plant': { name: 'Place Plant',
    hint: 'click the ground: the species armed in Assets' },
  'hedge.draw': { name: 'Hedge',
    hint: 'click along the ground, Enter or a double-click ends it; its plant, shape, height and how neatly it is clipped in Properties' },
  'paint.plant': { name: 'Paint Plants',
    hint: 'drag on the ground, Shift-drag takes them out' },
  'wall.draw': { name: 'Wall/Fence',
    hint: 'a wall or a fence (its type in the options): click along the ground (a point snaps to a wall\'s corner), Enter or a double-click ends it' },
  'place.gate': { name: 'Gate',
    hint: 'click on a wall: the gate stands in it, facing out of the compound, and cuts its opening · its style, width, height and colour in Properties' },
  'place.building': { name: 'Place Building',
    hint: 'the buildings in Assets, Clay\'s and Accra\'s; click the ground' },
  'place.water': { name: 'Lake',
    hint: 'click round its shore, Enter or a double-click closes it (a lake, a pond, a lagoon)' },
  'spline.river': { name: 'River',
    hint: 'click along its course from its source, Enter or a double-click ends it (a river, a stream): Kobina\'s fountain project\'s river, its banks carved into the ground' },
  'place.aquatic': { name: 'Fishing Beach',
    hint: 'click round the beach and the water off it, Enter or a double-click closes it; canoes drawn up and afloat, fish smokers, umbrellas' },
  'sand.draw': { name: 'Sand Patch',
    hint: 'click round it on the beach, Enter or a double-click closes it; its kind of sand, dampness, ripples, sparkle and edge in Properties' },
  'wrack.draw': { name: 'Wrack Line',
    hint: 'click along the beach, Enter or a double-click ends it: weed, shells and rubbish left by the tide; how much of each in Properties' },
  'track.draw': { name: 'Track',
    hint: 'click along the way they went, Enter or a double-click ends it: prints in the sand that stay; whose, how many and how old in Properties' },
  'place.splash': { name: 'Splash Point',
    hint: 'click the rock, the wall or the water it comes from: spray thrown up there over and over, or with the surf; how high and how often in Properties' },
  'place.hullhole': { name: 'Hull Hole',
    hint: 'click the side of a canoe: a hole there, that lets the sea in; its size, its place and boards over it in Properties, her load and age in the boat\'s own' },
  'surf.draw': { name: 'Surf',
    hint: 'click along the shore, Enter or a double-click ends it: the waves that come in there; their height, their sets and how they break in Properties' },
  'rip.draw': { name: 'Rip Current',
    hint: 'click from the shore out to sea, Enter or a double-click ends it: water running back out, a dark smooth lane; its width and strength in Properties' },
  'boatrun.draw': { name: 'Boat Run',
    hint: 'click along the way they go, Enter or a double-click ends it: boats out along its right side and back on the other, or round it where it ends near its start; canoes or jet skis, how many, their speed and their wakes in Properties' },
  'waterlook.draw': { name: 'Water Look',
    hint: 'click round it, Enter or a double-click closes it: water of its own colour, clearness, foam and calm' },
  'seabar.draw': { name: 'Sandbar',
    hint: 'click along it, about 35 m off the shore, Enter or a double-click ends it: where the bigger waves break first; break its line where a rip runs out' },
  'seabed.draw': { name: 'Beach Bed',
    hint: 'click round a stretch of beach from the sand to past the bar, Enter or a double-click closes it: the slope and the terrace under the water\'s edge, cusps' },
  'rockshelf.draw': { name: 'Rock Shelf',
    hint: 'click round it at the water\'s edge, Enter or a double-click closes it: a flat of rock with cracks and pools' },
  'harbour.draw': { name: 'Harbour Water',
    hint: 'click round it along the quays, Enter or a double-click closes it: a dredged floor and no surf' },
  'place.waterfeature': { name: 'Water Feature',
    hint: 'its kinds in the bar at the top: Tiered, Floating Pond and Dry Deck are placed with a click; a Wall is drawn along its foot (Enter or a double-click ends it)' },
  'place.sealife': { name: 'Sea Life',
    hint: 'click round it over the water, Enter or a double-click closes it; plants on the bed (seagrass, sargassum, sea fans, sponges…) and shoals of fish over it' },
  'paint.texture': { name: 'Paint Ground',
    hint: 'the ground classes (Clay\'s Paint Texture); Shift erases' },
  'place.settlement': { name: 'Settlement', icon: 'settlement',
    hint: 'click round it, Enter or a double-click closes it; lanes and plots laid out in one of the city\'s patterns, built like its own buildings' },
  'place.trigger': { name: 'Trigger Area',
    hint: 'click round it, Enter or a double-click closes it: the game\'s graphs are told who comes in and who goes out' },
  'place.powerline': { name: 'Power Line',
    hint: 'street poles and their cables, or steel towers and the high-voltage wires between them; click along the ground, Enter or a double-click ends it' },
  'place.rail': { name: 'Railway',
    hint: 'click by a railway line: a vehicle crossing, a station, a platform, a stop, a signal, a board; it goes to the nearest place on the line' },
  'rail.draw': { name: 'Railway Line',
    hint: 'click along the ground, Enter or a double-click ends it: rails, sleepers and ballast, a bend at each node' },
  'place.substation': { name: 'Substation',
    hint: 'click the ground: its transformers, breakers and busbars, its control building, walls, gate and gravel · each part can be picked with a second click · how many lines and transformers, and all the rest in Properties' },
  'place.fx': { name: 'Effect',
    hint: 'smoke, fire, dust, a fountain\'s spray or steam; click the ground' },
  'place.flag': { name: 'Flag',
    hint: 'a flagpole and its flag, flying with the wind; click the ground · its design, pole and size in Properties' },
  'place.light': { name: 'Light',
    hint: 'click a wall, a ceiling or the ground: a bulb, a tube, a lantern, a street lamp and others · its kind, light, shape, beam and hours in Properties, its reach, aim and size by the handles in the view' },
  'place.sound': { name: 'Sound Emitter' },
  'place.text': { name: 'Text Label' },
  'place.asset': { name: 'Place Asset',
    hint: 'the asset picked in Assets; click the ground' },
  'area.draw': { name: 'Name an Area',
    hint: 'click its corners, Enter or a double-click closes it' },
  zoom: { name: 'Zoom',
    hint: 'drag right or up to zoom in · click to step in · ⌥click to step out' },
  blocks: { name: 'City Blocks',
    hint: 'click a block · Ctrl/⌘-click adds or takes out · Shift-click a range · Ctrl/⌘-drag a rectangle · I isolates' },
};

/** what a tool is called, how it is used and its icon; one the table has not heard of, by what its extension says */
export function toolInfo(id: string): Required<Pick<ToolInfo, 'name' | 'icon'>> & { hint?: string } {
  const kind = kindInfo(id);
  if (kind) return { name: kind.name, icon: kind.icon, hint: [kind.hint, INFO[baseOf(id)]?.hint].filter(Boolean).join(' · ') };
  const t = INFO[id];
  if (t) return { name: t.name, icon: t.icon ?? id, hint: t.hint };
  const b = toolButtonList().find((x) => x.id === id);
  if (b) return { name: b.name, icon: b.icon, hint: b.hint };
  const n = id.split('.').reverse().join(' ');
  return { name: n[0].toUpperCase() + n.slice(1), icon: hasIcon(id) ? id : 'select' };
}
export const allTools = (): string[] => [...new Set([...Object.keys(INFO), ...toolButtonList().map((b) => b.id as string)])].filter(added);

/** Adam's window, which is not a tool of the view: the toolbox opens it (Toolbox.tsx) */
export const ADAM = 'adam';

export interface Family { id: string; name: string; icon: string; groups: [string, string[]][] }
/** the toolbox, top to bottom: one tool, a family of them, or a line */
export const TOOLBOX: (string | Family | null)[] = [
  'select', 'move', 'rotate', 'scale', null,
  { id: 'ground', name: 'Ground', icon: 'terrain', groups: [
    ['Shape', ['sculpt.raise', 'sculpt.toRoad', 'sculpt.lower', 'sculpt.flatten', 'sculpt.smooth', 'sculpt.noise', 'sculpt.erosion']],
    ['Paint', ['paint.texture']], ['Mark an area', ['mask.rect', 'mask.ellipse', 'mask.poly']]] },
  { id: 'plants', name: 'Plants', icon: 'place.plant', groups: [['Plants', ['place.vegetation', 'place.plant', 'hedge.draw', 'paint.plant']]] },
  { id: 'build', name: 'Build', icon: 'g:build', groups: [
    ['Walls and buildings', ['wall.draw', 'place.gate', 'place.building', 'place.settlement']], ['People', [ADAM]]] },
  { id: 'water', name: 'Water', icon: 'water', groups: [
    ['Inland', ['place.water', 'spline.river', 'place.waterfeature']],
    ['Shore', ['place.aquatic', 'sand.draw', 'wrack.draw', 'track.draw', 'place.splash', 'place.hullhole']],
    ['On the sea', ['surf.draw', 'rip.draw', 'boatrun.draw', 'waterlook.draw', 'place.sealife']],
    ['Sea bed', ['seabar.draw', 'seabed.draw', 'rockshelf.draw', 'harbour.draw']]] },
  { id: 'roads', name: 'Roads', icon: 'streetpath', groups: [
    ['Roads', ['road.edit', 'spline.road', 'carpark.draw', 'road.surface']],
    ['Edges and paint', ['kerb.draw', 'place.drop', 'pavement.draw', 'surface.draw', 'marking.draw', 'drain.draw']],
    ['Beside the road', ['place.streetlight', 'place.sign', 'place.signal']],
    ['Railway', ['rail.draw', ...kindsOf('place.rail')]],
    ['Paths', ['streetpath.draw', 'walkpath.draw', 'walkspot.draw']]] },
  { id: 'bridges', name: 'Bridges', icon: 'g:road', groups: [
    ['Drawn along a line', kindsOf('bridge.draw')], ['Placed with a click', kindsOf('place.bridge')], ['Footbridges', kindsOf('place.structure')],
    ['Interchanges', kindsOf('interchange')], ['Under the ground', ['place.tunnel']]] },
  { id: 'scene', name: 'Scene', icon: 'g:scene', groups: [
    ['Light', ['place.light']], ['Power', kindsOf('place.powerline')], ['Substations', kindsOf('place.substation')], ['Effects', ['place.fx']], ['For the game', ['place.trigger']], ['Names and flags', ['place.text', 'area.draw', 'place.flag']]] },
  null, 'place.asset', 'place.sound',
];
/** the tools a plugin that comes with Clay brings: shown when it has (the plants, src/editor/ext/plants) */
const EXT = new Set(['place.plant', 'paint.plant']);
/** it is one of the tools of what is open (src/editor/game.ts), and there if an extension brings it */
export const added = (id: string): boolean => (id.startsWith('plugin:') ? toolButtonList().some((b) => b.id === id) : (game().tools?.has(baseOf(id)) ?? true) && (!EXT.has(id) || toolButtonList().some((b) => b.id === id)));
const PLACED = new Set(TOOLBOX.flatMap((x) => (x === null ? [] : typeof x === 'string' ? [x] : x.groups.flatMap((g) => g[1]))).map(baseOf));
/** what extensions add that no family holds */
export const loose = (): string[] => toolButtonList().map((b) => b.id as string).filter((id) => !PLACED.has(id) && added(id));
export const familyOf = (id: string): { family: string; group: string } | null => {
  for (const f of TOOLBOX) if (f && typeof f !== 'string') for (const [g, l] of f.groups) if (l.some((x) => baseOf(x) === baseOf(id))) return { family: f.name, group: g };
  return null;
};
/** the id its family is kept by ('': none) */
export const familyId = (id: string): string => (TOOLBOX.find((f): f is Family => !!f && typeof f !== 'string' && f.groups.some((g) => g[1].some((x) => baseOf(x) === baseOf(id))))?.id ?? '');
export type { ToolId };
