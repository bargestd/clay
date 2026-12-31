// Who is in a project that is open together, at the right end of the top bar, and the panel under Share: the people and inviting one, the
// blocks and who holds them, what waits for a yes and what was refused, and what happened (docs/research/studio D3; ./room.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { project } from '../../data/project';
import { blocksOf, FLOOR } from '../../render/floor';
import { saveAll } from '../actions';
import { NO_HOLD } from '../../platform/bar';
import { host } from '../host';
import { menuAt } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { colourOf, goTo, letters, startOver } from './over';
import { again, ask, join, myRole, nameOf, sayNo, thingOf, useRoom, type Draft, type Note, type Person, type Role } from './room';
import './live.css';

const TABS = ['People', 'Blocks', 'Waiting', 'History', 'Backups'] as const, ALONE: readonly Tab[] = ['People', 'Backups'];
type Tab = 'People' | 'Blocks' | 'Waiting' | 'History' | 'Backups';
const ROLES = { viewer: 'Viewer', builder: 'Builder', admin: 'Admin', owner: 'Owner' } as const, RANK = { viewer: 0, builder: 1, admin: 2, owner: 3 } as const;
/** what somebody of this role may make another */
const mayGive = (r: Role) => (Object.keys(ROLES) as Role[]).filter((k) => RANK[k] < 2 || r === 'owner').map((k) => <option key={k} value={k}>{ROLES[k]}</option>);
const ago = (t: number): string => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const who = (id: string | null): string => { const n = nameOf(id); return n[0].toUpperCase() + n.slice(1); };
/** done, or said why not */
const go = (p: Promise<unknown>): Promise<boolean> => p.then(() => true, (e: unknown) => { const t = e instanceof Error ? e.message : String(e); useEditor.getState().setStatus(t[0].toUpperCase() + t.slice(1)); return false; });

const Face = ({ p, click }: { p: Person; click?: () => void }) => (
  <button type="button" className={`lv-face ${p.here ? '' : 'off'}`} style={{ '--who': colourOf(p.id) } as React.CSSProperties} aria-label={`${p.name}${click ? ': go to where they are' : ''}`} onClick={click} title={p.name}>{letters(p)}</button>);

