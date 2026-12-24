// The Garment tab (Kobina's #13: "a tab on the right when making or editing an outfit, for more control"; ADR-0039),
// in the dock's right column beside Body and Head. Its three views (ADR-0041, Kobina's flow of 25 Nov: "the garment d
// tab ... should now have 3 c tabs outfit settings, fit and garment options"):
// - Outfit settings, while the Wardrobe's Outfit is in hand (off otherwise): a section a layer that has a garment, its
//   title a heading of its own (not a muted label); in it a panel group a garment ("Top: …" and "Bottom: …" on a layer
//   with two, else the garment's name), and in that its settings (what it is, its sections of colours, print, tuck and
//   rings: WardrobePanel.tsx wornSections; a Bespoke one's Edit in Make). The layer picked in the Outfit opened and
//   scrolled to (Kobina, 25 Nov: "sections for layers (not muted labels) > panel groups for top bottom / layer content
//   > inner sections");
// - Fit: each worn garment's §14 numbers and the overlays (WardrobePanel.tsx FitView; the Wardrobe's own Fit view
//   until 25 Nov);
// - Physics: the live cloth (ADR-0043) on or off and dropped again, and each worn garment's stiffness, weight and
//   wrinkles (WardrobePanel.tsx PhysicsView; Kobina, 26 Nov: "make a new c tab in the garment d tab for these settings
//   so they're not repeated": the Outfit settings' and Make's stiffness and the Outfit's Physics section moved here,
//   the wind to the status bar);
// - Garment, while Make is in hand (off otherwise): the garment in hand's shape, parts, cloth, drape and motion, and its
//   save (MakePanel.tsx makeItems, saveItems).
// The view follows the Wardrobe's (garmentTab.ts garmentView): the Fit and the Physics stay when chosen.
import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Panel } from '../../ui/panel/Panel';
import { CompactTabbedView, type CompactTab } from '../../ui/CompactTabbedView';
import { button, buttons, custom, group, note, row, section, type Items } from '../../ui/panel/items';
import { Icon } from '@sculptor/ui/icons';
import { BASE_LAYER_GARMENT, type OutfitItem } from '../../../human/contract';
import { checkRecipe, type Recipe } from '../../../human/wardrobe/bespoke/recipe';
import { bandOf, categorySpec, cutFor } from '../../../human/wardrobe/format/registry';
import { useHuman, type HumanEditor } from '../model';
import { useWardrobe, type WardrobeDriver } from './driver';
import { garmentView, useGarmentTab, type GarmentView } from './garmentTab';
import { GARMENTS_URL, outfitOf, type LibraryGarment } from '../../../human/wardrobe/look/library';
import { MakeStatus, makeItems, saveItems, startMake, useMake } from './MakePanel';
import { CanvasGizmo, FitView, PhysicsView, SLOTS, wornSections } from './WardrobePanel';

/** what the tab needs of the pose editor: a clip played (PosePanel.tsx's PoseEditor) */
export interface Walker { setClip(name: string): void; play(on?: boolean): void }

const LINE_TITLES: Record<string, string> = { men: 'The men\'s', women: 'The women\'s', unisex: 'The unisex', toddler: 'The toddler\'s' };
const PART_TITLES: Record<string, string> = { top: 'Top', bottom: 'Bottom' };

/** a worn garment's recipe taken in hand in Make (its packed recipe, the one it was made from), with its colour */
async function editInMake(driver: WardrobeDriver, g: LibraryGarment, it: OutfitItem): Promise<void> {
  const res = await fetch(new URL(`${g.id}/recipe.json`, new URL(GARMENTS_URL, location.href)));
  if (!res.ok) throw new Error(`${g.name}: its recipe: HTTP ${res.status}`);
  const rec = checkRecipe(await res.json()) as Recipe;
  const slot = g.tintSlots[0];
  useGarmentTab.setState({ wardrobeTab: 'make' });
  startMake(rec, driver, slot ? it.tint?.[slot.name] : undefined);
}

