// The graphs' "When the world loads" (event.load, src/game/graph/nodes.ts) run on the page as the city loads, before and
// without the game worker: for the world's values a graph sets (Kobina, 12 Dec 2026: the AC units' fan speed "through
// the game graph"). The compiler keeps such a chain to what needs no game (compile.ts PAGE_SAFE), so the graphs' own
// context runs it here with no physics under it; a value it sets goes straight to its system (src/game/params.ts).
//
// Cost: once, at load: the handlers of one event, a few statements each.
import { GRAPHS } from './graphs/generated/index';
import { Ctx, Graphs, type GameApi } from './graph/runtime';
import { paramValues, setParam } from './params';

let ran = false;

/** runs every graph's "When the world loads", once a page */
export function runLoadGraphs(): void {
  if (ran) return;
  ran = true;
  // (no physics on the page: a chain after event.load never reaches it, the compiler sees to that)
  const ctx = new Ctx(null as unknown as GameApi, (p) => { if (p.type === 'param') setParam(p.key, p.value); }, import.meta.env.DEV);
  ctx.takeParams(paramValues());
  const g = new Graphs(ctx, GRAPHS);
  if (g.has('load')) g.fire('load');
}