function People() {
  const s = useRoom(), role = myRole(), [name, setName] = useState(''), [as, setAs] = useState<Role>('builder'), [link, setLink] = useState<{ name: string; address: string; google?: boolean } | null>(null), [busy, setBusy] = useState(false);
  const mine = s.people[s.me], [own, setOwn] = useState<string | null>(null);
  // (nobody changes or takes out their equals, but for whoever is at the machine itself)
  const over = (p: Person) => p.id !== s.me && p.id !== 'owner' && RANK[role] >= 2 && (RANK[p.role] < RANK[role] || s.me === 'owner');
  // (an address of theirs, or a company's: they sign in with Google. Else a key goes to them)
  const google = name.includes('@'), company = name.trim().startsWith('@');
  const invite = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    await go((async () => { if (!useRoom.getState().on) await join(); const n = name.trim(), r = await ask<{ address: string }>('invite', google ? { name: n.slice(0, 40), mail: n, role: as } : { name: n, role: as }); setLink({ name: company ? `anyone at ${n.slice(1)}` : n, address: r.address, google }); setName(''); })());
    setBusy(false);
  };
  const rename = () => { const n = own?.trim(); setOwn(null); if (n && n !== mine?.name) void go(ask('name', { name: n }).then(() => localStorage.setItem('clay.name', n))); };
  return <>
    {!s.on && <p>Only you are in this project. Invite somebody, and from then on it is saved as you both work.</p>}
    {(!s.on || s.me === 'owner') && <><Reach /><Google /></>}
    {RANK[role] >= 2 && <form className="lv-form" onSubmit={(e) => { e.preventDefault(); void invite(); }}>
      <input value={name} maxLength={40} placeholder="Name, address or @company" aria-label="Name of who to invite" onChange={(e) => setName(e.target.value)} />
      <select value={as} aria-label="What they may do" onChange={(e) => setAs(e.target.value as typeof as)}>{mayGive(role)}</select>
      <button type="submit" className="fr-go" disabled={!name.trim() || busy}>Invite</button>
    </form>}
    {google && <p>{company ? `Whoever signs in with a Google account of ${name.trim().slice(1) || 'that company'} comes in` : 'They come in by signing in with that Google account'}: nothing secret is sent to them.</p>}
    {link && <div className="lv-link"><p>{link.google ? `Send this to ${link.name}. They sign in with Google${link.address.startsWith('clay:') ? ', after pasting it where Clay lists their projects' : ''}. It lets nobody else in.` : <>The way in for {link.name}. It is shown this once: whoever has it comes in as {link.name}.{link.address.startsWith('clay:') ? ' They paste it where Clay lists their projects.' : ''}</>}</p>
      <div className="lv-form"><input readOnly value={link.address} aria-label="Invitation" onFocus={(e) => e.target.select()} />
        <button type="button" className="fr-go" onClick={() => void go(navigator.clipboard.writeText(link.address).then(() => useEditor.getState().setStatus('Copied')))}>Copy</button></div></div>}
    {s.on && Object.values(s.people).sort((a, b) => Number(b.here) - Number(a.here) || a.name.localeCompare(b.name)).map((p) => (
      <div key={p.id} className="lv-row" data-person={p.name}>
        <Face p={p} click={s.at[p.id] ? () => goTo(p.id) : undefined} />
        {p.id === s.me ? <input value={own ?? p.name} maxLength={40} aria-label="Your name" onChange={(e) => setOwn(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          : <span>{p.name}</span>}
        <small>{p.id === s.me ? 'you' : p.id.startsWith('at-') ? 'the company' : p.here ? 'here' : ago(p.seen)}{over(p) ? '' : ` · ${ROLES[p.role]}`}</small>
        {over(p) && <select value={p.role} aria-label={`What ${p.name} may do`} onChange={(e) => void go(ask('role', { id: p.id, role: e.target.value }))}>{mayGive(role)}</select>}
        {over(p) && <Sure label="Take out" again="Take out for good" run={() => void go(ask('expel', { id: p.id }))} />}
      </div>))}
  </>;
}
/** the switch of whoever is at the machine the project is on: that machine reached from others, by who is invited */
function Reach() {
  const [s, setS] = useState<{ on: boolean; at: string } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { void fetch('/__share').then(async (r) => { if (r.ok) setS(await r.json() as { on: boolean; at: string }); }).catch(() => {}); }, []);
  if (!s) return null;
  const turn = async () => {
    setBusy(true);
    await go(fetch('/__share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: !s.on }) }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); setS(await r.json() as { on: boolean; at: string }); }));
    setBusy(false);
  };
  return <div className="lv-row two lv-reach"><span>Other machines<small>{s.on ? `Whoever you invite reaches this one at ${s.at}, encrypted. Turn it off and they are cut off` : 'Off: an invitation opens on this machine only. Turn it on before you invite'}</small></span>
    <button type="button" role="switch" aria-checked={s.on} aria-label="Reached from other machines" className={`fr-sw ${s.on ? 'on' : ''}`} disabled={busy} onClick={() => void turn()}><i /></button></div>;
}
/** the company's own client at Google, once: then people are invited by their address (wasm/clay-host google.rs) */
function Google() {
  const [s, setS] = useState<{ client: string; back: string } | null>(null), [open, setOpen] = useState(false), [id, setId] = useState(''), [secret, setSecret] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { void fetch('/__google').then(async (r) => { if (r.ok) setS(await r.json() as { client: string; back: string }); }).catch(() => {}); }, []);
  if (!s) return null;
  const put = async (o: { id: string; secret: string }) => {
    setBusy(true);
    if (await go(fetch('/__google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); setS(await r.json() as { client: string; back: string }); }))) { setOpen(false); setId(''); setSecret(''); }
    setBusy(false);
  };
  return <>
    <div className="lv-row two lv-reach"><span>Sign in with Google<small>{s.client ? 'Set up: invite people by their Google address, or a whole company as @company.com' : 'Not set up. With it you invite people by their address, and send no keys'}</small></span>
      {s.client ? <Sure label="Remove" again="Remove it" run={() => void put({ id: '', secret: '' })} /> : <button type="button" className="en-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Set up</button>}</div>
    {open && !s.client && <form className="lv-google" onSubmit={(e) => { e.preventDefault(); void put({ id, secret }); }}>
      <p>In your company’s project at console.cloud.google.com, under Google Auth Platform, Clients, create a client of the type {s.back ? <>Web application, with this redirect address: <b>{s.back}</b></> : <>Desktop app</>}. Copy its ID and secret here. The secret stays on this machine.</p>
      <input value={id} placeholder="Client ID" aria-label="Client ID" autoComplete="off" spellCheck={false} onChange={(e) => setId(e.target.value)} />
      <div className="lv-form"><input type="password" value={secret} placeholder="Client secret" aria-label="Client secret" autoComplete="off" onChange={(e) => setSecret(e.target.value)} />
        <button type="submit" className="fr-go" disabled={!id.trim() || busy}>Keep</button></div>
    </form>}
  </>;
}
function Sure({ label, again: twice, run }: { label: string; again: string; run: () => void }) {
  const [sure, setSure] = useState(false);
  return <button type="button" className="en-btn danger" onBlur={() => setSure(false)} onClick={() => { if (sure) { setSure(false); run(); } else setSure(true); }}>{sure ? twice : label}</button>;
}

/** what may be done with something held, or free */
function heldMenu(key: string): MenuItem[] {
  const s = useRoom.getState(), c = s.claims[key], admin = RANK[myRole()] >= 2, act = (id: string, label: string, icon: string, op: string, more: object = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, icon, run: () => void go(ask(op, { key, keys: [key], ...more })) });
  if (!c?.holder) return [act('take', 'Claim it', 'plus', 'claim')];
  const mine = c.holder === s.me, p = s.people[c.holder], long = !p || (!p.here && Date.now() - p.seen >= 30 * 60000);
  const l: MenuItem[] = [];
  if (mine || admin) l.push(act('free', mine ? 'Let go of it' : `Take it from ${p?.name ?? 'them'}`, 'x', 'release'));
  else if (long) l.push(act('take', `Claim it: ${p?.name ?? 'they'} left ${p ? ago(p.seen) : ''}`, 'plus', 'claim'));
  if (mine || admin) for (const q of Object.values(s.people)) if (q.id !== c.holder && q.role !== 'viewer' && !q.id.startsWith('at-')) l.push(act(`to-${q.id}`, `Give it to ${q.id === s.me ? 'yourself' : q.name}`, 'fr.next', 'hand', { to: q.id }));
  return l.length ? l : [{ id: 'none', kind: MENU_ITEM.ACTION, label: `${who(c.holder)} has it`, icon: 'fr.block', disabled: 'Ask them for it', run: () => {} }];
}
function Blocks() {
  const s = useRoom(), floor = useEditor((e) => String(e.entities.floor?.data.blocks ?? FLOOR.blocks)), f = host().frame, mx = (f.chunksX - 1) / 2, my = (f.chunksY - 1) / 2;
  // (the floor's, and any held off it)
  const l = [...blocksOf(floor), ...Object.values(s.claims).filter((c) => c.holder && c.key.startsWith('block:')).map((c) => { const [i, j] = c.key.slice(6).split(',').map(Number); return [i - mx, j - my] as [number, number]; })], xs = l.map((k) => k[0]), ys = l.map((k) => k[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), there = new Set(l.map((k) => k.join()));
  const open = (key: string) => (e: React.MouseEvent) => menuAt([{ id: 'held', label: thingOf(key)[0].toUpperCase() + thingOf(key).slice(1), items: heldMenu(key) }], { x: e.clientX, y: e.clientY });
  const other = Object.values(s.claims).filter((c) => c.holder && !c.key.startsWith('block:'));
  const cells = [];
  for (let j = y1; j >= y0; j--) for (let i = x0; i <= x1; i++) {
    const key = `block:${i + mx},${j + my}`, h = s.claims[key]?.holder, p = h ? s.people[h] : undefined;
    cells.push(there.has(`${i},${j}`) ? <button key={key} type="button" className={h ? 'held' : ''} data-block-key={key} style={h ? { '--who': colourOf(h) } as React.CSSProperties : undefined} aria-label={`${thingOf(key)}: ${h ? `${nameOf(h)} ${h === s.me ? 'have' : 'has'} it` : 'free'}`} title={h ? who(h) : 'Free'} onClick={open(key)}>{p ? letters(p) : ''}</button> : <i key={key} />);
  }
  return <>
    <p>The first to change something in a block holds it, until they let it go. Others wait, or ask.</p>
    <div className="lv-map" style={{ gridTemplateColumns: `repeat(${x1 - x0 + 1}, 30px)` }}>{cells}</div>
    {other.length > 0 && <h6>Held by itself</h6>}
    {other.map((c) => <div key={c.key} className="lv-row"><span>{thingOf(c.key)}</span><small>{who(c.holder)}</small><button type="button" className="en-btn" aria-label={`What to do with ${thingOf(c.key)}`} onClick={open(c.key)}>Change</button></div>)}
  </>;
}
function Waiting() {
  const s = useRoom(), [drafts, setDrafts] = useState<Draft[] | null>(null);
  const read = useCallback(() => { void ask<Draft[]>('drafts').then(setDrafts).catch(() => setDrafts([])); }, []);
  useEffect(() => { read(); useRoom.setState({ refused: 0 }); }, [read, s.refused, s.waiting]);
  const things = (l: Draft['changes']) => `${l.length} change${l.length === 1 ? '' : 's'}`;
  return <>
    {!s.waiting.length && drafts?.length === 0 && <p>Nothing waits. What goes into a block somebody else holds waits here for their yes, and an edit that was refused is kept here.</p>}
    {s.waiting.length > 0 && <h6>For a yes</h6>}
    {s.waiting.map((w) => { const ours = w.waits.includes(s.me), mine = w.by === s.me; return (
      <div key={w.id} className="lv-row two"><span>{who(w.by)}: {w.label || 'an edit'}<small>{things(w.changes)} · for {w.waits.map(nameOf).join(', ')}</small></span>
        {ours && <button type="button" className="en-btn" onClick={() => void go(ask('answer', { id: w.id, yes: true }))}>Yes</button>}
        {(ours || mine) && <button type="button" className="en-btn" onClick={() => void go(ask('answer', { id: w.id, yes: false }))}>{mine ? 'Call back' : 'Send back'}</button>}</div>); })}
    {!!drafts?.length && <h6>Yours, refused</h6>}
    {drafts?.map((d) => (
      <div key={d.id} className="lv-row two"><span>{d.label || 'An edit'}<small>{things(d.changes)} · {ago(d.at)} · {sayNo(d.why)}</small></span>
        <button type="button" className="en-btn" onClick={() => void go(again(d)).then(read)}>Try again</button>
        <Sure label="Drop" again="Drop for good" run={() => void go(ask('drop', { id: d.id })).then(read)} /></div>))}
  </>;
}
const did = (n: Note): string => {
  const o = nameOf(n.other), t = thingOf(n.key);
  switch (n.did) {
    case 'claimed': return `claimed ${t}`; case 'released': return `let go of ${t}`; case 'forced': return `took ${t} from ${o}`; case 'handed': return `gave ${t} to ${o}`;
    case 'took': return `took over ${t} from ${o}, who was away`; case 'accepted': return `said yes to ${o}`; case 'sent back': return `said no to ${o}`; case 'expelled': return `took ${o} out of the project`;
    default: return n.did;
  }
};
function History() {
  const [l, setL] = useState<Note[] | null>(null), claims = useRoom((s) => s.claims);
  useEffect(() => { void ask<Note[]>('history').then(setL).catch(() => setL([])); }, [claims]);
  return <>{l?.length === 0 && <p>Nothing has changed hands yet.</p>}{l?.map((n, i) => <div key={i} className="lv-row"><span>{who(n.who)} {did(n)}</span><small>{ago(n.at)}</small></div>)}</>;
}

/** with its seconds: two can be made within one minute */
const when = (t: number): string => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const size = (n: number): string => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);
/** the world as it was, kept by the host as it is saved (wasm/clay-host backups.rs): brought back for everyone in it */
function Backups() {
  const [l, setL] = useState<[number, number][] | null>(null), on = useRoom((s) => s.on), at = `/__projects/${project().id}/backups`;
  const read = useCallback(() => { void fetch(at).then((r) => (r.ok ? r.json() as Promise<[number, number][]> : [])).then(setL).catch(() => setL([])); }, [at]);
  useEffect(read, [read]);
  const back = async (t: number) => {
    // (what is made and not saved yet goes in first: then it is in the backup made of now)
    await saveAll();
    if (!useRoom.getState().on && useEditor.getState().dirty) throw new Error('what is here now could not be saved, so nothing was brought back');
    const r = await fetch(`${at}/${t}`, { method: 'POST' });
    if (!r.ok) throw new Error(await r.text() || `the project said ${r.status}`);
    if (useRoom.getState().on) { read(); useEditor.getState().setStatus(`Brought back: ${when(t)}. The world as it was until now is the newest backup`); } else location.reload();
  };
  return <>
    <p>{l?.length === 0 ? 'None yet. ' : ''}The world is kept as it was every ten minutes while it is worked on, and less often the older it gets. Bringing one back changes the world{on ? ' for everyone' : ''}; as it is now is kept first.</p>
    {l?.map(([t, n]) => <div key={t} className="lv-row"><span>{when(t)}</span><small>{size(n)}</small><Sure label="Bring back" again="Yes, bring it back" run={() => void go(back(t))} /></div>)}
  </>;
}

export function Share() {
  const s = useRoom(), [open, setOpen] = useState(false), [tab, setTab] = useState<Tab>('People'), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (s.on) startOver(); }, [s.on]);
  useEffect(() => {
    if (!open) return;
    // (a menu opened from the panel is drawn elsewhere, and belongs to it)
    const f = (e: MouseEvent) => { const t = e.target as Element; if (!ref.current?.contains(t) && !t.closest('.ctx-root')) setOpen(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [open]);
  useEffect(() => { if (!s.on) setTab('People'); }, [s.on]);
  if (!s.can) return null;
  // (backups are for those who may bring one back)
  const tabs = (s.on ? TABS : ALONE).filter((t) => t !== 'Backups' || !s.on || RANK[myRole()] >= 2);
  const here = Object.values(s.people).filter((p) => p.here && p.id !== s.me), n = s.waiting.filter((w) => w.waits.includes(s.me)).length + s.refused, Page = { People, Blocks, Waiting, History, Backups }[tab];
  return (
    <div ref={ref} style={{ display: 'contents' }} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      {here.length > 0 && <span className="lv-faces">{here.slice(0, 5).map((p) => <Face key={p.id} p={p} click={() => goTo(p.id)} />)}{here.length > 5 && <small>+{here.length - 5}</small>}</span>}
      <button type="button" className={`lv-share ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)} {...tipAttrs({ name: 'Share', hint: 'Who is here, who holds what, and inviting somebody' })}>Share{n > 0 && <b>{n}</b>}</button>
      {open && <div className="lv-pop" role="dialog" aria-label="Share" {...NO_HOLD}>
        <div className="fr-seg" role="tablist">{tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={t === tab} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}{t === 'Waiting' && n > 0 ? ` ${n}` : ''}</button>)}</div>
        <div className="lv-in">{s.link === 'away' && s.on && <p className="bad">Cut off from the others. What you make goes up when they are back.</p>}{s.link === 'out' && <p className="bad">You were taken out of this project.</p>}<Page /></div>
      </div>}
    </div>
  );
}
