// What was changed by hand while playing, written where it lives: a game value on the "Set game value" node that sets it as
// the city loads, one of the physics' numbers on the "Set physics value" node that sets it as the game starts, a graph's
// variable as what it starts with. One nobody sets yet gets a node of its own at the end of the graph that sets the others.
import type { Touch } from '../../game/kit';
import type { GraphFile, Value } from '../../game/graph/types';

export interface GraphAt { file: string; graph: GraphFile }
const into = (g: GraphFile, pin: string): boolean => g.links.some((l) => l.split('->')[1]?.trim() === pin);
const setNode = (g: GraphFile, id: string, value: Value): GraphFile => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, in: { ...n.in, value } } : n)) });

/** a node added at the end of what the graph's `event` runs */
function chain(g: GraphFile, event: string, type: string, key: string, value: Value): GraphFile {
  let nodes = [...g.nodes], end = nodes.find((n) => n.type === event)?.id;
  const layout = g.layout ? { ...g.layout } : undefined;
  if (!end) { end = 'begin'; nodes = [{ id: end, type: event }, ...nodes]; if (layout) layout[end] = [0, 0]; }
  for (let k = 0, on: string | undefined = end; on && k < 500; k++) { end = on; on = g.links.map((l) => l.split('->').map((x) => x.trim())).find(([a, b]) => a === `${end}.then` && b.endsWith('.in'))?.[1].slice(0, -3); }
  let id = key.replace(/[^A-Za-z0-9]/g, ''), n = 1;
  const root = id;
  while (nodes.some((x) => x.id === id)) id = `${root}${++n}`;
  const p = layout?.[end];
  if (layout && p) layout[id] = [p[0] + 300, p[1]];
  return { ...g, nodes: [...nodes, { id, type, in: { key, value } }], links: [...g.links, `${end}.then -> ${id}.in`], ...(layout ? { layout } : {}) };
}
const HOME = { param: { id: 'world.values', title: 'The world\'s values', event: 'event.load', type: 'param.set' }, tune: { id: 'physics.values', title: 'The physics\' numbers', event: 'event.start', type: 'physics.set' } };

/** the graphs with the changes in them (only those that differ), and what could not be kept */
export function keepIn(all: readonly GraphAt[], list: readonly Touch[]): { changed: GraphAt[]; lost: string[] } {
  const now = new Map(all.map((g) => [g.file, g.graph])), lost: string[] = [];
  for (const t of list) {
    if (t.kind === 'var') {
      const i = t.key.indexOf('/'), id = t.key.slice(0, i), name = t.key.slice(i + 1), at = [...now].find(([, g]) => g.graph === id);
      if (!at?.[1].vars?.[name]) { lost.push(t.key); continue; }
      now.set(at[0], { ...at[1], vars: { ...at[1].vars, [name]: { ...at[1].vars[name], value: t.now } } });
      continue;
    }
    const h = HOME[t.kind];
    // (the node that sets it to a number typed on it; the one of the graph that sets them first, over one an action runs)
    const sets = [...now].flatMap(([file, g]) => g.nodes.filter((n) => n.type === h.type && n.in?.key === t.key && !into(g, `${n.id}.value`)).map((n) => ({ file, g, n, first: g.nodes.some((x) => x.type === h.event) }))).sort((a, b) => +b.first - +a.first)[0];
    if (sets?.first) { now.set(sets.file, setNode(sets.g, sets.n.id, t.now)); continue; }
    const file = [...now].find(([, g]) => g.graph === h.id)?.[0] ?? `${h.id}.graph.json`;
    now.set(file, chain(now.get(file) ?? { graph: h.id, title: h.title, doc: `Set as ${t.kind === 'param' ? 'the city loads' : 'the game starts'}: what was changed while playing and kept.`, nodes: [], links: [] }, h.event, h.type, t.key, t.now));
  }
  const was = new Map(all.map((g) => [g.file, g.graph]));
  return { changed: [...now].filter(([f, g]) => was.get(f) !== g).map(([file, graph]) => ({ file, graph })), lost };
}
