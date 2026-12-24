/**
 * One row of the Layers panel.
 *
 * Split out of `Hierarchy.tsx` rather than nested in it — a component declared
 * during render is a fresh type on every render, so React remounts the whole
 * subtree instead of updating it. (`react-hooks/static-components` is an *error*
 * in this repo for exactly that reason: an overlay that did it burned through
 * React 19's performance-measure buffer until the tab ran out of memory.) Module
 * scope in its own file is the same guarantee, and it is what lets a suite reach
 * the row's callbacks: there is no DOM library here, so `layerHistory.test.tsx`
 * substitutes this module to read back the handlers the panel wired — the way
 * `panelSliderHistory.test.tsx` reads a slider's.
 *
 * Presentational: it renders the entity and reports intent. Every write belongs
 * to the panel, which is what keeps the eye and the padlock going through the
 * same store action the right-click menu's Hidden and Locked rows call.
 */
import type { EntityBase } from '@sculptor/core/types';
import { Icon, hasIcon } from './icons';
import type { DropZone, HierarchyRow } from './hierarchyTree';

/**
 * Which icon a row shows.
 *
 * World-part entities all share one `kind` (they are handles on a document, not
 * a dozen new subsystems) but a runway, a lake and a city block should not all
 * be folders. Each carries the icon its tree node chose, and the kind is the
 * fallback — so nothing here has to know what a world part is.
 */
export function iconFor(entity: EntityBase): string {
  const declared = entity.data.icon;
  if (typeof declared === 'string' && hasIcon(declared)) return declared;
  return hasIcon(entity.kind) ? entity.kind : 'group';
}

export interface LayerRowProps {
  row: HierarchyRow;
  selected: boolean;
  dragging: boolean;
  dropZone: DropZone | null;
  onToggleOpen: (row: HierarchyRow) => void;
  onSelect: (row: HierarchyRow, event: React.MouseEvent) => void;
  onSetVisible: (id: string, visible: boolean) => void;
  onSetLocked: (id: string, locked: boolean) => void;
  onDelete: (id: string) => void;
  onDragStart: (row: HierarchyRow) => void;
  onDragOver: (row: HierarchyRow, event: React.DragEvent) => void;
  onDrop: (row: HierarchyRow) => void;
  onDragEnd: () => void;
  /** Accra Flight: the row's right-click menu (src/editor/layerMenu.ts) */
  onContextMenu?: (row: HierarchyRow, event: React.MouseEvent) => void;
  /** Accra Flight: look at the row alone (src/editor/inspect.tsx): a button on it (its double-click: Hierarchy.tsx) */
  onInspect?: (row: HierarchyRow) => void;
}

export function LayerRow({
  row,
  selected,
  dragging,
  dropZone,
  onToggleOpen,
  onSelect,
  onSetVisible,
  onSetLocked,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onContextMenu,
  onInspect,
}: LayerRowProps) {
  const entity = row.entity;
  const className = [
    'hier-row',
    selected ? 'hier-sel' : '',
    dragging ? 'hier-dragging' : '',
    dropZone ? `hier-drop-${dropZone}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      // Accra Flight: the row's id, for Layers' Scroll to selected (Hierarchy.tsx)
      data-id={row.id}
      style={{ paddingLeft: 6 + row.depth * 14 }}
      draggable
      onDragStart={() => onDragStart(row)}
      onDragOver={(event) => onDragOver(row, event)}
      onDrop={(event) => {
        event.preventDefault();
        onDrop(row);
      }}
      onDragEnd={onDragEnd}
      onClick={(event) => onSelect(row, event)}
      onContextMenu={(event) => {
        if (!onContextMenu) return;
        event.preventDefault();
        onContextMenu(row, event);
      }}
    >
      <span className="hier-grip" title="Drag to reorder, or onto a group to file it inside">
        <Icon name="grip" size={13} />
      </span>
      {row.expandable ? (
        <button
          className="hier-btn hier-twisty"
          title={row.open ? 'Collapse' : 'Expand'}
          onClick={(event) => {
            event.stopPropagation();
            onToggleOpen(row);
          }}
        >
          <Icon name={row.open ? 'chevronDown' : 'chevronRight'} size={13} />
        </button>
      ) : (
        <span className="hier-twisty" />
      )}
      <span className="hier-icon">
        <Icon name={iconFor(entity)} size={15} />
      </span>
      {/* The name is ellipsified by a width-constrained dock, so the full text has
          to be reachable somehow: `title` is the one tooltip that costs nothing. */}
      <span className="hier-name" title={entity.name}>
        {entity.name}
      </span>
      {onInspect && (
        <button
          className="hier-btn hier-inspect"
          title="Inspect: look at it alone"
          onClick={(event) => {
            event.stopPropagation();
            onInspect(row);
          }}
        >
          <Icon name="inspect" size={14} />
        </button>
      )}
      <button
        className="hier-btn"
        title={entity.visible ? 'Hide' : 'Show'}
        onClick={(event) => {
          event.stopPropagation();
          onSetVisible(entity.id, !entity.visible);
        }}
      >
        <Icon name={entity.visible ? 'eye' : 'eyeOff'} size={14} />
      </button>
      <button
        className="hier-btn"
        title={entity.locked ? 'Unlock' : 'Lock'}
        onClick={(event) => {
          event.stopPropagation();
          onSetLocked(entity.id, !entity.locked);
        }}
      >
        <Icon name={entity.locked ? 'lock' : 'unlock'} size={14} />
      </button>
      {!entity.data?.undeletable && (
        <button
          className="hier-btn hier-del"
          title="Delete entity"
          onClick={(event) => {
            event.stopPropagation();
            onDelete(entity.id);
          }}
        >
          <Icon name="delete" size={14} />
        </button>
      )}
    </div>
  );
}
