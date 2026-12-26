// The keymap in Settings, as the drawing has it (docs/editor/img/design-keymap.jpg): the set the keys start from, one
// editor at a time, a keyboard with the taken keys lit (click one to see what it does), and every action with its key.
// Click an action's key and press the new one. Every key set here is this browser's; Export carries them to another.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { FIXED } from './keyTable';
import { SCOPES, bindings, clash, comboOf, firstKey, keysFile, near, readKeysFile, resetKeys, setKey, setPreset, shown, useKeys, type Binding, type Preset, type Scope } from './keys';
import { scopeNow } from './docKeys';

type Place = Exclude<Scope, 'all'>;
const KEYS = ['` 1 2 3 4 5 6 7 8 9 0 − = Del', '⇥ Q W E R T Y U I O P [ ] \\', "A S D F G H J K L ; ' ↵", 'Z X C V B N M , . / Space'].map((r) => r.split(' '));
const INDENT = [0, 0, 14, 30];
const LAYERS: [string, string][] = [['', 'Alone'], ['⇧', '⇧'], ['⌘', '⌘'], ['⇧⌘', '⇧⌘'], ['⌥', '⌥']];
const words = (b: Binding) => `${b.name} ${b.group} ${b.scope === 'all' ? 'Everywhere' : SCOPES[b.scope]} ${shown(b.key)}`.toLowerCase();
/** the actions a search finds, by name, group, editor or key */
export const keysFound = (q: string): Binding[] => bindings().filter((b) => words(b).includes(q));

/** a key as its caps, a modifier each its own */
function Caps({ k }: { k: string }) {
  return k ? <>{(k.match(/[⌥⇧⌘]|[^⌥⇧⌘]+/g) ?? []).map((c, i) => <kbd key={i}>{shown(c).replace(/(.)\+$/, '$1')}</kbd>)}</> : <i>None</i>;
}

