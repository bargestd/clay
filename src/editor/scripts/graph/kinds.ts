// The nodes a script is drawn with (Kobina, 2 Jan 2027: "can we go from graphs to scripts and vice versa?"). One table, used both ways: ./read.ts finds
// these in a script's code, ./write.ts writes the code from them. A call of `clay/script` is a row (CALLS): a new one in the script's own words
// (public/clay/script.d.ts) needs no more than that. What no row says is still drawn: as a call by its name, or as the code it is.
export type Flow = 'run' | 'number' | 'text' | 'yes' | 'any';
export interface Pin { name: string; t: Flow; doc?: string; /** what it is until it is set, as code */ start?: string; /** may be left out of a call */ maybe?: boolean; /** written on the node, never wired */ word?: boolean; of?: readonly string[]; /** room for more than a word */ wide?: boolean }
export interface Kind { type: string; title: string; cat: string; doc: string; /** begins a chain; stands in one; or is worked out where it is used */ as: 'event' | 'do' | 'value'; ins: readonly Pin[]; outs: readonly Pin[]; call?: Call }
/** a call: what is called (`$of.` before a part of what is wired in), and its arguments in order */
export interface Call { what: string; args: readonly (string | { is: string } | { run: string; gives: readonly string[] } | { with: readonly string[] })[] }

const run = (name: string, doc: string): Pin => ({ name, t: 'run', doc });
const IN = run('in', 'When'), THEN = run('then', 'What is next');
const pin = (name: string, t: Flow, doc: string, more: Partial<Pin> = {}): Pin => ({ name, t, doc, ...more });
const word = (name: string, doc: string, start: string, more: Partial<Pin> = {}): Pin => ({ name, t: 'text', doc, word: true, start, ...more });
const OUT = pin('value', 'any', 'What it comes to');

/** title, category, what it does, what it calls, its inputs, the arguments; `runs`: what it starts later, by name */
const row = (as: 'do' | 'value', type: string, title: string, cat: string, doc: string, what: string, ins: Pin[], args?: Call['args'], runs: Pin[] = []): Kind =>
  ({ type, title, cat, doc, as, ins: as === 'do' ? [IN, ...ins] : ins, outs: as === 'do' ? [THEN, ...runs] : [OUT], call: { what, args: args ?? ins.map((p) => p.name) } });
const NAME = pin('name', 'text', 'The name it has in the list', { start: "'Lamp'" }), near = { within: pin('within', 'number', 'Metres along the ground; 3 when it is left out', { maybe: true }) };

