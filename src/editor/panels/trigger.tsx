// A trigger area's Properties (its module: src/editor/modules/triggers.tsx).
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { button, custom, group, note, row, section, slider, toggle, type Items } from '../ui/panel/items';
import { areaOf } from '../draw';
import { host } from '../host';
import { game } from '../game';
import { isTrigger, recOf, ringOf, triggerPath } from '../modules/triggers';
import { areaCamera } from './areaCamera';
import { usesArea } from '../engine/uses';
import { openGraphs } from '../ui/GraphEditor';

/** who came and went while it is looked at, the newest first */
function Seen({ name }: { name: string }) {
  const [log, setLog] = useState<string[]>([]);
  useEffect(() => host().game()?.kit.onArea((n, inside, player, _person, _car, _animal, kind) => {
    if (n === name) setLog((l) => [`${new Date().toTimeString().slice(0, 8)}  ${player ? 'The player' : kind ? `A ${kind}` : 'Someone else'} ${inside ? 'came in' : 'went out'}`, ...l].slice(0, 6));
  }), [name]);
  return <div className="en-log">{log.length ? log.map((l, i) => <div key={i}>{l}</div>) : <p className="hint">Nobody yet. Press Play and walk in: it is told here.</p>}</div>;
}

export function triggersPanel(e: EntityBase): Items {
  if (!isTrigger(e)) return [];
  const r = recOf(e), who = (k: keyof typeof r.who, v: boolean) => setDataStep(e.id, 'who', { ...r.who, [k]: v }, 'Who the area notices'), used = usesArea(e.name);
  return [group(e.name, [
    section('Who it notices', [
      toggle('The player', r.who.player, (v) => who('player', v)),
      toggle("The game's people", r.who.people, (v) => who('people', v), { hint: 'those the game itself made; the street\'s own crowd is not looked at' }),
      toggle("The game's vehicles", r.who.vehicles, (v) => who('vehicles', v), { hint: 'those the game itself made; the street\'s own traffic is not looked at' }),
      toggle('Animals', !!r.who.animals, (v) => who('animals', v), { hint: 'horses, dogs, cats and fowl that were placed, while they are near enough to be drawn; not the dogs of the street\'s own crowd, birds in the air or what swims' }),
    ]),
    section('Its height', [
      slider('Down to (m)', r.low, [-30, 0, 0.5], (v) => setData(e.id, 'low', v), { history: 'Area height', hint: 'under the ground at its first corner' }),
      slider('Up to (m)', r.high, [1, 100, 0.5], (v) => setData(e.id, 'high', v), { history: 'Area height', hint: 'over the ground at its first corner' }),
      row('Ground', `${Math.round(areaOf(ringOf(e))).toLocaleString()} m²`),
    ]),
    areaCamera(e),
    section('What hears it', [
      game().scripts && note('A script with onArea: put it on under Scripts, below.', { inline: true }),
      game().city && row('Graphs', used.length ? used.join(', ') : 'None yet'),
      game().city && note(<>In a graph, add “When someone enters an area” and give it this name: <b>{e.name}</b>. Rename the area in the list and the graphs have to be told its new name.</>, { inline: true }),
      game().city && button('Open the graphs', openGraphs),
    ]),
    game().plays && section('Who came and went', [custom('seen', () => <Seen name={e.name} />)]),
  ], { tone: 'selection', key: 'trigger' }), ...triggerPath.panel(e)];
}
