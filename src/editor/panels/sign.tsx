// A road sign's Properties (its module: src/editor/modules/signs.tsx): what it is, its speed or its street's name or a
// board's rows (an arrow and the words, top to bottom; a row with no words is left off), and the way it faces.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { group, note, section, select, slider, text, toggle, type Items } from '../ui/panel/items';
import { KIND_NAMES, isSign, recOf } from '../modules/signs';
import { SPEEDS } from '../../render/signs/faces';

const KINDS = (Object.keys(KIND_NAMES) as (keyof typeof KIND_NAMES)[]).map((k) => ({ value: k, label: KIND_NAMES[k] }));
const ARROWS = [{ value: 'left', label: '← Left' }, { value: 'upleft', label: '↖ Half left' }, { value: 'up', label: '↑ Ahead' },
  { value: 'upright', label: '↗ Half right' }, { value: 'right', label: '→ Right' }, { value: '', label: 'No arrow' }];

export function signPanel(e: EntityBase): Items {
  if (!isSign(e)) return [];
  const r = recOf(e), d = e.data;
  const kindItem = select('Sign', r.kind, KINDS, (v) => {
    const s = useEditor.getState(), cur = s.entities[e.id];
    s.pushHistory('Sign');
    // (the row's name follows the kind while it is the kind's own)
    const named = cur.name === KIND_NAMES[r.kind];
    s.updateEntity(e.id, { data: { ...cur.data, kind: v }, ...(named ? { name: KIND_NAMES[v as keyof typeof KIND_NAMES] } : {}) });
  });
  const facing = slider('Faces (° from north)', r.hd, [0, 359, 1], (v) => useEditor.getState().updateEntity(e.id, { rotation: [0, (-v * Math.PI) / 180, 0] }), { history: 'Turn' });
  const rows = (d.rows as { arrow: string; words: string }[] | undefined) ?? [];
  /** a row's arrow (a history step) or its words (the field's own step as it is typed) */
  const setRow = (k: number, part: 'arrow' | 'words', v: string) => {
    const now = (useEditor.getState().entities[e.id]?.data.rows as typeof rows | undefined) ?? rows;
    const next = [0, 1, 2].map((j) => ({ arrow: now[j]?.arrow ?? 'up', words: now[j]?.words ?? '' }));
    next[k][part] = v;
    if (part === 'arrow') setDataStep(e.id, 'rows', next, 'Board row'); else setData(e.id, 'rows', next);
  };
  const what = r.kind === 'speed' ? [select('Limit (km/h)', String(r.speed ?? 50), SPEEDS.map((v) => ({ value: String(v), label: String(v) })), (v) => setDataStep(e.id, 'speed', Number(v), 'Limit'))]
    : r.kind === 'name' ? [text('Street', String(d.text ?? ''), (v) => setData(e.id, 'text', v), { history: 'Street name' })]
    : r.kind === 'board' || r.kind === 'overhead' ? [0, 1, 2].flatMap((k) => [
      select(`Row ${k + 1}`, rows[k]?.arrow ?? 'up', ARROWS, (v) => setRow(k, 'arrow', v)),
      text(`Row ${k + 1} words`, rows[k]?.words ?? '', (v) => setRow(k, 'words', v), { history: 'Board words' }),
    ]).concat([text('Route number', String(d.route ?? ''), (v) => setData(e.id, 'route', v), { history: 'Route number' }),
      toggle('Green board', !!d.green, (v) => setDataStep(e.id, 'green', v, 'Board colour'))] as never[]) : [];
  const worn = typeof d.age === 'number';
  const wear = [toggle('Its own age', !worn, (v) => setDataStep(e.id, 'age', v ? undefined : 0.45, 'Sign age')),
    ...(worn ? [slider('Age and grime', Number(d.age), [0, 1, 0.01], (v) => setData(e.id, 'age', v), { history: 'Sign age' })] : [])];
  return [group(e.name, [
    section('Road sign', [
      kindItem,
      ...what,
      facing,
      ...wear,
      note(r.kind === 'overhead' ? 'It stands on the traffic\'s right; its arm reaches left over the lanes.' : 'Its face looks the way it faces: at the traffic it is for.', { tone: 'tip' }),
      host().signs ? null : note('This quality draws the low-detail signs and no boards; the new ones are on High and Ultra.'),
    ].filter(Boolean) as Items),
  ], { tone: 'selection', key: 'sign' })];
}
