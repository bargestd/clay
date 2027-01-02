// The sounds table on a page of its own (playground/sounds.html, dev only): every thing and the sound it makes, every impact and
// what is heard of it, every step, and the city's surroundings, each with what it should be, what plays now, and a button to hear it
// through the game's own mixer. What is missing is a row too. The list is src/sound/table (rows.ts by hand, heard.json by the physics).
//   ?view=things|impacts|drops|steps|all|<a group's id>   &q=<words>   &state=own|standin|made|silent
// window.__sounds: { rows, heard, play(play), hit(by, thing, speed 0..2), stop(), view(name), marks(), mark(id, good | bad | null), player }
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Square } from 'lucide-react';
import './sounds.css';
import clipsJson from '../sound/table/clips.json';
import heardJson from '../sound/table/heard.json';
import { BY, CLASS, ITSELF, RUBS, SETS, SHOULD, stateOf, wordsOf, type Heard, type HeardFile, type Left } from '../sound/table/pairs';
import { TablePlayer, read } from '../sound/table/play';
import { CATS, ROWS, type Row, type State } from '../sound/table/rows';

const H = heardJson as unknown as HeardFile;
const CLIPS = clipsJson as { clips: Record<string, number>; sources: Record<string, { title: string; user: string; licence: string; page: string }> };
const params = new URLSearchParams(location.search), KEPT = 'sounds-table-marks';
const STATES: State[] = ['own', 'standin', 'made', 'silent'];
const SAY: Record<State, string> = { own: 'Its own recording', standin: 'Stand-in', made: 'Made by computer', silent: 'Silent' };
const COLOUR: Record<State, string> = { own: 'var(--own)', standin: 'var(--standin)', made: 'var(--made)', silent: '#ffffff1f' };
type Mark = 'good' | 'bad';

const HITS = new Map(H.hits.map((h) => [`${h[0]}/${h[1]}`, [] as HeardFile['hits']]));
for (const h of H.hits) HITS.get(`${h[0]}/${h[1]}`)!.push(h);
const thingOf = new Map(H.things.map((t) => [t.id, t])), ramOf = new Map(H.rams.map((r) => [r.id, r])), matOf = new Map(H.mats.map((m) => [m.id, m]));
const short: Record<string, string> = { stone: 'Thrown stone', block: 'Half a block', hammer: 'Sledge\u00adhammer', ball: 'Football', person: 'Person, 75 kg', animal: 'Goat', okada: 'Okada', saloon: 'Saloon car', trotro: 'Trotro', tipper: 'Loaded tipper', container: '200 kg weight, dropped' };
const SPEEDS = ['Gently', 'As usual', 'Hard'], GROUNDS: [string, string][] = [['concrete', 'Concrete'], ['ground', 'Earth'], ['sand', 'Sand']];
const speedSay = (by: string, v: number): string => (by === 'container' ? `from ${v} m up` : `at ${Math.round(v)} km/h`);

/** the sets a dragged thing is heard by: the rest say nothing (wasm/accra-phys/src/matter/mod.rs, where a scrape is told) */
const DRAGS = new Set(['masonry', 'stone', 'wood', 'board', 'rubber', 'cloth', 'card', 'produce', 'ground', 'sand', 'leaves', 'steel']);
function dragged(id: string): Heard[] {
  const m = matOf.get(RUBS[id] ?? thingOf.get(id)!.mats[0])!;
  return DRAGS.has(H.sets[m.set].id) ? [0, 260, 520, 780].map((ms) => [ms, m.set, 220, 2, Math.round(m.pitch * 100)] as Heard) : [];
}

/** what is picked, and shown at the foot */
type Picked = { id: string; title: string; should: string; heard: Heard[]; left?: Left; by?: string; as?: State } | null;
let tell: (f: () => void) => void = (f) => f();
const player = new TablePlayer(() => tell(() => {}));

const Dot = ({ s }: { s: State }): ReactNode => <i className={`dot ${s}`} aria-hidden />;
function counts(rows: readonly { state: State }[]): Record<State, number> { const c = { own: 0, standin: 0, made: 0, silent: 0 }; for (const r of rows) c[r.state]++; return c; }
function Bar({ c }: { c: Record<State, number> }): ReactNode {
  const n = STATES.reduce((a, s) => a + c[s], 0) || 1;
  return <span className="sd-bar" aria-hidden>{STATES.map((s) => <i key={s} style={{ width: `${(c[s] / n) * 100}%`, background: COLOUR[s] }} />)}</span>;
}

