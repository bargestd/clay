// A script as a graph and back (src/editor/scripts/graph), with no page: every starter and every example of the guide is drawn and written again,
// the same letter for letter; written from its nodes alone it is the same script; one value changed changes one line; a node taken out leaves a
// script that can be read. And the game's own graphs as scripts. A few seconds.   node tools/editor/graphcheck.mjs
import { createServer } from 'vite'; import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''); let failed = 0;
const v = await createServer({ root: R, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { read } = await v.ssrLoadModule('/src/editor/scripts/graph/read.ts'), { write, writer } = await v.ssrLoadModule('/src/editor/scripts/graph/write.ts');
const { fromGame } = await v.ssrLoadModule('/src/editor/scripts/graph/fromGame.ts');
const d = R + '/src/editor/scripts/starters/'; const all = Object.fromEntries(readdirSync(d).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(d + f, 'utf8')]));
for (const m of readFileSync(R + '/public/clay/scripts.md', 'utf8').matchAll(/```js (\S+)\n([\s\S]*?)\n```/g)) all['guide ' + m[1]] = m[2] + '\n';
const bodies = (g) => g.nodes.filter((n) => n.type === 'event').map((n) => n.val.name + writer(g, false).body(n, n.gives ?? [], '')).join('\n');
for (const [f, t] of Object.entries(all)) { const g = read(t), a = write(t, g.of, g); const bare = { nodes: g.nodes.map(({ was, ...n }) => n), wires: g.wires }; const of2 = g.of.map((o) => ({ ...o, spots: o.spots.map((s) => ({ ...s, was: 'x' })) })); const b = write(t, of2, bare), g2 = read(b.text);
  const bad = a.text !== t ? 'CHANGED' : g2.odd >= 0 ? 'UNREADABLE' : bodies(g2) !== bodies(g) ? 'DIFFERS' : a.wrong.length + b.wrong.length ? 'WRONG ' + JSON.stringify(b.wrong) : 'ok'; if (bad !== 'ok') failed++; console.log(bad === 'ok' ? 'ok  ' : 'FAIL', bad === 'ok' ? '' : bad, f, g.odd, g.nodes.length, 'nodes', g.nodes.filter((n) => n.type === 'code').length, 'code', [...a.loose].length, 'loose'); if (bad !== 'ok' || process.argv[2] === f) console.log(b.text); }
// one thing changed: one line changed
const { insOf } = await v.ssrLoadModule('/src/editor/scripts/graph/kinds.ts'); let tried = 0, wide = 0;
for (const [f, t] of Object.entries(all)) { const g = read(t); for (const n of g.nodes) for (const p of insOf(n)) { if (p.t === 'run' || p.word || n.val[p.name] === undefined) continue; const g2 = { nodes: g.nodes.map((x) => x === n ? { ...x, val: { ...x.val, [p.name]: '777' } } : x), wires: g.wires }, out = write(t, g.of, g2).text; tried++; const a = t.split('\n'), b = out.split('\n'); const d = a.length === b.length ? a.filter((l, i) => l !== b[i]).length : 99; if (d !== 1 || !out.includes('777') || read(out).odd >= 0) { wide++; failed++; console.log('FAIL more than its line is changed:', f, n.type, p.name, d); } } 
  for (const n of g.nodes) { if (n.type === 'event' || !g.wires.some((w) => w.to === n.id && w.inp === 'in')) continue; const a = g.wires.find((w) => w.to === n.id && w.inp === 'in'), b = g.wires.find((w) => w.from === n.id && w.out === 'then'); const g2 = { nodes: g.nodes.filter((x) => x !== n), wires: [...g.wires.filter((w) => w.from !== n.id && w.to !== n.id), ...(b ? [{ ...a, to: b.to }] : [])] }; const r = write(t, g.of, g2); tried++; if (read(r.text).odd >= 0) { failed++; console.log('FAIL it cannot be read without', f, n.type); console.log(r.text); } } }
console.log(tried, 'changes,', wide, 'wider than their line');
// the game's own graphs, and one with every node a script has words for
const gs = readdirSync(`${R}/src/game/graphs`).filter((f) => f.endsWith('.graph.json')).map((f) => JSON.parse(readFileSync(`${R}/src/game/graphs/${f}`, 'utf8')));
const n = (id, type, more) => ({ id, type, ...(more && { in: more }) });
gs.push({ graph: 'try.all', vars: { score: { type: 'int', value: 3 }, on: { type: 'bool' } }, nodes: [n('s', 'event.start'), n('d', 'flow.delay', { seconds: 2 }), n('f', 'flow.flipFlop'), n('m', 'hud.message', { text: "It's on" }), n('sh', 'camera.shake'), n('e', 'event.nearMiss'), n('c', 'math.compare', { op: '<', b: 0.6 }), n('b', 'flow.branch'), n('v', 'var.set', { name: 'score' }), n('g', 'var.get', { name: 'score' }), n('a', 'math.add', { b: 1 }), n('o', 'flow.doOnce'), n('t', 'event.tick'), n('p', 'debug.print', { label: 'dt' })],
  links: ['s.then -> d.in', 'd.then -> f.in', 'f.a -> m.in', 'f.b -> sh.in', 'e.then -> b.in', 'e.gap -> c.a', 'c.out -> b.condition', 'b.true -> v.in', 'g.value -> a.a', 'a.out -> v.value', 'v.then -> o.in', 'o.then -> sh.in', 't.then -> p.in', 't.dt -> p.value'] });
for (const g of gs) {
  const { text, left } = fromGame(g), r = read(text); let bad = r.odd >= 0 ? 'cannot be read' : write(text, r.of, r).text !== text ? 'is another when drawn and written' : g.graph === 'try.all' && left.length ? `leaves out ${left}` : '', made = null;
  try { new Function('onGame', text.replace(/^import.*$/m, '').replace(/^export const \w+ = /m, 'return '))((x) => { made = x; }); } catch (e) { bad ||= String(e); }
  if (!bad && g.graph === 'try.all') {
    // (run, with a world that writes down what it is told)
    const said = [], on = {}, me = { world: { say: (t) => said.push(t), shake: (x) => said.push(x) }, on: (k, f) => { on[k] = f; }, after: (_, f) => f(), every: () => {} }; made.start.call(me); on['person:missed']({ gap: 0.9 }); on['person:missed']({ gap: 0.3 }); on['person:missed']({ gap: 0.3 });
    if (JSON.stringify([said, me.score]) !== JSON.stringify([["It's on", 0.6], 5])) bad = `does ${JSON.stringify([said, me.score])}`;
  }
  if (bad) failed++; console.log(bad ? 'FAIL' : 'ok  ', `the graph ${g.graph} as a script${bad && `: ${bad}`}`);
}
await v.close(); console.log(failed ? `${failed} wrong` : 'all right'); process.exit(failed ? 1 : 0);
