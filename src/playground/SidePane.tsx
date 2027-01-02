// A playground page's settings down its right side, as the editor's own dock shows a pane: the same sections, number fields, switches and
// drop-downs (src/editor/frame/props.css), with the frame's icons and movement. Any page's items go in as they are.
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Icon } from '@sculptor/ui/icons';
import { registerFrameIcons } from '../editor/frame/icons';
import { startMotion } from '../editor/frame/motion';
import { Panel } from '../editor/ui/panel/Panel';
import type { Items } from '../editor/ui/panel/items';
import { AllFields } from '../editor/ui/ScrubField';
import '../editor/frame/font.css';
import '../editor/frame/frame.css';
import '../editor/frame/props.css';
import '../editor/frame/menus.css';
import './sidePane.css';

registerFrameIcons();
startMotion();

export function SidePane({ title, icon, items }: { title: string; icon: string; items: Items }): ReactNode {
  return (
    <aside className="clay pg-side" aria-label={title}>
      <header><a className="fr-ib" href="/playground.html" title="All pages" aria-label="All pages"><ArrowLeft size={15} /></a><Icon name={icon} size={15} /><h2>{title}</h2></header>
      <div className="fr-props su-thin"><AllFields.Provider value><Panel body items={items} /></AllFields.Provider></div>
    </aside>
  );
}