/** the recordings behind a row's button */
const KIT: Record<string, string[]> = {
  crash: ['crash.heavy.0', 'crash.heavy.1', 'crash.light.0', 'crash.light.1'], glass: ['glass.0', 'glass.1'], body: ['body.0'], fall: ['fall.0', 'fall.1'], shove: ['punch.0', 'punch.1'], scuffle: ['scuffle.0'], bump: ['scuffle.0'],
  grunt: ['grunt.0'], gasp: ['grunt.0'], argue: ['argue.0'], 'clang~0': ['clang.light.0'], 'clang~1': ['clang.heavy.0'], wood: ['wood.0', 'wood.1'], leaves: ['leaves.0', 'leaves.1'], starter: ['starter.car'], 'starter~5': ['starter.diesel'], horn: ['horn.0', 'horn.1'],
  door: ['door.0'], plop: ['plop.0'], splash: ['splash.0', 'plunge.0'], cast: ['cast.0'], snap: ['snap.0'], flop: ['flop.0'], reel: ['reel.wind'], runs: ['reel.runs'], linecast: ['reel.cast'],
  sedan: ['car.idle.a', 'car.drive'], suv: ['car.idle.a', 'diesel.idle', 'car.drive'], pickup: ['diesel.idle', 'van.idle', 'minibus.drive'], trotro: ['minibus.idle', 'van.idle', 'minibus.drive'], truck: ['lorry.idle'], bus: ['bus.idle'], moto: ['moto.idle', 'moto.drive'],
};
function recordings(r: Row): number[] {
  const out = new Set<number>();
  for (const w of r.play.split(' ').filter(Boolean)) {
    const [a, b, c] = w.split(':'), base = a.replace(/[*+].*/, ''), bare = base.replace(/~.*/, '');
    let names = a === 'e' ? KIT[b] : a === 'r' ? KIT[b === 'cast' ? 'linecast' : b] : KIT[base] ?? KIT[bare];
    if (a === 'e' && c === 'idle') names = names?.filter((n) => n.includes('idle'));
    if (a === 'e' && c === 'drive' && (b === 'truck' || b === 'bus')) names = ['minibus.drive'];
    if (bare === 'shout') names = Math.abs(Number(base.split('~')[1])) > 165 ? ['what.0'] : ['shout.0', 'shout.6'];
    if (bare === 'crash') names = Number(/\*([\d.]+)/.exec(a)?.[1] ?? 1) >= 0.4 ? KIT.crash.slice(0, 2) : KIT.crash.slice(2);
    if (bare === 'splash') names = Number(base.split('~')[1]) > 1 ? ['plunge.0'] : ['splash.0'];
    for (const n of names ?? []) if (CLIPS.clips[n]) out.add(CLIPS.clips[n]);
  }
  return [...out];
}

