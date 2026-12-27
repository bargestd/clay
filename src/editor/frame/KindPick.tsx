// The kinds of a tool (./kinds.ts) to choose from: a button with the kind's icon that opens the rest, for the options bar,
// and picture tiles, for the panes. Used for the next one made and for the one picked alike.
import { Icon } from '@sculptor/ui/icons';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import { menuAt } from '../ui/dockFloat';
import { KINDS, kindInfo } from './kinds';

interface Pick { /** the tool the kinds are of */ tool: string; value: string; onChange: (v: string) => void }
const info = (tool: string, v: string) => kindInfo(`${tool}=${v}`);

export function KindButton({ tool, value, onChange, notes }: Pick & { /** a few words after each name */ notes?: Record<string, string> }) {
  const now = info(tool, value), { label, list } = KINDS[tool];
  return (
    <span className="to-field"><span>{label}</span>
      <button type="button" className="to-kind" aria-haspopup="menu" aria-label={`${label}: ${now?.name ?? value}`} title={now?.hint} onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        menuAt([{ id: 'kinds', items: list.map((k) => ({ kind: MENU_ITEM.RADIO, id: k.value, label: notes?.[k.value] ? `${k.name} · ${notes[k.value]}` : k.name, icon: info(tool, k.value)?.icon, checked: k.value === value, run: () => onChange(k.value) }) as MenuItem) }], { x: r.left, y: r.bottom + 6 });
      }}><Icon name={now?.icon ?? tool} size={16} /><b>{now?.name ?? value}</b><Icon name="fr.menu" size={12} /></button>
    </span>
  );
}

export function Tiles({ label, items, value, onPick }: { label: string; items: { id: string; name: string; icon: string; title?: string; off?: string }[]; value?: string; onPick: (id: string) => void }) {
  return (
    <div className={`fr-tiles ${items.length === 4 ? 'two' : ''}`} role="group" aria-label={label}>
      {items.map((t) => (
        <button key={t.id} type="button" className={t.id === value ? 'on' : ''} aria-pressed={t.id === value} disabled={!!t.off} title={t.off || t.title || t.name} onClick={() => onPick(t.id)}>
          <span><Icon name={t.icon} /></span>{t.name}</button>
      ))}
    </div>
  );
}
export function KindTiles({ tool, value, onChange }: Pick) {
  return <Tiles label={KINDS[tool].label} value={value} onPick={onChange} items={KINDS[tool].list.map((k) => ({ id: k.value, name: k.name, icon: info(tool, k.value)!.icon, title: k.hint }))} />;
}
