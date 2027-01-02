// The Panels window's panes, as items (src/editor/ui/panel/items.ts): a part under its tabs (what it is, where, how it looks, what it does, how it moves), a look and
// its states, and the kinds a game makes for all its panels: colours, styles, moves, ways of writing a number.
import { Panel } from '../ui/panel/Panel';
import { button, buttons, color, custom, note, section, select, slider, sub, tab, tabs, text, toggle, type Item, type Items, type Option } from '../ui/panel/items';
import { formatName, writeAs, type Format } from '../../game/kit/panel/formula';
import { PARAMS } from '../../game/graph/params';
import { settings } from '../../game/kit/settings';
import { tables } from '../../game/kit/tables';
import { ACTIONS, LIVE, movesOf, PLACES, STATES, STRETCHES, type Look, type Move, type MoveMade, type Part, type PieceFile, type Size, type State, type Style, type Theme, type When } from '../../game/kit/screens';
import { Formula, Given, Kept, Name, Rules, waysAs, type Names } from './panelFields';

const cap = (t: string): string => t[0].toUpperCase() + t.slice(1), opts = (l: readonly string[]): Option[] => l.map((value) => ({ value, label: cap(value) })), NONE: Option = { value: '', label: 'Nothing yet' };
export type Put = (q: Partial<Part>, step?: string) => void;

// ---- a colour: one of the theme's by name, or one of its own, and how much of it
export const rgb = (c: string): string => (/^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : '#ffffff'), alpha = (c: string): number => (c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1);
export const withA = (c: string, a: number): string => rgb(c) + (a >= 1 ? '' : Math.round(a * 255).toString(16).padStart(2, '0'));
const COLOURS: Option[] = [{ value: 'ink', label: 'Letters' }, { value: 'panel', label: 'Panel' }, { value: 'soft', label: 'Buttons' }, { value: 'accent', label: 'Picked out' }, { value: 'onAccent', label: 'Letters on that' }, { value: 'outline', label: 'Outline' }, { value: 'none', label: 'None' }];
function colour(label: string, c: string, t: Theme, set: (c: string, step?: string) => void): Items {
  const [base, much] = c.split(/\s+/), own = base.startsWith('#'), part = own ? Math.round(alpha(base) * 100) : much ? parseInt(much, 10) : 100;
  return [select(label, own ? '#' : base, [...COLOURS, ...opts(Object.keys(t.colours ?? {})), { value: '#', label: 'A colour of its own' }], (v) => set(v === '#' ? '#ffffff' : v)),
    own && color('The colour', rgb(base), (v) => set(withA(v, alpha(base)), 'own')), base !== 'none' && slider('How solid', part, [0, 100, 1], (v) => set(own ? withA(base, v / 100) : v >= 100 ? base : `${base} ${v}%`, 'much'), { suffix: '%' })];
}

