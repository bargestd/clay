// A newer desktop Clay, as the editor has it: the card (src/platform/update.ts), a button in the bar for as long as there is one, and what is
// open saved before Clay restarts.
import { create } from 'zustand';
import { useEffect } from 'react';
import { useEditor } from '@sculptor/state/store';
import { askUpdate, lookForUpdate as lookFor, showUpdate, watchUpdate, type Said } from '../platform/update';
import { saveAll } from './actions';
import { useRoom } from './live/room';
import { tipAttrs } from './ui/ToolTip';

export const useUpdate = create<{ said: Said | null }>(() => ({ said: null }));
const say = (t: string) => useEditor.getState().setStatus(t);
export const lookForUpdate = (): Promise<void> => lookFor(say);
export const autoUpdate = (on: boolean): void => { void askUpdate({ do: 'auto', on }).catch((e: Error) => say(e.message)); };
const save = async (): Promise<boolean> => { await saveAll(); return useRoom.getState().on || !useEditor.getState().dirty; };
export function UpdateReady() {
  const s = useUpdate((u) => u.said);
  useEffect(() => watchUpdate({ save, hear: (said) => useUpdate.setState({ said }) }), []);
  if (!s || !(s.stage === 'found' || s.stage === 'getting' || s.stage === 'ready')) return null;
  return <button type="button" className="fr-update" aria-haspopup="dialog" {...tipAttrs({ name: s.stage === 'ready' ? `Clay ${s.version} is ready` : `Clay ${s.version} is here`, hint: 'Nothing is changed until you say so' })} onClick={showUpdate}>{s.stage === 'getting' ? 'Getting it' : 'Update'}</button>;
}