function download(name: string, text: string): void {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Want { at: string; key: string; why?: string; with: Binding[] }

export function Keymap({ q }: { q: string }) {
  const set = useKeys((s) => s.set), preset = useKeys((s) => s.preset);
  const [at, setAt] = useState<Place>(() => { const s = scopeNow(); return s === 'all' ? 'world' : s; });
  const [layer, setLayer] = useState(''), [only, setOnly] = useState<string | null>(null);
  const [rec, setRec] = useState<string | null>(null), [want, setWant] = useState<Want | null>(null), [bad, setBad] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  // (the press is taken before anything else hears it, the editor's own keys included)
  useEffect(() => {
    if (!rec) return;
    const down = (e: KeyboardEvent) => {
      const k = comboOf(e);
      e.preventDefault(); e.stopImmediatePropagation();
      if (!k) return;
      setRec(null);
      if (k === 'Esc') return;
      if (k === 'Del' && rec !== 'delete') { setKey(rec, ''); return; }
      const c = clash(rec, k);
      if (c.why || c.with.length) setWant({ at: rec, key: k, ...c }); else setKey(rec, k);
    };
    // (a click anywhere else gives it up)
    const away = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.fr-kc.rec')) setRec(null); };
    addEventListener('keydown', down, true);
    addEventListener('pointerdown', away, true);
    return () => { removeEventListener('keydown', down, true); removeEventListener('pointerdown', away, true); };
  }, [rec]);

  const back = (b: Binding) => {
    const k = firstKey(b.at), c = k ? clash(b.at, k) : { with: [] };
    // (what it came with is never refused, only taken back from what has it now)
    if (c.with.length) setWant({ at: b.at, key: k, with: c.with }); else { setKey(b.at, k); setWant(null); }
  };
  const w = q.toLowerCase().trim(), here = bindings().filter((b) => near(b.scope, at));
  const fixed = [...FIXED[at], ...FIXED.all], list = w ? keysFound(w) : here.filter((b) => !only || b.key === only);
  const title = (b: Binding) => { const s = b.scope === 'all' ? 'Everywhere' : SCOPES[b.scope]; return (w || b.scope === 'all') && s !== b.group ? `${s} › ${b.group}` : b.group; };
  const groups = new Map<string, Binding[]>();
  for (const b of list) { const t = title(b); groups.set(t, [...(groups.get(t) ?? []), b]); }
  const used = new Map<string, string[]>();
  if (!w) {
    for (const b of here) if (b.key) used.set(b.key, [...(used.get(b.key) ?? []), b.name]);
    for (const [name, ks] of fixed) for (const k of ks) used.set(k, [...(used.get(k) ?? []), name]);
  }
  const fixedHere = w ? [] : fixed.filter(([, ks]) => !only || ks.includes(only)), n = Object.keys(set).length;
  const go = (s: Place) => { setAt(s); setOnly(null); setRec(null); setWant(null); };

  const row = (b: Binding) => {
    const no = want?.at === b.at ? want : null, on = rec === b.at;
    return (
      <div key={b.at} className={`fr-kr ${no ? 'bad' : ''}`} data-at={b.at}>
        {b.icon ? <Icon name={b.icon} /> : <i className="fr-kn0" />}<span>{b.name}</span>
        {set[b.at] !== undefined && <button type="button" className="fr-ib" title={`Back to ${shown(firstKey(b.at)) || 'no key'}`} aria-label={`Put ${b.name}'s key back`} onClick={() => back(b)}><Icon name="undo" size={13} /></button>}
        <button type="button" className={`fr-kc ${on ? 'rec' : ''}`} title={on ? 'Del: no key. Esc: leave it' : 'Click, then press the keys'} aria-label={`${b.name}: ${shown(b.key) || 'no key'}`}
          onClick={() => { setWant(null); setRec(on ? null : b.at); }}>{on ? 'Press keys…' : <Caps k={no ? no.key : b.key} />}</button>
        {no && (
          <p className="fr-kn" role="alert">{no.why ? `${no.why}. Press something else.` : `${shown(no.key)} belongs to ${no.with.map((x) => `“${x.name}”`).join(' and ')}.`}<span className="fr-sp" />
            {no.why ? <button type="button" className="fr-bt" onClick={() => { setWant(null); setRec(b.at); }}>Try again</button>
              : <button type="button" className="fr-bt" onClick={() => { setKey(no.at, no.key, no.with.map((x) => x.at)); setWant(null); }}>Give it to this one</button>}
            <button type="button" className="fr-bt" onClick={() => setWant(null)}>Leave it</button></p>
        )}
      </div>
    );
  };

  return (
    <div className="fr-keys">
      {!w && <>
        <div className="fr-kt">
          <span className="fr-ksel"><select value={preset} aria-label="Start from" title="The keys the editors start from. What you set yourself stays" onChange={(e) => { setPreset(e.target.value as Preset); setWant(null); setOnly(null); }}>
            <option value="clay">Clay</option><option value="blender">Blender</option></select><Icon name="chevronDown" size={12} /></span>
          <span className="fr-t3">{n ? `${n} changed` : 'As it came'}</span><span className="fr-sp" />
          <button type="button" className="fr-bt" disabled={!n} onClick={() => { resetKeys(); setWant(null); }}>Reset all</button>
          <button type="button" className="fr-bt" onClick={() => file.current?.click()}>Import…</button>
          <button type="button" className="fr-bt" onClick={() => download('clay-keymap.json', keysFile())}>Export</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void f.text().then((t) => { setBad(readKeysFile(t)); setWant(null); });
          }} />
        </div>
        {bad && <p className="fr-kn" role="alert">{bad}.</p>}
        <span className="fr-seg fr-kws" role="radiogroup" aria-label="Which editor">{(Object.entries(SCOPES) as [Place, string][]).map(([k, v]) =>
          <button key={k} type="button" role="radio" aria-checked={k === at} className={k === at ? 'on' : ''} onClick={() => go(k)}>{v}</button>)}</span>
        <div className="fr-kbd">
          <div className="fr-kly"><span className="fr-t3">{only ? `${shown(only)} is picked. Click it again to see every action` : 'Lit keys are taken. Click one to see what it does'}</span><span className="fr-sp" />
            <span className="fr-seg" role="radiogroup" aria-label="With these held">{LAYERS.map(([k, v]) => <button key={k} type="button" role="radio" aria-checked={k === layer} className={k === layer ? 'on' : ''} onClick={() => { setLayer(k); setOnly(null); }}>{k ? shown(k).replace(/\+$/, '') : v}</button>)}</span></div>
          {KEYS.map((r, i) => (
            <div key={i} className="fr-kbr" style={{ paddingLeft: INDENT[i] }}>{r.map((c) => {
              // (Shift with a sign is another sign, not a key of its own: ./keys.ts comboOf)
              const k = layer + c, u = used.get(k);
              return <button key={c} type="button" className={`${u ? 'u' : ''} ${only === k ? 'on' : ''} ${c.length > 1 ? 'w' : ''}`} aria-pressed={only === k} title={u ? u.join(', ') : 'Free'} onClick={() => setOnly(only === k ? null : k)}>{c}</button>;
            })}</div>
          ))}
        </div>
      </>}
      {[...groups].map(([t, bs]) => <div key={t} className="fr-kg"><h4>{t}</h4>{bs.map(row)}</div>)}
      {fixedHere.length > 0 && <div className="fr-kg"><h4>These stay as they are</h4>{fixedHere.map(([name, ks]) => (
        <div key={name} className="fr-kr fixed"><i className="fr-kn0" /><span>{name}</span><span className="fr-kc">{ks.map((k) => <Caps key={k} k={k} />)}</span></div>))}</div>}
      {!list.length && !fixedHere.length && !w && <p className="fr-t3 fr-kfree">{only ? `${shown(only)} is free.` : 'Nothing here yet.'}</p>}
    </div>
  );
}
