// The view bar: the small bar over the top right of a view, which says how it is looked at (the camera's tools over a 3D view, code or graph over a
// script), and a choice of one among a few in it (Kobina, 2 Jan 2027: "the code or graph or both view should be a segmented control").
import type { ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { tipAttrs } from '../ui/ToolTip';

export const ViewBar = ({ label, children }: { label: string; children: ReactNode }) => <div className="fr-bar h fr-cam" role="toolbar" aria-label={label} onPointerDown={(e) => e.stopPropagation()}>{children}</div>;
export interface Choice<T extends string> { id: T; name: string; icon: string; key?: string; hint?: string }
export const Choices = <T extends string>({ label, value, of, pick }: { label: string; value: T; of: readonly Choice<T>[]; pick(v: T): void }) => (
  <span className="fr-choice" role="radiogroup" aria-label={label}>{of.map((c) => <button key={c.id} type="button" role="radio" aria-checked={c.id === value} aria-label={c.name} className={`fr-tl ${c.id === value ? 'on' : ''}`} onClick={() => pick(c.id)} {...tipAttrs({ name: c.name, key: c.key, hint: c.hint })}><Icon name={c.icon} /></button>)}</span>
);
