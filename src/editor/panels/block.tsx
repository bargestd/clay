// A block's Properties (its module: src/editor/modules/blocks.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, group, note, row, section, type Items } from '../ui/panel/items';

/** a block's pane: where it is on the grid, what was edited in it, and letting it go */
export function blocksPanel(e: EntityBase): Items {
  const key = String(e.data.key);
  const edits = host().worldEdits.data.blocks[key];
  const nb = Object.keys(edits?.buildings ?? {}).length, np = (edits?.plants?.added?.length ?? 0) + (edits?.plants?.removed?.length ?? 0);
  return [group(e.name, [section('Block', [
    row('Grid', `${key} (500 m)`),
    row('Edited', `${nb} building${nb === 1 ? '' : 's'}, ${np} plant change${np === 1 ? '' : 's'}`),
    button('Stop isolating this block', () => { const s = useEditor.getState(); s.isolate(s.isolated.filter((k) => k !== key)); }),
    note('Open Buildings or Plants in Scene entities to edit them one by one; a click in the view picks one too.', { tone: 'tip' }),
  ])], { tone: 'selection', key: 'block' })];
}