// ---- a look: only what is said of it, each to be taken out again
const ADDS: Partial<Record<keyof Look, [name: string, begins: unknown]>> = { bg: ['Behind it', 'soft'], ink: ['Letters', 'ink'], edge: ['Edge', 'outline'], round: ['Corners', 10], shadow: ['Shadow', { y: 4, blur: 16 }], pad: ['Room inside', 8], font: ['Letters\' size', 18], weight: ['Letters\' weight', 600], align: ['Lined up', 'middle'], solid: ['See-through', 0.6], pic: ['Picture behind', ''] };
function lookFields(l: Look, t: Theme, put: (q: Partial<Look>, step?: string) => void): Items {
  const keys = (Object.keys(ADDS) as (keyof Look)[]).filter((k) => l[k] !== undefined || (k === 'edge' && l.edgeW !== undefined)), rest = (Object.keys(ADDS) as (keyof Look)[]).filter((k) => !keys.includes(k));
  const pad = Array.isArray(l.pad) ? l.pad : [l.pad ?? 0, l.pad ?? 0], setPad = (a: number, b: number): void => put({ pad: a === b ? a : [a, b] }, 'pad');
  const of: Partial<Record<keyof Look, () => Items>> = {
    bg: () => colour('Behind it', l.bg!, t, (c, s) => put({ bg: c }, s && `bg${s}`)), ink: () => colour('Letters', l.ink!, t, (c, s) => put({ ink: c }, s && `ink${s}`)),
    edge: () => [...colour('Edge', l.edge ?? 'outline', t, (c, s) => put({ edge: c }, s && `edge${s}`)), slider('How wide', l.edgeW ?? 1, [0, 12, 0.5], (v) => put({ edgeW: v }, 'edgew'), { suffix: 'px' })],
    round: () => [slider('Corners', l.round!, [0, 60, 1], (v) => put({ round: v }, 'round'), { suffix: 'px' })],
    shadow: () => [slider('Shadow: how soft', l.shadow!.blur, [0, 80, 1], (v) => put({ shadow: { ...l.shadow!, blur: v } }, 'shb'), { suffix: 'px' }), slider('How far down', l.shadow!.y ?? 0, [-40, 40, 1], (v) => put({ shadow: { ...l.shadow!, y: v } }, 'shy'), { suffix: 'px' }), ...colour('Its colour', l.shadow!.colour ?? '#00000066', t, (c, s) => put({ shadow: { ...l.shadow!, colour: c } }, s && `shc${s}`))],
    pad: () => [slider('Room above and below', pad[0], [0, 80, 1], (v) => setPad(v, pad[1]), { suffix: 'px' }), slider('Room at the sides', pad[1], [0, 80, 1], (v) => setPad(pad[0], v), { suffix: 'px' })],
    font: () => [slider('Letters\' size', l.font!, [8, 120, 1], (v) => put({ font: v }, 'font'), { suffix: 'px' })], weight: () => [slider('Letters\' weight', l.weight!, [300, 900, 100], (v) => put({ weight: v }, 'weight'))],
    align: () => [select('Lined up', l.align!, [{ value: 'left', label: 'Left' }, { value: 'middle', label: 'In the middle' }, { value: 'right', label: 'Right' }], (v) => put({ align: v as Look['align'] }))], solid: () => [slider('How solid', Math.round(l.solid! * 100), [0, 100, 1], (v) => put({ solid: v / 100 }, 'solid'), { suffix: '%' })],
    pic: () => [text('Picture, under public/', l.pic!, (v) => put({ pic: v.trim() }, 'pic')), select('It fits', l.picFit ?? 'cover', [{ value: 'cover', label: 'Covers it' }, { value: 'contain', label: 'All of it is seen' }, { value: 'stretch', label: 'Stretched' }], (v) => put({ picFit: v as Look['picFit'] }))],
  };
  const gone = (k: keyof Look): Partial<Look> => (k === 'edge' ? { edge: undefined, edgeW: undefined } : k === 'pic' ? { pic: undefined, picFit: undefined } : { [k]: undefined });
  return [...keys.map((k) => custom(`look.${k}`, () => <Kept name={ADDS[k]![0]} drop={() => put(gone(k))}><Panel items={of[k]!()} /></Kept>)),
    rest.length > 0 && select('Say more of it', '', [{ value: '', label: keys.length ? 'Something more…' : 'As it is underneath' }, ...rest.map((k) => ({ value: k, label: ADDS[k]![0] }))], (k) => { if (k) put({ [k]: structuredClone(ADDS[k as keyof Look]![1]) }); })];
}
/** which state of a look is being edited: '' as it is, one of STATES, or `if0`, `if1`… */
export type At = string;
export function styleItems(s: Style, t: Theme, at: At, go: (at: At) => void, set: (s: Style | undefined, step?: string) => void, names: Names): Items {
  const clean = (n: Style): Style | undefined => { const o = Object.fromEntries(Object.entries(n).filter(([, v]) => v !== undefined && !(typeof v === 'object' && !Array.isArray(v) && v !== null && !Object.keys(v).length) && !(Array.isArray(v) && !v.length))) as Style; return Object.keys(o).length ? o : undefined; };
  const ifs = s.if ?? [], n = at.startsWith('if') ? Number(at.slice(2)) : -1, cond = ifs[n], state = at as State, here: Look = cond ? cond.look : at && !at.startsWith('if') ? s[state] ?? {} : s;
  const put = (q: Partial<Look>, step?: string): void => { const l = { ...here, ...q } as Look; for (const k of Object.keys(l) as (keyof Look)[]) if (l[k] === undefined) delete l[k]; set(clean(cond ? { ...s, if: ifs.map((c, i) => (i === n ? { ...c, look: l } : c)) } : at && !at.startsWith('if') ? { ...s, [state]: l } : (l as Style)), step && `${at}${step}`); };
  return [
    select('While it is', cond || !at.startsWith('if') ? at : '', [{ value: '', label: 'Always' }, ...Object.entries(STATES).map(([value, label]) => ({ value, label: `${label}${s[value as State] ? ' ·' : ''}` })), ...ifs.map((c, i) => ({ value: `if${i}`, label: `While ${c.when || '…'}` })), { value: '+', label: 'While something is so…' }],
      (v) => { if (v !== '+') { go(v); return; } set({ ...s, if: [...ifs, { when: '', look: {} }] }); go(`if${ifs.length}`); }),
    cond && custom('cond', () => <Formula label="While" value={cond.when} hint="game.health < 0.25" names={names} set={(v) => set({ ...s, if: ifs.map((c, i) => (i === n ? { ...c, when: v } : c)) }, 'cond')} />),
    cond && button('Take this condition out', () => { set(clean({ ...s, if: ifs.filter((_, i) => i !== n) })); go(''); }),
    ...lookFields(here, t, put),
  ];
}

