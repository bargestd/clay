// The list on the left (or in the dock: Settings), as three compact tabs (Kobina, 31 Dec 2026; docs/research/studio, D8): Scene entities,
// what stands in this world; Drive, folders on this computer; Project, the files that are the project's own.
import { create } from 'zustand';
import Hierarchy from '@sculptor/ui/Hierarchy';
import { DrivePane } from '../project/DrivePane';
import { ProjectPane } from '../project/ProjectPane';
import { CompactTabbedView } from '../ui/CompactTabbedView';
import { ListCount, ListMenu } from './ListHead';
import '../project/project.css';

export type ListTab = 'scene' | 'drive' | 'project';
export const useListTab = create<{ tab: ListTab }>(() => ({ tab: 'scene' }));

export function SceneList() {
  const tab = useListTab((s) => s.tab);
  return (
    // (the entities stay as they were left, folders and scroll; the other two are drawn only while they show)
    <CompactTabbedView className="fr-lt" ariaLabel="The list" keepMounted activeId={tab} onActiveChange={(id) => useListTab.setState({ tab: id as ListTab })} trailing={<ListMenu />}
      tabs={[
        { id: 'scene', title: 'Scene entities: what stands in this world', label: <>Scene entities<ListCount /></>, content: <Hierarchy /> },
        { id: 'drive', title: 'Drive: folders on this computer', label: 'Drive', content: tab === 'drive' && <DrivePane /> },
        { id: 'project', title: 'Project: the files this project owns', label: 'Project', content: tab === 'project' && <ProjectPane /> },
      ]} />
  );
}