const CALLS: Kind[] = [
  row('do', 'near', 'When the player is near', 'waits', 'Each time whoever plays comes close', 'this.on', [near.within], [{ is: 'player:near' }, { run: 'each', gives: [] }, { with: ['within'] }], [run('each', 'Each time')]),
  row('do', 'far', 'When the player goes away', 'waits', 'Each time whoever plays has gone again', 'this.on', [near.within], [{ is: 'player:far' }, { run: 'each', gives: [] }, { with: ['within'] }], [run('each', 'Each time')]),
  row('do', 'hear', 'When it hears', 'waits', 'A message another script sends, or something that happens in the world: night:started, rain:started, car:entered', 'this.on', [pin('event', 'text', 'Its name', { start: "'score'" })], ['event', { run: 'each', gives: ['data'] }], [run('each', 'Each time')]),
  row('do', 'every', 'Again and again', 'waits', 'So many seconds apart', 'this.every', [pin('seconds', 'number', 'Seconds between', { start: '1' })], ['seconds', { run: 'each', gives: [] }], [run('each', 'Each time')]),
  row('do', 'after', 'After a while', 'waits', 'Once, in so many seconds', 'this.after', [pin('seconds', 'number', 'In so many seconds', { start: '1' })], ['seconds', { run: 'each', gives: [] }], [run('each', 'When it is time')]),
  row('do', 'say', 'Say', 'world', 'A line on the screen', 'this.world.say', [pin('text', 'text', 'What it says', { start: "'Hello'" }), pin('seconds', 'number', 'How long it stays', { maybe: true })]),
  row('do', 'send', 'Send a message', 'world', 'To every script that hears it', 'this.world.send', [pin('event', 'text', 'Its name', { start: "'score'" }), pin('data', 'any', 'What goes with it', { maybe: true })]),
  row('do', 'shake', 'Shake the picture', 'world', 'And the gamepad: 0.3 is a knock, 1 a blast', 'this.world.shake', [pin('strength', 'number', 'How hard', { start: '0.6', maybe: true }), pin('kind', 'text', "One of the game's own, by its name", { maybe: true })]),
  ...([['sky', 'Change the sky'], ['clouds', 'Change the clouds'], ['weather', 'Change the weather']] as const).flatMap(([k, t]) => [
    row('do', `${k}.use`, t, 'world', `clay${k === 'clouds' ? ', none' : ''}, or one of your own as file.js:name`, `this.world.${k}.use`, [pin('name', 'text', 'Which', { start: "'clay'" })]),
    row('do', `${k}.set`, `Set for the ${k}`, 'world', 'One of the numbers or colours your own has, until Play ends', `this.world.${k}.set`, [pin('what', 'text', 'Its name', { start: "'amount'" }), pin('value', 'any', 'To what', { start: '1' })]),
  ]),
  row('do', 'log', 'Write in the console', 'world', 'While you look for what is wrong', 'console.log', [pin('value', 'any', 'What', { start: "'here'" })]),
  row('value', 'thing', 'A thing by its name', 'world', 'The first of that name, or nothing', 'this.world.thing', [NAME]),
  row('value', 'find', 'All things of a name', 'world', 'With no name, every model that was placed', 'this.world.find', [{ ...NAME, maybe: true }]),
  row('value', 'light', 'A light by its name', 'world', 'The first of that name, or nothing', 'this.world.light', [NAME]),
  row('value', 'lights', 'All lights of a name', 'world', 'With no name, every light', 'this.world.lights', [{ ...NAME, maybe: true }]),
  row('value', 'distance', 'How far', 'world', 'Metres along the ground from one to the other', '$of.distanceTo', [pin('of', 'any', 'From', { start: 'this.thing' }), pin('to', 'any', 'To', { start: 'this.world.player' })], ['to']),
  row('value', 'random', 'A random number', 'maths', 'From 0 to 1', 'Math.random', []),
  ...([['min', 'The smaller'], ['max', 'The larger']] as const).map(([f, t]) => row('value', f, t, 'maths', 'Of two', `Math.${f}`, [pin('a', 'number', 'One', { start: '0' }), pin('b', 'number', 'The other', { start: '1' })])),
  ...([['abs', 'Without its minus'], ['round', 'Rounded'], ['floor', 'Rounded down'], ['sqrt', 'Square root'], ['sin', 'Sine'], ['cos', 'Cosine']] as const).map(([f, t]) => row('value', f, t, 'maths', `Math.${f}`, `Math.${f}`, [pin('a', 'number', 'Of', { start: '0' })])),
];
const FOUR = ['a', 'b', 'c', 'd'].map((n) => pin(n, 'any', 'What it is given', { maybe: true })), HOW = ['=', '+=', '-=', '*=', '/='];
const two = (type: string, title: string, doc: string, of: readonly string[], t: Flow): Kind => ({ type, title, cat: t === 'number' ? 'maths' : 'logic', doc, as: 'value', ins: [pin('a', t === 'number' ? 'number' : 'any', 'One', { start: t === 'yes' ? 'true' : '0' }), word('how', 'Which', of[0], { of }), pin('b', t === 'number' ? 'number' : 'any', 'The other', { start: t === 'yes' ? 'true' : '1' })], outs: [OUT] });
export const KINDS: Kind[] = [
  { type: 'event', title: 'Something of its own', cat: 'when', doc: 'A piece that is run by its name', as: 'event', ins: [word('name', 'Its name', 'again')], outs: [THEN] },
  ...CALLS,
  { type: 'if', title: 'If', cat: 'logic', doc: 'One way or the other, then on', as: 'do', ins: [IN, pin('is', 'yes', 'What is asked', { start: 'true' })], outs: [run('yes', 'When it is so'), run('no', 'When it is not'), run('then', 'After either')] },
  { type: 'each', title: 'For each', cat: 'logic', doc: 'The same for all in a list', as: 'do', ins: [IN, pin('list', 'any', 'The list', { start: 'this.world.find()' }), word('name', 'What each one is called', 'one')], outs: [run('each', 'For each'), pin('one', 'any', 'This one'), run('then', 'After all')] },
  { type: 'end', title: 'Go no further', cat: 'logic', doc: 'What comes after in this piece is not done', as: 'do', ins: [IN], outs: [] },
  { type: 'set', title: 'Set', cat: 'values', doc: 'What it is, or what it remembers: this.thing.turn, this.score', as: 'do', ins: [IN, word('what', 'What is set', 'this.score'), word('how', 'Put in its place, added, taken off, multiplied, divided', '=', { of: HOW }), pin('value', 'any', 'To what', { start: '0' })], outs: [THEN] },
  { type: 'put', title: 'Set a part', cat: 'values', doc: 'Of something wired in: its turn, whether it is shown', as: 'do', ins: [IN, pin('of', 'any', 'Of what', { start: 'this.thing' }), word('part', 'Which part', 'shown'), word('how', 'Put in its place, added, taken off, multiplied, divided', '=', { of: HOW }), pin('value', 'any', 'To what', { start: 'true' })], outs: [THEN] },
  { type: 'keep', title: 'Keep as', cat: 'values', doc: 'Worked out once, and used further on in this piece', as: 'do', ins: [IN, word('name', 'Its name', 'it'), word('how', 'const: it stays; let: it can be set again', 'const', { of: ['const', 'let'] }), pin('value', 'any', 'What', { start: '0' })], outs: [THEN, OUT] },
  { type: 'call', title: 'Do', cat: 'values', doc: 'Something the script has, or anything else that can be called', as: 'do', ins: [IN, word('what', 'What is called', 'this.again'), ...FOUR], outs: [THEN] },
  { type: 'callof', title: 'Have it do', cat: 'values', doc: 'Something that what is wired in can do', as: 'do', ins: [IN, pin('of', 'any', 'What does it', { start: 'this.thing' }), word('what', 'What is called', 'take'), ...FOUR], outs: [THEN] },
  { type: 'code', title: 'Code', cat: 'values', doc: 'Lines as they are written', as: 'do', ins: [IN, word('text', 'The code', '// …', { wide: true })], outs: [THEN] },
  { type: 'val', title: 'Value', cat: 'values', doc: 'this.thing.turn, this.props.speed, this.world.hour, or any other piece of code', as: 'value', ins: [word('text', 'What', 'this.thing.turn')], outs: [OUT] },
  { type: 'part', title: 'A part of', cat: 'values', doc: 'Of something wired in: its x, its turn', as: 'value', ins: [pin('of', 'any', 'Of what', { start: 'this.thing' }), word('part', 'Which part', 'x')], outs: [OUT] },
  { type: 'got', title: 'What comes of', cat: 'values', doc: 'Something called, for what it gives back', as: 'value', ins: [word('what', 'What is called', 'Math.atan2'), ...FOUR], outs: [OUT] },
  { type: 'gotof', title: 'What it gives', cat: 'values', doc: 'Something wired in is asked', as: 'value', ins: [pin('of', 'any', 'What is asked', { start: 'this.thing' }), word('what', 'What is called', 'find'), ...FOUR], outs: [OUT] },
  { type: 'join', title: 'Text with values', cat: 'values', doc: 'Write {1}, {2} where a value goes', as: 'value', ins: [word('text', 'The text', 'Score: {1}')], outs: [OUT] },
  two('maths', 'Maths', 'Two numbers', ['+', '-', '*', '/', '%'], 'number'),
  two('compare', 'Compare', 'Are they the same, is one more', ['===', '!==', '>', '<', '>=', '<=', '==', '!='], 'any'),
  two('logic', 'And, or', 'Both, or either', ['&&', '||'], 'yes'),
  { type: 'not', title: 'Not', cat: 'logic', doc: 'The other way round', as: 'value', ins: [pin('a', 'yes', 'What', { start: 'true' })], outs: [OUT] },
  { type: 'minus', title: 'Minus', cat: 'maths', doc: 'Below nothing', as: 'value', ins: [pin('a', 'number', 'What', { start: '1' })], outs: [OUT] },
  { type: 'pick', title: 'One or the other', cat: 'logic', doc: 'A value for yes, and one for no', as: 'value', ins: [pin('is', 'yes', 'What is asked', { start: 'true' }), pin('a', 'any', 'When it is so', { start: '1' }), pin('b', 'any', 'When it is not', { start: '0' })], outs: [OUT] },
];
export const KIND = new Map(KINDS.map((k) => [k.type, k]));

