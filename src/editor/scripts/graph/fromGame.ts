// A graph of the game's (docs/game/graphs.md) as a script of clay/script (Kobina, 2 Jan 2027: "can we go from graphs to scripts and vice versa?").
// What a script can do is written as code. What it cannot do yet stands as a comment with the node's own name, and nothing that depends on it is run:
// a test that cannot be made is not guessed at.
import { BY_TYPE } from '../../../game/graph/nodes';
import type { GraphFile, NodeInst } from '../../../game/graph/types';

/** an event of the game's: what a script waits for, and what that gives for each of its pins (a pin left out: a script is not told) */
const WHEN: Record<string, { on: string; as: string; pins: Record<string, string> }> = {
  'event.vehicleHit': { on: 'car:crashed', as: 'hit', pins: { vehicle: 'hit.car', jolt: '(hit.speed / 3.6)' } },
  'event.propBroken': { on: 'thing:broken', as: 'it', pins: { vehicle: 'it.car', speed: '(it.speed / 3.6)' } },
  'event.personDown': { on: 'person:down', as: 'they', pins: { person: 'they.person', by: 'they.car' } },
  'event.personUp': { on: 'person:up', as: 'they', pins: { person: 'they.person' } },
  'event.personKilled': { on: 'person:killed', as: 'they', pins: { person: 'they.person', by: 'they.car' } },
  'event.personBumped': { on: 'person:bumped', as: 'they', pins: { person: 'they.person' } },
  'event.nearMiss': { on: 'person:missed', as: 'near', pins: { person: 'near.person', vehicle: 'near.car', speed: '(near.speed / 3.6)', gap: 'near.gap' } },
  'event.vehicleEntered': { on: 'car:entered', as: 'it', pins: { vehicle: 'it.car' } },
  'event.vehicleLeft': { on: 'car:left', as: 'it', pins: { vehicle: 'it.car' } },
};
type In = (pin: string) => string;
const two = (how: string) => (i: In): string => `(${i('a')} ${how} ${i('b')})`;
/** what is worked out */
const VALUE: Record<string, (i: In, n: NodeInst) => string> = {
  'math.add': two('+'), 'math.subtract': two('-'), 'math.multiply': two('*'), 'math.divide': (i) => `(${i('b')} ? ${i('a')} / ${i('b')} : 0)`,
  'math.min': (i) => `Math.min(${i('a')}, ${i('b')})`, 'math.max': (i) => `Math.max(${i('a')}, ${i('b')})`, 'math.abs': (i) => `Math.abs(${i('a')})`,
  'math.clamp': (i) => `Math.min(${i('max')}, Math.max(${i('min')}, ${i('value')}))`, 'math.lerp': (i) => `(${i('a')} + (${i('b')} - ${i('a')}) * ${i('t')})`,
  'math.compare': (i, n) => { const op = String(n.in?.op ?? '<'); return two(op === '==' ? '===' : op === '!=' ? '!==' : op)(i); }, 'math.random': () => 'Math.random()',
  'logic.and': two('&&'), 'logic.or': two('||'), 'logic.not': (i) => `!${i('a')}`,
  'time.now': () => 'this.world.time', 'world.isNight': () => '(this.world.hour >= 18 || this.world.hour < 6)',
  'text.number': (i) => `${i('value')}.toFixed(${i('places')})`, 'text.join': two('+'),
  'vehicle.valid': (i) => `(${i('vehicle')} >= 0)`, 'person.valid': (i) => `(${i('person')} >= 0)`,
};
/** what is done */
const DO: Record<string, (i: In) => string> = {
  'hud.message': (i) => `this.world.say(${i('text')}, ${i('seconds')});`, 'camera.shake': (i) => `this.world.shake(${i('strength')});`, 'debug.print': (i) => `console.log(${i('label')}, ${i('value')});`,
};
const TAKEN = new Set(['world', 'props', 'on', 'after', 'every', 'start', 'update', 'stop', 'area', 'thing', 'block', 'light']);
const lit = (v: unknown): string => (typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'` : String(v));
/** without the brackets round all of it */
const bare = (s: string): string => s.replace(/^\((.*)\)$/, (all, x: string) => { let d = 0; for (const c of x) { d += c === '(' ? 1 : c === ')' ? -1 : 0; if (d < 0) return all; } return x; });
/** cannot be said in a script: which node */
class Cannot extends Error {}

/** the script, and the titles of what is only a comment in it */
export function fromGame(g: GraphFile): { text: string; left: string[] } {
  const by = new Map(g.nodes.map((n) => [n.id, n])), left = new Set<string>();
  const ends = (s: string): [string, string] => { const k = s.trim().lastIndexOf('.'); return [s.trim().slice(0, k), s.trim().slice(k + 1)]; };
  const wires = g.links.map((l) => { const [a, b] = l.split('->'); return { from: ends(a), to: ends(b) }; });
  const name = (n: string): string => { const s = n.replace(/\W+(\w?)/g, (_, c: string) => c.toUpperCase()).replace(/^(?=\d)/, '_') || 'it'; return TAKEN.has(s) ? `${s}Now` : s; };
  const title = (n: NodeInst): string => BY_TYPE.get(n.type)?.title ?? n.type;
  /** `seen`: the event whose numbers are known here */
  const value = (n: NodeInst, pin: string, seen: NodeInst, deep: string[]): string => {
    const w = wires.find((x) => x.to[0] === n.id && x.to[1] === pin);
    if (!w) { const v = n.in?.[pin] ?? BY_TYPE.get(n.type)?.inputs.find((p) => p.name === pin)?.default; if (v === undefined || Array.isArray(v)) throw new Cannot(title(n)); return typeof v === 'number' && v < 0 ? `(${v})` : lit(v); }
    const f = by.get(w.from[0]); if (!f || deep.includes(f.id)) throw new Cannot(title(n));
    if (f.type.startsWith('event.')) { const s = f.id !== seen.id ? undefined : f.type === 'event.tick' && w.from[1] === 'dt' ? 'dt' : WHEN[f.type]?.pins[w.from[1]]; if (!s) throw new Cannot(`${title(f)}: ${w.from[1]}`); return s; }
    if (f.type === 'var.get') return `this.${name(String(f.in?.name))}`;
    const make = VALUE[f.type]; if (!make) throw new Cannot(title(f));
    return make((p) => value(f, p, seen, [...deep, f.id]), f);
  };
  const chain = (from: string, pin: string, seen: NodeInst, ind: string, deep: string[]): string[] => wires.filter((w) => w.from[0] === from && w.from[1] === pin).flatMap((w) => step(w.to[0], w.to[1], seen, ind, deep));
  const step = (id: string, entry: string, seen: NodeInst, ind: string, deep: string[]): string[] => {
    const n = by.get(id); if (!n) return []; if (deep.includes(id)) { left.add('a loop of wires'); return [`${ind}// back to "${title(n)}": a script cannot go round like this`]; }
    const on = [...deep, id], go = (pin: string, i = ind): string[] => chain(id, pin, seen, i, on), into = `${ind}  `, s = `this.${name(id)}`, i: In = (p) => bare(value(n, p, seen, [id]));
    const not = (e: unknown): string[] => { if (!(e instanceof Cannot)) throw e; const own = title(n); left.add(e.message); const has = Object.values(n.in ?? {}).filter((v) => typeof v !== 'boolean').join(', '); return [`${ind}// ${own}${has && ` (${has})`}${e.message === own ? '' : `, which takes "${e.message}"`}: a script cannot do this yet`]; };
    const then = (l: string[]): string[] => [...l, ...go('then')];
    try {
      switch (n.type) {
        case 'flow.branch': {
          let is = 'false', say: string[] = []; try { is = bare(i('condition')); } catch (e) { if (!(e instanceof Cannot)) throw e; left.add(e.message); say = [`${ind}// it turns on "${e.message}", which a script is not told yet: neither way is taken`]; }
          const yes = go('true', into), no = go('false', into); if (say.length) return [...say, ...[yes, no].filter((l) => l.length).flatMap((l) => [`${ind}if (false) {`, ...l, `${ind}}`])];
          return yes.length ? [`${ind}if (${is}) {`, ...yes, ...(no.length ? [`${ind}} else {`, ...no] : []), `${ind}}`] : no.length ? [`${ind}if (!(${is})) {`, ...no, `${ind}}`] : [];
        }
        case 'flow.sequence': return ['a', 'b', 'c', 'd'].flatMap((p) => go(p));
        case 'flow.doOnce': return entry === 'reset' ? [`${ind}${s} = false;`] : [`${ind}if (!${s}) {`, `${into}${s} = true;`, ...go('then', into), `${ind}}`];
        case 'flow.gate': { starts.set(s, String(n.in?.startOpen ?? true)); return entry === 'open' ? [`${ind}${s} = true;`] : entry === 'close' ? [`${ind}${s} = false;`] : entry === 'toggle' ? [`${ind}${s} = !${s};`] : [`${ind}if (${s}) {`, ...go('then', into), `${ind}}`]; }
        case 'flow.flipFlop': return [`${ind}${s} = !${s};`, `${ind}if (${s}) {`, ...go('a', into), `${ind}} else {`, ...go('b', into), `${ind}}`];
        case 'flow.delay': { const t = i('seconds'), in2 = `${into}  `; return [`${ind}if (!${s}) {`, `${into}${s} = true;`, `${into}this.after(${t}, () => {`, `${in2}${s} = false;`, ...go('then', in2), `${into}});`, `${ind}}`]; }
        case 'var.set': return then([`${ind}this.${name(String(n.in?.name))} = ${i('value')};`]);
        default: { const make = DO[n.type]; if (!make) throw new Cannot(title(n)); return then([`${ind}${make(i)}`]); }
      }
    } catch (e) { return then(not(e)); }
  };
  const starts = new Map<string, string>(), start: string[] = [], update: string[] = [];
  for (const [k, v] of Object.entries(g.vars ?? {})) { const x = v.value ?? (v.type === 'bool' ? false : v.type === 'string' ? '' : v.type === 'vehicle' || v.type === 'person' ? -1 : 0); starts.set(`this.${name(k)}`, Array.isArray(x) ? `[${x.join(', ')}]` : lit(x)); }
  for (const n of g.nodes) {
    if (!n.type.startsWith('event.')) continue;
    const say = n.doc ? [`    // ${n.doc.replace(/\s+/g, ' ')}`] : [];
    if (n.type === 'event.tick') { update.push(...chain(n.id, 'then', n, '    ', [])); continue; }
    if (n.type === 'event.start' || n.type === 'event.load') { start.push(...say, ...chain(n.id, 'then', n, '    ', [])); continue; }
    const body = chain(n.id, 'then', n, '      ', []), w = WHEN[n.type]; if (!body.length) continue;
    if (n.type === 'event.every') start.push(...say, `    this.every(${Number(n.in?.seconds ?? 1)}, () => {`, ...body, '    });');
    else if (w) start.push(...say, `    this.on('${w.on}', (${body.some((l) => !/^\s*\/\//.test(l) && new RegExp(`\\b${w.as}\\.`).test(l)) ? w.as : ''}) => {`, ...body, '    });');
    else { left.add(title(n)); const key = Object.values(n.in ?? {}).join(', '); start.push(...say, `    // ${title(n)}${key ? ` (${key})` : ''}: a script cannot wait for this yet. What came of it:`, ...body.map((l) => `    // ${l.slice(6).replace(/^\/\/ /, '').replace(/: a script cannot do this yet$/, '')}`)); }
  }
  const first = [...starts].map(([k, v]) => `    ${k} = ${v};`), head = [g.title || g.graph, ...(g.doc ? [g.doc] : []), `Made from the graph ${g.graph}, which still runs as well: keep one of the two`].map((l) => `// ${l.replace(/\s+/g, ' ')}`);
  const part = (n: string, l: string[]): string[] => (l.length ? [`  ${n} {`, ...l, '  },'] : []), id = name(g.graph);
  return { left: [...left], text: `${[...head, `import { onGame } from 'clay/script';`, '', `export const ${/^[a-z_$]/i.test(id) ? id : `_${id}`} = onGame({`, ...part('start()', [...first, ...start]), ...part('update(dt)', update), '});'].join('\n')}\n` };
}