// ---- how big, where
const num = (v: Size | undefined): number => (typeof v === 'number' ? v : 0);
function sizeItems(label: string, v: Size | undefined, begins: number, most: number, set: (v: Size | undefined, step?: string) => void): Items {
  const how = typeof v === 'string' ? v.split(' ')[0] : v ? 'px' : '';
  return [select(label, how, [{ value: '', label: 'As it comes' }, { value: 'fit', label: 'As what is in it' }, { value: 'fill', label: 'Fills what is left' }, { value: 'px', label: 'So many px' }], (x) => set(x === '' ? undefined : x === 'px' ? begins : (x as Size))),
    how === 'px' && slider(`${label}, px`, num(v), [1, most, 1], (x) => set(x, label), { suffix: 'px' }), how === 'fill' && slider('Its share', Number(String(v).slice(5)) || 1, [1, 10, 0.5], (x) => set(x === 1 ? 'fill' : `fill ${x}`, `${label}f`))];
}
const limit = (label: string, v: number | undefined, most: number, set: (v: number | undefined) => void): Item => slider(label, v ?? 0, [0, most, 1], (x) => set(x || undefined), { suffix: 'px', hint: '0: none' });
function layoutItems(p: Part, top: boolean, set: Put): Items {
  const box = p.kind === 'box' || p.kind === 'scroll' || (p.kind === 'button' && !!p.parts?.length), list = p.kind === 'list', rows = box || list || p.kind === 'tabs';
  return [
    rows && section('Its parts', [
      (box || list) && select('Run', list ? (p.cols || p.colMin ? 'grid' : p.way ?? 'down') : p.way ?? 'down', [{ value: 'down', label: 'Down' }, { value: 'across', label: 'Across' }, !list && { value: 'wrap', label: 'Across, on as many lines as it takes' }, { value: 'grid', label: 'In columns' }, !list && { value: 'stack', label: 'One over another' }].filter(Boolean) as Option[],
        (v) => set(list ? (v === 'grid' ? { way: undefined, cols: 3 } : { way: v as Part['way'], cols: undefined, colMin: undefined }) : { way: v as Part['way'] })),
      (p.way === 'grid' || (list && (p.cols || p.colMin))) && select('Columns', p.colMin ? 'min' : 'n', [{ value: 'n', label: 'So many' }, { value: 'min', label: 'As many as fit' }], (v) => set(v === 'min' ? { colMin: 120, cols: undefined } : { cols: 2, colMin: undefined })),
      (p.way === 'grid' || (list && (p.cols || p.colMin))) && (p.colMin ? slider('Each at least', p.colMin, [20, 600, 1], (v) => set({ colMin: v }, 'colmin'), { suffix: 'px' }) : slider('How many', p.cols ?? 2, [1, 12, 1], (v) => set({ cols: v }, 'cols'))),
      (box || list) && select('Sit, side to side', p.sit ?? 'start', [{ value: 'start', label: 'At the start' }, { value: 'middle', label: 'In the middle' }, { value: 'end', label: 'At the end' }, { value: 'spread', label: 'Spread out' }], (v) => set({ sit: v as Part['sit'] })),
      box && select('Sit, top to bottom', p.level ?? '', [{ value: '', label: 'As they come' }, { value: 'top', label: 'At the top' }, { value: 'middle', label: 'In the middle' }, { value: 'bottom', label: 'At the bottom' }, { value: 'spread', label: 'Spread out' }, { value: 'fill', label: 'As tall as it is' }], (v) => set({ level: (v || undefined) as Part['level'] })),
      slider('Room between them', p.gap ?? (list ? 4 : p.kind === 'tabs' ? 10 : 8), [0, 60, 1], (v) => set({ gap: v }, 'gap'), { suffix: 'px' }), slider('Room round them', p.pad ?? 0, [0, 80, 1], (v) => set({ pad: v || undefined }, 'pad'), { suffix: 'px' }),
      (p.kind === 'box' || p.kind === 'scroll') && select('Behind them', p.fill ?? 'none', [{ value: 'none', label: 'Nothing' }, { value: 'panel', label: 'The panel colour' }, { value: 'soft', label: 'The soft colour' }], (v) => set({ fill: v as Part['fill'] })),
    ]),
    section('Size', p.kind === 'line' ? [note('A line is as long as there is room.', { inline: true })] : [...sizeItems('Width', p.w, 200, 1600, (v, s) => set({ w: v }, s)), ...sizeItems('Height', p.h, 80, 1000, (v, s) => set({ h: v }, s)),
      sub('At least and at most', [limit('Width at least', p.wMin, 1600, (v) => set({ wMin: v }, 'wmin')), limit('Width at most', p.wMax, 1600, (v) => set({ wMax: v }, 'wmax')), limit('Height at least', p.hMin, 1000, (v) => set({ hMin: v }, 'hmin')), limit('Height at most', p.hMax, 1000, (v) => set({ hMax: v }, 'hmax'))])]),
    section('Where', [
      select(top ? 'On the screen' : 'In its box', p.pin?.at ?? '', [{ value: '', label: top ? 'With the others, in the panel\'s place' : 'In line with the others' }, ...PLACES.map((value) => ({ value, label: `Pinned: ${value}` })), ...STRETCHES.map((value) => ({ value, label: `Stretched: ${value}` }))], (v) => set({ pin: v ? { ...p.pin, at: v as NonNullable<Part['pin']>['at'] } : undefined })),
      p.pin && slider('From the edge', p.pin.away ?? (top ? 24 : 0), [0, 400, 1], (v) => set({ pin: { ...p.pin!, away: v } }, 'away'), { suffix: 'px' }),
      p.pin && slider('Moved across', p.pin.x ?? 0, [-800, 800, 1], (v) => set({ pin: { ...p.pin!, x: v || undefined } }, 'px'), { suffix: 'px' }), p.pin && slider('Moved down', p.pin.y ?? 0, [-600, 600, 1], (v) => set({ pin: { ...p.pin!, y: v || undefined } }, 'py'), { suffix: 'px' }),
      !p.pin && note('Pinned, a part leaves the line and sits at a place of its own, over what comes before it.', { inline: true }),
    ]),
  ];
}