/** the Outfit settings: a section a layer with a garment, a panel group a garment in it, its settings in that */
function OutfitSettings({ editor, driver, walk }: { editor: HumanEditor; driver: WardrobeDriver; walk?: () => void }) {
  const dna = useHuman((s) => s.dna);
  const library = useWardrobe((s) => s.library), places = useWardrobe((s) => s.places), issues = useWardrobe((s) => s.outfitIssues);
  const switches = useWardrobe((s) => s.switches);
  const { layer, picked } = useGarmentTab(useShallow((s) => ({ layer: s.layer, picked: s.picked })));
  const root = useRef<HTMLDivElement>(null);
  const outfit = dna ? outfitOf(dna) : { items: [] };
  const worn = outfit.items.map((it, k) => ({ it, k, g: driver.garment(it.garment) }))
    .filter((x): x is { it: OutfitItem; k: number; g: LibraryGarment } => x.it.garment !== BASE_LAYER_GARMENT && !!x.g);
  const layers = SLOTS.filter((s) => worn.some((x) => x.it.slot === s.slot));
  const at = layers.findIndex((s) => s.slot === layer);
  // the layer picked in the Outfit: its section opened and scrolled to. (Clay's sections keep their own open flag after
  // their first drawing, so a shut one is opened by its own title, as setPanelGroupsOpen opens a band; what is open
  // inside it stays as it was)
  useEffect(() => {
    const el = at >= 0 ? root.current?.querySelector<HTMLElement>(`[data-layer="${layer}"]`) : null;
    if (!el) return;
    if (el.querySelector(':scope > .section')?.classList.contains('section-collapsed')) el.querySelector<HTMLElement>(':scope > .section > .section-head > .section-title')?.click();
    requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }, [picked, at, layer]);
  if (!dna) return null;
  if (!library) return <Panel body items={[note('Loading the library…', { inline: true })]} />;
  if (!layers.length) {
    return <Panel body items={[note('No layer has a garment yet: pick one for a layer in the Wardrobe\'s Outfit. Each layer with a garment is set here.', { inline: true })]} />;
  }
  // (the outfit's items not worn on this body: validateOutfit's drops; their controls wait until they are worn again)
  const dropped = new Set(issues.filter((i) => i.item >= 0 && i.code !== 'tint').map((i) => i.item));
  /** a garment's panel group: "Top: …" or "Bottom: …" on a layer with two, else its name */
  const garmentGroup = ({ it, k, g }: { it: OutfitItem; k: number; g: LibraryGarment }, many: boolean) => {
    const cut = g.line ? cutFor(g.line, dna.body.sex) : true;
    const part = categorySpec(g.category).part;
    const own: Items = [
      g.line ? row('Cut', `${LINE_TITLES[g.line] ?? g.line}${cut ? '' : ', made again on this body (its cut is for the other side)'}`) : null,
      // (worn at this age as its band's version or a stand-in: format/versions.ts)
      ...switches.filter((s) => s.item === k).map((s) => note(`${s.message}.`, { inline: true, tone: s.how === 'version' ? undefined : 'warn', key: `switch-${k}` })),
      dropped.has(k) && !switches.some((s) => s.item === k) ? note('Kept in the outfit, not worn at this age: its settings wait until it is worn again.', { inline: true, tone: 'warn', key: `dropped-${k}` }) : null,
      ...(dropped.has(k) ? [] : wornSections(editor, driver, k, it, places)),
      !dropped.has(k) && buttons(
        g.recipe ? button(<><Icon name="chm.bake" size={12} /> Edit in Make</>, () => { void editInMake(driver, g, it).catch((e: unknown) => useMake.setState({ error: e instanceof Error ? e.message : String(e) })); },
          { title: 'Its recipe taken in hand in the Wardrobe\'s Make section: its shape, parts, cloth and drape, made again as you change them; saved as a garment of your own' }) : null,
        walk ? button(<><Icon name="chm.play" size={12} /> Walk in it</>, walk, { title: 'The walk played (the Anim tab and the bar under the view have every clip)' }) : null,
      ),
    ];
    return group(many ? `${PART_TITLES[part] ?? part}: ${g.name}` : g.name, own, { key: `garment-${k}`, tone: 'plain', open: true });
  };
  const current = at >= 0 ? layer : layers[0].slot;
  return (
    <div ref={root} className="chm-gt-settings">
      <div className="panel-body">
        {layers.map((s) => {
          const mine = worn.filter((x) => x.it.slot === s.slot);
          return (
            <div key={s.slot} className={`chm-gt-layer${s.slot === layer ? ' on' : ''}`} data-layer={s.slot}>
              <Panel items={[section(s.title, mine.map((x) => garmentGroup(x, mine.length > 1)), { key: `layer-${s.slot}`, open: s.slot === current })]} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** the Garment: the garment in hand in Make */
function MadeGarment({ driver, walk }: { driver: WardrobeDriver; walk?: () => void }) {
  // (the Make section's state in full: each change redraws the controls)
  const make = useMake();
  const dna = useHuman((s) => s.dna);
  if (!dna) return null;
  if (!make.recipe) {
    return <Panel body items={[note('Take a block or a recipe in hand in the Wardrobe\'s Make section: its shape, parts, cloth and drape are edited here.', { inline: true })]} />;
  }
  return <Panel body items={[
    custom('make-status', () => <MakeStatus />),
    ...makeItems(driver, dna.body.age, bandOf(dna.body.age), walk),
    group('Save', saveItems(driver), { key: 'garment-save', open: true }),
  ]} />;
}

export function GarmentPanel({ editor, driver, pe }: { editor: HumanEditor; driver: WardrobeDriver; pe?: Walker }) {
  const ui = useGarmentTab(useShallow((s) => ({ wardrobeTab: s.wardrobeTab, chosen: s.chosen })));
  // (the walk plays in the Anim mode, the pose editor's: the garment stays worn, and its tab stays where it is)
  const walk = pe ? () => { useHuman.setState({ mode: 'anim' }); pe.setClip('walk'); pe.play(true); } : undefined;
  const tabs: CompactTab[] = [
    // (and with the Uniforms in hand: a uniform worn is an outfit, its colours and prints set here)
    { id: 'settings', label: 'Outfit settings', icon: <Icon name="chm.wardrobe" size={12} />, disabled: ui.wardrobeTab !== 'outfit' && ui.wardrobeTab !== 'uniforms',
      title: ui.wardrobeTab === 'outfit' || ui.wardrobeTab === 'uniforms' ? 'The settings of each layer with a garment: its colours, print, tuck and rings' : 'The outfit\'s settings: with the Wardrobe\'s Outfit in hand',
      content: <OutfitSettings editor={editor} driver={driver} walk={walk} /> },
    { id: 'fit', label: 'Fit', icon: <Icon name="chm.strain" size={12} />, title: 'How each garment sits: draped once, looser or closer; its fit\'s numbers and the overlays', content: <FitView editor={editor} /> },
    { id: 'physics', label: 'Physics', icon: <Icon name="wind" size={12} />, title: 'The clothes as cloth: on or off, and each garment\'s stiffness, weight and wrinkles', content: <PhysicsView editor={editor} driver={driver} /> },
    { id: 'garment', label: 'Garment', icon: <Icon name="chm.bake" size={12} />, disabled: ui.wardrobeTab !== 'make',
      title: ui.wardrobeTab === 'make' ? 'The garment in hand: its shape, parts, cloth, drape and motion, and its save' : 'The garment being made: with the Wardrobe\'s Make in hand',
      content: <MadeGarment driver={driver} walk={walk} /> },
  ];
  return (<>
    {/* (the picture's handles for a ring the Outfit settings edit, while the Outfit is in hand) */}
    {ui.wardrobeTab === 'outfit' && <CanvasGizmo editor={editor} driver={driver} />}
    <CompactTabbedView tabs={tabs} activeId={garmentView(ui)} onActiveChange={(id) => { const v = id as GarmentView; useGarmentTab.setState({ chosen: v === 'fit' || v === 'physics' ? v : null }); }}
      ariaLabel="Garment" className="chm-preset-tabs" />
  </>);
}
