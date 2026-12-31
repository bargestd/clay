/**
 * A toolbox button that houses several related tools.
 *   - Clicking the button activates the group's *current* tool.
 *   - Long-pressing (or clicking the bright corner triangle) opens a flyout
 *     listing every tool in the group.
 *   - Picking a tool from the flyout activates it and makes it the current tool,
 *     so the button's face always shows the active member's icon.
 *
 * Accra Flight: a member this page cannot use is greyed out in the flyout with the reason, the face shows the first
 * member that can be used, and with none the button is greyed out (src/editor/toolAvailability.ts). Its tooltips are the
 * toolbox's (src/editor/ui/ToolTip.tsx: the name, the key, how it is used, why not here), and each fly-out row shows its
 * tool's key at its right (src/editor/toolKeys.ts; Kobina, 6 Nov 2026).
 */
import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { Icon } from './icons';
import { useDismissOnOutside } from './useDismissOnOutside';
import { toolBlocked } from '../../../editor/toolAvailability';
import { TOOL_KEYS } from '../../../editor/toolKeys';
import { tipAttrs } from '../../../editor/ui/ToolTip';

export interface GroupTool {
  id: ToolId;
  /** its name, in the flyout and the button's tooltip */
  label: string;
  icon: string;
  /** Accra Flight: how it is used, for its tooltips only (the flyout shows the name) */
  hint?: string;
}

const LONG_PRESS_MS = 350;

export default function ToolGroupButton({
  tools,
  defaultToolId,
  title,
}: {
  tools: GroupTool[];
  defaultToolId?: ToolId;
  title?: string;
}) {
  const activeTool = useEditor((s) => s.activeTool);
  const navMode = useEditor((s) => s.navMode);
  const setTool = useEditor((s) => s.setTool);

  const [currentId, setCurrentId] = useState<ToolId>(defaultToolId ?? tools[0].id);
  const [open, setOpen] = useState(false);
  const longPress = useRef<number | null>(null);
  const didLongPress = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // keep the face in sync when the active tool is set elsewhere (hotkeys, etc.)
  useEffect(() => {
    if (tools.some((t) => t.id === activeTool)) setCurrentId(activeTool);
  }, [activeTool, tools]);

  // close the flyout on any outside click, or on Escape
  useDismissOnOutside(open, wrapRef, () => setOpen(false));

  const open_ = (t: GroupTool) => !toolBlocked(t.id);
  const chosen = tools.find((t) => t.id === currentId) ?? tools[0];
  const current = open_(chosen) ? chosen : tools.find(open_) ?? chosen;
  const why = toolBlocked(current.id);
  const isActive = !navMode && activeTool === current.id;

  const pick = (id: ToolId) => {
    if (toolBlocked(id)) return;
    setCurrentId(id);
    setTool(id);
    setOpen(false);
  };

  const startPress = () => {
    didLongPress.current = false;
    longPress.current = window.setTimeout(() => {
      didLongPress.current = true;
      setOpen(true);
    }, LONG_PRESS_MS);
  };
  const endPress = () => {
    if (longPress.current) window.clearTimeout(longPress.current);
    longPress.current = null;
  };
  const onClick = () => {
    if (didLongPress.current) return; // long-press already opened the flyout
    if (why) { setOpen(true); return; }
    setTool(current.id);
  };

  return (
    <div className="tool-group-btn" ref={wrapRef}>
      <button
        className={`tool ${isActive ? 'tool-active' : ''} ${why ? 'tool-off' : ''}`}
        {...tipAttrs({ name: current.label, key: TOOL_KEYS[current.id],
          hint: `${current.hint ? `${current.hint}. ` : ''}${title ? `${title}: ` : ''}hold, or the corner, for the others`, off: why ?? undefined })}
        aria-disabled={!!why}
        onClick={onClick}
        onPointerDown={startPress}
        onPointerUp={endPress}
        onPointerLeave={endPress}
        onContextMenu={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
      >
        <Icon name={current.icon} />
      </button>
      <span
        className="tgb-tri"
        {...tipAttrs({ name: title ? `${title}: more tools` : 'More tools' })}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      />
      {open && (
        <div className="tgb-flyout">
          {tools.map((t) => (
            <button
              key={t.id}
              className={`tgb-item ${t.id === current.id ? 'tgb-item-on' : ''} ${toolBlocked(t.id) ? 'tgb-off' : ''}`}
              aria-disabled={!!toolBlocked(t.id)}
              {...tipAttrs({ name: t.label, key: TOOL_KEYS[t.id], hint: t.hint, off: toolBlocked(t.id) ?? undefined })}
              onClick={() => pick(t.id)}
            >
              <Icon name={t.icon} />
              <span>{t.label}</span>
              {TOOL_KEYS[t.id] && <kbd className="tgb-key">{TOOL_KEYS[t.id]}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
