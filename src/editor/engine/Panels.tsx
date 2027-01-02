// The Panels window: what is drawn over the game while playing (menus, read-outs, lists, messages), made by looking at it: the panel as the game draws it, its parts as a
// tree (./PanelStage.tsx), and everything about the one picked beside them (./panelItems.tsx). Pieces, parts kept once and placed in many panels, are edited the same way,
// and so is what all panels share: colours, named styles, moves, ways of writing a number. Tried here with sample data, its rules and all. The running game has each change
// at once; Save writes the files (src/game/screens; on the playground's editor with ?panels=samples, src/playground/panels).
// Ctrl or ⌘ adds to what is picked; Shift picks a run of rows, in the tree alone.
import '../../game/screens';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { useDoc } from '../frame/docs';
import { Palette, type PTool } from '../frame/Toolbox';
import { host } from '../host';
import { makeKit } from '../ui/dockFloat';
import { Panel } from '../ui/panel/Panel';
import { button, color, custom, group, note, row, section, select, slider, text, toggle, type Items } from '../ui/panel/items';
import { checkPiece, checkScreen, checkTheme } from '../../game/kit/panel/check';
import type { Format } from '../../game/kit/panel/formula';
import { KINDS, keysOf, mouseOf, MOVES0, movesOf, NARROW, onScreens, PLACES, SCREEN_ID, screens as screensNow, setScreens, stillOf, THEME0, type MoveMade, type OwnValue, type Part, type PartKind, type PieceFile, type ScreenFile, type Style, type Theme } from '../../game/kit/screens';
import { dirtyOf, filesOf, type Kept } from './files';
import { linesOf, nameOf, SIZES, Stage, Tree, type Screen, type StageHands } from './PanelStage';
import { namesOf, OwnValues, Rules, SampleOf } from './panelFields';
import { alpha, formatIssue, formatItems, kindItems, madeItems, movesItems, partItems, rgb, styleItems, withA, type Kinds } from './panelItems';
import { FileBar, NameNew, Rows, Sure, useDocKeys } from './parts';
import { boxed, differs, dropPart, each, lastOf, movePart, nextTo, outermost, over, partAt, pieceFrom, placeFor, putPart, renameOf, renamePart, renameValue, setPart, tidy, upOf, usesOf, wantsOf } from './screenTree';
import { readUses, usesPanel } from './uses';

const THEME = 'theme.json';
type Doc = ScreenFile | PieceFile;
type File = Doc | Theme;
const isScreen = (d: File): d is ScreenFile => 'screen' in d, isPiece = (d: File): d is PieceFile => 'piece' in d, idOf = (d: Doc): string => (isScreen(d) ? d.screen : d.piece);
const SAMPLES = new URLSearchParams(location.search).get('panels') === 'samples';
const files = filesOf<File>(SAMPLES ? 'samples' : 'screens', (all) => setScreens(all.filter(isScreen), all.find((x): x is Theme => !isScreen(x) && !isPiece(x)), all.filter(isPiece)), (f) => f !== THEME);
const kit = makeKit('panels', layoutOf([[['part', 'panel', 'look', 'sample'], 'part']]));
export const openPanels = (): void => { useEditor.getState().setEditing(true); files.use.setState({ open: true }); };
const close = (): void => files.use.setState({ open: false });
const edit = (f: (s: Doc) => Doc, step?: string): void => files.edit((d) => f(d as Doc), step);

function Used({ id }: { id: string }) { const u = usesPanel(id); return <div className="kv"><span>Graphs</span><b>{u.length ? u.join(', ') : 'None yet'}</b></div>; }

