/**
 * A small toolbox docked at the far-right of the status bar. Each tool is an
 * icon button; clicking it opens a drop-up popover with that tool's content.
 * Currently hosts the Debug panel; more tools can be appended to TOOLS.
 *
 * Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/StatusToolbox.tsx, with the data credits
 * appended (they were a panel over the bottom of the view; the licences still ask for them to be shown).
 */
import { useRef, useState } from 'react';
import { Icon } from './icons';
import { useDismissOnOutside } from './useDismissOnOutside';
import DebugPanel from './DebugPanel';
import Credits from '../../../ui/Credits';

const TOOLS: { id: string; icon: string; title: string; Comp: React.ComponentType; label?: string }[] = [
  { id: 'debug', icon: 'debug', title: 'Debug', Comp: DebugPanel },
  // (the short credit stays on screen: the data licences ask for it)
  { id: 'credits', icon: 'credits', title: 'Map data and credits', Comp: Credits, label: 'OpenStreetMap · Google · Copernicus' },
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
              <div className="status-dropup-body"><t.Comp /></div>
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
