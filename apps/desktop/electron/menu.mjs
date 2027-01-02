// The menu bar: the places of ../menu.json, with what the page puts in them (src/platform/appMenu.ts). Where only ticks and greys are other,
// the menu that is there is changed; else it is made again. As tauri/src/menu.rs.
import { Menu } from 'electron';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mac = process.platform === 'darwin', LAY = JSON.parse(readFileSync(join(import.meta.dirname, '../menu.json'), 'utf8'))[mac ? 'mac' : 'other'], KINDS = new Set(['do', 'tick', 'menu', 'line']);
const NAMED = { Del: 'Delete', '↵': 'Enter', '⇥': 'Tab', '←': 'Left', '→': 'Right', '↑': 'Up', '↓': 'Down', '−': '-', '+': 'Plus' };
const accelerator = (k) => `${k.includes('⌘') ? 'CmdOrCtrl+' : ''}${k.includes('⌥') ? 'Alt+' : ''}${k.includes('⇧') ? 'Shift+' : ''}${((l) => NAMED[l] ?? l)(k.replace(/[⇧⌥⌘]/g, ''))}`;
/** a page's rows, as rows and nothing else */
const clean = (l, deep = 0) => (Array.isArray(l) && deep < 5 ? l.slice(0, 400).filter((r) => r && KINDS.has(r.kind)).map((r) => ({ kind: r.kind, id: String(r.id ?? ''), label: String(r.label ?? '').slice(0, 200), key: r.key ? String(r.key).slice(0, 12) : '', on: !!r.on, off: r.off ? String(r.off).slice(0, 300) : '', items: r.kind === 'menu' ? clean(r.items, deep + 1) : [] })) : []);

/** own: what the app's own rows do. chosen: a row of the page's was */
export function menuBar(own, chosen) {
  let shape = '', rows = new Map();
  const line = { type: 'separator' };
  const title = (r) => {
    if (!r.key) return { label: r.label };
    // (a Mac's menu takes a key that has no ⌘ in it before the page is asked, in a field one types in too: it is written in the name instead.
    //  Elsewhere every key is shown, and none is taken)
    return mac && !r.key.includes('⌘') ? { label: `${r.label} (${r.key})` } : { label: r.label, accelerator: accelerator(r.key), registerAccelerator: false };
  };
  const made = (r) => (r.kind === 'line' ? line : r.kind === 'menu' ? { id: r.id, label: r.label, enabled: !r.off, submenu: r.items.length ? tidy(r.items.map(made)) : [{ label: 'Nothing here', enabled: false }] }
    : { id: r.id, ...title(r), type: r.kind === 'tick' ? 'checkbox' : 'normal', ...(r.kind === 'tick' ? { checked: r.on } : {}), enabled: !r.off, toolTip: r.off || '', click: () => chosen(r.id) });
  /** no rule at an end, and no two together */
  const tidy = (l) => l.filter((x, i) => x !== line || (l.slice(0, i).some((y) => y !== line) && l[i + 1] && l[i + 1] !== line));
  const app1 = (x) => (x.app === 'recent' ? (mac ? [{ role: 'recentDocuments', label: 'Open Recent', submenu: [{ role: 'clearRecentDocuments' }] }] : []) : [{ label: x.label, ...(x.key ? { accelerator: accelerator(x.key) } : {}), click: () => own[x.app]() }]);
  const part = (x, slots) => (x.line ? [line] : x.app ? app1(x) : x.role ? [{ role: x.role }] : slots[x.slot]?.length ? slots[x.slot].map(made) : (x.else ?? []).map((y) => ({ role: y.role })));
  const skeleton = (l) => l.map((r) => [r.kind, r.id, r.label, r.key, skeleton(r.items)]);

  function set(said) {
    const slots = Object.fromEntries(Object.entries(said && typeof said === 'object' ? said : {}).slice(0, 40).map(([k, v]) => [k, clean(v)])), now = JSON.stringify(Object.entries(slots).map(([k, l]) => [k, skeleton(l)]));
    if (now === shape) {
      const walk = (l) => { for (const r of l) { const i = rows.get(r.id); if (i) { i.enabled = !r.off; i.toolTip = r.off; if (r.kind === 'tick') i.checked = r.on; } walk(r.items); } };
      for (const l of Object.values(slots)) walk(l);
      return;
    }
    shape = now;
    const bar = Menu.buildFromTemplate(LAY.map((m) => ({ label: m.label, ...(m.window ? { role: 'window' } : m.help ? { role: 'help' } : {}), submenu: tidy(m.items.flatMap((x) => part(x, slots))) })).filter((m) => m.submenu.length || m.role));
    rows = new Map();
    const find = (menu) => { for (const i of menu.items) { if (i.id) rows.set(i.id, i); if (i.submenu) find(i.submenu); } };
    find(bar);
    Menu.setApplicationMenu(bar);
  }
  set({});
  return set;
}
