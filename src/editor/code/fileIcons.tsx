// What a file is written in, as an icon: Atom Material Icons (./icons, MIT), in their own colours or in the one of the text beside them
// (Settings, Code). Known to the menus and the docks as `file:js` and so on.
import { registerIcon, type IconProps } from '@sculptor/ui/icons';
import consoleSvg from './icons/console.svg?raw';
import cpp from './icons/cpp.svg?raw';
import js from './icons/js.svg?raw';
import json from './icons/json.svg?raw';
import markdown from './icons/markdown.svg?raw';
import plugin from './icons/plugin.svg?raw';
import rust from './icons/rust.svg?raw';
import text from './icons/text.svg?raw';
import ts from './icons/typeScript.svg?raw';
import zig from './icons/zig.svg?raw';
import { useCodeSet } from './prefs';

const made = (svg: string) => {
  const box = /viewBox="([^"]+)"/.exec(svg)![1], over = /<svg[^>]* fill="([^"]+)"/.exec(svg)?.[1] ?? 'currentColor';
  const paths = [...svg.matchAll(/<path ([^>]*)\/?>/g)].map((m) => ({ d: / ?\bd="([^"]+)"/.exec(m[1])![1], fill: /fill="([^"]+)"/.exec(m[1])?.[1] ?? over }));
  return function FileIcon({ size = 14, className }: IconProps) {
    const plain = useCodeSet((s) => s.icons === 'plain');
    return <svg className={className} width={size} height={size} viewBox={box} aria-hidden="true">{paths.map((p, i) => <path key={i} d={p.d} fill={plain ? 'currentColor' : p.fill} stroke="none" />)}</svg>;
  };
};
const ICONS = { js: made(js), rs: made(rust), zig: made(zig), cpp: made(cpp), json: made(json), md: made(markdown), ts: made(ts), txt: made(text), plugin: made(plugin), console: made(consoleSvg) };
for (const [k, I] of Object.entries(ICONS)) registerIcon(`file:${k}`, I);
/** the name of a file's icon, by its end */
export const iconOf = (file: string): string => { const e = file.slice(file.lastIndexOf('.') + 1); return `file:${e === 'hpp' || e === 'h' || e === 'cc' ? 'cpp' : e === 'mjs' ? 'js' : e in ICONS ? e : 'txt'}`; };
