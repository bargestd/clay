// The Panels window: the game's on-screen panels and menus (src/game/kit/screens.ts), made of parts and seen as the game
// draws them (src/ui/screens.ts, the same code), on the screens it is played on. A part is picked in the picture or in the
// list of parts, and dragged there. The running game has each change at once; Save writes src/game/screens/<id>.screen.json,
// and the look every panel shares goes into theme.json.
import '../../game/screens';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { useDoc } from '../frame/docs';
import { Palette, type PTool } from '../frame/Toolbox';
import { host } from '../host';
import { makeKit } from '../ui/dockFloat';
import { Panel } from '../ui/panel/Panel';
import { color, custom, group, note, row, section, select, slider, text, toggle, type Items, type Option } from '../ui/panel/items';
import { ACTIONS, checkScreen, KINDS, LIVE, PLACES, SCREEN_ID, setScreens, THEME0, type Part, type PartKind, type ScreenFile, type Theme } from '../../game/kit/screens';
import { settings } from '../../game/kit/settings';
import { saves } from '../../game/kit/saves';
import { PARAMS } from '../../game/graph/params';
import { drawScreen } from '../../ui/screens';
import { dirtyOf, filesOf } from './files';
import { FileBar, NameNew, Rows, Sure, useDocKeys } from './parts';
import { dropPart, isIn, movePart, nextTo, partAt, placeFor, putPart, setPart, upOf } from './screenTree';
import { readUses, usesPanel } from './uses';

const THEME = 'theme.json';
type File = ScreenFile | Theme;
const files = filesOf<File>('screens', (all) => { const t = all.find((x): x is Theme => !('screen' in x)); setScreens(all.filter((x): x is ScreenFile => 'screen' in x), t); }, (f) => f !== THEME);
const kit = makeKit('panels', layoutOf([[['part', 'panel', 'look'], 'part']]));
export const openPanels = (): void => { useEditor.getState().setEditing(true); files.use.setState({ open: true }); };
const close = (): void => files.use.setState({ open: false });
const edit = (f: (s: ScreenFile) => ScreenFile, step?: string): void => files.edit((d) => f(d as ScreenFile), step);

const SIZES = [{ id: 'wide', name: 'Screen', w: 1600, h: 900 }, { id: 'small', name: 'Laptop', w: 1280, h: 720 }, { id: 'phone', name: 'Phone', w: 844, h: 390 }] as const;
const SAMPLE: Record<string, string | number> = { speed: 48, hour: '14:20', place: 'Osu', energy: 0.7, driving: 1 };
const boundTo = (b = ''): string => { const k = b.replace(/^\w+:/, ''); return settings().find((s) => s.key === k)?.label ?? PARAMS.find((q) => q.key === k)?.label ?? k; };
const nameOf = (p: Part): string => p.text || p.name || boundTo(p.bind) || KINDS[p.kind]?.name || p.kind;