// ---- what it is
function bindItems(p: Part, set: Put, names: Names): Items {
  const range = [slider('Least', p.min ?? 0, [-1000, 1000, 1], (v) => set({ min: v || undefined }, 'min')), slider('Most', p.max ?? 1, [0, 10000, 1], (v) => set({ max: v === 1 ? undefined : v }, 'max'))];
  if (p.kind === 'bar' || p.kind === 'ring') return [custom('bind', () => <Formula label="Shows the value" value={p.bind ?? ''} names={names} set={(v) => set({ bind: v || undefined }, 'bind')} />), ...range, slider('Gets there in', p.ease ?? 0, [0, 3, 0.05], (v) => set({ ease: v || undefined }, 'ease'), { suffix: 's' }),
    p.kind === 'bar' && slider('In pieces', p.segs ?? 1, [1, 60, 1], (v) => set({ segs: v > 1 ? v : undefined }, 'segs')),
    ...(p.kind === 'ring' ? [select('Shown by', p.hand ?? 'arc', [{ value: 'arc', label: 'An arc' }, { value: 'needle', label: 'A needle' }], (v) => set({ hand: v as Part['hand'] })), slider('From', p.from ?? 0, [-360, 360, 1], (v) => set({ from: v }, 'from'), { suffix: '°', hint: '0 is straight up' }), slider('To', p.to ?? 360, [-360, 360, 1], (v) => set({ to: v }, 'to'), { suffix: '°' }), slider('How thick', p.thick ?? 8, [1, 60, 1], (v) => set({ thick: v }, 'thick'), { suffix: 'px' }), slider('Marks', p.ticks ?? 0, [0, 60, 1], (v) => set({ ticks: v || undefined }, 'ticks'))] : []),
    !p.bind && note(<>The engine gives {Object.keys(LIVE).map((n) => `{${n}}`).join(', ')}; a graph gives any other with “Set panel number”.</>, { inline: true })];
  const own = names.set.filter((n) => /^(panel|in)\./.test(n.value));
  if (p.kind === 'tabs') return [select('Which is open is kept in', p.bind ?? '', [NONE, ...own], (v) => set({ bind: v || undefined }))];
  if (p.kind === 'input') return [select('Typed into', p.bind ?? '', [NONE, ...own], (v) => set({ bind: v || undefined })), text('While it is empty', p.hint ?? '', (v) => set({ hint: v || undefined }, 'hint')), slider('Longest', p.most ?? 0, [0, 500, 1], (v) => set({ most: v || undefined }, 'most'), { hint: '0: as long as you like' }), toggle('Numbers only', !!p.number, (v) => set({ number: v || undefined }))];
  const kind = p.kind, mine = settings().filter((s) => s.kind === kind).map((s) => ({ value: `set:${s.key}`, label: s.label })), world = kind === 'slider' ? PARAMS.map((q) => ({ value: `value:${q.key}`, label: `${q.label} (the game's)` })) : [], panel = /^(panel|in)\./.test(p.bind ?? '');
  return [select('Sets', p.bind ?? '', [NONE, ...own.map((n) => ({ value: n.value, label: `${n.label} (this panel's)` })), ...mine, ...world], (v) => set({ bind: v || undefined })), ...(kind === 'slider' && panel ? [...range, slider('By steps of', p.step ?? 1, [0.01, 100, 0.01], (v) => set({ step: v }, 'step'))] : []),
    kind === 'choice' && panel && text('To choose from, with commas', (p.values ?? []).join(', '), (v) => set({ values: v.split(',').map((x) => x.trimStart()) }, 'values')),
    !panel && note(kind === 'slider' ? 'A player\'s setting is kept for them on their computer; one of the game\'s values is the same for everyone and is not kept.' : 'Kept for the player on their computer. Code adds one with defineSetting.', { inline: true })];
}
function whatItems(p: Part, set: Put, x: PartCtx): Items {
  const { names, ids } = x, [what, ...more] = (p.action ?? '').split(':'), act = p.action?.includes(':') ? `${what}:` : p.action ?? '', arg = more.join(':'), words = ['text', 'button', 'slider', 'switch', 'choice', 'input', 'image'].includes(p.kind) || x.tab, says = p.kind === 'text' || p.kind === 'button' || x.tab;
  const named = (hint: string): Item => custom('name', () => <Name label="Its name" value={p.name ?? ''} hint={hint} set={(v) => x.rename(v)} issue={(v) => (v && !/^[A-Za-z_][\w.-]*$/.test(v) ? 'Letters, digits, _ and dashes' : '')} />);
  return [
    words && section(says ? 'What it says' : 'Its name on the screen', [
      custom('text', () => <Formula says rows={p.kind === 'text'} label={p.kind === 'image' ? 'Said to a screen reader' : 'Text'} value={p.text ?? ''} names={names} set={(v) => set({ text: v }, 'text')} />),
      says && note(<>A name in curly brackets is filled in as the game runs, <code>{'{speed}'}</code>; with a line after it, it is written in one of the game's ways: <code>{'{item.price | money}'}</code>. The + puts one in.</>),
      p.kind === 'text' && select('Size', p.size ?? 'text', [{ value: 'small', label: 'Small' }, { value: 'text', label: 'Plain' }, { value: 'big', label: 'Big' }, { value: 'title', label: 'Title' }], (v) => set({ size: v as Part['size'] })),
      p.kind === 'text' && toggle('Bold', !!p.bold, (v) => set({ bold: v || undefined })), p.kind === 'text' && toggle('Quieter', !!p.quiet, (v) => set({ quiet: v || undefined })), p.kind === 'text' && toggle('On one line', !!p.one, (v) => set({ one: v || undefined }), { hint: 'what does not fit is cut short' }),
      p.kind === 'text' && slider('Numbers count up in', p.count ?? 0, [0, 5, 0.1], (v) => set({ count: v || undefined }, 'count'), { suffix: 's', hint: '0: they are there at once' }),
    ]),
    p.kind === 'piece' && section('The piece', [select('Which', p.piece ?? '', [NONE, ...x.pieces.map((q) => ({ value: q.piece, label: q.title ?? q.piece }))], (v) => set({ piece: v || undefined, set: undefined, but: undefined })), !!x.piece?.settings?.length && custom('given', () => <Given list={x.piece!.settings!} now={p.set ?? {}} names={names} set={(v, s) => set({ set: v }, s)} />),
      !!p.but && button(`As the piece again (${Object.keys(p.but).length} different)`, () => set({ but: undefined })), !!x.piece && button('Edit the piece', () => x.open(`${x.piece!.piece}.piece.json`)), note('Pick a part inside the copy to make it different here alone.', { inline: true })]),
    p.kind === 'list' && section('Its rows', [
      custom('rows', () => <Name label="Rows of" value={p.rows ?? ''} hint="game.goods" set={(v) => set({ rows: v || undefined })} issue={(v) => (/^(game|table)\.[\w.-]+$/.test(v) ? '' : 'game. and a list\'s name, or table. and a table\'s')} />), select('Or a table\'s', p.rows?.startsWith('table.') ? p.rows : '', [{ value: '', label: 'None' }, ...tables().map((t) => ({ value: `table.${t.table}`, label: t.title ?? t.table }))], (v) => { if (v) set({ rows: v }); }),
      custom('only', () => <Formula label="Only those where" value={p.only ?? ''} hint="all of them" names={x.row} set={(v) => set({ only: v || undefined }, 'only')} />), custom('sort', () => <Formula label="In order of" value={p.sort ?? ''} hint="as they come" names={x.row} set={(v) => set({ sort: v || undefined }, 'sort')} />),
      !!p.sort && toggle('The most first', !!p.down, (v) => set({ down: v || undefined })), slider('At most', p.most ?? 0, [0, 200, 1], (v) => set({ most: v || undefined }, 'most'), { hint: '0: all of them' }),
      custom('pick', () => <Name label="The one chosen goes into" value={(p.pick ?? '').replace(/^panel\./, '')} hint="nothing is chosen" set={(v) => set({ pick: v ? `panel.${v}` : undefined })} issue={(v) => (v && !/^[A-Za-z_]\w*$/.test(v) ? 'Letters, digits and _' : '')} />),
      !!p.pick && toggle('The first is chosen at the start', !!p.first, (v) => set({ first: v || undefined })), !!p.pick && toggle('Chosen by going to it', !!p.follow, (v) => set({ follow: v || undefined })),
      note(<>A graph gives rows with “Give a panel a row”, a script with <code>kit.list</code>. The first part under the list is its row: <code>{'{item.name}'}</code> in it is that row's name.</>, { inline: true }),
      buttons(!p.parts?.length && button('Make its row', () => set({ parts: [{ kind: 'box', way: 'across', gap: 8, parts: [{ kind: 'text', text: '{item.name}' }] }] })), !p.empty?.length && button('Say when it is empty', () => set({ empty: [{ kind: 'text', text: 'Nothing here yet', quiet: true }] }))),
    ]),
    p.kind === 'tabs' && section('Its tabs', [button('Add a tab', () => { const n = (p.parts?.length ?? 0) + 1; set({ parts: [...(p.parts ?? []), { kind: 'box', name: `tab${n}`, text: `Tab ${n}`, gap: 8, parts: [] }] }); }), note('Each part right under it is one: its text is what the tab says. The shoulder buttons of a gamepad go from one to the next.', { inline: true })]),
    (p.kind === 'button') && section('What it does', [
      named('For the graphs and the rules'), select('Pressed', act, Object.entries(ACTIONS).map(([value, label]) => ({ value, label })), (v) => set({ action: v === 'open:' ? `open:${ids[0] ?? ''}` : v === 'save:' || v === 'load:' ? `${v}auto` : v || undefined })),
      act === 'open:' && select('Which panel', arg, ids.map((i) => ({ value: i, label: i })), (v) => set({ action: `open:${v}` })), (act === 'save:' || act === 'load:') && text('Which slot', arg, (v) => set({ action: `${act}${v}` }, 'slot')),
      note('A graph hears it too: “When a panel\'s button is pressed”, with the panel and this name. More than one thing, or only sometimes: the Rules tab.', { inline: true }),
    ]),
    p.kind !== 'button' && section('Its name', [named('For the rules that show it or go to it')]),
    p.kind === 'saves' && section('What it does', [select('A saved game pressed', p.action?.startsWith('save') ? 'save:' : 'load:', [{ value: 'load:', label: 'Loads it' }, { value: 'save:', label: 'Saves over it' }], (v) => set({ action: v }))]),
    ['bar', 'ring', 'slider', 'switch', 'choice', 'input', 'tabs'].includes(p.kind) && section('What it is of', bindItems(p, set, names)),
    p.kind === 'image' && section('The picture', [select('Made of', p.path !== undefined ? 'path' : 'src', [{ value: 'src', label: 'A file' }, { value: 'path', label: 'Lines: an icon' }], (v) => set(v === 'path' ? { path: 'M5 12l5 5 9-10', src: undefined } : { path: undefined, src: '' })),
      p.path !== undefined ? custom('path', () => <Formula says rows label="Its lines, on 24 by 24" value={p.path ?? ''} names={names} set={(v) => set({ path: v }, 'path')} />) : custom('src', () => <Formula says label="File under public/" value={p.src ?? ''} names={names} set={(v) => set({ src: v.trim() }, 'src')} />),
      p.path === undefined && select('It fits', p.fit ?? '', [{ value: '', label: 'As it comes' }, { value: 'contain', label: 'All of it is seen' }, { value: 'cover', label: 'Covers its place' }, { value: 'stretch', label: 'Stretched' }], (v) => set({ fit: (v || undefined) as Part['fit'] })),
      toggle('In one colour', !!p.tint, (v) => set({ tint: v ? 'ink' : undefined })), ...(p.tint ? colour('The colour', p.tint, x.theme, (c, s) => set({ tint: c }, s && `tint${s}`)) : [])]),
    p.kind === 'page' && section('The page', [text('HTML file under public/', p.src ?? '', (v) => set({ src: v.trim() }, 'src')), text('Said to a screen reader', p.text ?? '', (v) => set({ text: v }, 'text'))]),
  ];
}

// ---- moves
function moveItems(label: string, m: Move | undefined, names: Names, t: Theme, set: (m: Move | undefined, step?: string) => void): Items {
  return [select(label, m?.how ?? '', [{ value: '', label: 'At once' }, ...names.moves.map((n) => ({ value: n, label: cap(n) }))], (v) => set(v ? { ...m, how: v } : undefined)), m && slider('Takes', m.secs ?? movesOf(t)[m.how]?.secs ?? 0.2, [0.05, 3, 0.01], (v) => set({ ...m, secs: v }, 'secs'), { suffix: 's' }), m && slider('After', m.after ?? 0, [0, 5, 0.05], (v) => set({ ...m, after: v || undefined }, 'after'), { suffix: 's' })];
}
export const movesItems = (m: { in?: Move; out?: Move; change?: Move } | undefined, names: Names, t: Theme, set: (m: Part['move'], step?: string) => void, panel = false): Items => {
  const put = (k: 'in' | 'out' | 'change') => (v: Move | undefined, step?: string): void => { const o = { ...m, [k]: v }; if (!v) delete o[k]; set(Object.keys(o).length ? o : undefined, step && k + step); };
  return [...moveItems('Comes in by', m?.in, names, t, put('in')), ...moveItems('Goes by', m?.out, names, t, put('out')), ...(panel ? [] : moveItems('When it changes', m?.change, names, t, put('change'))), note('Moves are made in the Look tab. A player who asked their computer for less motion sees none of them.', { inline: true })];
};

export interface PartCtx { names: Names; /** with a row of its list */ row: Names; ids: string[]; pieces: readonly PieceFile[]; piece?: PieceFile; theme: Theme; top: boolean; tab: boolean; look: At; goLook(a: At): void; eachOf: boolean; setEachOf(v: boolean): void; rename(name: string): void; open(file: string): void; keepStyle(s: Style): void }
/** what sets a rule off, by what the part is */
const whens = (p: Part): When[] => [...(['button', 'box', 'image', 'text', 'list', 'piece'].includes(p.kind) ? ['press' as const] : p.kind === 'input' ? ['press' as const] : []), 'hover', 'leave', 'change', 'open', 'close', 'every', 'true'];
export function partItems(p: Part, x: PartCtx, set: Put): Items {
  const rows = p.kind === 'list' || p.kind === 'tabs', each = rows && x.eachOf, styles = [{ value: '', label: 'None' }, ...opts(Object.keys(x.theme.styles ?? {}))], look = (each ? p.eachLook : p.look) ?? {};
  const f = (key: string, label: string, v: string | undefined, hint: string, q: (v: string) => Partial<Part>, names = x.names): Item => custom(key, () => <Formula label={label} value={v ?? ''} hint={hint} names={names} set={(s) => set(q(s), key)} />);
  return [tabs('panels.part', [
    tab('what', 'Part', whatItems(p, set, x)),
    tab('layout', 'Layout', layoutItems(p, x.top, set)),
    tab('look', 'Look', p.kind === 'piece' ? [note('The look is the piece\'s: pick a part inside it.', { inline: true })] : [section('Look', [
      rows && select('Of', each ? 'each' : 'it', [{ value: 'it', label: p.kind === 'list' ? 'The list itself' : 'All of it' }, { value: 'each', label: p.kind === 'list' ? 'Each row' : 'Each tab\'s button' }], (v) => x.setEachOf(v === 'each')),
      select('Named style', (each ? p.each : p.style) ?? '', styles, (v) => set(each ? { each: v || undefined } : { style: v || undefined })),
      sub(each ? 'And each of them' : 'And this part alone', styleItems(look, x.theme, x.look, x.goLook, (s, step) => set(each ? { eachLook: s } : { look: s }, step), each ? x.row : x.names)),
      Object.keys(look).length > 0 && button('Keep it as a named style', () => x.keepStyle(look)),
    ])]),
    tab('rules', `Rules${p.logic?.length ? ` · ${p.logic.length}` : ''}`, [
      section('When it is there', [f('when', 'Shown while', p.when, 'always', (v) => ({ when: v || undefined })), f('off', 'Greyed out while', p.off, 'never', (v) => ({ off: v || undefined }), p.kind === 'list' ? x.row : x.names), p.kind !== 'list' && f('on', 'Chosen while', p.on, 'never', (v) => ({ on: v || undefined })), toggle('Hidden until a rule shows it', !!p.hidden, (v) => set({ hidden: v || undefined })), toggle('The keys begin here', !!p.start, (v) => set({ start: v || undefined }))]),
      section('What it does', [custom('rules', () => <Rules list={p.logic ?? []} names={p.kind === 'list' ? x.row : x.names} whens={whens(p)} set={(l) => set({ logic: l }, 'logic')} />), note('A panel never changes money or anything else that matters in the game by itself: it asks the game, and shows the answer.', { inline: true })]),
    ]),
    tab('motion', 'Motion', [section('How it moves', movesItems(p.move, x.names, x.theme, (m, s) => set({ move: m }, s)))]),
  ])];
}

// ---- the kinds a game makes: each of them named, tried, copied, changed and deleted
export interface Kinds { title: string; one: string; names: string[]; at: string; go(n: string): void; uses(n: string): number; add(n: string, copy?: string): void; drop(n: string): void; rename(a: string, b: string): void; issue?(n: string): string; items(n: string): Items; note?: string; free?: string }
export function kindItems(k: Kinds): Item {
  const at = k.names.includes(k.at) ? k.at : '', next = (base: string): string => { let i = 2, n = base; while (k.names.includes(n)) n = `${base}${i++}`; return n; }, used = at ? k.uses(at) : 0;
  return section(`${k.title} · ${k.names.length}`, [
    k.names.length > 0 && select('Which', at, [{ value: '', label: 'Pick one' }, ...k.names.map((value) => ({ value, label: value }))], k.go),
    buttons(button(`New ${k.one}`, () => { const n = next(k.free ?? k.one); k.add(n); k.go(n); }), !!at && button('Copy it', () => { const n = next(`${at}2`); k.add(n, at); k.go(n); })),
    !!at && custom(`name.${at}`, () => <Name label="Its name" value={at} set={(n) => { k.rename(at, n); k.go(n); }} issue={(n) => (!n ? 'It needs a name' : k.names.includes(n) ? 'There is one of that name' : k.issue?.(n) ?? '')} />),
    ...(at ? k.items(at) : []),
    !!at && button(used ? `Delete it (used ${used} time${used === 1 ? '' : 's'})` : 'Delete it', () => { k.drop(at); k.go(''); }),
    !at && !!k.note && note(k.note, { inline: true }),
  ], { key: k.title, open: k.title === 'Styles' });
}
export const formatIssue = (n: string): string => (formatName(n) ? '' : 'Letters and digits, and not a word formulas have already');
export function formatItems(n: string, f: Format, set: (q: Partial<Format>, step?: string) => void): Items {
  return [select('Written as', f.way, waysAs, (v) => set({ way: v })), text('Before it', f.before ?? '', (v) => set({ before: v || undefined }, 'before')), text('After it', f.after ?? '', (v) => set({ after: v || undefined }, 'after')), slider('Places after the point', f.places ?? 0, [0, 6, 1], (v) => set({ places: v || undefined }, 'places')), !!f.places && toggle('A whole number without them', !!f.whole, (v) => set({ whole: v || undefined })),
    { type: 'row', label: 'It comes out', value: `${writeAs(n, 1250)}   ${writeAs(n, 0.5)}` }];
}
export function madeItems(m: MoveMade, set: (q: Partial<MoveMade>, step?: string) => void, tryIt: () => void): Items {
  const s = (label: string, k: keyof MoveMade, [a, b, c]: [number, number, number], none: number, suffix?: string): Item => slider(label, m[k] ?? none, [a, b, c], (v) => set({ [k]: v === none ? undefined : v }, k), { suffix });
  return [s('From the side', 'x', [-400, 400, 1], 0, 'px'), s('From below', 'y', [-400, 400, 1], 0, 'px'), s('From what size', 'scale', [0, 3, 0.01], 1), s('Turned by', 'turn', [-360, 360, 1], 0, '°'), s('From how solid', 'solid', [0, 1, 0.01], 1), s('Takes', 'secs', [0.05, 3, 0.01], 0.2, 's'), s('Goes past and comes back', 'past', [0, 1, 0.01], 0), button('Try it', tryIt)];
}
