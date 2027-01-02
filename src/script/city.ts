// The scripts of a whole game (docs/research/studio D9) as it is played: they start when the game does, on what was placed in its world, and
// when it stops everything is put back. Whoever plays is the one the game drives, not the camera behind them. Only fetched where something
// has a script on it (src/main.ts).
import type { GameMode } from '../game/game';
import { S } from '../game/shared';
import { nameOfAsset } from '../render/placedAssets';
import { placeOf } from './files';
import { limitLoops } from './limit';
import { MOMENTS } from './moments';
import { Run, type Stage } from './run';
import { stageOn, type Theirs } from './stage';

type Game = Pick<GameMode, 'running' | 'snapshot' | 'onView' | 'hud' | 'kit'>;
/** what the game says of itself, to the scripts: who comes into an area and goes out of it, and what happens. Both are asked for only
 *  while a script waits for one, and what nobody waits for is never sent (src/game/kit, KitRequest 'listen') */
export function heardIn(g: Game): Required<Pick<Stage, 'entered' | 'moments'>> {
  let areas = false, events: string[] = [], f: ((e: string, a: number[]) => void) | null = null;
  const ask = (): void => g.kit.listen(events, areas, f);
  return {
    entered(to) {
      areas = true; ask();
      const off = g.kit.onArea((name, inside, player, person, car, animal, kind) => to(name, inside, { player, ...(person >= 0 && { person }), ...(car >= 0 && { car }), ...(animal >= 0 && { animal, kind }) }));
      return () => { off(); areas = false; ask(); };
    },
    moments(names, to) {
      const by = new Map(names.map((n) => [MOMENTS[n].ev!, n]));
      events = [...by.keys()]; f = (e, a) => { const n = by.get(e), d = n && MOMENTS[n].give!(a); if (d) to(n!, d); }; ask();
      return () => { events = []; f = null; ask(); };
    },
  };
}
const at = { x: 0, y: 0, z: 0 };
/** where whoever plays is, while the game has somebody: on foot or at the wheel */
export function playerIn(g: Game, camera: Theirs['camera'], ground: Theirs['ground']): { x: number; y: number; z: number } | null {
  const c = g.running ? g.snapshot : null;
  if (!c || !(c[S.time] > 0)) return null;
  at.x = c[S.focusX]; at.y = -c[S.focusZ]; at.z = camera.position.y - ground(camera.position.x, -camera.position.z);
  return at;
}
export function cityScripts(o: Omit<Theirs, 'say' | 'bad' | 'floor'> & { game: Game }): { frame(dt: number): void } {
  const { game } = o;
  let run: Run | null = null, end = (): void => {};
  limitLoops(10);
  const turn = (): void => {
    if (game.running === !!run) return;
    if (run) { run.stop(); end(); run = null; return; }
    const all = o.things().filter((p) => !p.zone && !p.hidden).map((p) => ({ ...p, name: p.name ?? nameOfAsset(p.asset) }));
    const on = stageOn({ ...o, things: () => all, floor: () => ({}), player: () => playerIn(game, o.camera, o.ground), ...heardIn(game), say: (t, s) => game.hud(t, s),
      bad: (f, what, e) => console.error(`the script ${f} on ${what} stopped${placeOf(e) ? `, at line ${placeOf(e)!.line}` : ''}:`, e) });
    run = new Run(on); end = () => on.end();
    void run.sync();
  };
  game.onView(turn); turn();
  return { frame: (dt) => run?.frame(dt) };
}
