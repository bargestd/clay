// project.html: a project that is not the city (?p=<its folder in projects/>), or with none named the list of them (./start.ts), which
// is up without the editor being fetched. Dev server only for now (tools/vite.projects.ts), as the editor is.
import '../../style.css';
import '../../platform/bar.css';
import { ownBar } from '../../platform/bar';
import type { ProjectFile } from '../../data/project';
import { startPage } from './start';

async function start(): Promise<void> {
  const id = new URLSearchParams(location.search).get('p');
  if (!id) { await startPage(); return; }
  // (a whole game with an editor of its own, opened from the app: clay-host's places.rs)
  if (id === '~city') { location.replace(import.meta.env.BASE_URL); return; }
  const r = await fetch(`/__projects/${encodeURIComponent(id)}/clay.project.json`, { cache: 'no-store' });
  if (!r.ok) { await startPage(r.status === 404 ? `There is no project “${id}”` : r.status === 403 ? 'You are no longer in that project: ask for a new invitation' : await r.text()); return; }
  const file = await r.json() as ProjectFile;
  await (await import('./open')).openOn(id, file);
}
ownBar();
void start();
