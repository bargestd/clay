// A folder's icon, by its name: Atom Material Icons again (./icons, MIT; made into one file by tools/editor/foldericons.mjs), shut and open, in their
// own colours or in the text's. The set is fetched with the first folder that is drawn; a plain folder stands there until then.
import { useEffect, useMemo, useState } from 'react';
import { useCodeSet } from './prefs';

interface Set { names: Record<string, string>; icons: Record<string, [string, string]> }
let set: Set | null = null, asked: Promise<void> | null = null;
const SHUT = '<svg viewBox="0 0 24 24"><path fill="#78909c" d="M10 4H4c-1.110 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8z"/></svg>';
/** in the text's own colour: the folder faint, and its mark over it */
const plainOf = (svg: string): string => { let n = 0; return svg.replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"').replace(/stroke="(?!none)[^"]*"/g, 'stroke="currentColor"').replace(/<path /g, (p) => (n++ ? p : '<path opacity=".5" ')); };
/** the folder a name is for: as it is, or without its last s, or by its last word (old-enemies: enemies) */
const kindOf = (s: Set, name: string): string => { const n = name.toLowerCase(), one = (x: string): string | undefined => s.names[x] ?? s.names[x.replace(/s$/, '')] ?? s.names[`${x}s`]; return one(n) ?? one(n.slice(n.lastIndexOf('-') + 1)) ?? 'folder'; };

export function FolderIcon({ name, open, size = 15 }: { name: string; open?: boolean; size?: number }) {
  const plain = useCodeSet((s) => s.icons === 'plain'), [here, setHere] = useState(!!set);
  useEffect(() => { if (here) return; let on = true; void (asked ??= import('./icons/folders.json').then((m) => { set = m.default as unknown as Set; }, () => { asked = null; })).then(() => { if (on && set) setHere(true); }); return () => { on = false; }; }, [here]);
  const html = useMemo(() => { const svg = here && set ? set.icons[kindOf(set, name)][open ? 1 : 0] : SHUT; return plain ? plainOf(svg) : svg; }, [here, name, open, plain]);
  // (our own file's drawings, never anything typed)
  return <i className="fd-ic" aria-hidden="true" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />;
}