/** the panel as the game draws it, on a screen of the size picked, made to fit; a click picks a part and sets nothing */
function Stage({ s, theme, at, pick, size }: { s: ScreenFile; theme: Theme; at: string; pick(at: string): void; size: (typeof SIZES)[number] }) {
  const wrap = useRef<HTMLDivElement>(null), screen = useRef<HTMLDivElement>(null), mark = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useLayoutEffect(() => {
    const el = wrap.current!, fit = () => setK(Math.max(0.1, Math.min(1, (el.clientWidth - 40) / size.w, (el.clientHeight - 90) / size.h)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, [size]);
  useLayoutEffect(() => {
    const bars = new Set<string>(), look = (ps: Part[]) => ps.forEach((p) => { if (p.kind === 'bar' && p.bind) bars.add(p.bind); if (p.parts) look(p.parts); });
    look(s.parts);
    const d = drawScreen(s, theme, { value: (n) => SAMPLE[n] ?? (bars.has(n) ? 0.6 : n), press: () => {}, saves, quiet: true });
    screen.current!.replaceChildren(d.el);
    const e = d.at.get(at), m = mark.current!;
    m.hidden = !e;
    if (e) { const a = screen.current!.getBoundingClientRect(), b = e.getBoundingClientRect(), q = a.width / size.w || 1; Object.assign(m.style, { left: `${(b.left - a.left) / q}px`, top: `${(b.top - a.top) / q}px`, width: `${b.width / q}px`, height: `${b.height / q}px` }); }
  }, [s, theme, at, size, k]);
  return (
    <div className="en-stage" ref={wrap} onPointerDownCapture={(e) => { if (!screen.current?.contains(e.target as Node)) return; e.preventDefault(); e.stopPropagation(); pick((e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part ?? ''); }}
      onMouseDownCapture={(e) => { if (screen.current?.contains(e.target as Node)) e.preventDefault(); }} onClickCapture={(e) => { if (screen.current?.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); } }}>
      <div className="en-screen" style={{ width: size.w, height: size.h, transform: `scale(${k})`, margin: `${(-size.h * (1 - k)) / 2}px ${(-size.w * (1 - k)) / 2}px` }}>
        <div ref={screen} className="en-screen-in" /><div ref={mark} className="en-mark" hidden />
      </div>
    </div>
  );
}

function Tree({ ps, at, pick, bad }: { ps: Part[]; at: string; pick(at: string): void; bad: Set<string> }) {
  const [over, setOver] = useState(''), from = useRef('');
  // (over the upper half of a row: before it; the lower: after it, or into it when it is a box)
  const spot = (e: React.DragEvent<HTMLElement>, a: string, p: Part) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY < r.top + r.height * 0.4 ? a : p.kind === 'box' ? `${a}.0` : nextTo(a, 1); };
  const rows = (l: Part[], up: string, depth: number): React.ReactNode => l.map((p, i) => {
    const a = up ? `${up}.${i}` : String(i);
    return (
      <div key={a}>
        <button type="button" className={`en-part ${a === at ? 'on' : ''} ${bad.has(a) ? 'bad' : ''}`} style={{ paddingLeft: 12 + depth * 16 }} draggable aria-current={a === at}
          data-over={over === a ? 'before' : over === `${a}.0` && p.kind === 'box' ? 'in' : over === nextTo(a, 1) ? 'after' : undefined}
          onClick={() => pick(a)} onDragStart={(e) => { from.current = a; e.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(e) => { if (from.current && !isIn(a, from.current)) { e.preventDefault(); setOver(spot(e, a, p)); } }} onDragLeave={() => setOver('')} onDragEnd={() => { from.current = ''; setOver(''); }}
          onDrop={(e) => { e.preventDefault(); const m = movePart(ps, from.current, spot(e, a, p)); setOver(''); from.current = ''; if (m) { edit((s) => ({ ...s, parts: m.parts })); pick(m.at); } }}>
          <Icon name={KINDS[p.kind]?.icon ?? 'sc.box'} size={14} /><span>{nameOf(p)}</span><small>{KINDS[p.kind]?.name}</small>
        </button>
        {p.parts && rows(p.parts, a, depth + 1)}
      </div>
    );
  });
  return <div className="en-tree" role="group" aria-label="Its parts">{rows(ps, '', 0)}{!ps.length && <p className="hint">Nothing in it yet: add a part from the toolbox.</p>}</div>;
}

const NONE: Option = { value: '', label: 'Nothing yet' };
function bindItems(p: Part, set: (q: Partial<Part>, step?: string) => void): Items {
  if (p.kind === 'bar') return [text('Shows the value', p.bind ?? '', (v) => set({ bind: v.trim() || undefined }, 'bind')), note(<>From 0 to 1. The engine gives {Object.keys(LIVE).map((n) => `{${n}}`).join(', ')}; a graph gives any other with “Set panel number”.</>, { inline: true })];
  if (p.kind !== 'slider' && p.kind !== 'switch' && p.kind !== 'choice') return [];
  const kind = p.kind, mine = settings().filter((s) => s.kind === kind).map((s) => ({ value: `set:${s.key}`, label: s.label }));
  const world = kind === 'slider' ? PARAMS.map((q) => ({ value: `value:${q.key}`, label: `${q.label} (the game's)` })) : [];
  return [select('Sets', p.bind ?? '', [NONE, ...mine, ...world], (v) => set({ bind: v || undefined })), note(kind === 'slider' ? 'A player\'s setting is kept for them on their computer; one of the game\'s values is the same for everyone and is not kept.' : 'Kept for the player on their computer. Code adds one with defineSetting.', { inline: true })];
}
function partItems(p: Part, ids: string[], set: (q: Partial<Part>, step?: string) => void): Items {
  const [what, ...rest] = (p.action ?? '').split(':'), act = p.action?.includes(':') ? `${what}:` : p.action ?? '', arg = rest.join(':');
  const words = ['text', 'button', 'slider', 'switch', 'choice', 'image'].includes(p.kind);
  return [
    words && section(p.kind === 'text' || p.kind === 'button' ? 'What it says' : 'Its name on the screen', [
      text(p.kind === 'image' ? 'Said to a screen reader' : 'Text', p.text ?? '', (v) => set({ text: v }, 'text')),
      (p.kind === 'text' || p.kind === 'button') && note(<>A name in curly brackets is filled in as the game runs: {Object.entries(LIVE).map(([n, d]) => <span key={n}><code>{`{${n}}`}</code> {d}; </span>)}any other is given by a graph, “Set panel text”.</>),
      p.kind === 'text' && select('Size', p.size ?? 'text', [{ value: 'small', label: 'Small' }, { value: 'text', label: 'Plain' }, { value: 'big', label: 'Big' }, { value: 'title', label: 'Title' }], (v) => set({ size: v as Part['size'] })),
      p.kind === 'text' && toggle('Bold', !!p.bold, (v) => set({ bold: v || undefined })), p.kind === 'text' && toggle('Quieter', !!p.quiet, (v) => set({ quiet: v || undefined })),
    ]),
    p.kind === 'button' && section('What it does', [
      text('Its name for the graphs', p.name ?? '', (v) => set({ name: v.trim() || undefined }, 'name')),
      select('Pressed', act, Object.entries(ACTIONS).map(([value, label]) => ({ value, label })), (v) => set({ action: v === 'open:' ? `open:${ids[0] ?? ''}` : v === 'save:' || v === 'load:' ? `${v}auto` : v || undefined })),
      act === 'open:' && select('Which panel', arg, ids.map((i) => ({ value: i, label: i })), (v) => set({ action: `open:${v}` })),
      (act === 'save:' || act === 'load:') && text('Which slot', arg, (v) => set({ action: `${act}${v}` }, 'slot')),
      note('A graph hears it too: “When a panel\'s button is pressed”, with the panel and this name.', { inline: true }),
    ]),
    p.kind === 'saves' && section('What it does', [select('A saved game pressed', p.action?.startsWith('save') ? 'save:' : 'load:', [{ value: 'load:', label: 'Loads it' }, { value: 'save:', label: 'Saves over it' }], (v) => set({ action: v }))]),
    (p.kind === 'bar' || p.kind === 'slider' || p.kind === 'switch' || p.kind === 'choice') && section('What it is of', bindItems(p, set)),
    p.kind === 'image' && section('The picture', [text('File under public/', p.src ?? '', (v) => set({ src: v.trim() }, 'src'))]),
    p.kind === 'page' && section('The page', [text('HTML file under public/', p.src ?? '', (v) => set({ src: v.trim() }, 'src')), text('Said to a screen reader', p.text ?? '', (v) => set({ text: v }, 'text'))]),
    p.kind === 'box' && section('Its parts', [
      select('Run', p.way ?? 'down', [{ value: 'down', label: 'Down' }, { value: 'across', label: 'Across' }], (v) => set({ way: v as Part['way'] })),
      select('Sit', p.sit ?? 'start', [{ value: 'start', label: 'At the start' }, { value: 'middle', label: 'In the middle' }, { value: 'end', label: 'At the end' }, { value: 'spread', label: 'Spread out' }], (v) => set({ sit: v as Part['sit'] })),
      slider('Room between them', p.gap ?? 8, [0, 60, 1], (v) => set({ gap: v }, 'gap'), { suffix: 'px' }), slider('Room round them', p.pad ?? 0, [0, 80, 1], (v) => set({ pad: v || undefined }, 'pad'), { suffix: 'px' }),
      select('Behind them', p.fill ?? 'none', [{ value: 'none', label: 'Nothing' }, { value: 'panel', label: 'The panel colour' }, { value: 'soft', label: 'The soft colour' }], (v) => set({ fill: v as Part['fill'] })),
    ]),
    section('Size', [
      p.kind !== 'line' && slider('Width (0: as wide as it needs)', p.w ?? 0, [0, 1200, 1], (v) => set({ w: v || undefined }, 'w'), { suffix: 'px' }),
      p.kind !== 'line' && slider('Height (0: as tall as it needs)', p.h ?? 0, [0, 800, 1], (v) => set({ h: v || undefined }, 'h'), { suffix: 'px' }),
    ]),
    section('When it shows', [text('Only while this has a value', p.when ?? '', (v) => set({ when: v.trim() || undefined }, 'when')), note('A name as in {name}: “driving” shows it only at the wheel. Empty: always.', { inline: true })]),
  ];
}
const rgb = (c: string): string => (/^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : '#ffffff'), alpha = (c: string): number => (c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1);
const withA = (c: string, a: number): string => rgb(c) + (a >= 1 ? '' : Math.round(a * 255).toString(16).padStart(2, '0'));

function Used({ id }: { id: string }) { const u = usesPanel(id); return <div className="kv"><span>Graphs</span><b>{u.length ? u.join(', ') : 'None yet'}</b></div>; }

function Doc({ front }: { front: boolean }) {
  const st = files.use(), s = st.list.find((k) => k.file === st.file)?.data as ScreenFile | undefined;
  const theme = useMemo(() => ({ ...THEME0, ...(st.list.find((k) => k.file === THEME)?.data as Theme | undefined) }), [st.list]);
  const [at, setAt] = useState(''), [naming, setNaming] = useState(false), [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[0]);
  useEffect(() => { void files.load(); void readUses(); }, []);
  useEffect(() => setAt(''), [st.file]);
  const game = host().game(), running = useSyncExternalStore(host().gameCamera.on, () => !!game?.running);
  const p = s && at ? partAt(s.parts, at) : undefined, issues = s ? checkScreen(s) : [], screens = st.list.flatMap((k) => ('screen' in k.data ? [{ file: k.file, data: k.data }] : []));
  const pick = (a: string) => { setAt(a); if (a) kit.useDock.getState().show('part'); };
  const set = (q: Partial<Part>, step?: string) => edit((x) => { const now = partAt(x.parts, at)!, next = { ...now, ...q }; for (const k of Object.keys(next) as (keyof Part)[]) if (next[k] === undefined) delete next[k]; return { ...x, parts: setPart(x.parts, at, next) }; }, step && `${at}:${step}`);
  const add = (kind: PartKind) => { if (!s) return; const to = placeFor(s.parts, at), made = structuredClone(KINDS[kind].made); edit((x) => ({ ...x, parts: putPart(x.parts, to, made) })); pick(to); };
  const drop = () => { if (!p) return; edit((x) => ({ ...x, parts: dropPart(x.parts, at) })); setAt(''); };
  const dup = () => { if (!p) return; edit((x) => ({ ...x, parts: putPart(x.parts, nextTo(at, 1), structuredClone(p)) })); setAt(nextTo(at, 1)); };
  const move = (to: string) => { const m = s && p && movePart(s.parts, at, to); if (m) { edit((x) => ({ ...x, parts: m.parts })); setAt(m.at); } };
  const last = Number(at.split('.').pop());
  const up = () => { if (last > 0) move(nextTo(at, -1)); }, down = () => { if (s && partAt(s.parts, nextTo(at, 1))) move(nextTo(at, 2)); }, out = () => { const u = upOf(at); if (u) move(nextTo(u, 1)); };
  const rootSet = (q: Partial<ScreenFile>, step?: string) => edit((x) => { const n = { ...x, ...q }; for (const k of Object.keys(n) as (keyof ScreenFile)[]) if (n[k] === undefined) delete n[k]; return n; }, step);
  const setTheme = (q: Partial<Theme>, step: string) => { if (st.list.some((k) => k.file === THEME)) files.edit((t) => ({ ...(t as Theme), ...q }), step, THEME); else { const f = st.file; files.add(THEME, { ...THEME0, ...q }); files.use.setState({ file: f }); } };
  useDocKeys(front, files, close, (e, k, mod) => {
    if (k === 'delete' || k === 'backspace') { drop(); return true; }
    if (mod && k === 'd') { dup(); return true; }
    if (e.altKey && k === 'arrowup') { up(); return true; }
    if (e.altKey && k === 'arrowdown') { down(); return true; }
    if (k === 'escape' && at) { setAt(''); return true; }
    return false;
  });
  const no = s ? undefined : 'Make or open a panel first', B = (id: string, name: string, icon: string, run: () => void, off = no): PTool => ({ id, name, icon, on: false, run, off });
  const pickFirst = no ?? (p ? undefined : 'Pick a part first');
  const partTab: Items = !s ? [note('Pick a panel, or make one with + in the list.', { inline: true })] : [
    custom('tree', () => <Tree ps={s.parts} at={at} pick={pick} bad={new Set(issues.map((i) => i.at))} />),
    ...(p ? [group(KINDS[p.kind]?.name ?? p.kind, partItems(p, screens.map((x) => x.data.screen).filter((x) => x !== s.screen), set), { tone: 'selection' as const, key: 'part' })] : []),
  ];
  const panelTab: Items = !s ? [] : [
    group(s.title || s.screen, [
      row('Its id', s.screen), text('Title', s.title ?? '', (v) => rootSet({ title: v || undefined }, 'title')), text('What it is for', s.doc ?? '', (v) => rootSet({ doc: v || undefined }, 'doc')),
      section('Where', [select('On the screen', s.at, PLACES.map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (v) => rootSet({ at: v as ScreenFile['at'] })), slider('From the edge', s.away ?? 24, [0, 200, 1], (v) => rootSet({ away: v }, 'away'), { suffix: 'px' })]),
      section('How it behaves', [
        toggle('A menu', !!s.hold, (v) => rootSet({ hold: v || undefined }), { hint: 'the game stands still, the mouse is free, the keys and the gamepad go through its buttons' }),
        !!s.hold && toggle('Esc closes it', s.esc !== false, (v) => rootSet({ esc: v })), slider('The game behind it is darkened', s.dim ?? 0, [0, 1, 0.05], (v) => rootSet({ dim: v || undefined }, 'dim')),
      ]),
      custom('drop', () => <Sure label="Delete the panel" run={() => files.drop(st.file)} />),
    ], { tone: 'selection', key: 'root' }),
    section('What shows it', [custom('used', () => <Used id={s.screen} />),
      note(s.screen === 'pause' ? 'The engine opens the panel called “pause” when Esc is pressed in play.' : s.screen === 'start' ? 'The engine opens the panel called “start” as the game starts.' : <>In a graph: “Show panel”, with <b>{s.screen}</b>. A button of another panel can open it. In code: <code>game.kit.show('{s.screen}')</code>.</>, { inline: true })]),
    section(issues.length ? `Issues · ${issues.length}` : 'Issues', [custom('issues', () => <ul className="gx-issues">{issues.map((i, k) => <li key={k} className="error" onClick={() => pick(i.at)}>{i.message}</li>)}{!issues.length && <li className="ok">Nothing wrong with it.</li>}</ul>)]),
  ];
  const look: Items = [group('Every panel', [
    color('Letters', rgb(theme.ink), (v) => setTheme({ ink: v }, 'ink')), color('Panel', rgb(theme.panel), (v) => setTheme({ panel: withA(v, alpha(theme.panel)) }, 'panel')),
    slider('How solid the panel is', Math.round(alpha(theme.panel) * 100), [0, 100, 1], (v) => setTheme({ panel: withA(theme.panel, v / 100) }, 'panela'), { suffix: '%' }),
    color('Buttons', rgb(theme.soft), (v) => setTheme({ soft: withA(v, alpha(theme.soft)) }, 'soft')), slider('How solid the buttons are', Math.round(alpha(theme.soft) * 100), [0, 100, 1], (v) => setTheme({ soft: withA(theme.soft, v / 100) }, 'softa'), { suffix: '%' }),
    color('Picked out', rgb(theme.accent), (v) => setTheme({ accent: v }, 'accent')), color('Letters on that', rgb(theme.onAccent), (v) => setTheme({ onAccent: v }, 'onaccent')),
    slider('Round corners', theme.round, [0, 30, 1], (v) => setTheme({ round: v }, 'round'), { suffix: 'px' }), slider('Letters\' size', theme.text, [11, 28, 1], (v) => setTheme({ text: v }, 'text'), { suffix: 'px' }),
    text('Typeface', theme.font, (v) => setTheme({ font: v }, 'font')),
  ], { key: 'look' })];
  return (
    <DocShell kit={kit} front={front} title="Panels" icon="panels" label="Panels" className="en-doc" close={close} bar={<FileBar files={files} hint="Written into src/game/screens" />}
      tool={{ icon: 'panels', name: s ? s.title || s.screen : 'Panels' }} hint="Click a part to pick it · drag it in the list of parts to move it · ⌥↑ and ⌥↓ move it too"
      options={<><span className="fr-seg" role="radiogroup" aria-label="The screen it is shown on">{SIZES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x === size} className={x === size ? 'on' : ''} title={`${x.w} × ${x.h}`} onClick={() => setSize(x)}>{x.name}</button>)}</span>
        <button type="button" className="en-btn" disabled={!s || !running} title={running ? 'Shown over the running game, as it is now' : 'Press Play first'} onClick={() => { if (s && game) { useEditor.getState().setEditing(false); game.setView('game'); game.kit.show(s.screen); } }}>Try it in the game</button></>}
      list={{ title: `Panels · ${screens.length}`, icon: 'panels', node: <div className="gx-pane">
        {naming && <NameNew example="shop.till" close={() => setNaming(false)} issue={(id) => (!SCREEN_ID.test(id) ? 'Lower case letters, digits, dots and dashes' : screens.some((k) => k.data.screen === id) ? 'There is one of that name' : '')}
          make={(id) => files.add(`${id}.screen.json`, { screen: id, at: 'middle', parts: [{ kind: 'box', way: 'down', gap: 8, pad: 16, fill: 'panel', parts: [{ kind: 'text', text: 'Title', size: 'big' }, { kind: 'button', name: 'close', text: 'Close', action: 'close' }] }] })} />}
        <Rows on={st.file} pick={(f) => files.use.setState({ file: f })} items={screens.map((k) => ({ id: k.file, name: k.data.title || k.data.screen, sub: `${k.data.screen} · ${k.data.hold ? 'menu' : k.data.at}`, bad: checkScreen(k.data).length > 0 }))} />
      </div>, acts: <button type="button" className="fr-ib" aria-label="A new panel" title="A new panel" onClick={() => setNaming(!naming)}><Icon name="plus" size={15} /></button> }}
      tabs={{ part: { title: 'Parts', icon: 'fr.props', node: <Panel body items={partTab} /> }, panel: { title: 'Panel', icon: 'panels', node: <Panel body items={panelTab} /> }, look: { title: 'Look', icon: 'en.look', node: <Panel body items={look} /> } }}
      view={<main className="viewport-host en-view">
        {s ? <Stage s={s} theme={theme} at={at} pick={pick} size={size} /> : <p className="en-empty">{st.say || 'A panel is anything drawn over the game: a menu, a read-out, a message. Make one with + in the list.'}</p>}
        <Palette items={[...(Object.keys(KINDS) as PartKind[]).map((k) => B(k, `Add: ${KINDS[k].name}`, KINDS[k].icon, () => add(k))), null, B('dup', 'Duplicate the part', 'duplicate', dup, pickFirst), B('up', 'Move it up', 'en.up', up, pickFirst), B('down', 'Move it down', 'en.down', down, pickFirst),
          B('out', 'Take it out of its box', 'en.out', out, pickFirst ?? (upOf(at) ? undefined : 'It is not in a box')), B('del', 'Delete the part', 'delete', drop, pickFirst)]} />
      </main>}
      status={<><span>{s ? `${size.w} × ${size.h}` : ''}</span><span className={issues.length ? 'bad' : ''}>{issues.length ? `${issues.length} issue${issues.length === 1 ? '' : 's'}` : ''}</span><span className="push-right gx-msg">{st.say}</span></>} />
  );
}
export function PanelsDoc() {
  const s = files.use(), editing = useEditor((x) => x.editing);
  const front = useDoc('panels', s.open ? { title: 'Panels', icon: 'panels', kit, dirty: dirtyOf(s), own: true, close } : null);
  return s.open && editing ? <Doc front={front} /> : null;
}