function App(): ReactNode {
  const [view, setView] = useState(params.get('view') ?? 'things'), [q, setQ] = useState(params.get('q') ?? ''), [state, setState] = useState<State | null>((params.get('state') as State) ?? null);
  const [on, setOn] = useState<string | null>(null), [picked, setPicked] = useState<Picked>(null), [speed, setSpeed] = useState(1);
  const [marks, setMarks] = useState<Record<string, Mark>>(() => { try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}'); } catch { return {}; } });
  const [ready, setReady] = useState(false), [waiting, setWaiting] = useState(false), [copied, setCopied] = useState(false);
  tell = () => setOn(null);
  useEffect(() => { localStorage.setItem(KEPT, JSON.stringify(marks)); }, [marks]);
  useEffect(() => { if (ready) return; const t = setInterval(() => { if (player.ready) { setReady(true); setWaiting(false); } }, 200); return () => clearInterval(t); }, [ready]);
  useEffect(() => { const u = new URL(location.href); u.searchParams.set('view', view); history.replaceState(null, '', u); }, [view]);

  /** once the recordings are in: the first press only asks for them */
  const when = useCallback((id: string, f: () => void) => {
    setOn(id);
    if (player.ready) { f(); return; }
    setWaiting(true);
    const t = setInterval(() => { if (player.ready) { clearInterval(t); setReady(true); setWaiting(false); f(); } }, 120);
    setTimeout(() => clearInterval(t), 20000);
  }, []);
  const stop = useCallback(() => { player.stop(); setOn(null); }, []);
  const playRow = (r: Row): void => { if (on === r.id) stop(); else when(r.id, () => player.play(r.play)); };
  const playHeard = (p: NonNullable<Picked>): void => { setPicked(p); if (on === p.id) stop(); else if (p.heard.length) when(p.id, () => player.heard(p.heard)); else stop(); };
  const mark = (id: string, m: Mark | null): void => setMarks((k) => { const n = { ...k }; if (!m || n[id] === m) delete n[id]; else n[id] = m; return n; });

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), has = (...t: string[]): boolean => { const s = t.join(' ').toLowerCase(); return words.every((w) => s.includes(w)); };
  const catName = useMemo(() => new Map(CATS.map((c) => [c.id, c.name])), []);
  const rowsOf = (cat: string | null): Row[] => ROWS.filter((r) => (!cat || r.cat === cat) && (!state || r.state === state) && (!words.length || has(r.thing, r.when, r.like, r.note ?? '', catName.get(r.cat)!)));
  const things = H.things.filter((t) => !words.length || has(t.name, t.group, CLASS[t.id], ...t.mats.map((m) => matOf.get(m)!.name)));
  const all = view === 'all' || words.length > 0, tables = ['things', 'impacts', 'drops'].includes(view);

  const Marks = ({ id }: { id: string }): ReactNode => <span className="sd-mark">
    <button className="good" aria-pressed={marks[id] === 'good'} onClick={() => mark(id, 'good')}>Right</button>
    <button className="bad" aria-pressed={marks[id] === 'bad'} onClick={() => mark(id, 'bad')}>Wrong</button></span>;

  /** one cell of what the physics heard */
  const cell = (p: NonNullable<Picked>, most = 2): ReactNode => {
    const s = p.as ?? stateOf(p.heard, H.sets), hide = state && s !== state;
    return <button className={`sd-cell ${s}${on === p.id || picked?.id === p.id ? ' on' : ''}`} style={hide ? { opacity: 0.15 } : undefined} onClick={() => playHeard(p)}
      aria-label={`${p.title}: ${SAY[s]}. ${wordsOf(p.heard, H.sets)}`}><Dot s={s} /><span>{p.heard.length ? wordsOf(p.heard, H.sets, most) : 'Nothing'}{p.left && p.left[2] > 0 ? ', breaks' : ''}</span></button>;
  };
  const hit = (by: string, id: string, k: number): NonNullable<Picked> => {
    const h = HITS.get(`${by}/${id}`)![k];
    return { id: `${by}/${id}/${h[2]}`, title: `${short[by].replace('\u00ad', '')} into ${thingOf.get(id)!.name.toLowerCase()}, ${speedSay(by, h[2])}`, should: SHOULD[CLASS[id]][BY[by]], heard: h[4], left: h[3], by };
  };
  const drop = (id: string, g: string): Picked => {
    const d = H.drops.find((x) => x[0] === id && x[1] === g), m = GROUNDS.find((x) => x[0] === g)![1].toLowerCase();
    return d ? { id: `drop/${id}/${g}`, title: `${thingOf.get(id)!.name} dropped 1.2 m on ${m}`, should: g === 'concrete' ? SHOULD[CLASS[id]].hard : 'Duller than on concrete: the ground takes most of it', heard: d[3], left: d[2] } : null;
  };

  const thingsTable = <div className="sd-grid"><table className="sd"><thead><tr><th>Thing</th><th>Tapped with a stone</th><th>Hit with a sledgehammer</th><th>A car runs into it</th><th>Dropped 1.2 m on concrete</th><th>Dragged</th><th>By itself, or in use</th></tr></thead>
    <tbody>{things.map((t) => { const d = drop(t.id, 'concrete'), g = dragged(t.id), self = ITSELF[t.id], none = self.startsWith('Nothing'); return <tr key={t.id}>
      <td className="who">{t.name}<small>{t.mats.map((m) => matOf.get(m)!.name).join(', ')}</small></td>
      <td>{cell(hit('stone', t.id, 0))}</td><td>{cell(hit('hammer', t.id, 1))}</td><td>{cell(hit('saloon', t.id, 1))}</td>
      <td>{d ? cell(d) : <span className="sd-cell flat silent">Fixed, or too big</span>}</td>
      <td>{cell({ id: `drag/${t.id}`, title: `${t.name} dragged`, should: 'One long scrape by speed and by what is under it', heard: g })}</td>
      <td><span className="sd-cell flat silent">{none ? null : <Dot s="silent" />}<span>{self}</span></span></td></tr>; })}</tbody></table></div>;
  const impactsTable = <div className="sd-grid"><table className="sd"><thead><tr><th>What is struck</th>{H.rams.map((r) => <th key={r.id}>{short[r.id]}<small style={{ display: 'block', fontWeight: 400 }}>{speedSay(r.id, HITS.get(`${r.id}/${H.things[0].id}`)![speed][2])}</small></th>)}</tr></thead>
    <tbody>{things.map((t) => <tr key={t.id}><td className="who">{t.name}</td>{H.rams.map((r) => <td key={r.id}>{cell(hit(r.id, t.id, speed))}</td>)}</tr>)}</tbody></table></div>;
  const dropsTable = <div className="sd-grid"><table className="sd" style={{ minWidth: 760 }}><thead><tr><th>What is dropped, from 1.2 m</th>{GROUNDS.map(([, n]) => <th key={n}>On {n.toLowerCase()}</th>)}<th>Dragged</th></tr></thead>
    <tbody>{things.filter((t) => drop(t.id, 'concrete')).map((t) => <tr key={t.id}><td className="who">{t.name}</td>{GROUNDS.map(([g]) => <td key={g}>{cell(drop(t.id, g)!, 3)}</td>)}
      <td>{cell({ id: `drag/${t.id}`, title: `${t.name} dragged`, should: 'One long scrape by speed and by what is under it', heard: dragged(t.id) })}</td></tr>)}</tbody></table></div>;
  const stepsTable = <div className="sd-grid"><table className="sd" style={{ minWidth: 760 }}><thead><tr><th>Ground</th><th>Walking</th><th>Running</th><th>What it should be</th></tr></thead>
    <tbody>{H.steps.filter((s) => !s[1]).map(([g]) => { const m = matOf.get(g)!, at = (run: number): NonNullable<Picked> => ({ id: `step/${g}/${run}`, title: `${run ? 'Running' : 'Walking'} on ${m.name.toLowerCase()}`, should: STEP[g] ?? '', as: BORROWS.has(g) ? 'standin' : undefined, heard: H.steps.find((s) => s[0] === g && s[1] === run)![2].flatMap((h) => [0, 1, 2, 3].map((k) => [k * (run ? 330 : 540), ...h.slice(1)] as unknown as Heard)) });
      return <tr key={g}><td className="who">{m.name}</td><td>{cell(at(0))}</td><td>{cell(at(1))}</td><td style={{ padding: '8px 10px' }}>{STEP[g]}</td></tr>; })}</tbody></table></div>;

  const list = (rows: Row[]): ReactNode => <table className="sd"><thead><tr><th aria-label="Play" /><th>Thing</th><th>When</th><th>What it should sound like</th><th>What plays now</th><th>{rows.some((r) => r.play) ? 'To your ear' : ''}</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id} className={on === r.id ? 'at' : ''}>
      <td>{<button className={`sd-play${on === r.id ? ' on' : ''}`} disabled={!r.play} onClick={() => playRow(r)} aria-label={r.play ? `Play ${r.thing}, ${r.when}` : 'Nothing to play'}>{on === r.id ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}</button>}</td>
      <td className="who">{r.thing}</td><td style={{ minWidth: 130 }}>{r.when}</td><td>{r.like}</td>
      <td className="now"><span className="sd-state"><Dot s={r.state} />{SAY[r.state]}{r.where === 'placed' ? ', only where placed' : ''}</span>
        {r.note && <small>{r.note}</small>}{recordings(r).slice(0, 3).map((id) => { const s = CLIPS.sources[id]; return <small key={id}><a href={s.page} target="_blank" rel="noreferrer">{s.title}</a>, {s.user}</small>; })}</td>
      <td>{r.play ? <Marks id={r.id} /> : null}</td></tr>)}</tbody></table>;

  const nav = (id: string, name: string, c: Record<State, number>): ReactNode => <button key={id} className={`sd-nav${view === id ? ' on' : ''}`} onClick={() => { setView(id); setQ(''); document.querySelector('.sd-body')?.scrollTo(0, 0); }}>
    <span>{name}</span><small>{STATES.reduce((a, s) => a + c[s], 0)}</small><Bar c={c} /></button>;
  const cImpacts = useMemo(() => counts(H.hits.filter((_, i) => i % 3 === 1).map((h) => ({ state: stateOf(h[4], H.sets) }))), []);
  const cDrops = useMemo(() => counts(H.drops.map((d) => ({ state: stateOf(d[3], H.sets) }))), []);
  const cSteps = useMemo(() => counts(H.steps.map((d) => ({ state: BORROWS.has(d[0]) ? 'standin' : stateOf(d[2], H.sets) }))), []);
  const cThings = useMemo(() => counts(H.things.flatMap((t) => [...[hit('stone', t.id, 0), hit('hammer', t.id, 1), hit('saloon', t.id, 1), drop(t.id, 'concrete')].filter((p) => !!p).map((p) => ({ state: stateOf(p!.heard, H.sets) })), { state: stateOf(dragged(t.id), H.sets) }, ...(ITSELF[t.id].startsWith('Nothing') ? [] : [{ state: 'silent' as State }])])), []);
  const cRows = useMemo(() => counts(ROWS), []), shown = words.length ? counts(ROWS.filter((r) => has(r.thing, r.when, r.like, r.note ?? '', catName.get(r.cat)!))) : ['things', 'impacts', 'drops', 'steps'].includes(view) ? { things: cThings, impacts: cImpacts, drops: cDrops, steps: cSteps }[view as 'things'] : view === 'all' ? cRows : counts(ROWS.filter((r) => r.cat === view));
  const cat = CATS.find((c) => c.id === view), nMarks = Object.keys(marks).length;
  const copy = (): void => {
    const name = (id: string): string => { const r = ROWS.find((x) => x.id === id); return r ? `${r.thing}: ${r.when}` : id; };
    const t = (['bad', 'good'] as Mark[]).map((m) => { const l = Object.keys(marks).filter((k) => marks[k] === m); return l.length ? `${m === 'bad' ? 'Wrong' : 'Right'}:\n${l.map((k) => `- ${name(k)}`).join('\n')}` : ''; }).filter(Boolean).join('\n\n');
    void navigator.clipboard?.writeText(`Sounds table, to my ear\n\n${t}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); });
  };
  useEffect(() => {
    (window as unknown as { __sounds: unknown }).__sounds = { rows: ROWS, heard: H, player, stop, view: setView, marks: () => marks, mark, read,
      play: (p: string) => when(p, () => player.play(p)), hit: (by: string, thing: string, k = 1) => playHeard(hit(by, thing, k)) };
  });
  const span = picked?.heard.length ? Math.max(600, picked.heard[picked.heard.length - 1][0] - picked.heard[0][0]) : 1, inFoot = picked && (tables || view === 'steps' || words.length > 0);

  return <>
    <nav className="sd-side" aria-label="Groups">
      <h1>Sounds table</h1><a className="home" href="/playground.html">All playgrounds</a>
      {nav('things', 'Things', cThings)}{nav('impacts', 'Impacts', cImpacts)}{nav('drops', 'Drops and drags', cDrops)}{nav('steps', 'Footsteps', cSteps)}
      <h2>Everything else</h2>{nav('all', 'The whole list', cRows)}{CATS.map((c) => nav(c.id, c.name, counts(ROWS.filter((r) => r.cat === c.id))))}
    </nav>
    <main className="sd-main">
      <div className="sd-top">
        <input type="search" placeholder="Find a thing or a sound" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a thing or a sound" />
        {STATES.map((s) => <button key={s} className="sd-chip" aria-pressed={state === s} onClick={() => setState(state === s ? null : s)}><Dot s={s} />{SAY[s]} <b>{shown[s]}</b></button>)}
        <button className="sd-chip" onClick={stop} disabled={!on}><Square size={11} fill="currentColor" />Stop</button>
        {nMarks > 0 && <button className="sd-chip" onClick={copy}>{copied ? 'Copied' : `Copy my ${nMarks} mark${nMarks > 1 ? 's' : ''}`}</button>}
        {waiting && <span className="sd-say" role="status">Loading the recordings</span>}
      </div>
      <div className="sd-body">
        {(view === 'things' || (words.length > 0 && !tables)) && things.length > 0 && <><h3>Things and the sounds they make</h3><p className="lead">Press a cell to hear it. This is the new engine from the Materials page; the city still plays the simpler sounds under Hits in the game today.</p>{thingsTable}</>}
        {view === 'impacts' && things.length > 0 && <><h3>Impacts: what hits what</h3><p className="lead">What strikes is across the top, what is struck down the side. Press a pair to hear it as the physics tells it, blow by blow.</p>
          <div className="sd-pick" role="group" aria-label="How hard">{SPEEDS.map((s, k) => <button key={s} className="sd-chip" aria-pressed={speed === k} onClick={() => setSpeed(k)}>{s}</button>)}</div>{impactsTable}</>}
        {view === 'drops' && things.length > 0 && <><h3>Drops and drags</h3><p className="lead">Let go from 1.2 m on three grounds, and pulled along. A drag repeats the softer knock: no scrape has been recorded.</p>{dropsTable}</>}
        {view === 'steps' && !words.length && <><h3>Footsteps</h3><p className="lead">Only on the Materials page so far. In the city nobody's feet make a sound.</p>{stepsTable}</>}
        {all ? CATS.map((c) => { const r = rowsOf(c.id); return r.length ? <section key={c.id}><h3>{c.name}</h3><p className="lead">{c.say}.</p>{list(r)}</section> : null; }) : null}
        {all && !rowsOf(null).length && !(words.length && things.length) && <p className="sd-none">{words.length ? 'Nothing here has those words' : 'Nothing here'}{state ? ` is ${SAY[state].toLowerCase()}` : ''}.</p>}
        {cat && !all && <><h3>{cat.name}</h3><p className="lead">{cat.say}.</p>{rowsOf(cat.id).length ? list(rowsOf(cat.id)) : <p className="sd-none">None of these is {SAY[state!].toLowerCase()}.</p>}</>}
      </div>
      {inFoot && picked && <section className="sd-foot" aria-live="polite">
        <div><h4>{picked.title}</h4><p><span className="k">Should be: </span>{picked.should}.</p>
          {picked.left && <p><span className="k">The thing: </span>{leftSay(picked.left)}</p>}</div>
        <div>{picked.heard.length ? <><div className="sd-time">{picked.heard.map((h, i) => { const s = H.sets[h[1]].id, k = SETS[s][h[3] & 1 ? 'hard' : 'soft']; return <i key={i} style={{ left: `calc(8px + ${((h[0] - picked.heard[0][0]) / span) * 92}%)`, height: `${8 + 50 * Math.sqrt(h[2] / 1000)}px`, background: COLOUR[k] }} />; })}<span>{(span / 1000).toFixed(1)} s</span></div>
          <div className="sd-keys">{[...new Set(picked.heard.map((h) => h[1]))].map((s) => { const set = H.sets[s], hard = picked.heard.some((h) => h[1] === s && h[3] & 1), k = SETS[set.id][hard ? 'hard' : 'soft']; return <span key={s}><Dot s={k} />{set.name}{k === 'standin' ? `: ${SETS[set.id].is}` : ''}</span>; })}</div></> : <p>Nothing is heard.</p>}</div>
        <div>{picked.heard.length > 0 && <Marks id={picked.id} />}</div>
      </section>}
    </main>
  </>;
}

/** grounds whose steps are heard by another ground's recording */
const BORROWS = new Set(['gravel', 'steel', 'wood']);
const STEP: Record<string, string> = { concrete: 'A hard, dry tap and a scuff', ceramic: 'A sharp tap that rings a little in the room', terrazzo: 'A clean hard tap', roofing: 'A boom that flexes under each foot', wood: 'A hollow knock, a creak now and then',
  steel: 'A ring, as on a footbridge\'s stairs', ground: 'A dull pad with grit in it', asphalt: 'A dry tap, rougher than concrete', gravel: 'A crunch', sand: 'A soft push, nearly nothing', mud: 'A suck and a slap', grass: 'A light brush', water: 'A small splash each step' };
function leftSay([here, of, broke, litres, deep, mine]: Left): string {
  const o: string[] = [];
  if (broke) o.push(here ? `${broke} of ${of} part${of > 1 ? 's' : ''} broke` : 'broken to pieces');
  else o.push(here < of ? `${of - here} of ${of} parts gone` : 'holds');
  if (deep >= 1) o.push(`caved in ${deep} cm`);
  if (mine >= 1) o.push(`the vehicle's own front ${mine} cm`);
  if (litres >= 1) o.push(`${litres} litres out`);
  return `${o.join(', ')}.`;
}

createRoot(document.getElementById('sounds')!).render(<App />);
