// A graph watched as it runs (src/game/kit `watch`, the game worker's half in src/workers/kit.ts): which nodes it reached
// and how often, what went into each, where it is held. Kept outside the canvas, so a word from the game draws only the
// nodes and wires it is about.
import { useEffect } from 'react';
import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react';
import { create } from 'zustand';
import type { WatchWord } from '../../game/kit/protocol';
import { host } from '../host';

interface Watch {
  on: boolean;
  /** the graph on the canvas */
  graph: string;
  /** where each graph stops, by its id */
  stops: Record<string, string[]>;
  /** how often each node was reached since it is watched, those reached just now, what each input was given last */
  hits: Record<string, number>; hot: Record<string, true>; values: Record<string, string>; vars: Record<string, string>;
  held: string | null;
}
const NONE = { hits: {}, hot: {}, values: {}, vars: {}, held: null };
export const useWatch = create<Watch>(() => ({ on: false, graph: '', stops: {}, ...NONE }));
export const toggleWatch = (): void => useWatch.setState((s) => ({ on: !s.on, ...NONE }));
export const toggleStop = (node: string): void => useWatch.setState((s) => { const l = s.stops[s.graph] ?? []; return { on: true, stops: { ...s.stops, [s.graph]: l.includes(node) ? l.filter((x) => x !== node) : [...l, node] } }; });
export const goOn = (step: boolean): void => host().game()?.kit.go(step);
const NOSTOPS: string[] = [];
export const stopsNow = (s: Watch): string[] => s.stops[s.graph] ?? NOSTOPS;

let cool = 0;
function hear(w: WatchWord): void {
  const s = useWatch.getState();
  if (!s.on || w.graph !== s.graph) return;
  const hits = { ...s.hits }, hot: Record<string, true> = {};
  for (const [n, k] of Object.entries(w.hits)) { hits[n] = (hits[n] ?? 0) + k; hot[n] = true; }
  useWatch.setState({ hits, hot, values: { ...s.values, ...w.values }, vars: w.vars, held: w.stopped });
  clearTimeout(cool);
  if (!w.stopped) cool = window.setTimeout(() => useWatch.setState({ hot: {} }), 600);
}
/** the canvas's graph watched while it is switched on; let go with the canvas */
export function useWatching(graph: string): void {
  const on = useWatch((s) => s.on), stops = useWatch(stopsNow);
  useEffect(() => { useWatch.setState({ graph, ...NONE }); }, [graph]);
  useEffect(() => {
    const kit = host().game()?.kit;
    if (!on || !graph || !kit) return;
    kit.watch(graph, stops, hear);
    return () => { kit.watch(null); useWatch.setState({ held: null, hot: {} }); };
  }, [on, graph, stops]);
}
/** a wire: it runs while what it joins runs */
export function WatchedEdge({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, markerEnd }: EdgeProps) {
  const hot = useWatch((s) => !!s.hot[source] && !!s.hot[target]);
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} className={hot ? 'gx-edge-hot' : undefined} />;
}
/** what is said of it, under the canvas */
export function WatchNote() {
  const s = useWatch();
  if (!s.on) return null;
  const g = host().game(), vars = Object.entries(s.vars);
  return <span className="gx-msg">{!g ? 'There is no game on this page to watch' : s.held ? `Held at “${s.held}”: the game waits` : !g.running ? 'Watching: press Play' : vars.length ? vars.map(([k, v]) => `${k} ${v}`).join(' · ') : 'Watching'}</span>;
}
