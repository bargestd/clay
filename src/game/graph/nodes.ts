// The node library: every node a graph can use, with its pins, what it does (the catalogue an AI reads is written from
// this: docs/game/nodes.md, npm run graphs -- --schema) and the code it compiles to. Each node maps to an expression or
// a few statements over the game's API (runtime.ts Ctx) or plain TypeScript: there is nothing a graph can do that code
// cannot, and a graph costs what the same code costs.
import type { NodeDef, PinDef, PinType, Value } from './types';
import { TUNABLE_KEYS } from './tunables';
import { PARAM_KEYS } from './params';

const x = (name = 'in', doc = 'run this'): PinDef => ({ name, type: 'exec', doc });
const then = (name = 'then', doc = 'what runs next'): PinDef => ({ name, type: 'exec', doc });
const p = (name: string, type: PinType, doc: string, more: Partial<PinDef> = {}): PinDef => ({ name, type, doc, ...more });
const k = (name: string, values: readonly string[], dflt: string, doc: string): PinDef => ({ name, type: 'enum', doc, values, default: dflt, constant: true });

/** the player's actions (src/game/input.ts) */
export const ACTIONS = ['use', 'horn', 'lights', 'camera', 'reset', 'jump', 'sprint', 'crouch', 'rage', 'drop', 'shove', 'spawnCar', 'spawnBike', 'spawnFoot', 'spawnQuad', 'spawnSki', 'spawnPaddle', 'spawnCanoe', 'spawnBoat'] as const;
/** the vehicle roles, for spawning by kind (src/npc/layout.ts MODELS) */
export const ROLES = ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus', 'moto'] as const;
export const SOUNDS = ['horn', 'crash', 'thud', 'door'] as const;
/** the gestures a graph can play (tools/npc/rage_bake.mjs RAGE; wasm/accra-phys gesture.rs); `rageAny` one of the four
 *  short ones, picked at random (runtime.ts) */
export const GESTURES = ['rageAny', 'rageArms', 'rageFist', 'rageYell', 'ragePoint', 'rageArgue', 'shove', 'shoved', 'startle', 'seatRage'] as const;

/** a name in quotes, as code */
const q = (g: { value(pin: string): Value | undefined }, pin: string): string => JSON.stringify(String(g.value(pin) ?? ''));
const name = (n: string, doc: string): PinDef => ({ name: n, type: 'string', doc, constant: true });

const pure = (type: string, title: string, category: string, doc: string, inputs: PinDef[], outputs: PinDef[], expr: NodeDef['expr'], cost?: string): NodeDef =>
  ({ type, title, category, doc, kind: 'pure', inputs, outputs, expr, cost });
const exec = (type: string, title: string, category: string, doc: string, inputs: PinDef[], outputs: PinDef[], emit: NodeDef['emit'], cost?: string): NodeDef =>
  ({ type, title, category, doc, kind: 'exec', inputs: [x(), ...inputs], outputs: [then(), ...outputs], emit, cost });
const bin = (type: string, title: string, op: (a: string, b: string) => string, doc: string, outType: PinType = 'float'): NodeDef =>
  pure(type, title, 'maths', doc, [p('a', 'float', 'the first', { default: 0 }), p('b', 'float', 'the second', { default: 0 })], [p('out', outType, 'the result')],
    (g) => op(g.in('a'), g.in('b')));

