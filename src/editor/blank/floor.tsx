// The Floor's row in a project that is not the city: its colour and its lines, and which blocks there are, as a small map (north up): a
// click beside one adds the next, a click on one with nothing standing in it takes it out. The blocks are saved with the row, as any
// setting is, so undo and Save know them.
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { FLOOR, blocksOf, type Floor } from '../../render/floor';
import { host } from '../host';
import type { SettingsSpec } from '../modules/settings';
import { useBlockScripts } from '../scripts/panel';
import { run } from '../frame/commands';
import { button, custom, group, note } from '../ui/panel/items';
import { changeBlocks, freeBeside, isMark, thingsIn } from './blocks';
import './blank.css';

const now = (e: EntityBase): string => String(e.data.blocks ?? FLOOR.blocks);
function BlockGrid({ e, floor }: { e: EntityBase; floor: Floor }) {
  const l = blocksOf(now(e)), has = new Set(l.map((k) => k.join())), side = host().frame.chunk, free = new Set(freeBeside(has));
  const xs = l.map((k) => k[0]), ys = l.map((k) => k[1]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
  const put = (i: number, j: number): void => {
    const k = `${i},${j}`, on = has.has(k), no = changeBlocks(floor, on ? [] : [k], on ? [k] : []);
    if (no) useEditor.getState().setStatus(no);
  };
  const cells = [];
  for (let j = y1; j >= y0; j--) for (let i = x0; i <= x1; i++) {
    const on = has.has(`${i},${j}`), n = on ? thingsIn(floor, `${i},${j}`) : 0, can = on || free.has(`${i},${j}`), where = `${i * side} m east, ${j * side} m north`;
    cells.push(can
      ? <button key={`${i},${j}`} type="button" className={on ? 'on' : ''} data-block={`${i},${j}`} aria-label={on ? `Block at ${where}, ${n} things` : `Add a block at ${where}`}
          title={on ? `${where}: ${n ? `${n} in it` : 'empty, click to take it out'}` : 'Add a block here'} onClick={() => put(i, j)}>{on ? n || '' : '+'}</button>
      : <i key={`${i},${j}`} />);
  }
  return <div className="bl-grid" style={{ gridTemplateColumns: `repeat(${x1 - x0 + 1}, 26px)` }}>{cells}</div>;
}

export const floorRow = (floor: Floor): SettingsSpec => {
  const look = { colour: FLOOR.colour, lines: FLOOR.lines, blocks: FLOOR.blocks, scripts: '' };
  const draw = (): void => floor.look(look.colour, look.lines);
  return {
    id: 'floor', kind: 'terrain', name: 'Floor', title: 'Floor',
    view: (hidden) => { floor.mesh.visible = !hidden; },
    elsewhere: ['Blocks', 'Scripts'], apart: isMark, bands: [{ title: 'Floor', sections: ['Look'] }],
    fields: [
      { k: 'colour', label: 'Colour', type: 'color', group: 'Look', get: () => look.colour, set: (v) => { look.colour = String(v); draw(); } },
      { k: 'lines', label: 'Lines every 10 m', type: 'bool', group: 'Look', get: () => look.lines, set: (v) => { look.lines = v === true; draw(); } },
      { k: 'blocks', label: 'Blocks', type: 'choice', options: [], group: 'Blocks', made: true, get: () => look.blocks, set: (v) => { look.blocks = String(v); floor.set(look.blocks); } },
      // (which scripts are on which blocks, by the block's place: src/editor/scripts/panel.tsx)
      { k: 'scripts', label: 'Scripts', type: 'choice', options: [], group: 'Scripts', made: true, get: () => look.scripts, set: (v) => { look.scripts = String(v); } },
    ],
    items: (e) => [group('Blocks', [
      custom('blocks', () => <BlockGrid e={e} floor={floor} />),
      note(`Each is ${host().frame.chunk} m by ${host().frame.chunk} m, north at the top. The number is how many things stand in it.`),
      button('Name, lock and isolate them', () => run('blocks'), { title: 'Opens the Blocks window (G): the same blocks over a map of the ground' }),
    ], { key: 'band:blocks' }), useBlockScripts(e, blocksOf(now(e)).map((k) => k.join()))],
  };
};
