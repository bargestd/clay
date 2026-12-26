/**
 * A small toolbox docked at the far-right of the status bar. Each tool is an
 * icon button; clicking it opens a drop-up popover with that tool's content.
 * Currently hosts the Debug panel; more tools can be appended to TOOLS.
 *
 * Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/StatusToolbox.tsx. The data credits are a
 * link in the Debug drop-up now, opening a modal (src/editor/ui/Credits.tsx).
 */
import { useRef, useState } from 'react';
import { Icon } from './icons';
import { useDismissOnOutside } from './useDismissOnOutside';
import DebugPanel from './DebugPanel';

const TOOLS: { id: string; icon: string; title: string; Comp: React.ComponentType; label?: string }[] = [
  { id: 'debug', icon: 'debug', title: 'Debug', Comp: DebugPanel },
];

export default function StatusToolbox() {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useDismissOnOutside(open !== null, ref, () => setOpen(null));

  return (
    <div className="status-toolbox" ref={ref}>
      {TOOLS.map((t) => (
        <div key={t.id} className="status-tool">
          {open === t.id && (
            <div className="status-dropup su-thin">
              <div className="status-dropup-title"><Icon name={t.icon} size={14} /> {t.title}</div>
              <div className="status-dropup-body fr-props"><t.Comp /></div>
            </div>
          )}
          <button
            className={`status-tool-btn ${t.label ? 'status-tool-wide' : ''} ${open === t.id ? 'on' : ''}`}
            title={t.title}
            onClick={() => setOpen((v) => (v === t.id ? null : t.id))}
          >
            <Icon name={t.icon} size={14} />
            {t.label && <span className="status-tool-label">{t.label}</span>}
          </button>
        </div>
      ))}
    </div>
  );
}