export const NODES: NodeDef[] = [
  // ---------------------------------------------------------------------------------------------------- events
  { type: 'event.start', title: 'When the game starts', category: 'events', kind: 'event', doc: 'Runs once, when the game starts (G, or ?game=1 once the city is in).',
    inputs: [], outputs: [then()], event: { name: 'start', args: [] } },
  { type: 'event.load', title: 'When the world loads', category: 'events', kind: 'event',
    doc: 'Runs once on the page as the city loads, before and without the game (flying, the editor, the game): for the world\'s values (the AC units\' fan speed, the wind). Only what needs no game may follow it: game values, maths, logic, variables, branches, sequences, print.',
    inputs: [], outputs: [then()], event: { name: 'load', args: [] } },
  { type: 'event.loaded', title: 'When a saved game is loaded', category: 'events', kind: 'event',
    doc: 'Runs once a saved game is back: the player where they were, the vehicles, and the variables marked to be saved. "When the game starts" has run before it.',
    inputs: [], outputs: [then()], event: { name: 'loaded', args: [] } },
  { type: 'event.areaEntered', title: 'When someone enters an area', category: 'events', kind: 'event',
    doc: 'Runs when the player, one of the game\'s people, a vehicle or an animal comes into an area drawn in the editor (toolbox: Area). Looked at ten times a second; an area only notices those it is set to notice.',
    inputs: [name('area', 'the area\'s name')], outputs: [then(), p('person', 'person', 'who (none for a vehicle)'), p('vehicle', 'vehicle', 'the vehicle (none for a person)'), p('player', 'bool', 'it is the player, or the vehicle they are in'), p('animal', 'float', 'the animal\'s number (-1: it is none)')],
    event: { name: 'areaEntered', key: (n) => String(n.in?.area ?? ''), args: ['person', 'vehicle', 'player', 'animal'] } },
  { type: 'event.areaLeft', title: 'When someone leaves an area', category: 'events', kind: 'event',
    doc: 'Runs when someone the area notices goes out of it.',
    inputs: [name('area', 'the area\'s name')], outputs: [then(), p('person', 'person', 'who (none for a vehicle)'), p('vehicle', 'vehicle', 'the vehicle (none for a person)'), p('player', 'bool', 'it is the player, or the vehicle they are in'), p('animal', 'float', 'the animal\'s number (-1: it is none)')],
    event: { name: 'areaLeft', key: (n) => String(n.in?.area ?? ''), args: ['person', 'vehicle', 'player', 'animal'] } },
  { type: 'event.button', title: 'When a panel\'s button is pressed', category: 'events', kind: 'event', doc: 'Runs when the player presses a button of an on-screen panel (made in the editor\'s Panels window).',
    inputs: [name('panel', 'the panel'), name('button', 'the button\'s name')], outputs: [then()],
    event: { name: 'button', key: (n) => `${n.in?.panel ?? ''}:${n.in?.button ?? ''}`, args: [] } },
  { type: 'event.panelSays', title: 'When a panel says something', category: 'events', kind: 'event', doc: 'Runs when a rule of an on-screen panel does "Tell the game" with this message. What it said as text, and the row of a list it was said in: "What the panel said".',
    inputs: [name('panel', 'the panel'), name('message', 'the message\'s name')], outputs: [then(), p('value', 'float', 'what it said, as a number')],
    event: { name: 'panelSays', key: (n) => `${n.in?.panel ?? ''}:${n.in?.message ?? ''}`, args: ['value'] } },
  { type: 'event.panelAsks', title: 'When a panel asks something', category: 'events', kind: 'event', doc: 'Runs when a rule of an on-screen panel does "Ask the game" with this message. Answer it with "Answer the panel" within three seconds; without an answer it is no.',
    inputs: [name('panel', 'the panel'), name('message', 'the message\'s name')], outputs: [then(), p('value', 'float', 'what goes with it, as a number'), p('question', 'int', 'which question: for the answer')],
    event: { name: 'panelAsks', key: (n) => `${n.in?.panel ?? ''}:${n.in?.message ?? ''}`, args: ['value', 'question'] } },
  { type: 'event.tick', title: 'Every step', category: 'events', kind: 'event',
    doc: 'Runs every physics step (120 a second). Keep it short: prefer "Every few seconds" for anything that can wait.',
    inputs: [], outputs: [then(), p('dt', 'float', 'seconds since the last step (1/120)')], event: { name: 'tick', args: ['dt'] } },
  { type: 'event.every', title: 'Every few seconds', category: 'events', kind: 'event', doc: 'Runs every `seconds` seconds of game time.',
    inputs: [p('seconds', 'float', 'how often', { default: 1, constant: true })], outputs: [then()],
    event: { name: 'every', key: (n) => String(Number(n.in?.seconds ?? 1)), args: [] } },
  { type: 'event.action', title: 'When an action is pressed', category: 'events', kind: 'event',
    doc: 'Runs when the player presses (or lets go of) one of the game\'s actions: use (F), horn (E), lights (H), camera (C), reset (R), jump (Space), sprint (Shift), crouch (Ctrl), rage (Q); and the dev ones: drop (B), shove (X), spawnCar (1), spawnBike (2), spawnFoot (3), spawnQuad (4), spawnSki (5), spawnPaddle (6), spawnCanoe (7), spawnBoat (8).',
    inputs: [k('action', ACTIONS, 'use', 'which action'), k('edge', ['pressed', 'released'], 'pressed', 'when it goes down, or comes up')], outputs: [then()],
    event: { name: 'action', key: (n) => `${n.in?.action ?? 'use'}:${n.in?.edge ?? 'pressed'}`, args: [] } },
  { type: 'event.vehicleHit', title: 'When a vehicle hits something', category: 'events', kind: 'event',
    doc: 'Runs when a vehicle pushes against something harder than one and a half times its weight: the world (0), another vehicle (1), a person (2) or something loose (3).',
    inputs: [], outputs: [then(), p('vehicle', 'vehicle', 'the vehicle'), p('force', 'float', 'how hard (N)'), p('what', 'int', '0 the world, 1 a vehicle, 2 a person, 3 something loose'), p('at', 'vec3', 'where the vehicle was'),
      p('jolt', 'float', 'how sharply its speed along the ground changed (m/s): a crash is several, a landing next to none')],
    event: { name: 'vehicleHit', args: ['vehicle', 'force', 'what', 'at', 'jolt'] } },
  { type: 'event.propBroken', title: 'When something is knocked loose', category: 'events', kind: 'event',
    doc: 'Runs when a vehicle knocks a piece of street furniture loose: a street light, a utility pole, a traffic light, a sign, a bollard, a palm, a kiosk.',
    inputs: [], outputs: [then(), p('what', 'int', 'its type (src/render/props.ts PROP: 0 to 2 street lights, 3 and 4 utility poles, 5 a traffic light, 6 to 10 signs, 14 to 16 kiosks and stalls, 18 a palm, 19 a bollard)'),
      p('variant', 'int', 'its variant'), p('at', 'vec3', 'where its base stood'), p('speed', 'float', 'how fast the vehicle was going (m/s)'), p('vehicle', 'vehicle', 'the vehicle')],
    event: { name: 'propBroken', args: ['what', 'variant', 'at', 'speed', 'vehicle'] } },
  { type: 'event.personDown', title: 'When someone is knocked down', category: 'events', kind: 'event', doc: 'Runs when a person goes down (hit by a vehicle, shoved, thrown).',
    inputs: [], outputs: [then(), p('person', 'person', 'who'), p('by', 'vehicle', 'the vehicle that hit them (none otherwise)')], event: { name: 'personDown', args: ['person', 'by'] } },
  { type: 'event.personUp', title: 'When someone gets up', category: 'events', kind: 'event', doc: 'Runs when a person who was down starts to get up.',
    inputs: [], outputs: [then(), p('person', 'person', 'who'), p('by', 'vehicle', 'the vehicle that knocked them down (none otherwise)')], event: { name: 'personUp', args: ['person', 'by'] } },
  { type: 'event.personKilled', title: 'When someone is killed', category: 'events', kind: 'event', doc: 'Runs when a person is killed: struck hard by a vehicle (the faster, the likelier) or run over where they lie. They never get up.',
    inputs: [], outputs: [then(), p('person', 'person', 'who'), p('by', 'vehicle', 'the vehicle that killed them (none otherwise)')], event: { name: 'personKilled', args: ['person', 'by'] } },
  { type: 'event.nearMiss', title: 'When someone is nearly hit', category: 'events', kind: 'event',
    doc: 'Runs when a vehicle doing more than 22 km/h passes within a metre and a half of someone on their feet without touching them: the player on foot, or anyone the game has (a person of the street\'s passed by the player\'s vehicle becomes the game\'s for it, and goes back to the street once they have stood a while after the last gesture). At most once in four seconds a person.',
    inputs: [], outputs: [then(), p('person', 'person', 'who'), p('vehicle', 'vehicle', 'the vehicle (none: a car of the street\'s)'), p('speed', 'float', 'how fast it went (m/s)'),
      p('at', 'vec3', 'where the vehicle was'), p('gap', 'float', 'how far from them it passed (m)')],
    event: { name: 'nearMiss', args: ['person', 'vehicle', 'speed', 'at', 'gap'] } },
  { type: 'event.personBumped', title: 'When someone is bumped', category: 'events', kind: 'event',
    doc: 'Runs when the player on foot pushes into someone (one of the game\'s, or one of the street\'s, who becomes the game\'s for it). At most once a second and a bit a person: a second bump soon after is the one that starts a fight.',
    inputs: [], outputs: [then(), p('person', 'person', 'who was bumped'), p('by', 'person', 'who bumped them'), p('speed', 'float', 'how fast they came (m/s)')],
    event: { name: 'personBumped', args: ['person', 'by', 'speed'] } },
  { type: 'event.vehicleEntered', title: 'When the player gets in', category: 'events', kind: 'event', doc: 'Runs when the player takes the wheel of a vehicle.',
    inputs: [], outputs: [then(), p('vehicle', 'vehicle', 'the vehicle')], event: { name: 'vehicleEntered', args: ['vehicle'] } },
  { type: 'event.vehicleLeft', title: 'When the player gets out', category: 'events', kind: 'event', doc: 'Runs when the player leaves a vehicle (gets out or is thrown).',
    inputs: [], outputs: [then(), p('vehicle', 'vehicle', 'the vehicle')], event: { name: 'vehicleLeft', args: ['vehicle'] } },

  // ---------------------------------------------------------------------------------------------------- flow
  { type: 'flow.branch', title: 'Branch', category: 'flow', kind: 'flow', doc: 'Runs `true` or `false` by a condition.',
    inputs: [x(), p('condition', 'bool', 'which way', { default: false })], outputs: [then('true', 'when the condition holds'), then('false', 'when it does not')],
    emit: (g) => { const t = g.then('true'), f = g.then('false'); return t ? `if (${g.in('condition')}) {\n${t}}${f ? ` else {\n${f}}` : ''}\n` : f ? `if (!${g.in('condition')}) {\n${f}}\n` : ''; } },
  { type: 'flow.sequence', title: 'Sequence', category: 'flow', kind: 'flow', doc: 'Runs `a`, then `b`, then `c`, then `d`.',
    inputs: [x()], outputs: [then('a', 'first'), then('b', 'second'), then('c', 'third'), then('d', 'fourth')],
    emit: (g) => g.then('a') + g.then('b') + g.then('c') + g.then('d') },
  { type: 'flow.doOnce', title: 'Do once', category: 'flow', kind: 'flow', doc: 'Lets the first run through and no other until `reset` runs.',
    inputs: [x(), x('reset', 'let one through again')], outputs: [then()],
    emit: (g) => { const s = g.state('done', 'false'); return g.entry === 'reset' ? `${s} = false;\n` : `if (!${s}) {\n${s} = true;\n${g.then()}}\n`; } },
  { type: 'flow.gate', title: 'Gate', category: 'flow', kind: 'flow', doc: 'Lets runs through while open. `open`, `close` and `toggle` set it.',
    inputs: [x(), x('open', 'open it'), x('close', 'close it'), x('toggle', 'open it if closed, close it if open'), p('startOpen', 'bool', 'open at the start', { default: true, constant: true })],
    outputs: [then()],
    emit: (g) => {
      const s = g.state('open', String(g.value('startOpen') ?? true));
      return g.entry === 'open' ? `${s} = true;\n` : g.entry === 'close' ? `${s} = false;\n` : g.entry === 'toggle' ? `${s} = !${s};\n` : `if (${s}) {\n${g.then()}}\n`;
    } },
  { type: 'flow.flipFlop', title: 'Flip-flop', category: 'flow', kind: 'flow', doc: 'Runs `a`, then `b` the next time, then `a` again.',
    inputs: [x()], outputs: [then('a', 'the first, third, ... time'), then('b', 'the second, fourth, ... time')],
    emit: (g) => { const s = g.state('flip', 'false'); return `${s} = !${s};\nif (${s}) {\n${g.then('a')}} else {\n${g.then('b')}}\n`; } },
  { type: 'flow.delay', title: 'Delay', category: 'flow', kind: 'flow', doc: 'Runs `then` after `seconds` of game time. A second run before then does not start another.',
    inputs: [x(), p('seconds', 'float', 'how long', { default: 1 })], outputs: [then()],
    emit: (g) => { const s = g.state('waiting', 'false'); const f = g.later('then', `${s} = false;\n`); return `if (!${s}) {\n${s} = true;\nc.after(${g.in('seconds')}, ${f});\n}\n`; } },

  // ---------------------------------------------------------------------------------------------------- maths and logic
  bin('math.add', 'Add', (a, b) => `(${a} + ${b})`, 'a + b'),
  bin('math.subtract', 'Subtract', (a, b) => `(${a} - ${b})`, 'a - b'),
  bin('math.multiply', 'Multiply', (a, b) => `(${a} * ${b})`, 'a × b'),
  bin('math.divide', 'Divide', (a, b) => `c.div(${a}, ${b})`, 'a ÷ b (0 when b is 0)'),
  bin('math.min', 'Min', (a, b) => `Math.min(${a}, ${b})`, 'the smaller'),
  bin('math.max', 'Max', (a, b) => `Math.max(${a}, ${b})`, 'the larger'),
  pure('math.abs', 'Absolute', 'maths', '|a|', [p('a', 'float', 'a number', { default: 0 })], [p('out', 'float', '|a|')], (g) => `Math.abs(${g.in('a')})`),
  pure('math.clamp', 'Clamp', 'maths', 'value kept between min and max', [p('value', 'float', 'the value', { default: 0 }), p('min', 'float', 'lowest', { default: 0 }), p('max', 'float', 'highest', { default: 1 })],
    [p('out', 'float', 'the clamped value')], (g) => `Math.min(${g.in('max')}, Math.max(${g.in('min')}, ${g.in('value')}))`),
  pure('math.lerp', 'Lerp', 'maths', 'a + (b - a) × t', [p('a', 'float', 'at t = 0', { default: 0 }), p('b', 'float', 'at t = 1', { default: 1 }), p('t', 'float', 'how far', { default: 0.5 })],
    [p('out', 'float', 'the blend')], (g) => `(${g.in('a')} + (${g.in('b')} - ${g.in('a')}) * ${g.in('t')})`),
  pure('math.compare', 'Compare', 'maths', 'a compared with b', [p('a', 'float', 'left', { default: 0 }), k('op', ['<', '<=', '>', '>=', '==', '!='], '<', 'how'), p('b', 'float', 'right', { default: 0 })],
    [p('out', 'bool', 'whether it holds')], (g) => { const op = String(g.value('op') ?? '<'); return `(${g.in('a')} ${op === '==' ? '===' : op === '!=' ? '!==' : op} ${g.in('b')})`; }),
  pure('math.random', 'Random', 'maths', 'a number from 0 up to 1, new each time', [], [p('out', 'float', 'the number')], () => 'c.random()'),
  pure('logic.and', 'And', 'logic', 'both', [p('a', 'bool', 'one', { default: false }), p('b', 'bool', 'the other', { default: false })], [p('out', 'bool', 'a and b')], (g) => `(${g.in('a')} && ${g.in('b')})`),
  pure('logic.or', 'Or', 'logic', 'either', [p('a', 'bool', 'one', { default: false }), p('b', 'bool', 'the other', { default: false })], [p('out', 'bool', 'a or b')], (g) => `(${g.in('a')} || ${g.in('b')})`),
  pure('logic.not', 'Not', 'logic', 'the opposite', [p('a', 'bool', 'a condition', { default: false })], [p('out', 'bool', 'not a')], (g) => `!${g.in('a')}`),
  pure('vec3.make', 'Make vector', 'vectors', 'a point or direction from its parts (three.js axes: x east, y up, z south)',
    [p('x', 'float', 'east', { default: 0 }), p('y', 'float', 'up', { default: 0 }), p('z', 'float', 'south', { default: 0 })], [p('out', 'vec3', 'the vector')],
    (g) => `c.v3(${g.vec('v')}, ${g.in('x')}, ${g.in('y')}, ${g.in('z')})`),
  pure('vec3.split', 'Split vector', 'vectors', 'a vector\'s parts', [p('v', 'vec3', 'the vector')], [p('x', 'float', 'east'), p('y', 'float', 'up'), p('z', 'float', 'south')],
    (g, out) => `${g.in('v')}.${out}`),
  pure('vec3.add', 'Add vectors', 'vectors', 'a + b', [p('a', 'vec3', 'one'), p('b', 'vec3', 'the other')], [p('out', 'vec3', 'the sum')],
    (g) => `c.v3add(${g.vec('v')}, ${g.in('a')}, ${g.in('b')})`),
  pure('vec3.scale', 'Scale vector', 'vectors', 'v × s', [p('v', 'vec3', 'the vector'), p('s', 'float', 'by how much', { default: 1 })], [p('out', 'vec3', 'the scaled vector')],
    (g) => `c.v3scale(${g.vec('v')}, ${g.in('v')}, ${g.in('s')})`),
  pure('vec3.distance', 'Distance', 'vectors', 'how far apart two points are (m)', [p('a', 'vec3', 'one'), p('b', 'vec3', 'the other')], [p('out', 'float', 'metres')],
    (g) => `c.dist(${g.in('a')}, ${g.in('b')})`),
  pure('vec3.heading', 'Heading of', 'vectors', 'the compass heading a direction points along the ground (radians clockwise from north)',
    [p('v', 'vec3', 'a direction')], [p('out', 'float', 'the heading')], (g) => `c.heading(${g.in('v')})`),
  pure('vec3.along', 'Along a heading', 'vectors', 'a step along the ground: so far ahead along a compass heading and so far to its right (m)',
    [p('heading', 'float', 'which way (radians clockwise from north)', { default: 0 }), p('ahead', 'float', 'metres ahead', { default: 1 }),
      p('right', 'float', 'metres to the right', { default: 0 })], [p('out', 'vec3', 'the step')],
    (g) => `c.along(${g.vec('v')}, ${g.in('heading')}, ${g.in('ahead')}, ${g.in('right')})`),

  // ---------------------------------------------------------------------------------------------------- variables
  pure('var.get', 'Get variable', 'variables', 'a variable of the graph (declared in its "vars")', [{ name: 'name', type: 'string', doc: 'the variable', constant: true }],
    [p('value', 'float', 'its value (its declared type)')], (g) => `v_${String(g.value('name'))}`),
  exec('var.set', 'Set variable', 'variables', 'sets a variable of the graph', [{ name: 'name', type: 'string', doc: 'the variable', constant: true }, p('value', 'float', 'the new value (its declared type)')],
    [], (g) => `v_${String(g.value('name'))} = ${g.in('value')};\n${g.then()}`),

  // ---------------------------------------------------------------------------------------------------- the player
  pure('player.vehicle', 'Player\'s vehicle', 'player', 'the vehicle the player drives, none on foot', [], [p('vehicle', 'vehicle', 'the vehicle')], () => 'c.playerVehicle()'),
  pure('player.person', 'Player', 'player', 'the player\'s person (none before one is spawned)', [], [p('person', 'person', 'the player')], () => 'c.playerPerson()'),
  pure('player.onFoot', 'Player on foot', 'player', 'whether the player is walking (not driving, not down)', [], [p('out', 'bool', 'on foot')], () => 'c.playerOnFoot()'),
  pure('player.position', 'Player position', 'player', 'where the player is (their vehicle\'s place when driving)', [], [p('out', 'vec3', 'the place')],
    (g) => `c.playerPosition(${g.vec('v')})`),
  exec('player.spawn', 'Spawn player', 'player', 'puts the player on foot at a place, facing a heading; any person they were before goes',
    [p('at', 'vec3', 'where (on the ground)'), p('heading', 'float', 'which way (radians clockwise from north)', { default: 0 })], [p('person', 'person', 'the player')],
    (g) => `${g.out('person')} = c.spawnPlayer(${g.in('at')}, ${g.in('heading')});\n${g.then()}`),
  exec('player.enterVehicle', 'Get in', 'player', 'the player gets in at the wheel of a vehicle (on foot and standing): walks to its driver\'s door, opens it, gets in and shuts it, then drives; or seated at once',
    [p('vehicle', 'vehicle', 'which vehicle'), p('now', 'bool', 'seated at once, without the door (a test\'s or a dev key\'s)', { default: false })],
    [p('ok', 'bool', 'whether getting in began')], (g) => `${g.out('ok')} = c.enterVehicle(${g.in('vehicle')}, ${g.in('now')});\n${g.then()}`),
  exec('player.exitVehicle', 'Get out', 'player', 'the player gets out beside the driver\'s door: brakes to a stop, opens it, steps out and shuts it; or out at once',
    [p('now', 'bool', 'out at once, without the door', { default: false })], [p('ok', 'bool', 'whether getting out began')],
    (g) => `${g.out('ok')} = c.exitVehicle(${g.in('now')});\n${g.then()}`),

  // ---------------------------------------------------------------------------------------------------- vehicles
  pure('vehicle.nearest', 'Nearest vehicle', 'vehicles', 'the vehicle nearest the player within a distance of its edge (none if none)',
    [p('radius', 'float', 'how far (m)', { default: 3 })], [p('vehicle', 'vehicle', 'the vehicle')], (g) => `c.nearestVehicle(${g.in('radius')})`),
  pure('vehicle.valid', 'Is a vehicle', 'vehicles', 'whether a vehicle handle points at one', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'bool', 'whether it is one')],
    (g) => `c.vehicleValid(${g.in('vehicle')})`),
  pure('vehicle.speed', 'Vehicle speed', 'vehicles', 'how fast it goes forward (backwards below zero)', [p('vehicle', 'vehicle', 'the vehicle')],
    [p('ms', 'float', 'metres a second'), p('kmh', 'float', 'kilometres an hour')], (g, out) => (out === 'kmh' ? `(c.vehicleSpeed(${g.in('vehicle')}) * 3.6)` : `c.vehicleSpeed(${g.in('vehicle')})`)),
  pure('vehicle.position', 'Vehicle position', 'vehicles', 'its ground point', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'vec3', 'the place')],
    (g) => `c.vehiclePosition(${g.vec('v')}, ${g.in('vehicle')})`),
  pure('vehicle.velocity', 'Vehicle velocity', 'vehicles', 'how it moves (m/s)', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'vec3', 'the velocity')],
    (g) => `c.vehicleVelocity(${g.vec('v')}, ${g.in('vehicle')})`),
  pure('vehicle.upset', 'Vehicle upset', 'vehicles', 'on its side or roof, or (a bike) gone over', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'bool', 'whether it is')],
    (g) => `c.vehicleUpset(${g.in('vehicle')})`),
  pure('vehicle.isPlayers', 'Is the player\'s', 'vehicles', 'whether it is the vehicle the player drives', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'bool', 'whether it is')],
    (g) => `(${g.in('vehicle')} >= 0 && ${g.in('vehicle')} === c.playerVehicle())`),
  pure('vehicle.isBike', 'Is a bike', 'vehicles', 'whether it is a motorbike', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'bool', 'whether it is')],
    (g) => `c.vehicleIsBike(${g.in('vehicle')})`),
  pure('vehicle.lights', 'Lights on', 'vehicles', 'whether its lamps are on', [p('vehicle', 'vehicle', 'the vehicle')], [p('out', 'bool', 'on')],
    (g) => `c.vehicleLights(${g.in('vehicle')})`),
  exec('vehicle.setLights', 'Set lights', 'vehicles', 'turns its lamps on or off', [p('vehicle', 'vehicle', 'the vehicle'), p('on', 'bool', 'on', { default: true })], [],
    (g) => `c.setVehicleLights(${g.in('vehicle')}, ${g.in('on')});\n${g.then()}`),
  exec('vehicle.spawn', 'Spawn vehicle', 'vehicles', 'a vehicle at a place, facing a heading: by model (a vehicles.json name) or by kind (sedan, hatch, suv, pickup, trotro, truck, bus, moto, bicycle: one of the bicycles at random)',
    [p('model', 'string', 'a model name or a kind', { default: 'sedan' }), p('at', 'vec3', 'where (on the ground)'), p('heading', 'float', 'which way (radians clockwise from north)', { default: 0 })],
    [p('vehicle', 'vehicle', 'the new vehicle (none if every slot is taken)')], (g) => `${g.out('vehicle')} = c.spawnVehicle(${g.in('model')}, ${g.in('at')}, ${g.in('heading')});\n${g.then()}`,
    'a body, its collider and its draws'),
  exec('vehicle.reset', 'Reset vehicle', 'vehicles', 'puts it upright where it is, a metre up, still', [p('vehicle', 'vehicle', 'the vehicle')], [],
    (g) => `c.resetVehicle(${g.in('vehicle')});\n${g.then()}`),
  exec('vehicle.remove', 'Remove vehicle', 'vehicles', 'takes it out of the world', [p('vehicle', 'vehicle', 'the vehicle')], [],
    (g) => `c.removeVehicle(${g.in('vehicle')});\n${g.then()}`),
  exec('vehicle.horn', 'Sound horn', 'vehicles', 'sounds its horn (heard where it is)', [p('vehicle', 'vehicle', 'the vehicle')], [],
    (g) => `c.horn(${g.in('vehicle')});\n${g.then()}`),

  // ---------------------------------------------------------------------------------------------------- people
  pure('person.valid', 'Is a person', 'people', 'whether a person handle points at one', [p('person', 'person', 'the person')], [p('out', 'bool', 'whether it is one')],
    (g) => `c.personValid(${g.in('person')})`),
  pure('person.isDown', 'Is down', 'people', 'whether they are on the ground (a ragdoll)', [p('person', 'person', 'the person')], [p('out', 'bool', 'down')],
    (g) => `c.personDown(${g.in('person')})`),
  pure('person.position', 'Person position', 'people', 'where their feet are (under their hips when down)', [p('person', 'person', 'the person')], [p('out', 'vec3', 'the place')],
    (g) => `c.personPosition(${g.vec('v')}, ${g.in('person')})`),
  exec('person.knock', 'Knock down', 'people', 'knocks a person over: a push at the chest (N s) and a velocity for the whole body (m/s); the player is thrown out of a vehicle first',
    [p('person', 'person', 'who'), p('push', 'vec3', 'the push'), p('velocity', 'vec3', 'how the body is moving')], [],
    (g) => `c.knock(${g.in('person')}, ${g.in('push')}, ${g.in('velocity')});\n${g.then()}`),
  exec('person.gesture', 'Gesture', 'people',
    'a person plays a gesture over what they do, turning to face a place: from the waist up (rageArms, rageFist, rageYell, ragePoint, rageArgue: they can walk on; rageAny one of the first four) or with the whole body (shove, a two-handed push; shoved, staggering from one; startle, a jump back of two metres). At the wheel the player plays any of them from the waist up (seatRage: a driver\'s own). Nothing for someone who is down.',
    [p('person', 'person', 'who'), k('gesture', GESTURES, 'rageAny', 'which'), p('at', 'vec3', 'what to face (left at [0, 0, 0]: nothing)', { default: [0, 0, 0] }),
      p('seconds', 'float', 'how long (0: once through; longer goes round)', { default: 0 }), p('after', 'bool', 'after the one they play now, instead of in its place', { default: false })],
    [p('ok', 'bool', 'whether they play it')],
    (g) => `${g.out('ok')} = c.gesture(${g.in('person')}, ${JSON.stringify(String(g.value('gesture') ?? 'rageAny'))}, ${g.in('at')}, ${g.in('seconds')}, ${g.in('after')});\n${g.then()}`),
  pure('person.gesturing', 'Is gesturing', 'people', 'whether they play a gesture now', [p('person', 'person', 'the person')], [p('out', 'bool', 'whether they do')],
    (g) => `c.gesturing(${g.in('person')})`),
  pure('person.isPlayer', 'Is the player', 'people', 'whether it is the player\'s person', [p('person', 'person', 'the person')], [p('out', 'bool', 'whether it is')],
    (g) => `(${g.in('person')} >= 0 && ${g.in('person')} === c.playerPerson())`),
  exec('person.near', 'Person in front', 'people', 'the person on their feet nearest someone within a distance in front of them: one of the game\'s, or one of the street\'s, who becomes the game\'s for it (and goes back to the street once they have stood a while)',
    [p('person', 'person', 'whose front'), p('radius', 'float', 'how far (m)', { default: 1.5 })], [p('found', 'person', 'who (none if nobody)')],
    (g) => `${g.out('found')} = c.personNear(${g.in('person')}, ${g.in('radius')});\n${g.then()}`, 'a look at the people near (at most 8 of the game\'s, 24 of the street\'s)'),

  // ---------------------------------------------------------------------------------------------------- the physics' numbers
  // (Kobina, 5 Nov 2026: "I hope all of these things physics variable are defined using our node graph systems and hence
  // adjustable from there": every tunable of the physics, wasm/accra-phys tune.rs, by its key; vehicle.handling sets the
  // car's at the start)
  exec('physics.set', 'Set physics value', 'physics',
    'sets one of the physics\' numbers (wasm/accra-phys tune.rs, the playground pages\' sliders) by its key: the brakes\' stop time, the grip, how much of a crash\'s spin a car keeps, a walking pace ... Kept to its range; read by the physics from its next step (the vehicles\' mass: by what is spawned after). A switch is 0 or 1.',
    [k('key', TUNABLE_KEYS, 'veh.stopTime', 'which number'), p('value', 'float', 'its new value', { default: 0 })], [],
    (g) => `c.setTune(${JSON.stringify(String(g.value('key') ?? 'veh.stopTime'))}, ${g.in('value')});\n${g.then()}`),
  pure('physics.get', 'Physics value', 'physics', 'one of the physics\' numbers now, by its key (as physics.set takes it)',
    [k('key', TUNABLE_KEYS, 'veh.stopTime', 'which number')], [p('out', 'float', 'its value')],
    (g) => `c.tune(${JSON.stringify(String(g.value('key') ?? 'veh.stopTime'))})`),

  // ---------------------------------------------------------------------------------------------------- the game's live values
  // (Kobina, 12 Dec 2026: "for things like the control of the speed of the AC where values are involved, I want to be able
  // to control them through the game graph": the catalogue src/game/graph/params.ts, bound on the page by the system that
  // owns each, src/game/params.ts)
  exec('param.set', 'Set game value', 'values',
    'sets one of the game\'s live values by its key (src/game/graph/params.ts): the AC units\' fan speed, the wind ... Kept to its range; the page writes it into its system (a uniform or a field: nothing is rebuilt). Sent only when it changes, so it may run every step.',
    [k('key', PARAM_KEYS, 'acUnits.fanSpeed', 'which value'), p('value', 'float', 'its new value', { default: 0 })], [],
    (g) => `c.setParam(${JSON.stringify(String(g.value('key') ?? 'acUnits.fanSpeed'))}, ${g.in('value')});\n${g.then()}`),
  pure('param.get', 'Game value', 'values', 'one of the game\'s live values now, by its key (as "Set game value" takes it)',
    [k('key', PARAM_KEYS, 'acUnits.fanSpeed', 'which value')], [p('out', 'float', 'its value')],
    (g) => `c.param(${JSON.stringify(String(g.value('key') ?? 'acUnits.fanSpeed'))})`),

  // ---------------------------------------------------------------------------------------------------- the camera and the world
  exec('camera.trace', 'Where the camera looks', 'camera', 'casts from the camera along its view onto the city: the point it meets', [],
    [p('hit', 'bool', 'whether it met anything'), p('point', 'vec3', 'the point'), p('normal', 'vec3', 'the surface\'s way out')],
    (g) => `${g.out('hit')} = c.cameraTrace(${g.out('point')}, ${g.out('normal')});\n${g.then()}`, 'one ray through the world'),
  pure('camera.forward', 'Camera forward', 'camera', 'the way the camera looks', [], [p('out', 'vec3', 'unit direction')], (g) => `c.cameraForward(${g.vec('v')})`),
  pure('camera.position', 'Camera position', 'camera', 'where the camera is', [], [p('out', 'vec3', 'the place')], (g) => `c.cameraPosition(${g.vec('v')})`),
  exec('world.road', 'Nearest road', 'world', 'the nearest road to a place, within 150 m, as a place to put something: for a vehicle the kerb-side lane of the way it faces (traffic keeps right), for a person the road\'s edge; and the way along the road nearest the heading given (a one-way road\'s own way). With no road near: the place and heading given',
    [p('at', 'vec3', 'near where'), p('heading', 'float', 'the way wanted (radians clockwise from north)', { default: 0 }), k('for', ['vehicle', 'person'], 'vehicle', 'what it is a place for')],
    [p('found', 'bool', 'whether a road was near'), p('point', 'vec3', 'the place on the road'), p('heading', 'float', 'the way along it')],
    (g) => `${g.out('found')} = c.nearestRoad(${g.in('at')}, ${g.in('heading')}, ${g.value('for') === 'person'}, ${g.out('point')});\n${g.out('heading')} = c.roadHeading;\n${g.then()}`,
    'a look along the road lines of the chunks held (a few thousand segments) and four rays down'),
  pure('world.isNight', 'Is night', 'world', 'whether it is night', [], [p('out', 'bool', 'night')], () => 'c.isNight()'),
  pure('time.now', 'Game time', 'world', 'seconds since the game started', [], [p('out', 'float', 'seconds')], () => 'c.time'),

  // ---------------------------------------------------------------------------------------------------- tables, words, saved games
  pure('table.get', 'Table cell', 'tables', 'a cell of a table of values (made in the editor\'s Tables window). Its type is the column\'s. A row that is not there gives 0, no or nothing: ask "Table has row" first where that matters',
    [name('table', 'the table'), p('row', 'string', 'the row\'s name', { default: '' }), name('column', 'the column')], [p('value', 'float', 'the cell')], (g) => `c.cell(${q(g, 'table')}, ${g.in('row')}, ${q(g, 'column')})`),
  pure('table.has', 'Table has row', 'tables', 'whether a table has a row of that name', [name('table', 'the table'), p('row', 'string', 'the row\'s name', { default: '' })], [p('out', 'bool', 'it has')], (g) => `c.hasRow(${q(g, 'table')}, ${g.in('row')})`),
  pure('table.rows', 'Table rows', 'tables', 'how many rows a table has', [name('table', 'the table')], [p('out', 'int', 'rows')], (g) => `c.rows(${q(g, 'table')})`),
  pure('table.row', 'Table row name', 'tables', 'the name of a table\'s row by its place (0 the first)', [name('table', 'the table'), p('index', 'float', 'which, from 0', { default: 0 })], [p('out', 'string', 'its name (nothing past the end)')], (g) => `c.rowAt(${q(g, 'table')}, ${g.in('index')})`),
  pure('text.number', 'Number as text', 'words', 'a number written out', [p('value', 'float', 'the number', { default: 0 }), p('places', 'int', 'places after the point', { default: 0 })], [p('out', 'string', 'the text')], (g) => `c.say(${g.in('value')}, ${g.in('places')})`),
  pure('text.join', 'Join text', 'words', 'one text after another', [p('a', 'string', 'the first', { default: '' }), p('b', 'string', 'the second', { default: '' })], [p('out', 'string', 'both')], (g) => `(${g.in('a')} + ${g.in('b')})`),
  exec('game.save', 'Save the game', 'saved games', 'keeps the game as it is now in a slot on this computer: the player, the vehicles, the hour, and every variable marked to be saved', [p('slot', 'string', 'the slot (one kept before under the name is replaced)', { default: 'auto' })], [],
    (g) => `c.save(${g.in('slot')});\n${g.then()}`),
  exec('game.load', 'Load a saved game', 'saved games', 'puts back the game kept in a slot; "When a saved game is loaded" runs once it is in. A slot with nothing in it does nothing but say so', [p('slot', 'string', 'the slot', { default: 'auto' })], [],
    (g) => `c.load(${g.in('slot')});\n${g.then()}`),

  // ---------------------------------------------------------------------------------------------------- HUD, sound, debug
  exec('panel.show', 'Show panel', 'hud', 'shows an on-screen panel made in the editor\'s Panels window', [name('panel', 'the panel')], [], (g) => `c.screen(${q(g, 'panel')}, true);\n${g.then()}`),
  exec('panel.hide', 'Hide panel', 'hud', 'takes an on-screen panel away', [name('panel', 'the panel')], [], (g) => `c.screen(${q(g, 'panel')}, false);\n${g.then()}`),
  exec('panel.text', 'Set panel text', 'hud', 'a text a panel shows by name: its parts write it as {name}', [name('panel', 'the panel'), name('name', 'the name in {}'), p('value', 'string', 'the text', { default: '' })], [],
    (g) => `c.screenSet(${q(g, 'panel')}, ${q(g, 'name')}, ${g.in('value')});\n${g.then()}`),
  exec('panel.number', 'Set panel number', 'hud', 'a number a panel shows by name: in its texts as {name}, or how full a bar is (0 .. 1)', [name('panel', 'the panel'), name('name', 'the name'), p('value', 'float', 'the number', { default: 0 })], [],
    (g) => `c.screenSet(${q(g, 'panel')}, ${q(g, 'name')}, ${g.in('value')});\n${g.then()}`),
  pure('panel.said', 'What the panel said', 'hud', 'what a panel said or asked last, as text, or the name of the row of its list it was pressed in. Read it at once: the next thing said replaces it', [k('what', ['text', 'row'], 'row', 'which')], [p('out', 'string', 'the text')], (g) => `c.panelWord(${g.value('what') !== 'text'})`),
  exec('panel.answer', 'Answer the panel', 'hud', 'yes or no to what a panel asked, and words it can show', [p('question', 'int', 'which question', { default: 0 }), p('yes', 'bool', 'yes', { default: true }), p('words', 'string', 'what to say of it', { default: '' })], [],
    (g) => `c.answer(${g.in('question')}, ${g.in('yes')}, ${g.in('words')});\n${g.then()}`),
  exec('panel.list', 'Fill panel list from a table', 'hud', 'the rows of a table as a list a panel shows by name (game.<name>): all of them, or those with something in a column', [name('panel', 'the panel'), name('list', 'the list\'s name'), name('table', 'the table'), p('column', 'string', 'only where this column (none: all rows)', { default: '', constant: true }), p('is', 'string', 'is this', { default: '' })], [],
    (g) => `c.listTable(${q(g, 'panel')}, ${q(g, 'list')}, ${q(g, 'table')}, ${q(g, 'column')}, ${g.in('is')});\n${g.then()}`),
  exec('panel.rowText', 'Set panel row text', 'hud', 'a text in a row of a panel\'s list; a row that is not there yet is added', [name('panel', 'the panel'), name('list', 'the list\'s name'), p('row', 'string', 'the row\'s name', { default: '' }), name('column', 'the column: item.<column> in the panel'), p('value', 'string', 'the text', { default: '' })], [],
    (g) => `c.listSet(${q(g, 'panel')}, ${q(g, 'list')}, ${g.in('row')}, ${q(g, 'column')}, ${g.in('value')});\n${g.then()}`),
  exec('panel.rowNumber', 'Set panel row number', 'hud', 'a number in a row of a panel\'s list; a row that is not there yet is added', [name('panel', 'the panel'), name('list', 'the list\'s name'), p('row', 'string', 'the row\'s name', { default: '' }), name('column', 'the column: item.<column> in the panel'), p('value', 'float', 'the number', { default: 0 })], [],
    (g) => `c.listSet(${q(g, 'panel')}, ${q(g, 'list')}, ${g.in('row')}, ${q(g, 'column')}, ${g.in('value')});\n${g.then()}`),
  exec('panel.rowOff', 'Take out panel rows', 'hud', 'a row out of a panel\'s list; with none named, all of them', [name('panel', 'the panel'), name('list', 'the list\'s name'), p('row', 'string', 'the row\'s name', { default: '' })], [],
    (g) => `c.listDrop(${q(g, 'panel')}, ${q(g, 'list')}, ${g.in('row')});\n${g.then()}`),
  exec('hud.message', 'Show message', 'hud', 'a line of text on the screen for a while', [p('text', 'string', 'what to say', { default: '' }), p('seconds', 'float', 'how long', { default: 3 })], [],
    (g) => `c.message(${g.in('text')}, ${g.in('seconds')});\n${g.then()}`),
  exec('camera.shake', 'Shake the camera', 'hud', 'the picture shakes, and the gamepad with it, for a second or so: 0.3 a knock, 1 a blast', [p('strength', 'float', '0 .. 1', { default: 0.6 })], [],
    (g) => `c.shake(${g.in('strength')});\n${g.then()}`),
  exec('sound.play', 'Play sound', 'sound', 'a sound at a place', [k('sound', SOUNDS, 'thud', 'which'), p('at', 'vec3', 'where'), p('volume', 'float', '0 .. 1', { default: 1 })], [],
    (g) => `c.sound(${JSON.stringify(String(g.value('sound') ?? 'thud'))}, ${g.in('at')}, ${g.in('volume')});\n${g.then()}`),
  exec('debug.print', 'Print', 'debug', 'writes a label and a value to the console (left out of the game that ships)', [p('label', 'string', 'what it is', { default: '' }), p('value', 'float', 'the value', { default: 0 })], [],
    (g) => `c.print(${g.in('label')}, ${g.in('value')});\n${g.then()}`),
];

export const BY_TYPE = new Map(NODES.map((n) => [n.type, n]));

/** what an unlinked input of this type is when it has no constant and no default */
export function zero(t: PinType): Value {
  return t === 'bool' ? false : t === 'string' || t === 'enum' ? '' : t === 'vec3' ? [0, 0, 0] : t === 'vehicle' || t === 'person' ? -1 : 0;
}