function PanelsOpen({ front }: { front: boolean }) {
  const st = files.use(), d = st.list.find((k) => k.file === st.file)?.data as Doc | undefined, s = d && isScreen(d) ? d : undefined, q = d && isPiece(d) ? d : undefined;
  const theme = useMemo(() => ({ ...THEME0, ...(st.list.find((k) => k.file === THEME)?.data as Theme | undefined) }), [st.list]);
  const [at, setAt] = useState<string[]>([]), [naming, setNaming] = useState<'panel' | 'piece' | 'save' | ''>(''), [size, setSize] = useState<Screen>(SIZES[0]), [trying, setTrying] = useState(false), [line, setLine] = useState(''), [only, setOnly] = useState(true);
  const [look, goLook] = useState(''), [eachOf, setEachOf] = useState(false), [kinds, setKinds] = useState<Record<string, string>>({}), [styleAt, setStyleAt] = useState(''), stage = useRef<StageHands>(null);
  useEffect(() => { void files.load(); void readUses(); }, []);
  useEffect(() => { setAt([]); setTrying(false); setLine(''); }, [st.file]);
  const first = at.at(-1) ?? ''; useEffect(() => { goLook(''); setEachOf(false); }, [first]);
  const game = host().game(), running = useSyncExternalStore(host().gameCamera.on, () => !!game?.running);
  const screens = useMemo(() => st.list.flatMap((k) => (isScreen(k.data) ? [{ file: k.file, data: k.data }] : [])), [st.list]), pieces = useMemo(() => st.list.flatMap((k) => (isPiece(k.data) ? [{ file: k.file, data: k.data }] : [])), [st.list]), pieceFiles = useMemo(() => pieces.map((k) => k.data), [pieces]);
  const known = useSyncExternalStore(onScreens, screensNow);
  const themeIssues = useMemo(() => checkTheme(theme), [theme]), check = (x: Doc) => (isScreen(x) ? checkScreen(x, theme) : checkPiece(x, theme)), issues = useMemo(() => (d ? check(d) : []), [d, theme, known]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what is picked: as it is, or as it is in the copy of a piece, or on a narrow screen
  const narrow = size.w < NARROW, lay = narrow && only, cut = (a: string): [string, string | undefined] => a.split('#') as [string, string | undefined];
  const shownAt = (a: string): { p?: Part; base?: Part; copy?: Part } => { if (!d || !a) return {}; const [o, i] = cut(a), p = partAt(d.parts, o); if (i === undefined) return { p: p && lay && p.narrow ? over(p, p.narrow) : p, base: p }; const base = p && partAt(pieceFiles.find((x) => x.piece === p.piece)?.parts ?? [], i); return { p: base && over(base, p?.but?.[i]), base, copy: p }; };
  const { p } = shownAt(first), piece = p?.kind === 'piece' ? pieceFiles.find((x) => x.piece === p.piece) : undefined, plain = at.filter((a) => !a.includes('#')), lines = d ? linesOf(d.parts, pieceFiles, at) : [];
  const pick = (a: string, how: 'one' | 'add' | 'run' = 'one'): void => {
    if (how === 'add') setAt((l) => (l.includes(a) ? l.filter((x) => x !== a) : a ? [...l, a] : l));
    else if (how === 'run' && first) { const i = lines.findIndex((l) => l.at === first), j = lines.findIndex((l) => l.at === a); setAt([...lines.slice(Math.min(i, j), Math.max(i, j) + 1).map((l) => l.at).filter((x) => x !== first), first]); } else setAt(a ? [a] : []);
    if (a) kit.useDock.getState().show('part');
  };
  /** one part changed, wherever it is: itself, what differs in this copy, or what differs on a narrow screen */
  const put = (ps: Part[], a: string, c: Partial<Part>): Part[] => {
    const [o, i] = cut(a), p0 = partAt(ps, o); if (!p0) return ps;
    if (i !== undefined) { const base = partAt(pieceFiles.find((x) => x.piece === p0.piece)?.parts ?? [], i); if (!base) return ps; const but = { ...p0.but }, n = differs(base, tidy({ ...over(base, but[i]), ...c })); if (n) but[i] = n; else delete but[i]; return setPart(ps, o, tidy({ ...p0, but: Object.keys(but).length ? but : undefined })); }
    if (lay) { const { narrow: had, ...base } = p0, n = differs(base, tidy({ ...over(base, had), ...c })); return setPart(ps, o, tidy({ ...base, narrow: n && n.look ? { ...n, look: { ...base.look, ...n.look } } : n })); }
    return setPart(ps, o, tidy({ ...p0, ...c }));
  };
  const set = (c: Partial<Part>, step?: string): void => edit((x) => ({ ...x, parts: at.reduce((ps, a) => put(ps, a, c), x.parts) }), step && `${at.join()}:${step}${lay}`);
  const nameHere = (v: string): void => edit((x) => { const was = partAt(x.parts, cut(first)[0])?.name, n = { ...x, parts: put(x.parts, first, { name: v || undefined }) }; return was && v && !first.includes('#') ? renamePart(n, was, v) : n; });
  const add = (kind: PartKind): void => {
    if (!d) return; const a = cut(first)[0], to = placeFor(d.parts, a), made = structuredClone(KINDS[kind].made), names = new Set<string>(); each(d.parts, (x) => { if (x.name) names.add(x.name); });
    if (made.name) { let n = made.name, i = 2; while (names.has(n)) n = `${made.name}${i++}`; made.name = n; } if (kind === 'button' && (!s || to.split('.').length > 2)) delete made.action;
    // (what keeps something in one of the panel's own values brings that value with it)
    const own = made.bind?.startsWith('panel.') ? made.bind.slice(6) : '', value: OwnValue = { name: own, kind: 'text', value: kind === 'tabs' ? made.parts![0].name! : '' };
    edit((x) => { const n = { ...x, parts: putPart(x.parts, to, made) }; return own && isScreen(n) && !n.values?.some((v) => v.name === own) ? { ...n, values: [...(n.values ?? []), value] } : n; }); pick(to);
  };
  const out = d ? outermost(d.parts, plain) : [];
  const drop = (): void => { if (!out.length) return; edit((x) => ({ ...x, parts: [...out].reverse().reduce((ps, a) => dropPart(ps, a), x.parts) })); setAt([]); };
  const dup = (): void => { if (!d || !out.length) return; const copies: string[] = []; let ps = d.parts, more = 0; for (const a of out) { const same = upOf(a) === upOf(out[0]), from = same ? nextTo(a, more) : a, p0 = partAt(ps, from); if (!p0) continue; const c = structuredClone(p0); if (c.name) { const names = new Set<string>(); each(ps, (x) => { if (x.name) names.add(x.name); }); let n = 2; const b = c.name.replace(/\d+$/, ''); while (names.has(`${b}${n}`)) n++; c.name = `${b}${n}`; } ps = putPart(ps, nextTo(from, 1), c); copies.push(nextTo(from, 1)); if (same) more++; } edit((x) => ({ ...x, parts: ps })); setAt(copies); };
  const move = (from: string, to: string): void => { const m = d && movePart(d.parts, from, to); if (m) { edit((x) => ({ ...x, parts: m.parts })); setAt([m.at]); } };
  const one = plain.length === 1 && at.length === 1 ? plain[0] : '', up = (): void => { if (one && lastOf(one) > 0) move(one, nextTo(one, -1)); }, down = (): void => { if (one && d && partAt(d.parts, nextTo(one, 1))) move(one, nextTo(one, 2)); }, outOf = (): void => { const u = one && upOf(one); if (u) move(one, nextTo(u, 1)); };
  const wrap = (): void => { const b = d && boxed(d.parts, plain); if (b) { edit((x) => ({ ...x, parts: b.parts })); setAt([b.at]); } };
  const nudge = (x: number, y: number): boolean => { const a = one && d ? partAt(d.parts, one) : undefined; if (!a?.pin) return false; set({ pin: tidy({ ...a.pin, x: (a.pin.x ?? 0) + x || undefined, y: (a.pin.y ?? 0) + y || undefined }) }, 'nudge'); return true; };
  const asPiece = (id: string): void => { const p0 = one && d && partAt(d.parts, one); if (!p0) return; const { file, copy } = pieceFrom(p0, id, s?.values ?? q?.settings, !!q); files.all((l) => [...l.map((k) => (k.file === st.file ? { ...k, data: { ...(k.data as Doc), parts: setPart((k.data as Doc).parts, one, copy) } } : k)), { file: `${id}.piece.json`, data: file }]); };

  const rootSet = (c: Partial<ScreenFile & PieceFile>, step?: string): void => edit((x) => tidy({ ...x, ...c }) as Doc, step);
  const setTheme = (c: Partial<Theme>, step?: string): void => { if (st.list.some((k) => k.file === THEME)) files.edit((t) => tidy({ ...(t as Theme), ...c }), step, THEME); else { const f = st.file; files.add(THEME, { ...THEME0, ...c }); files.use.setState({ file: f }); } };
  useDocKeys(front, files, close, (e, k, mod) => {
    if (k === 'escape' && trying) { setTrying(false); return true; }
    if (trying) return false;
    if (k === 'delete' || k === 'backspace') { drop(); return true; }
    if (mod && k === 'd') { dup(); return true; } if (mod && k === 'g') { wrap(); return true; }
    if (e.altKey && k === 'arrowup') { up(); return true; } if (e.altKey && k === 'arrowdown') { down(); return true; }
    const by = e.shiftKey ? 10 : 1, to = ({ arrowleft: [-by, 0], arrowright: [by, 0], arrowup: [0, -by], arrowdown: [0, by] } as Record<string, [number, number]>)[k]; if (to && !mod && !e.altKey && nudge(...to)) return true;
    if (k === 'escape' && at.length) { setAt([]); return true; }
    return false;
  });

  // ---- what its fields can name
  const wants = useMemo(() => (d ? wantsOf(d, pieceFiles) : { names: new Set<string>(), lists: new Set<string>(), messages: new Set<string>() }), [d, pieceFiles]);
  const names = useMemo(() => {
    const parts = new Set<string>(), picks: { name: string; rows: string }[] = []; if (d) each(d.parts, (x) => { if (x.name) parts.add(x.name); if (x.kind === 'list' && x.pick && x.rows) picks.push({ name: x.pick.replace(/^panel\./, ''), rows: x.rows }); });
    let rows: string | undefined; if (d) for (let a = upOf(cut(first)[0]); a; a = upOf(a)) { const l = partAt(d.parts, a); if (l?.kind === 'list') { rows = l.rows; break; } }
    const mine = p?.kind === 'list' ? p.rows : rows, of = (r?: string) => namesOf({ own: s?.values ?? [], picks, given: q?.settings, rows: r, sample: s?.sample, asked: wants.names, parts: [...parts], panels: screens.map((x) => x.data.screen), moves: Object.keys(movesOf(theme)) });
    return { here: of(rows), row: of(mine) };
  }, [d, first, wants, screens, theme, p]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what every panel shares: each kind named, copied, changed everywhere and deleted
  const all = (f: (l: Kept<File>[]) => Kept<File>[]): void => files.all(f), shared = (what: 'style' | 'colour' | 'move' | 'format', key: 'styles' | 'colours' | 'moves' | 'formats', now: Record<string, unknown>, o: Pick<Kinds, 'title' | 'one' | 'items' | 'issue' | 'note' | 'free'> & { made: unknown }): Kinds => {
    const has = (l: Kept<File>[]): Kept<File>[] => (l.some((k) => k.file === THEME) ? l : [...l, { file: THEME, data: THEME0 }]), write = (l: Kept<File>[], v: Record<string, unknown>): Kept<File>[] => has(l).map((k) => (k.file === THEME ? { ...k, data: { ...(k.data as Theme), [key]: v } } : k));
    return { ...o, names: Object.keys(now), at: kinds[key] ?? '', go: (n) => { setKinds((k) => ({ ...k, [key]: n })); setStyleAt(''); }, uses: (n) => st.list.reduce((c, k) => c + usesOf(k.data, what, n), 0),
      add: (n, copy) => all((l) => write(l, { ...now, [n]: structuredClone(copy ? now[copy] : o.made) })), drop: (n) => all((l) => write(l, Object.fromEntries(Object.entries(now).filter(([k]) => k !== n)))),
      rename: (a, b) => all((l) => write(l, now).map((k) => ({ ...k, data: renameOf(k.data, what, a, b) })).map((k) => (k.file === THEME ? { ...k, data: { ...(k.data as Theme), [key]: Object.fromEntries(Object.entries((k.data as unknown as Record<string, Record<string, unknown>>)[key]).map(([n, v]) => [n === a ? b : n, v])) } } : k))) };
  };
  const styles = theme.styles ?? {}, colours = theme.colours ?? {}, moves = movesOf(theme), formats = theme.formats ?? {}, letters = (n: string): string => (/^[A-Za-z_]\w*$/.test(n) ? '' : 'Letters, digits and _');
  const lookTab: Items = [group('Every panel', [
    section('Colours and letters', [
      color('Letters', rgb(theme.ink), (v) => setTheme({ ink: v }, 'ink')), color('Panel', rgb(theme.panel), (v) => setTheme({ panel: withA(v, alpha(theme.panel)) }, 'panel')), slider('How solid the panel is', Math.round(alpha(theme.panel) * 100), [0, 100, 1], (v) => setTheme({ panel: withA(theme.panel, v / 100) }, 'panela'), { suffix: '%' }),
      color('Buttons', rgb(theme.soft), (v) => setTheme({ soft: withA(v, alpha(theme.soft)) }, 'soft')), slider('How solid the buttons are', Math.round(alpha(theme.soft) * 100), [0, 100, 1], (v) => setTheme({ soft: withA(theme.soft, v / 100) }, 'softa'), { suffix: '%' }),
      color('Picked out', rgb(theme.accent), (v) => setTheme({ accent: v }, 'accent')), color('Letters on that', rgb(theme.onAccent), (v) => setTheme({ onAccent: v }, 'onaccent')), color('Outline', rgb(theme.outline), (v) => setTheme({ outline: withA(v, alpha(theme.outline)) }, 'outline')),
      slider('Round corners', theme.round, [0, 30, 1], (v) => setTheme({ round: v }, 'round'), { suffix: 'px' }), slider('Letters\' size', theme.text, [11, 28, 1], (v) => setTheme({ text: v }, 'text'), { suffix: 'px' }), text('Typeface', theme.font, (v) => setTheme({ font: v }, 'font')),
    ]),
    kindItems(shared('style', 'styles', styles, { title: 'Styles', one: 'style', made: { bg: 'soft', round: 8 }, note: 'A look with a name, for any part of any panel: changed here, it changes everywhere.', items: (n) => styleItems(styles[n], theme, styleAt, setStyleAt, (v, step) => setTheme({ styles: { ...styles, [n]: v ?? {} } }, step && `style${n}${step}`), names.here) })),
    kindItems(shared('colour', 'colours', colours, { title: 'More colours', one: 'colour', made: '#7cc4ff', issue: letters, note: 'Named for what they mean (danger, calm), and used by that name in looks.', items: (n) => [color('The colour', rgb(colours[n]), (v) => setTheme({ colours: { ...colours, [n]: withA(v, alpha(colours[n])) } }, `c${n}`)), slider('How solid', Math.round(alpha(colours[n]) * 100), [0, 100, 1], (v) => setTheme({ colours: { ...colours, [n]: withA(colours[n], v / 100) } }, `ca${n}`), { suffix: '%' })] })),
    kindItems(shared('format', 'formats', formats, { title: 'Ways of writing a number', one: 'way', free: 'kg', made: { way: 'number', after: ' kg', places: 1, whole: true }, issue: formatIssue, note: 'The game\'s money with its own sign, a weight, a score: {item.price | money}. One called money is what every price uses; until there is one, it is a plain number.', items: (n) => formatItems(n, formats[n], (c, step) => setTheme({ formats: { ...formats, [n]: tidy({ ...formats[n], ...c }) as Format } }, step && `f${n}${step}`)) })),
    !formats.money && button('Give money its sign', () => { setTheme({ formats: { ...formats, money: { way: 'number', places: 2, whole: true } } }); setKinds((k) => ({ ...k, formats: 'money' })); }),
    kindItems(shared('move', 'moves', moves, { title: 'Moves', one: 'move', made: { y: 20, solid: 0 }, note: 'How parts come in, go and change. The ones here are only a beginning.', items: (n) => madeItems(moves[n], (c, step) => setTheme({ moves: { ...moves, [n]: tidy({ ...moves[n], ...c }) as MoveMade } }, step && `m${n}${step}`), () => stage.current?.tryMove(moves[n])) })),
    !theme.moves && note(`These ${Object.keys(MOVES0).length} moves are what a new game begins with; changed once, they are kept with this game's look.`, { inline: true }),
    themeIssues.length > 0 && custom('issues', () => <ul className="gx-issues">{themeIssues.map((i, n) => <li key={n} className="error">{i.message}</li>)}</ul>),
  ], { key: 'look' })];

  // ---- the panes
  const keepStyle = (v: Style): void => { let n = 'style', i = 2; while (styles[n]) n = `style${i++}`; files.all((l) => (l.some((k) => k.file === THEME) ? l : [...l, { file: THEME, data: THEME0 as File }]).map((k) => (k.file === THEME ? { ...k, data: { ...(k.data as Theme), styles: { ...styles, [n]: v } } } : k.file === st.file ? { ...k, data: { ...(k.data as Doc), parts: put((k.data as Doc).parts, first, eachOf ? { each: n, eachLook: undefined } : { style: n, look: undefined }) } } : k))); setKinds((k) => ({ ...k, styles: n })); kit.useDock.getState().show('look'); };
  const partTab: Items = !d ? [note('Pick a panel, or make one with + in the list.', { inline: true })] : [
    custom('tree', () => <Tree lines={lines} parts={d.parts} at={at} pick={pick} move={move} bad={new Set(issues.map((i) => i.at))} />),
    ...(p ? [
      custom('what', () => <h4 className="en-what"><Icon name={KINDS[p.kind].icon} size={14} /><span>{at.length > 1 ? `${at.length} parts: each change is made to all` : nameOf(p)}</span></h4>),
      first.includes('#') && note('In this copy of the piece alone. Only what differs is kept here; the rest goes on following the piece.', { inline: true }), lay && note('On a narrow screen alone: only what differs is kept. Switch “Narrow alone” off, over the view, to change it everywhere.', { inline: true }),
      !!shownAt(first).base?.narrow && !first.includes('#') && button('The same on a narrow screen again', () => edit((x) => ({ ...x, parts: at.reduce((ps, a) => { const p0 = partAt(ps, a); return p0 ? setPart(ps, a, tidy({ ...p0, narrow: undefined })) : ps; }, x.parts) }))),
      ...partItems(p, { names: names.here, row: names.row, ids: screens.map((x) => x.data.screen).filter((x) => x !== s?.screen), pieces: pieceFiles.filter((x) => x.piece !== q?.piece), piece, theme, top: !first.includes('.') && !first.includes('#') && !!s, tab: partAt(d.parts, upOf(first.split('#')[0]) || '-1')?.kind === 'tabs', look, goLook, eachOf, setEachOf, rename: nameHere, open: (file) => files.use.setState({ file }), keepStyle }, set),
    ] : d.parts.length ? [note('Pick a part here or in the picture. Ctrl or ⌘ picks more than one.', { inline: true })] : []),
  ];
  const list = custom('issues', () => <ul className="gx-issues">{issues.map((i, k) => <li key={k} className="error" onClick={() => { if (i.at) pick(i.at); }}>{i.message}</li>)}{!issues.length && <li className="ok">Nothing wrong with it.</li>}</ul>), issueTab = section(issues.length ? `Issues · ${issues.length}` : 'Issues', [list]);
  const copyFile = (): void => { if (!d) return; let id = `${idOf(d)}-copy`, n = 2; while (st.list.some((k) => k.file.startsWith(`${id}.`))) id = `${idOf(d)}-copy${n++}`; files.add(`${id}.${s ? 'screen' : 'piece'}.json`, { ...structuredClone(d), ...(s ? { screen: id } : { piece: id }), title: d.title && `${d.title} (copy)` } as File); };
  const usedIn = q ? [...screens, ...pieces].filter((k) => usesPiece(k.data, q.piece)).map((k) => k.data.title ?? idOf(k.data)) : [];
  const panelTab: Items = s ? [
    group(s.title || s.screen, [
      row('Its id', s.screen), text('Title', s.title ?? '', (v) => rootSet({ title: v || undefined }, 'title')), text('What it is for', s.doc ?? '', (v) => rootSet({ doc: v || undefined }, 'doc')),
      section('Where', [select('On the screen', s.at, PLACES.map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (v) => rootSet({ at: v as ScreenFile['at'] })), slider('From the edge', s.away ?? 24, [0, 200, 1], (v) => rootSet({ away: v }, 'away'), { suffix: 'px' }), slider('Its letters\' size', s.text ?? theme.text, [11, 40, 1], (v) => rootSet({ text: v }, 'text'), { suffix: 'px', hint: 'every size on it goes by this' }), note('A part pinned to the screen (its Layout tab) leaves this place for one of its own.', { inline: true })]),
      section('How it behaves', [
        toggle('A menu', !!s.hold, (v) => rootSet({ hold: v || undefined, still: undefined, keys: undefined, mouse: undefined }), { hint: 'all three of these at once' }),
        toggle('The game stands still', stillOf(s), (v) => rootSet({ still: v === !!s.hold ? undefined : v })), toggle('It takes the keys', keysOf(s), (v) => rootSet({ keys: v === !!s.hold ? undefined : v }), { hint: 'the keys and the gamepad go through its buttons' }), toggle('The mouse is free', mouseOf(s), (v) => rootSet({ mouse: v === !!s.hold ? undefined : v })),
        (stillOf(s) || keysOf(s) || mouseOf(s)) && toggle('Esc closes it', s.esc !== false, (v) => rootSet({ esc: v })), slider('The game behind it is darkened', s.dim ?? 0, [0, 1, 0.05], (v) => rootSet({ dim: v || undefined }, 'dim')),
      ]),
      section('Its own values', [note('What the panel keeps for itself while it is open: the page of tabs, the row chosen, how many. Named panel. and the name.'), custom('own', () => <OwnValues what="value" list={s.values ?? []} set={(l, step) => rootSet({ values: l }, step)} rename={(a, b) => edit((x) => { const n = renameValue(x as ScreenFile, 'panel', a, b); return { ...n, values: n.values?.map((v) => (v.name === a ? { ...v, name: b } : v)) }; })} />)]),
      section('Its rules', [custom('rules', () => <Rules list={s.logic ?? []} names={names.here} whens={['open', 'close', 'every', 'true', 'change']} set={(l) => rootSet({ logic: l }, 'logic')} />)]),
      section('How it comes and goes', movesItems(s.move, names.here, theme, (m, step) => rootSet({ move: m }, step), true)),
      button('Copy the panel', copyFile), custom('drop', () => <Sure label="Delete the panel" run={() => files.drop(st.file)} />),
    ], { tone: 'selection', key: 'root' }),
    section('What shows it', [custom('used', () => <Used id={s.screen} />),
      note(s.screen === 'pause' ? 'The engine opens the panel called “pause” when Esc is pressed in play.' : s.screen === 'start' ? 'The engine opens the panel called “start” as the game starts.' : <>In a graph: “Show panel”, with <b>{s.screen}</b>. A button of another panel can open it. In code: <code>game.kit.show('{s.screen}')</code>.</>, { inline: true })]),
    issueTab,
  ] : q ? [
    group(q.title || q.piece, [
      row('Its id', q.piece), text('Title', q.title ?? '', (v) => rootSet({ title: v || undefined }, 'title')), text('What it is for', q.doc ?? '', (v) => rootSet({ doc: v || undefined }, 'doc')),
      section('What a copy is given', [note('Each copy gives these its own: a text, a number, or a value of the panel it stands in. Named in. and the name.'), custom('own', () => <OwnValues what="setting" list={q.settings ?? []} set={(l, step) => rootSet({ settings: l }, step)} rename={(a, b) => files.all((l) => l.map((k) => (k.file === st.file ? { ...k, data: (() => { const n = renameValue(k.data as PieceFile, 'in', a, b); return { ...n, settings: n.settings?.map((v) => (v.name === a ? { ...v, name: b } : v)) }; })() } : isScreen(k.data) || isPiece(k.data) ? { ...k, data: { ...k.data, parts: regive(k.data.parts, q.piece, a, b) } } : k)))} />)]),
      row('Used in', usedIn.length ? usedIn.join(', ') : 'No panel yet'), button('Copy the piece', copyFile), custom('drop', () => <Sure label="Delete the piece" run={() => files.drop(st.file)} />),
    ], { tone: 'selection', key: 'root' }), issueTab,
  ] : [];
  const sampleTab: Items = !s ? [note(q ? 'A piece is tried in a panel it stands in.' : 'Pick a panel first.', { inline: true })] : [
    group('Tried with', [note('What the game would give this panel, for trying it here: kept in its file, never used by the game.', { inline: true }), custom('sample', () => <SampleOf s={s.sample ?? {}} wants={wants} set={(v, step) => rootSet({ sample: v }, step)} />)], { key: 'sample' })];

  const no = d ? undefined : 'Make or open a panel first', B = (id: string, name: string, icon: string, run: () => void, off = no): PTool => ({ id, name, icon, on: false, run, off }), pickFirst = no ?? (plain.length ? undefined : 'Pick a part first'), pickOne = no ?? (one ? undefined : 'Pick one part first');
  const taken = (id: string, kind: string): string => (!SCREEN_ID.test(id) ? 'Lower case letters, digits, dots and dashes' : st.list.some((k) => k.file === `${id}.${kind}.json`) ? 'There is one of that name' : '');
  return (
    <DocShell kit={kit} front={front} title="Panels" icon="panels" label="Panels" className="en-doc" close={close} bar={<FileBar files={files} hint={`Written into ${SAMPLES ? 'src/playground/panels' : 'src/game/screens'}`} />}
      tool={{ icon: 'panels', name: d ? d.title || idOf(d) : 'Panels' }} hint={trying ? 'It works as in the game, on its sample data · Esc goes back to making it' : 'Click a part to pick it, ⌘ or Ctrl for more · drag it in the tree to move it, a pinned one in the picture'}
      options={<><span className="fr-seg" role="radiogroup" aria-label="The screen it is shown on">{SIZES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x === size} className={x === size ? 'on' : ''} title={`${x.w} × ${x.h}`} onClick={() => setSize(x)}>{x.name}</button>)}</span>
        {narrow && !trying && <button type="button" className={`en-btn ${only ? 'on' : ''}`} aria-pressed={only} title="What is changed here is changed on a narrow screen alone" onClick={() => setOnly(!only)}>Narrow alone</button>}
        <button type="button" className={`en-btn ${trying ? 'on' : ''}`} aria-pressed={trying} disabled={!s} title="Press its buttons here, on its sample data" onClick={() => { setTrying(!trying); setLine(''); }}>{trying ? 'Stop trying' : 'Try it here'}</button>
        <button type="button" className="en-btn" disabled={!s || !running} title={running ? 'Shown over the running game, as it is now' : 'Press Play first'} onClick={() => { if (s && game) { useEditor.getState().setEditing(false); game.setView('game'); game.kit.show(s.screen); } }}>Try it in the game</button></>}
      list={{ title: `Panels · ${screens.length}`, icon: 'panels', node: <div className="gx-pane">
        {naming && <NameNew key={naming} title={naming === 'panel' ? 'New panel' : naming === 'piece' ? 'New piece' : 'Keep as a piece'} example={naming === 'panel' ? 'shop.till' : 'amount'} note={naming === 'save' ? `“${p ? nameOf(p) : ''}” kept as a piece: its name` : undefined} close={() => setNaming('')} issue={(id) => taken(id, naming === 'panel' ? 'screen' : 'piece')}
          make={(id) => { if (naming === 'save') asPiece(id); else if (naming === 'piece') files.add(`${id}.piece.json`, { piece: id, parts: [{ kind: 'box', way: 'across', gap: 8, parts: [{ kind: 'text', text: 'Text' }] }] }); else files.add(`${id}.screen.json`, { screen: id, at: 'middle', text: 18, parts: [{ kind: 'box', way: 'down', gap: 10, pad: 20, fill: 'panel', parts: [{ kind: 'text', text: 'Title', size: 'big' }, { kind: 'button', name: 'close', text: 'Close', action: 'close' }] }] }); }} />}
        <Rows on={st.file} pick={(f) => files.use.setState({ file: f })} items={screens.map((k) => ({ id: k.file, name: k.data.title || k.data.screen, sub: `${k.data.screen} · ${k.data.hold ? 'menu' : k.data.at}`, bad: check(k.data).length > 0 }))} />
        <h5 className="en-sub">Pieces · {pieces.length}<button type="button" className="fr-ib" aria-label="A new piece" title="A new piece: parts kept once, placed in many panels" onClick={() => setNaming(naming === 'piece' ? '' : 'piece')}><Icon name="plus" size={13} /></button></h5>
        <Rows on={st.file} pick={(f) => files.use.setState({ file: f })} items={pieces.map((k) => ({ id: k.file, name: k.data.title || k.data.piece, sub: k.data.piece, bad: check(k.data).length > 0 }))} />
      </div>, acts: <button type="button" className="fr-ib" aria-label="A new panel" title="A new panel" onClick={() => setNaming(naming === 'panel' ? '' : 'panel')}><Icon name="plus" size={15} /></button> }}
      tabs={{ part: { title: 'Parts', icon: 'fr.props', node: <Panel body items={partTab} /> }, panel: { title: q ? 'Piece' : 'Panel', icon: 'panels', node: <Panel body items={panelTab} /> }, look: { title: 'Look', icon: 'en.look', node: <Panel body reorder={false} items={lookTab} /> }, sample: { title: 'Sample', icon: 'gx.watch', node: <Panel body items={sampleTab} /> } }}
      view={<main className="viewport-host en-view">
        {d ? <Stage doc={d} theme={theme} at={at} pick={(a, more) => pick(a, more ? 'add' : 'one')} size={size} trying={trying} state={eachOf ? '' : look} go={(id) => { if (screens.some((x) => x.data.screen === id)) files.use.setState({ file: `${id}.screen.json` }); }} said={setLine} hands={stage}
          moved={(a, x, y) => edit((c) => { const p0 = partAt(c.parts, a); return p0?.pin ? { ...c, parts: put(c.parts, a, { pin: tidy({ ...p0.pin, x: x || undefined, y: y || undefined }) }) } : c; }, `drag${a}`)} /> : <p className="en-empty">{st.say || 'A panel is anything drawn over the game: a menu, a read-out, a message. Make one with + in the list.'}</p>}
        {!trying && <Palette items={[...(Object.keys(KINDS) as PartKind[]).map((k) => B(k, `Add: ${KINDS[k].name}`, KINDS[k].icon, () => add(k))), null, B('dup', 'Duplicate the part', 'duplicate', dup, pickFirst), B('up', 'Move it up', 'en.up', up, pickOne), B('down', 'Move it down', 'en.down', down, pickOne),
          B('out', 'Take it out of its box', 'en.out', outOf, pickOne ?? (upOf(one) ? undefined : 'It is not in a box')), B('wrap', 'Put in a box', 'en.wrap', wrap, pickFirst), B('keep', 'Keep as a piece', 'save', () => setNaming('save'), pickOne), B('del', 'Delete the part', 'delete', drop, pickFirst)]} />}
      </main>}
      status={<><span>{d ? `${size.w} × ${size.h}` : ''}</span><span className={issues.length ? 'bad' : ''}>{issues.length ? `${issues.length} issue${issues.length === 1 ? '' : 's'}` : ''}</span>{line && <span>{line}</span>}<span className="push-right gx-msg">{st.say}</span></>} />
  );
}
function usesPiece(d: Doc, id: string): boolean { let y = false; each(d.parts, (p) => { if (p.kind === 'piece' && p.piece === id) y = true; }); return y; }
/** what a piece's copies give a setting, when it has another name */
const regive = (ps: Part[], id: string, a: string, b: string): Part[] => ps.map((p) => tidy({ ...p, parts: p.parts && regive(p.parts, id, a, b), empty: p.empty && regive(p.empty, id, a, b), set: p.kind === 'piece' && p.piece === id && p.set && a in p.set ? Object.fromEntries(Object.entries(p.set).map(([k, v]) => [k === a ? b : k, v])) : p.set }));
export function PanelsDoc() {
  const s = files.use(), editing = useEditor((x) => x.editing);
  useEffect(() => { if (SAMPLES) openPanels(); }, []);
  const front = useDoc('panels', s.open ? { title: 'Panels', icon: 'panels', kit, dirty: dirtyOf(s), own: true, close } : null);
  return s.open && editing ? <PanelsOpen front={front} /> : null;
}
