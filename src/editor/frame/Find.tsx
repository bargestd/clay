// Find any tool (⌘K): every tool and action by its name, its family or how it is used; Enter takes the first.
import { useMemo, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { toolBlocked } from '../toolAvailability';
import type { ToolId } from '@sculptor/core/types';
import { run } from './commands';
import { bindings, shown } from './keys';
import { closeModal, useOpenNow } from './prefs';
import { toolInfo } from './tools';

export function Find() { return useOpenNow((s) => s.modal === 'find') ? <Box /> : null; }

function Box() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0);
  const all = useMemo(() => bindings().filter((b) => b.at !== 'find').map((b) => {
    const tool = b.at.startsWith('tool:') ? b.at.slice(5) : null;
    return { ...b, off: tool ? toolBlocked(tool as ToolId) : '', text: `${b.name} ${b.group} ${tool ? toolInfo(tool).hint ?? '' : ''}`.toLowerCase() };
  }), []);
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = all.filter((b) => words.every((w) => b.text.includes(w)))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(words[0] ?? '')) - Number(!b.name.toLowerCase().startsWith(words[0] ?? ''))).slice(0, 60);
  const go = (i: number) => { const b = hits[i]; if (!b || b.off) return; closeModal(); run(b.at); };
  return (
    <div className="fr-veil top" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className="fr-find" role="dialog" aria-modal="true" aria-label="Find any tool">
        <input autoFocus value={q} placeholder="Find any tool" aria-label="Find any tool" onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.stopPropagation(); closeModal(); }
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, Math.min(hits.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))); }
            else if (e.key === 'Enter') go(at);
          }} />
        <div className="fr-hits su-thin" role="listbox">
          {hits.map((b, i) => (
            <button key={b.at} type="button" role="option" aria-selected={i === at} className={`${i === at ? 'on' : ''} ${b.off ? 'off' : ''}`} title={b.off ? `Not available: ${b.off}` : undefined}
              ref={i === at ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onPointerMove={() => { if (at !== i) setAt(i); }} onClick={() => go(i)}>
              <Icon name={b.icon ?? 'fr.menu'} className={b.icon ? '' : 'none'} /><span>{b.name}</span><em>{b.group}</em>{b.key && <kbd>{shown(b.key)}</kbd>}
            </button>
          ))}
          {!hits.length && <p>Nothing by that name.</p>}
        </div>
      </div>
    </div>
  );
}
