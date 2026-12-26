// A module's Properties drawn from its pane (items.ts): the component the Inspector draws for the selected entity.
// The builder runs while the component draws, so it may use React's hooks (each builder its own, always in the same
// order: none inside a condition). The Object group (the row's name, kind and id) comes last, with any rows the pane
// files under it (a group keyed OBJECT).
import type { ComponentType } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import type { GroupItem, Items } from './items';
import { Panel } from './Panel';
import { OBJECT, ObjectGroup } from './ObjectGroup';

export type PaneComponent = ComponentType<{ entity: EntityBase }> & { ownsObject?: boolean; build?: (e: EntityBase) => Items };

export function panelProps(build: (e: EntityBase) => Items): PaneComponent {
  const PanelProps: PaneComponent = function PanelProps({ entity }: { entity: EntityBase }) {
    const items = build(entity), obj = items.find((it): it is GroupItem => !!it && it.type === 'group' && it.key === OBJECT);
    return <><Panel items={obj ? items.filter((it) => it !== obj) : items} /><ObjectGroup entity={entity} items={obj?.items} /></>;
  };
  // (the Inspector leaves its own Object group out)
  PanelProps.ownsObject = true;
  // (the options bar takes the pane's first few choices and numbers: src/editor/frame/BarFields.tsx)
  PanelProps.build = build;
  return PanelProps;
}
