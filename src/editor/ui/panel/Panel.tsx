// Draws a pane from its items (items.ts): panel groups as Clay's bands (collapsible), sections as Clay's sections,
// inner sections as headings, and each field as Clay's control for it (a drag one undo step: HistorySlider; a switch,
// a choice, a colour one step each, opened by the item's own onChange as the module wants it).
import type { ReactNode } from 'react';
import { Btn, Check, CollapsibleCard, Color, Divider, InfoCard, PanelGroup, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { HistoryTextField } from '@sculptor/ui/HistoryTextField';
import { ScrubField, fitsScrub } from '../ScrubField';
import type { Item, Items } from './items';

/** each item's key among its siblings: its own, else its kind and name, made unique (a key stays the same while
 *  its item's value changes: the control keeps its state, a drag in particular) */
function keyed(items: Items): [string, Item][] {
  const seen = new Map<string, number>(), out: [string, Item][] = [];
  for (const it of items) {
    if (!it) continue;
    // (a label's change mark, " •", is not part of its name: a slider whose label gains it mid-drag keeps its drag)
    const name = it.key ?? `${it.type}:${'title' in it ? it.title : 'label' in it && typeof it.label === 'string' ? it.label.replace(/ •$/, '') : ''}`;
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    out.push([n ? `${name}#${n}` : name, it]);
  }
  return out;
}

/** a field's description as its label's tooltip (Kobina, 18 Oct 2026: "the settings options have a lot of noisy
 *  descriptions. add those descriptions to title attributes of the label"): a wrapper with no box of its own
 *  (display: contents), so the field lays out as it would alone, and the label marked as having one */
const Tip = ({ text, children }: { text?: string; children: ReactNode }) => (text ? <div className="tip" title={text}>{children}</div> : <>{children}</>);

function Node({ it }: { it: Item }): ReactNode {
  switch (it.type) {
    case 'group':
      return <PanelGroup kind={it.tone ?? 'selection'} title={it.title} defaultOpen={it.open} hue={it.hue}><PanelItems items={it.items} /></PanelGroup>;
    case 'section':
      return it.card
        ? <CollapsibleCard title={it.title} defaultOpen={it.open} wide={it.wide}>{renderItems(it.items)}</CollapsibleCard>
        : <Section title={it.title} defaultOpen={it.open} wide={it.wide} tip={it.hint}>{renderItems(it.items)}</Section>;
    case 'sub':
      return <><div className="panel-sub">{it.title}</div>{renderItems(it.items)}</>;
    case 'slider': {
      // a range of few steps is Kobina's scrub field, its unit after the number; a larger one Clay's slider, the unit
      // in its label (ScrubField.tsx `fitsScrub`; Kobina, 9 Nov 2026: "about 40% of them when the range not large")
      const step = it.step ?? 0.01;
      if (it.scrub || fitsScrub(it.min, it.max, step)) {
        return <ScrubField label={it.label} history={it.history} hint={it.hint} value={it.value} min={it.min} max={it.max} step={step} suffix={it.suffix} precision={it.precision} onChange={it.onChange} />;
      }
      const label = it.suffix ? `${it.label} (${it.suffix.trim()})` : it.label;
      return <Tip text={it.hint}><HistorySlider label={label} history={it.history ?? it.label} value={it.value} min={it.min} max={it.max} step={step} onChange={it.onChange} /></Tip>;
    }
    case 'switch':
      return <Tip text={it.hint}><Toggle label={it.label} value={it.value} mixed={it.mixed} title={it.title} onChange={it.onChange} /></Tip>;
    case 'check':
      return <Tip text={it.hint}><Check label={it.label} value={it.value} onChange={it.onChange} /></Tip>;
    case 'select':
      return <Tip text={it.hint}><Select label={it.label} value={it.value} options={it.options} onChange={it.onChange} /></Tip>;
    case 'color':
      return <Color label={it.label} value={it.value} onChange={it.onChange} />;
    case 'text':
      return <HistoryTextField label={it.label} history={it.history ?? it.label} value={it.value} onChange={it.onChange} />;
    case 'button':
      return <Btn onClick={it.onClick} title={it.title} active={it.active}>{it.label}</Btn>;
    case 'buttons':
      return <div className="btn-row">{it.items.map((b, k) => <Btn key={b.key ?? k} onClick={b.onClick} title={b.title} active={b.active}>{b.label}</Btn>)}</div>;
    case 'note':
      return it.inline ? <p className="hint">{it.text}</p> : <InfoCard tone={it.tone}>{it.text}</InfoCard>;
    case 'row':
      return <div className="kv"><span>{it.label}</span><b>{it.value}</b></div>;
    case 'divider':
      return <Divider />;
    case 'custom':
      return <>{it.render()}</>;
  }
}

/**
 * The items as children of a section or a band. A note becomes Clay's InfoCard element itself, a direct child, so a
 * section lifts it to a glyph on its title row (controls.tsx partitionHints reaches through fragments only).
 */
function renderItems(items: Items): ReactNode[] {
  return keyed(items).map(([k, it]) => (it.type === 'note' && !it.inline ? <InfoCard key={k} tone={it.tone}>{it.text}</InfoCard> : <Node key={k} it={it} />));
}

function PanelItems({ items }: { items: Items }) {
  return <>{renderItems(items)}</>;
}

/** a pane: its items in Clay's panel body */
export function Panel({ items, body = false }: { items: Items; body?: boolean }) {
  return body ? <div className="panel-body">{renderItems(items)}</div> : <>{renderItems(items)}</>;
}
