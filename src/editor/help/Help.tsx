// Help (docs/research/studio D12): the editor's pages on how each part is used, in a tab. The text is public/clay/help, which the website
// reads too (website/site.mjs), so the two are one; the guides of scripts and plugins stand beside them, as their own windows have them.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { Rows, useDocKeys } from '../engine/parts';
import { DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { bringFront, useDoc } from '../frame/docs';
import { Guide, useText, type Go } from '../scripts/Scripts';
import { openModal } from '../frame/prefs';
import { makeKit } from '../ui/dockFloat';
import './help.css';

interface Page { id: string; title: string }
const GUIDES: readonly Page[] = [{ id: 'scripts', title: 'Scripts' }, { id: 'plugins', title: 'Plugins' }];
const kit = makeKit('help', layoutOf([]));
const useHelp = create<{ open: boolean; id: string; part: string }>(() => ({ open: false, id: 'finding-your-way', part: '' }));
export const openHelp = (id?: string): void => { if (useHelp.getState().open) bringFront('help'); useHelp.setState({ open: true, part: '', ...(id && { id }) }); };
const close = (): void => useHelp.setState({ open: false });
/** a heading as the website's links name it (website/lib/markdown.mjs) */
const slug = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

function Doc({ front }: { front: boolean }) {
  const { id, part } = useHelp(), [pages, setPages] = useState<Page[]>([]), own = GUIDES.some((g) => g.id === id), text = useText(own ? `${id}.md` : `help/${id}.md`), at = useRef<HTMLDivElement>(null);
  const all = [...pages, ...GUIDES], list = useText('help/index.json');
  useEffect(() => { try { if (list) setPages(JSON.parse(list) as Page[]); } catch { /* (the guides are there still) */ } }, [list]);
  useDocKeys(front, null, close);
  useEffect(() => {
    const g = at.current?.firstElementChild, h = part && [...(at.current?.querySelectorAll('h3') ?? [])].find((x) => slug(x.textContent ?? '') === part);
    if (h) h.scrollIntoView(); else if (g) g.scrollTop = 0;
  }, [text, part]);
  const go: Go = { has: (p) => p === 'every-key' || all.some((x) => x.id === p), to: (p, h = '') => { if (p === 'every-key') openModal('settings', 'keys'); else useHelp.setState({ id: p, part: h }); } };
  return (
    <DocShell kit={kit} front={front} title="Help" icon="sc.guide" label="Help" className="en-doc" close={close} tool={{ icon: 'sc.guide', name: all.find((p) => p.id === id)?.title ?? 'Help' }}
      list={{ title: 'Help', icon: 'sc.guide', node: <div className="gx-pane"><Rows on={id} pick={(p) => useHelp.setState({ id: p, part: '' })} items={all.map((p) => ({ id: p.id, name: p.title }))} /></div> }}
      tabs={{}} view={<main className="viewport-host en-view hp-view"><div ref={at}><Guide text={text} go={go} /></div></main>} />
  );
}
export function HelpDoc() {
  const open = useHelp((s) => s.open), editing = useEditor((x) => x.editing), front = useDoc('help', open ? { title: 'Help', icon: 'sc.guide', kit, dirty: false, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
