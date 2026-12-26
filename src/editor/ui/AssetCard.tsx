// A card of the Assets window: click to arm its tool with that kind, or carry it into the view (the drop:
// src/editor/modules/assets.tsx placeAsset).
import type { DragEvent } from 'react';
import { Icon } from '@sculptor/ui/icons';

export function AssetCard({ id, icon, label, sub, on, off, onClick }: { id: string; icon: string; label: string; sub?: string; on?: boolean; off?: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      className={`asset-card ${on ? 'on' : ''}`}
      disabled={!!off}
      title={off ?? `${label}: click to arm, or drag into the view`}
      draggable={!off}
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={onClick}
    >
      <Icon name={icon} size={18} />
      <span className="asset-name">{label}</span>
      {sub && <span className="asset-sub">{sub}</span>}
    </button>
  );
}
