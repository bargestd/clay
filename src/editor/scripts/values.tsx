// What the scripts that play hold, and how long each takes, looked at: the Values and Time tabs of the Scripts window, the eye under the code,
// and the same list under Properties. A list asks while it can be seen and at no other time; the scripts are measured only while Time is.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { isBuilt, langName } from '../../script/files';
import type { CodeProps } from '../code/Code';
import { drawn } from '../frame/drawn';
import { openFile, running, useScripts } from './play';
import type { Cost } from './watched';

const KEY = 'clay.values', Eye = drawn(['M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z', 'M12 9.3a2.700 2.700 0 1 0 0 5.400a2.700 2.700 0 0 0 0-5.400z']);
const kept = (): boolean => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
/** whether values stand beside the code, and whose are looked at when nothing picked has the script */
const useLook = create<{ on: boolean; key: string }>(() => ({ on: kept(), key: '' }));
const look = (on: boolean): void => { useLook.setState({ on }); try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ } };

const seen = (e: Element | null): boolean => !!e && !document.hidden && e.checkVisibility({ visibilityProperty: true });
/** again and again while it plays and `at` can be seen; `gone`: when it no longer can be */
function useWhile(at: RefObject<Element | null>, ms: number, f: () => void, gone?: () => void): void {
  const playing = useScripts((s) => s.playing), now = useRef({ f, gone }); now.current = { f, gone };
  useEffect(() => {
    if (!playing) return;
    let was = false;
    const tick = (): void => { const is = seen(at.current); if (is) now.current.f(); else if (was) now.current.gone?.(); was = is; }, t = setInterval(tick, ms);
    tick();
    return () => { clearInterval(t); now.current.gone?.(); };
  }, [playing, ms, at]);
}

