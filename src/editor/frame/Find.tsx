// Find any tool (⌘K): every tool, every kind a tool makes and every action, by its name, its family or how it is used.
// With nothing typed it lists what was taken from here last, then the toolbox's families in their order. Letters may be
// missing or one of them wrong. The marked row says at the foot how it is used; Enter takes it. What is typed can also be
// looked for among the things to place.
import { useMemo, useState, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import type { ToolId } from '@sculptor/core/types';
import { toolBlocked } from '../toolAvailability';
import { look } from './browse';
import { can, run } from './commands';
import { bindings, shown, type Binding } from './keys';
import { KINDS, kindInfo, kindsOf } from './kinds';
import { closeModal, openWide, setFrame, useFrame, useOpenNow } from './prefs';
import { TOOLBOX, added, familyOf, toolInfo } from './tools';

export function Find() { return useOpenNow((s) => s.modal === 'find') ? <Box /> : null; }

interface Row { at: string; name: string; group: string; icon: string; key: string; off: string; hint: string }

const ICON: Record<string, string> = { save: 'check', undo: 'undo', redo: 'redo', duplicate: 'copy', delete: 'trash', list: 'fr.many', settings: 'fr.settings', assets: 'assets', sounds: 'sound', soundview: 'sound', blocks: 'blocks', isolate: 'isolate' };
/** other words people use for them */
const ALSO: Record<string, string> = {
  'tool:sculpt.raise': 'hill mountain up', 'tool:sculpt.lower': 'dig hole down', 'tool:rotate': 'rotate spin', 'tool:scale': 'scale resize bigger smaller', 'tool:move': 'translate drag', 'tool:place.signal': 'signal lights junction',
  'tool:place.streetlight': 'lamp post', 'tool:marking.draw': 'line paint zebra', 'tool:drain.draw': 'gutter', 'tool:place.fx': 'particles', 'tool:place.vegetation': 'forest trees bush', 'tool:place.plant': 'tree flower', 'tool:pavement.draw': 'sidewalk footway',
  'tool:place.powerline': 'electric cable pole', 'tool:place.rail': 'train station platform level crossing barrier signal railway track', 'tool:rail.draw': 'train track rails railway', 'tool:place.substation': 'transformer switchyard ecg gridco power station electricity', 'tool:place.text': 'name writing', 'tool:place.water': 'pond pool lagoon', delete: 'remove', settings: 'preferences options keymap shortcuts', assets: 'models library things objects', list: 'entities layers', save: 'write keep',
};

function rows(): Row[] {
  const of = (b: Binding): Row => {
    const tool = b.at.startsWith('tool:') ? b.at.slice(5) : null;
    return { at: b.at, name: b.name, group: b.group, icon: b.icon ?? ICON[b.at] ?? 'fr.dots', key: b.key, off: tool ? toolBlocked(tool as ToolId) : '', hint: tool ? toolInfo(tool).hint ?? '' : '' };
  };
  // (what the other editors' own keys do is nothing in the city)
  const all = bindings().filter((b) => b.at !== 'find' && (b.scope === 'all' || b.scope === 'world') && can(b.at)).map(of);
  const kinds = Object.keys(KINDS).flatMap((tool) => kindsOf(tool).filter(added).map((id): Row => {
    const k = kindInfo(id)!;
    return { at: `tool:${id}`, name: k.long ?? k.name, group: familyOf(id)?.family ?? 'Kinds', icon: k.icon, key: '', off: toolBlocked((KINDS[tool].act ? 'place.bridge' : tool) as ToolId), hint: toolInfo(id).hint ?? '' };
  }));
  const order = TOOLBOX.flatMap((f) => (f && typeof f !== 'string' ? [f.name] : [])), rank = (g: string) => (g === 'Tools' ? -1 : order.includes(g) ? order.indexOf(g) : 99);
  return [...all, ...kinds].map((r, i) => [r, i] as const).sort((a, b) => rank(a[0].group) - rank(b[0].group) || a[1] - b[1]).map((x) => x[0]);
}

/** one letter wrong, missing, too many or two swapped */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** how well a row answers one word (0: best), or none */
function score(r: Row, w: string): number | null {
  const name = r.name.toLowerCase(), at = name.indexOf(w), parts = name.split(/[\s/-]+/);
  if (name === w) return 0;
  if (at === 0) return 1;
  if (parts.some((p) => p.startsWith(w))) return 2;
  const also = `${ALSO[r.at] ?? ''} ${r.group}`.toLowerCase().split(/\s+/);
  if (also.some((p) => p.startsWith(w))) return 3;
  if (at > 0) return 4;
  // (a letter wrong, in a word long enough to tell; the last word may still be being typed)
  if (w.length > 3 && [...parts, ...also].some((p) => p.length > 3 && (near(w, p) || near(w, p.slice(0, w.length))))) return 5;
  if (w.length > 2 && ` ${r.hint.toLowerCase()}`.includes(` ${w}`)) return 7;
  return null;
}

/** a name with what was typed made bold */
function named(name: string, words: string[]): ReactNode {
  const w = words.find((x) => name.toLowerCase().includes(x));
  if (!w) return name;
  const i = name.toLowerCase().indexOf(w);
  return <>{name.slice(0, i)}<b>{name.slice(i, i + w.length)}</b>{name.slice(i + w.length)}</>;
}

function Box() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0);
  const all = useMemo(rows, []), last = useFrame.getState().found;
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const sections = useMemo((): [string, Row[]][] => {
    if (!words.length) {
      const lately = last.flatMap((x) => all.filter((r) => r.at === x)).slice(0, 5), groups = [...new Set(all.map((r) => r.group))];
      return [...(lately.length ? [['Used lately', lately] as [string, Row[]]] : []), ...groups.map((g): [string, Row[]] => [g, all.filter((r) => r.group === g)])];
    }
    const hits = all.flatMap((r) => { let sum = 0; for (const w of words) { const s = score(r, w); if (s === null) return []; sum += s; } return [[r, sum + (r.off ? 20 : 0)] as const]; });
    return [['', hits.sort((a, b) => a[1] - b[1] || a[0].name.length - b[0].name.length).map((h) => h[0]).slice(0, 40)]];
  }, [q, all]);
  const list = sections.flatMap((s) => s[1]), more = words.length > 0, n = list.length + (more ? 1 : 0), now = list[at];
  const go = (i: number) => {
    if (more && i === list.length) { closeModal(); openWide('assets'); look('assets', { q: q.trim(), cat: 'All' }); return; }
    const r = list[i];
    if (!r || r.off) return;
    setFrame({ found: [r.at, ...last.filter((x) => x !== r.at)].slice(0, 8) });
    closeModal(); run(r.at);
  };
  const row = (i: number, r: Row | null) => (
    <button key={`${i}${r?.at}`} id={`fnd${i}`} type="button" role="option" tabIndex={-1} aria-selected={i === at} className={`${i === at ? 'on' : ''} ${r?.off ? 'off' : ''}`}
      ref={i === at ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onPointerMove={() => { if (at !== i) setAt(i); }} onClick={() => go(i)}>
      <Icon name={r ? r.icon : 'fr.search'} /><span>{r ? named(r.name, words) : <>Look for “{q.trim()}” in Assets</>}</span>{r && more && <em>{r.group}</em>}{r?.key && <kbd>{shown(r.key)}</kbd>}
    </button>
  );
  let i = 0;
  return (
    <div className="fr-veil top" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className="fr-fnd" role="dialog" aria-modal="true" aria-label="Find any tool">
        <label><Icon name="fr.search" size={17} />
          <input autoFocus value={q} placeholder="Find any tool" aria-label="Find any tool" role="combobox" aria-expanded="true" aria-controls="fndlist" aria-activedescendant={n ? `fnd${at}` : undefined} spellCheck={false}
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              const to = { ArrowDown: at + 1 < n ? at + 1 : 0, ArrowUp: at > 0 ? at - 1 : n - 1, PageDown: Math.min(n - 1, at + 9), PageUp: Math.max(0, at - 9) }[e.key];
              if (to !== undefined) { e.preventDefault(); setAt(Math.max(0, to)); }
              else if (e.key === 'Escape') { e.stopPropagation(); if (q) { setQ(''); setAt(0); } else closeModal(); }
              else if (e.key === 'Enter') { e.preventDefault(); go(at); }
              else if (e.key === 'Tab') e.preventDefault();
            }} />
          {q && <button type="button" className="fr-ib" tabIndex={-1} aria-label="Clear" onClick={() => { setQ(''); setAt(0); }}><Icon name="x" size={13} /></button>}
        </label>
        <div className="fr-hits su-thin" role="listbox" id="fndlist" aria-label="Tools">
          {sections.map(([name, l]) => <section key={name}>{name && <h6>{name}</h6>}{l.map((r) => row(i++, r))}</section>)}
          {more && !list.length && <p>No tool by that name.</p>}
          {more && row(list.length, null)}
        </div>
        <footer><span>{now ? (now.off ? `Not available: ${now.off}` : now.hint) : ''}</span><kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> use <kbd>esc</kbd> {q ? 'clear' : 'close'}</footer>
      </div>
    </div>
  );
}
