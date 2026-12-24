// A thing's concrete in its Properties: the look panel's Age tab (./AgeTab.tsx: the concrete's kind, its age and tone,
// weathering, algae and moss, damage) as one section any pane takes (Kobina, 18 Dec 2026: "foot bridges, jersey barriers
// and some buildings are made of concrete but currently there isn't a way to customise their concrete look"). The bridges'
// Age and weathering is the same section. The record holds only what was set (src/surface/look.ts SurfaceLook); what is
// not comes from the thing's own draw from its id, `base`.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../../host';
import type { ConcreteLook, SurfaceLook } from '../../../surface/look';
import { custom, section, type Items, type SectionItem } from '../panel/items';
import { LookPanel } from './LookPanel';

export interface ConcreteOf {
  look: SurfaceLook | null | undefined;
  /** its concrete with nothing set */
  base: ConcreteLook;
  /** the undo labels' stem ("Barrier") */
  history: string;
  /** `label`: an undo step of its own (a click); null: a drag's, its step opened already */
  put: (next: SurfaceLook | undefined, label: string | null) => void;
}

/** the look panel on a thing's concrete (a section's item, or the Materials tab's whole content) */
export const concretePanel = (c: ConcreteOf) => (
  <LookPanel spec={null} history={c.history} onChange={() => { /* (no material of its own) */ }} begin={(l) => useEditor.getState().pushHistory(l)}
    age={{
      look: c.look ?? {}, concrete: c.base,
      note: host().q.concrete > 0 ? null : 'Drawn on High and Ultra; this quality has one plain concrete for everything.',
      begin: (l) => useEditor.getState().pushHistory(l),
      onChange: (next, label) => c.put(Object.keys(next).length ? next : undefined, label),
    }} />
);

/** the section a pane puts among its own */
export const concreteSection = (c: ConcreteOf, o: { title?: string; open?: boolean; before?: Items; hint?: string } = {}): SectionItem =>
  section(o.title ?? 'Concrete', [...(o.before ?? []), custom('concrete', () => concretePanel(c))], { open: o.open, hint: o.hint, wide: true });

/** a thing whose entity keeps its look in `data.surfaceLook` */
export const concreteData = (e: EntityBase, base: ConcreteLook, history: string): ConcreteOf => ({
  look: e.data.surfaceLook as SurfaceLook | null | undefined, base, history,
  put: (next, label) => {
    const s = useEditor.getState(), cur = s.entities[e.id];
    if (!cur) return;
    if (label) s.pushHistory(label);
    s.updateEntity(e.id, { data: { ...cur.data, surfaceLook: next ?? null } });
  },
});
