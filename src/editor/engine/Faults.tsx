// The Errors window: what went wrong while the game ran (src/core/faults.ts), each with what was being done just before it
// and where, to be copied into a report. The status bar's button counts those not looked at.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { useDoc } from '../frame/docs';
import { makeKit } from '../ui/dockFloat';
import { Panel } from '../ui/panel/Panel';
import { custom, note, row, section, type Items } from '../ui/panel/items';
import { clearFaults, faults, faultsSeen, faultsUnseen, faultText, onFaults } from '../../core/faults';
import { Rows, Sure, useDocKeys } from './parts';

const useOpen = create<{ open: boolean }>(() => ({ open: false }));
const kit = makeKit('faults', layoutOf([[['what'], 'what']]));
export const openFaults = (): void => { useEditor.getState().setEditing(true); useOpen.setState({ open: true }); };
const close = (): void => useOpen.setState({ open: false });
const when = (t: number): string => { const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? '' : `${d.toLocaleDateString()} `}${d.toTimeString().slice(0, 8)}`; };

/** the status bar's: shown once there is anything to see */
export function FaultsButton() {
  const n = useSyncExternalStore(onFaults, faultsUnseen);
  if (!n) return null;
  return <button type="button" className="status-tool-btn fr-stn en-faults" title="Something went wrong while the game ran: click to see what" onClick={openFaults}><Icon name="faults" size={14} /><span>{n} error{n === 1 ? '' : 's'}</span></button>;
}

function Doc({ front }: { front: boolean }) {
  const list = useSyncExternalStore(onFaults, faults), [at, setAt] = useState(0), [told, setTold] = useState('');
  useEffect(() => { if (front) faultsSeen(); }, [front, list]);
  useDocKeys(front, null, close);
  const f = list[Math.min(at, list.length - 1)];
  const copy = (t: string) => { void navigator.clipboard.writeText(t).then(() => setTold('Copied'), () => setTold('The browser did not let it be copied')); setTimeout(() => setTold(''), 2500); };
  const items: Items = !f ? [note('Nothing has gone wrong.', { inline: true })] : [
    section('When', [row('First', when(f.first)), row('Last', when(f.last)), row('Times', f.count), row('In', f.from)]),
    section('Where', [custom('where', () => <p className="hint">{f.place || 'Before the game was ready'}</p>)]),
    section('What had just been done', [custom('before', () => <ol className="en-log">{f.before.map((b, i) => <li key={i}>{b}</li>)}{!f.before.length && <li>Nothing yet</li>}</ol>)]),
  ];
  return (
    <DocShell kit={kit} front={front} title="Errors" icon="faults" label="Errors" className="en-doc" close={close} tool={{ icon: 'faults', name: 'Errors' }} hint="Kept on this computer only: copy one to send it to someone"
      options={<><button type="button" className="en-btn" disabled={!f} onClick={() => f && copy(faultText(f))}>Copy this one</button><button type="button" className="en-btn" disabled={!f} onClick={() => copy(list.map(faultText).join('\n\n----\n\n'))}>Copy all</button>{!!f && <Sure label="Clear the list" run={() => { clearFaults(); setAt(0); }} />}</>}
      list={{ title: `Errors · ${list.length}`, icon: 'faults', node: <div className="gx-pane"><Rows on={String(at)} pick={(i) => setAt(Number(i))} items={list.map((x, i) => ({ id: String(i), name: x.text, sub: `${when(x.last)} · ${x.from}${x.count > 1 ? ` · ${x.count} times` : ''}` }))} />{!list.length && <p className="hint">Nothing has gone wrong.</p>}</div> }}
      tabs={{ what: { title: 'About it', icon: 'faults', node: <Panel body items={items} /> } }}
      view={<main className="viewport-host en-view">{f ? <div className="en-fault"><h3>{f.text}</h3><pre>{f.stack || 'It did not say where in the code.'}</pre></div> : <p className="en-empty">Nothing has gone wrong. An error on the page or in a worker is kept here, with what was being done just before it.</p>}</main>}
      status={<span className="push-right gx-msg">{told}</span>} />
  );
}
export function FaultsDoc() {
  const { open } = useOpen(), editing = useEditor((x) => x.editing);
  const front = useDoc('faults', open ? { title: 'Errors', icon: 'faults', kit, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
