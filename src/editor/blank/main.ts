// project.html: a project that is not the city (?p=<its folder in projects/>), or with none named the list of them (./start.ts), which
// is up without the editor being fetched. Dev server only for now (tools/vite.projects.ts), as the editor is.
import '../../style.css';
import type { ProjectFile } from '../../data/project';
import { startPage } from './start';

async function start(): Promise<void> {
  const id = new URLSearchParams(location.search).get('p');
  if (!id) { await startPage(); return; }
  const r = await fetch(`/__projects/${encodeURIComponent(id)}/clay.project.json`, { cache: 'no-store' });
  if (!r.ok) { await startPage(`There is no project “${id}”`); return; }
  const file = await r.json() as ProjectFile;
  await (await import('./open')).openOn(id, file);
}
void start();