/** what Clay itself runs, by what the script is on: its name, in words, and what it is told */
export const EVENTS: Record<string, Record<string, [title: string, gives: readonly string[]]>> = {
  thing: { start: ['When it starts', []], update: ['Before every picture', ['dt']], stop: ['When Play ends', []] },
  game: { start: ['When the game starts', []], update: ['Before every picture', ['dt']], stop: ['When the game ends', []] },
  area: { start: ['When it starts', []], enter: ['When someone comes in', ['who']], leave: ['When someone goes out', ['who']], update: ['Before every picture', ['dt']], stop: ['When Play ends', []] },
  block: { load: ['When the block is there', ['block']], update: ['Before every picture', ['block', 'dt']], unload: ['When it is put away', ['block']] },
  sky: {}, clouds: {}, weather: {},
};

/** what can be written in any input as it is: this.props.speed, Math.PI */
export const OWN = /^(this|Math)(\.[A-Za-z_$][\w$]*)+$/;
/** a node as it was read: its text, how far that was set in, and what it would be written as; what was written on it, and where in its text each
 *  thing it is given stands, and each piece that hangs on it (`line`: one line, without its braces; `bare`: nor its semicolon) */
export interface Was { text: string; at: number; now: string; words: string; pins: Record<string, [number, number]>; runs: Record<string, { at: [number, number]; ids: string[]; how: 'block' | 'line' | 'bare' }> }
/** a node as it stands in a graph. `val`: what is written on it, each as code (a word as it is) */
export interface SNode { id: string; type: string; val: Record<string, string>; /** the names of what it hands on: an event's, or what it waits for */ gives?: string[]; /** comments over it, and one on its own line */ doc?: string; tail?: string; /** a line left open before it */ gap?: boolean;
  /** as it was read: its text, how far that was set in, and what it would be written as. Written the same still, its own text is kept */ was?: Was;
  /** an event's: the script it is of (Read.of), and its place there; none: it is new */ on?: number; spot?: number }
export interface Wire { from: string; out: string; to: string; inp: string }
export interface Sketch { nodes: SNode[]; wires: Wire[] }

export const insOf = (n: SNode): readonly Pin[] => { const k = KIND.get(n.type)!; return n.type === 'join' ? [...k.ins, ...[...new Set([...(n.val.text ?? '').matchAll(/\{([1-9])\}/g)].map((m) => m[1]))].sort().map((x) => pin(x, 'any', `What goes at {${x}}`, { start: "''" }))] : k.ins; };
/** the words on a node, and the names it hands on: those the same, its own line stands as it was */
export const wordsOf = (n: SNode): string => JSON.stringify([KIND.get(n.type)!.ins.filter((p) => p.word).map((p) => n.val[p.name]), n.gives ?? []]);
export const outsOf = (n: SNode): readonly Pin[] => { const k = KIND.get(n.type)!; return n.gives?.length ? [...k.outs, ...n.gives.map((g) => pin(g, 'any', 'What it is told'))] : k.outs; };
/** what a value it hands on is called in the code */
export const nameOf = (n: SNode, out: string): string | null => (n.type === 'keep' && out === 'value' ? n.val.name : n.type === 'each' && out === 'one' ? n.val.name : n.gives?.includes(out) ? out : null);
