// The head of Properties (docs/editor/08-visual-style.md): what is picked, by its icon, its name and the folder it is
// in; Open where there is an editor for it; and what is done to it most: bring it into view, look at it alone, hide it,
// lock it, very small at the right of its name with the pane's own tip (Kobina, 26 Dec 2026). The same store actions as its row in Entities, so each is the same one undo step.
import { useCallback } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { iconFor } from '@sculptor/ui/LayerRow';
import { useHeadHints } from '@sculptor/ui/controls';
import { flyToEntities } from '../actions';
import { inspect, inspectionOf } from '../inspect';
import { LANDMARKS } from '../../hero/landmarks.gen';

/** the editor a thing opens in, where it has one */
function opener(e: EntityBase): (() => void) | null {
  if (e.kind !== 'landmark') return null;
  const l = LANDMARKS[Number(e.data.i)];
  return l ? () => void import('../model/ModelEditor').then((m) => m.openModel(l.id, 'window')) : null;
}

function Act({ icon, name, on, off, run }: { icon: string; name: string; on?: boolean; off?: boolean; run: () => void }) {
  return <button type="button" className={`fr-ib ${on ? 'on' : ''}`} title={name} aria-label={name} disabled={off} onClick={run}><Icon name={icon} size={12} /></button>;
}

export function PickedHead({ picked }: { picked: readonly EntityBase[] }) {
  const slot = useCallback((el: HTMLSpanElement | null) => useHeadHints.setState({ el }), []);
  const e = picked[0], parent = useEditor((s) => (e.parentId ? s.entities[e.parentId]?.name : undefined));
  const ids = picked.map((x) => x.id), many = picked.length > 1;
  const open = many ? null : opener(e), shown = picked.some((x) => x.visible), free = picked.some((x) => !x.locked);
  const set = (p: Partial<EntityBase>, what: string) => useEditor.getState().updateEntities(ids, p, what);
  return (
    <div className="fr-pick">
      <div className="fr-who">
        <span className="fr-wi"><Icon name={many ? 'fr.many' : iconFor(e)} size={21} strokeWidth={1.5} /></span>
        <div>
          <h3>{many ? `${picked.length} picked` : e.name}</h3>
          <p>{many ? `Showing ${e.name}` : parent ?? 'Scene entities'}</p>
        </div>
        <span className="fr-acts">
          <Act icon="fr.frame" name="Bring it into view" run={() => { if (!flyToEntities(ids)) useEditor.getState().setStatus(`${e.name} has no place to fly to`); }} />
          <Act icon="fr.alone" name="Show it alone" off={many || !inspectionOf(e)} run={() => void inspect(e.id)} />
          <Act icon={shown ? 'eye' : 'eyeOff'} name={shown ? 'Hide' : 'Show'} on={!shown} run={() => set({ visible: !shown }, shown ? 'Hide' : 'Show')} />
          <Act icon={free ? 'unlock' : 'lock'} name={free ? 'Lock' : 'Unlock'} on={!free} run={() => set({ locked: free }, free ? 'Lock' : 'Unlock')} />
          <span className="fr-tips" ref={slot} />
        </span>
      </div>
      {open && <div className="fr-qa"><button type="button" className="btn fr-open" title="Open it in its own editor" onClick={open}><Icon name="fr.open" size={12} />Open</button></div>}
    </div>
  );
}
