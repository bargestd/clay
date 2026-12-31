// What a project can be built for (docs/research/targets, T1 to T6). A project keeps only which it is for, and there only what differs
// from the project; how a target stands is what this Clay can do, so it is worked out here and never saved.
export type TargetId = 'web' | 'mac' | 'windows' | 'xbox' | 'ps5';
export interface Target { id: TargetId; name: string; /** this Clay builds it */ ready: boolean; about: string }
export const TARGETS: readonly Target[] = [
  { id: 'web', name: 'Web', ready: true, about: 'A folder to put on any web server. It plays in a browser.' },
  { id: 'mac', name: 'Mac', ready: true, about: 'An app that opens by itself, about 270 MB. It is made on a Mac, and Apple warns whoever opens it until it is signed.' },
  { id: 'windows', name: 'Windows', ready: true, about: 'A folder with a program in it, about 380 MB, made on any computer. The first time, Clay fetches 159 MB from Electron’s page on GitHub. Windows may warn whoever opens it until it is signed.' },
  { id: 'xbox', name: 'Xbox', ready: false, about: 'Clay cannot build it yet. It will need a renderer without a browser, and Microsoft’s developer programme.' },
  { id: 'ps5', name: 'PlayStation 5', ready: false, about: 'Clay cannot build it yet. It will need a renderer without a browser, and Sony’s approval and kit.' },
];
/** what a project is for: as it says, or the web */
export const targetsOf = (p: { targets?: Partial<Record<TargetId, object>> }): TargetId[] => { const l = TARGETS.filter((t) => p.targets && Object.hasOwn(p.targets, t.id)).map((t) => t.id); return p.targets ? l : ['web']; };
