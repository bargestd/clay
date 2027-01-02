// A strip of choices, one of them chosen (docs/editor/08-visual-style.md, Controls): the same control in an options bar, over the view and in the
// status bar. The lit ground slides to the one chosen (motion.ts); its look is the frame's (docs.css, docparts.css).
import type { ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';

export interface Choice<T> {
  id: T;
  name: string;
  /** an icon in place of the name (the name is then read out) */
  icon?: string | ReactNode;
  tip?: string;
  off?: boolean;
}
/** `tabs`: they change what the window is on, not how it looks */
export function Strip<T extends string | number>({ label, value, of, tabs, className = '', onChange }: {
  label: string; value: T; of: readonly (Choice<T> | false | null | undefined)[]; tabs?: boolean; className?: string; onChange(v: T): void;
}) {
  return (
    <div className={`fmod-tools fr-strip ${className}`} role={tabs ? 'tablist' : 'radiogroup'} aria-label={label}>
      {of.map((c) => {
        if (!c) return null;
        const on = c.id === value, is = tabs ? { role: 'tab', 'aria-selected': on } : { role: 'radio', 'aria-checked': on };
        return (
          <button key={c.id} type="button" {...is} className={`${c.icon ? 'pic' : ''} ${on ? 'on' : ''}`} aria-label={c.icon ? c.name : undefined} title={c.tip} disabled={c.off} onClick={() => { if (!on) onChange(c.id); }}>
            {typeof c.icon === 'string' ? <Icon name={c.icon} size={18} /> : c.icon ?? c.name}</button>
        );
      })}
    </div>
  );
}