/** those a file runs on, and the one that is looked at: the picked thing's, or the one chosen here, or the first */
function useWhose(file: string): { all: ReturnType<NonNullable<ReturnType<typeof running>>['on']>; key: string } {
  const picked = useEditor((s) => s.selectedIds[0] ?? ''), key = useLook((s) => s.key), n = useScripts((s) => s.running), t = useScripts((s) => s.n), playing = useScripts((s) => s.playing), id = picked.replace(/^asset:/, '');
  return useMemo(() => { const all = (playing && file && running()?.on(file)) || []; return { all, key: (all.find((x) => x.key === key) ?? all.find((x) => x.thing === id) ?? all[0])?.key ?? '' }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [file, id, key, n, t, playing]);
}
// (another thing picked: it is what is looked at, over what was chosen here before)
useEditor.subscribe((s, was) => { if (s.selectedIds !== was.selectedIds && useLook.getState().key) useLook.setState({ key: '' }); });

function Whose({ all, value }: { all: { key: string; what: string }[]; value: string }) {
  const named = all.map((x, i) => { const same = all.filter((y) => y.what === x.what); return { key: x.key, name: same.length > 1 ? `${x.what} ${same.indexOf(x) + 1}` : all[i].what }; });
  return <select className="ck-scheme" aria-label="Whose values" title="Whose values are shown. Picking a thing does the same" value={value} onChange={(e) => useLook.setState({ key: e.target.value })}>{named.slice(0, 400).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>;
}
/** under the code: whether values are shown beside it, and whose */
export function LiveFoot({ file }: { file: string }) {
  const { all, key } = useWhose(file), on = useLook((s) => s.on);
  if (!all.length || isBuilt(file)) return null;
  return <><button type="button" className={`sc-eye${on ? ' on' : ''}`} aria-pressed={on} aria-label="Values beside the code" title={on ? 'Leave the values out' : 'Show what it holds beside the code'} onClick={() => look(!on)}><Eye size={15} /></button>{on && <Whose all={all} value={key} />}</>;
}
/** for the code box: what a line sets, as it is now */
export function useLive(file: string): CodeProps['live'] {
  const { all, key } = useWhose(file), on = useLook((s) => s.on) && !isBuilt(file), name = all.find((x) => x.key === key)?.name;
  return useMemo(() => (on && key ? { name, of: (path: string[]) => running()?.at(key, path) ?? null } : null), [on, key, name]);
}

type Shown = { own: [string, string][]; none?: boolean; thing: [string, string][] };
/** how one that is built comes to say what it holds: by its language. (A key is the thing, the file, and more) */
function unsaid(key: string): string {
  const file = /\S+\.(rs|zig|cpp)(?= )/.exec(key)?.[0] ?? '', l = langName(file);
  return l === 'Rust' ? 'Write #[derive(Debug)] over its struct and save it, and what it holds shows here.' : l === 'C++' ? 'Name the fields that are to show here at the end of the file, as in CLAY_SCRIPT(Spin, turned, speed);' : l === 'Zig' ? 'Save it once more, and what it holds shows here.' : 'It holds nothing of its own.';
}
/** what one holds, a line each */
export function ValuesOf({ of, place = true }: { of: string; place?: boolean }) {
  const at = useRef<HTMLDivElement>(null), [v, setV] = useState<Shown | null>(null);
  useWhile(at, 200, () => { const n = running()?.values(of) ?? null; setV((o) => (JSON.stringify(o) === JSON.stringify(n) ? o : n)); });
  const rows = (l: [string, string][]) => l.map(([k, x]) => <div key={k}><span>{k}</span><b title={x}>{x}</b></div>);
  return (
    <div className="sc-vals" ref={at}>
      {v && rows(v.own)}
      {v && !v.own.length && <p className="hint">{v.none ? unsaid(of) : 'It holds nothing of its own. What a script sets with this.name shows here.'}</p>}
      {place && !!v?.thing.length && <><h4>The thing</h4>{rows(v.thing)}</>}
    </div>
  );
}
/** under Properties, for a script of the picked thing */
export function ValuesHere({ file, thing, nth }: { file: string; thing: string; nth: number }) {
  const n = useScripts((s) => s.running), t = useScripts((s) => s.n), key = useMemo(() => running()?.on(file).filter((x) => x.thing === thing)[nth]?.key, [file, thing, nth, n, t]);
  return key ? <ValuesOf of={key} place={false} /> : null;
}
export function Values({ file }: { file: string }) {
  const { all, key } = useWhose(file), playing = useScripts((s) => s.playing);
  if (!key) return <p className="hint sc-none">{playing ? (file ? 'Nothing that plays has this script.' : 'Pick a script in the list.') : 'While it plays, what the script holds shows here.'}</p>;
  return <div className="sc-side su-thin"><label className="sc-whose"><span>On</span><Whose all={all} value={key} /></label><ValuesOf key={key} of={key} /></div>;
}

/** a frame at 120 a second; from here on a script is slow, and from here on too slow */
const FRAME = 1000 / 120, SLOW = 1, TOO = 3;
export function Times() {
  const at = useRef<HTMLDivElement>(null), [l, setL] = useState<Cost[]>([]), playing = useScripts((s) => s.playing);
  useWhile(at, 500, () => { const r = running(); if (!r) return; r.measure(true); const n = r.costs(); if (n) setL(n); }, () => { running()?.measure(false); setL([]); });
  const all = l.reduce((a, x) => a + x.ms, 0), ms = (v: number): string => v.toFixed(v < 9.995 ? 2 : 1);
  return (
    <div className="sc-side su-thin" ref={at}>
      {!playing ? <p className="hint">While it plays, how long each script takes in a frame shows here.</p> : !l.length ? <p className="hint">Measuring.</p> : (
        <div className="sc-times" role="table" aria-label="How long each script takes in a frame">
          <div className="hd" role="row"><span role="columnheader">ms a frame</span><i role="columnheader">usual</i><i role="columnheader">most</i></div>
          {l.map((x) => (
            <button type="button" role="row" key={x.file} className={x.ms >= TOO ? 'too' : x.ms >= SLOW ? 'slow' : ''} onClick={() => void openFile(x.file)} title={x.ms >= SLOW ? 'Slow: it takes a good part of each frame' : undefined}>
              <span role="cell">{x.file.replace(/\.js$/, '')}<small>{x.on > 1 ? `on ${x.on}` : ''}</small></span><i role="cell">{ms(x.ms)}</i><i role="cell">{ms(x.worst)}</i>
              <em style={{ width: `${Math.min(100, (x.ms / FRAME) * 100)}%` }} />
            </button>
          ))}
          <div className="all" role="row"><span role="cell">All of them</span><i role="cell">{ms(all)}</i><i role="cell" /></div>
          <p className="hint">A whole frame is {FRAME.toFixed(1)} ms at 120 a second, for the scripts and all else.</p>
        </div>
      )}
    </div>
  );
}
