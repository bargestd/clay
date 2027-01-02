// The bar over everything: Clay's mark and its menu, what is being worked on, and at the far end finding a tool, undo and
// redo, Save and Play (Kobina, 26 Dec 2026). What the old toolbar's buttons did besides arming tools is here: the Files
// menu, reloading the city, duplicate and delete, Adam; and the dock's tabs, ticked and unticked.
import { useEffect, type MouseEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { HOLD } from '../../platform/bar';
import { saveAll } from '../actions';
import { game } from '../game';
import { host } from '../host';
import { Share } from '../live/Share';
import { useRoom } from '../live/room';
import { PlayScripts } from '../scripts/Scripts';
import { useReloading } from '../reloadCanvas';
import { UpdateReady } from '../update';
import { UndoRedo } from '../ui/HistoryMenu';
import { PlayMore } from '../engine/Play';
import { menuAt } from '../ui/dockFloat';
import ToolTips, { tipAttrs } from '../ui/ToolTip';
import { CITY, bringFront, setFrameKey, useDocs } from './docs';
import { actionOf, comboOf, keyOf, shown, useKeys } from './keys';
import { barMenu, clayMenu, docMenu, newMenu } from './menus';
import { openModal, useOpenNow } from './prefs';

const under = (e: MouseEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.bottom + 4) }; };

function barContext(e: MouseEvent<HTMLElement>): void {
  const t = e.target as HTMLElement;
  // (undo and redo have their own; what is typed in keeps the system's)
  if (e.defaultPrevented || t.closest('input, textarea, .lv-pop')) return;
  e.preventDefault();
  const tab = t.closest<HTMLElement>('.fr-doc');
  menuAt(t.closest('.fr-mark') ? clayMenu() : tab ? docMenu(tab.dataset.doc ?? CITY) : barMenu(), { x: e.clientX, y: e.clientY });
}

const barAt = (el: HTMLElement | null) => useDocs.setState({ bar: el });
export function TopBar() {
  useKeys((s) => s.set);
  const dirty = useEditor((s) => s.dirty);
  const { reloading } = useReloading(), { on: together, link, sending } = useRoom();
  const tabs = useDocs((s) => s.tabs), front = useDocs((s) => s.front), doc = tabs.find((t) => t.id === front);
  useEffect(() => setFrameKey((e) => {
    if (useOpenNow.getState().modal) return true;
    const at = actionOf(comboOf(e));
    return at === 'list' || at === 'settings';
  }), []);
  return (
    <div className="fr-top" {...HOLD} onContextMenu={barContext}>
      <ToolTips />
      <button type="button" className="fr-mark" aria-haspopup="menu" aria-label="Clay menu" onClick={(e) => menuAt(clayMenu(), under(e))}>
        <img src={`${import.meta.env.BASE_URL}icons/icon-32.png`} width={20} height={20} alt="" /> Clay <Icon name="fr.menu" size={12} />
      </button>
      <span className="fr-docs" role="tablist" aria-label="Open">
        <button type="button" role="tab" className={`fr-doc ${doc ? '' : 'on'}`} aria-selected={!doc} onClick={() => bringFront(CITY)}><span>{game().name}</span></button>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" className={`fr-doc can ${t === doc ? 'on' : ''}`} aria-selected={t === doc} title={t.dirty ? `${t.title}: changes not saved` : t.title} data-doc={t.id}
            onClick={() => bringFront(t.id)} onAuxClick={(e) => { if (e.button === 1) t.close(); }}>
            <Icon name={t.icon} size={14} /><span>{t.title}</span>{t.dirty && <i />}
            <span role="button" className="fr-docx" aria-label={`Close ${t.title}`} onClick={(e) => { e.stopPropagation(); t.close(); }}><Icon name="x" size={13} /></span>
          </button>
        ))}
        <button type="button" className="fr-ib" aria-haspopup="menu" onClick={(e) => menuAt(newMenu(), under(e))}
          {...tipAttrs({ name: 'New or open', hint: 'a model, people, vehicles, blocks, graphs, tables, panels' })}><Icon name="plus" /></button>
      </span>
      {reloading && <span className="fr-note">Reloading {game().place}…</span>}
      <span className="fr-sp" />
      {!doc && <button type="button" className="fr-ib" onClick={() => openModal('find')} {...tipAttrs({ name: 'Find any tool', key: shown(keyOf('find')) || undefined })}><Icon name="fr.search" /></button>}
      <span className="fr-docbar" ref={barAt} />
      {!doc?.own && <UndoRedo />}
      <UpdateReady />
      <Share />
      {!doc?.own && together && <span className="fr-note" role="status">{link !== 'live' ? 'Not connected' : sending ? 'Saving' : 'Saved'}</span>}
      {!doc?.own && !together && <button type="button" className={`fr-save ${dirty ? 'dirty' : ''}`} aria-disabled={!dirty} onClick={() => { if (dirty) void saveAll(); }}
        {...tipAttrs({ name: dirty ? 'Save' : 'Saved', key: shown(keyOf('save')) || undefined, hint: dirty ? 'Into the world data. Until then it is kept in this browser' : 'Nothing new to save' })}>{dirty ? 'Save' : 'Saved'}</button>}
      {/* (a project that is not the city has nobody to play as yet: docs/research/studio) */}
      {!doc?.own && game().scripts && !game().plays && <PlayScripts />}
      {game().plays && <><button type="button" className="fr-go" onClick={() => { useEditor.getState().setEditing(false); host().play(); }}
        {...tipAttrs({ name: 'Play', hint: 'Close Clay and play, on foot where the camera looks (T closes Clay and flies)' })}><Icon name="play" size={14} /> Play</button>
      <PlayMore /></>}
    </div>
  );
}
