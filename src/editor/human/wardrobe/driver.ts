// The Wardrobe's driver in the Adam window (I1, I2; ADR-0025): the outfit the DNA keeps (`wardrobe`), fitted in
// the wardrobe's worker (src/human/wardrobe/runtime/worker.ts) to the body baked last, drawn by the view (view.ts) and
// posed with the body (the poser's onPosed). An outfit change is the look's (model.ts lookOnly): no bake, a fit. The
// worker is started the first time there is something to wear; until then the window costs nothing more.
//
// Under 18 the outfit is worn over the built-in base layer whatever it holds (format/outfit.ts validateOutfit, W12):
// the stage draws that layer (stage.ts setBaseLayer), so it is never sent to the fit, and the panel cannot take it off.
import { readHatVolume } from '../../../human/hair/hat';
import { create } from 'zustand';
import type { HumanDNA } from '../../../human/dna.gen';
import type { GarmentPin, Outfit } from '../../../human/contract';
import type { OutfitIssue } from '../../../human/wardrobe/format/outfit';
import type { AgeSwitch } from '../../../human/wardrobe/format/versions';
import { bandOf, cutFor } from '../../../human/wardrobe/format/registry';
import { checkRecipe, type ColourBlock, type Recipe } from '../../../human/wardrobe/bespoke/recipe';
import { GARMENT_LEVELS, type AgeBand, type RGB } from '../../../human/wardrobe/format/types';
import type { FittedGarment } from '../../../human/wardrobe/runtime/fitter';
import type { RingPlace } from '../../../human/wardrobe/runtime/cloth';
import { WardrobeClient, expectReply } from '../../../human/wardrobe/runtime/client';
import { clothOfRows, clothRows, fitItems, pantsUnder, showFit, wornBy, type ClothRow } from '../../../human/wardrobe/dress';
import type { WearItem } from '../../../human/wardrobe/runtime/protocol';
import type { HeelStance } from '../../../human/wardrobe/runtime/heel';
import type { LevelTopology } from '../../../human/protocol';
import { PACK_URL, useHuman, type HumanEditor } from '../model';
import type { HumanStage } from '../stage';
import { GARMENTS_URL, libraryOf, loadLibrary, outfitOf, withGarment, type LibraryGarment } from '../../../human/wardrobe/look/library';
import type { GarmentManifest } from '../../../human/wardrobe/format/types';
import { GarmentView, OVERLAYS0, type ItemLook, type Overlays } from '../../../human/wardrobe/look/view';
import { LiveCloth, useLive, useMadeCloth, type GarmentCloth, type LiveFrame } from './live';
import { wind } from '../../../core/wind';
import type { GarmentHit } from './pins';
import type * as THREE from 'three';
import { FABRICS_URL } from '../../../human/wardrobe/look/detail';
import { importer, want } from './ImporterPanel';
import { SLIDER_PAUSE } from './MakePanel';
import type { MakeFabric } from '../../../human/wardrobe/look/fabrics';
import { PlacedShoes } from './shoes';
import { PlacedJewellery } from './jewellery';
import type { RingTool } from './gizmo';

export interface WornReport { id: string; name: string; slot: string; report: Record<string, unknown> | null }

export type { ClothRow } from '../../../human/wardrobe/dress';

export interface WardrobeUi {
  /** the library's index */
  library: LibraryGarment[] | null;
  libraryError: string;
  /** the worker: not started (nothing worn yet), loading the pack, ready, or failed */
  worker: 'off' | 'loading' | 'ready' | 'error';
  error: string;
  fitting: boolean;
  /** the last fit's time in the worker, and the fits landed (the shots wait on it) */
  ms: number; fits: number;
  /** the outfit's problems (validateOutfit) and the fit's */
  outfitIssues: OutfitIssue[]; fitIssues: string[];
  /** the outfit's garments worn in another's place at this age: a band's version, a stand-in, or none (versions.ts) */
  switches: AgeSwitch[];
  /** each garment worn: its fit's report (§14's numbers), its rings where they stand */
  worn: WornReport[];
  places: Record<string, RingPlace[]>;
  overlays: Overlays;
  /** the ring the picture's gizmo edits (gizmo.ts): a garment's id, the ring's name, a pair's both, the panel's
   *  section for it, and the gizmo's tool (Clay's Move, Turn or Stretch) */
  ring: { garment: string; ring: string; rings?: string[]; key?: string; tool?: RingTool } | null;
  /** J5: the stance the worn shoes give (null without shoes) */
  stance: HeelStance | null;
  /** each garment drawn's cloth, in the fit's order */
  cloth: ClothRow[];
}

export const useWardrobe = create<WardrobeUi>(() => ({
  switches: [],
  library: null, libraryError: '', worker: 'off', error: '', fitting: false, ms: 0, fits: 0, outfitIssues: [], fitIssues: [], worn: [], places: {},
  overlays: OVERLAYS0, ring: null, stance: null, cloth: [],
}));
const set = useWardrobe.setState;
/** the longest a pose is held for its cloth (ms, ADR-0043): a slower cloth's body drawn without it */
const HELD_MS = 250;
/** no wind (the window's stage not up) */
const STILL = { x: 0, y: 0, z: 0 } as const;
const get = useWardrobe.getState;

/** the DNA's fields the fit reads: the shape (the look's, the name's, the pins' and the outfit's left out) */
function shapeKey(d: HumanDNA): string {
  return JSON.stringify({ ...d, skin: 0, eyes: 0, mouth: 0, hair: 0, eyebrows: 0, eyelashes: 0, facialHair: 0, colorFromHair: 0, bodyHair: 0, wardrobe: 0, name: 0, tags: 0, pins: 0 });
}
/** the outfit's fields the fit reads (the tints left out: they are the view's) */
const fitKey = (items: WearItem[]) => JSON.stringify(items);
/** what a garment made on the wearer was made for: the body, and its stiffness when the outfit gives it one */
const wearerKey = (dna: HumanDNA, stiffness?: number) => `${JSON.stringify(dna.body).slice(1, -1)}${stiffness !== undefined ? `|stiffness ${stiffness}` : ''}`;

export class WardrobeDriver {
  private client: WardrobeClient | null = null;
  private started: Promise<void> | null = null;
  private view: GarmentView | null = null;
  /** the placed shoes (shoes.ts: the drive's models as made, fitted at the age stops), drawn here, not the worker's */
  readonly shoes: PlacedShoes;
  /** the jewellery worn (jewellery.ts: the drive's pieces, rigid, carried by their bones), drawn here */
  readonly jewellery: PlacedJewellery;
  /** a placed shoe is worn (its stance the poses', not the worker's) */
  private placedOn = false;
  private key = '';
  private posed: { street: Float32Array; skin: number; extra: Float32Array } | null = null;
  private fitted = false;
  private readonly unsub: (() => void)[] = [];
  private lib = new Map<string, LibraryGarment>();
  /** the outfit on show, as worn (for the tints and the panel) */
  worn: Outfit = { items: [] };
  /** Bespoke P3.4: the Make section's garment, worn over the DNA's outfit in its slot while the section is open (not
   *  in the DNA: it isn't in the library) */
  private made: LibraryGarment | null = null;
  /** the made garment's colour blocks as Make edits them, drawn at once over the ones it was made with (null: those;
   *  a remake bakes them into its recipe) */
  private madeBlocks: ColourBlock[] | null = null;
  private madePreview: Outfit | null = null;
  private madeDetail: { id: string; detail: NonNullable<GarmentManifest['detail']> } | null = null;
  /** ADR-0035: a line's garment worn by a body outside the side its reference is cut for (registry cutFor), made again
   *  on that body in the importer's worker (a men's shirt cut on sex 1 refitted to a woman strains on her bust): by its
   *  library id, what it was made for (wearerKey) and the made garment's id (null when it could not be made: the packed one is
   *  fitted) */
  private onWearer = new Map<string, { key: string; made: Promise<string | null> }>();
  /** a made-on-the-wearer garment's id, to its library id (what the panel names and edits) */
  private wornAs = new Map<string, string>();
  /** a garment worn for this age in place of the outfit's (its band's version, or a stand-in), to the outfit's: the
   *  panel edits the garment chosen, its rings by their names */
  private wornFor = new Map<string, string>();
  private wearerSerial = 0;
  private fabrics: Promise<MakeFabric[]> | null = null;
  /** ADR-0043: the worn garments' live cloth; the fit it was made for, each garment's cloth, the last pose's
   *  skinned garments (null at rest) */
  private readonly live = new LiveCloth((f, n) => this.liveFrame(f, n));
  private fittedNow: FittedGarment[] = [];
  /** each fitted garment's stiffness and weight for the live cloth (undefined: not simulated) */
  private clothNow: (GarmentCloth | undefined)[] = [];
  /** the pins and the rules each garment's cloth was made with (a change makes it again) */
  private pinKey = '';
  /** the pins shown on the garments (the Physics tab open) */
  private pinsOn = false;
  private posedGarments: { positions: Float32Array; normals: Float32Array }[] | null = null;
  /** while the stage holds the poses for the cloth (stage.ts holdPoses): each pose's skinned garments by its number,
   *  placed with its body */
  private heldGarments: { n: number; gs: { positions: Float32Array; normals: Float32Array }[] }[] = [];

  constructor(readonly editor: HumanEditor) {
    editor.wardrobe = this;
    this.shoes = new PlacedShoes(editor);
    this.jewellery = new PlacedJewellery(editor);
    editor.onPosed = (p) => this.onPosed(p);
    this.unsub.push(useHuman.subscribe((s, prev) => { if (s.baked !== prev.baked) void this.refit(); }));
    this.unsub.push(useWardrobe.subscribe((s, prev) => { if (s.overlays !== prev.overlays) this.view?.setOverlays(s.overlays); }));
    // (the garment in hand's cloth, Make's: the live cloth re-weighted, the wrinkles drawn)
    this.unsub.push(useMadeCloth.subscribe(() => this.retune()));
    // (the cloth made again: its carried points, the pins shown)
    this.unsub.push(useLive.subscribe((s, prev) => { if (s.carried !== prev.carried) this.showPins(); }));
    this.unsub.push(useLive.subscribe((s, prev) => {
      if (s.on !== prev.on) this.startLive();
      // (a cloth that failed or stopped draws no frame to let the held poses go)
      else if (s.state !== prev.state && (s.state === 'error' || s.state === 'off')) this.holdPoses(false);
    }));
    void this.loadLibrary();
  }

  /** the window's stage is up (again): the garments drawn on it, the outfit fitted to what it shows */
  attached(): void {
    this.key = '';
    // (the body's level changed: the outfit fitted at it, its garments' own level and hide)
    const st = this.editor.stage;
    if (st) st.onLevel = () => void this.refit();
    void this.refit();
  }

  /** The garments' level: the body's (Kobina, 28 Nov 2026: "align LODs for body, hair, clothing": a street level's
   *  body wore the editor's 12,000-triangle garments, its skin drawn whole under them), each garment's own level of
   *  it with its hide over that level's body; the editor's while a garment made here is worn (the worker has only its
   *  editor level) */
  private levelFor(items: WearItem[]): number {
    const l = this.editor.stage?.bodyLevel ?? 'editor', n = Math.max(0, GARMENT_LEVELS.indexOf(l));
    return n && items.every((i) => this.lib.has(i.id) && i.id !== this.made?.id) ? n : 0;
  }
  /** the levels as the Levels panel last cut them (levels.bin): this worker's when it starts */
  private cutBytes: Uint8Array | null = null;
  /** the street's levels cut again (model.ts recut): the garments' hides made for them, and the body drawn at them with
   *  its hide at once, so neither is seen without the other. Nothing is fitted again but at a ring's edit */
  async recut(levels: LevelTopology[], bytes: Uint8Array): Promise<void> {
    this.cutBytes = bytes;
    const level = this.fitLevel, worn = this.fitted;
    if (!worn || !this.client) { this.editor.stage?.setLevels(levels); return; }
    await this.start();
    expectReply(await this.client.ask({ type: 'levels', bytes }), 'levels');
    // (the editor's level is not one of them: its hide holds)
    if (!level) { this.editor.stage?.setLevels(levels); return; }
    this.cut = levels;
    this.key = '';
    await this.refit();
    // (a refit overtaken or refused: drawn with no hide, whole under the clothes, till the next)
    if (this.cut === levels) { this.cut = null; this.editor.stage?.setLevels(levels, null); }
  }
  private cut: LevelTopology[] | null = null;
  /** the level the outfit on show was fitted at */
  private fitLevel = 0;

  async loadLibrary(again = false): Promise<void> {
    if (get().library && !again) return;
    try {
      const l = await loadLibrary();
      this.lib = new Map(l.map((g) => [g.id, g]));
      set({ library: l, libraryError: '' });
      this.key = '';
      void this.refit();
    } catch (e) { set({ libraryError: e instanceof Error ? e.message : String(e) }); }
  }
  garment(id: string): LibraryGarment | undefined { return this.lib.get(this.wornAs.get(id) ?? id) ?? (this.made?.id === id ? this.made : undefined); }

  /** Bespoke P3.4: a garment made in the importer's worker worn in its slot over the DNA's outfit (the one it replaces
   *  dropped from the wardrobe's worker); its detail atlas held by the view */
  async wearMade(manifest: GarmentManifest, lod: Uint8Array): Promise<number> {
    const t0 = performance.now();
    await this.start();
    const was = this.made?.id;
    const r = await this.client!.ask({ type: 'put', garment: manifest.id, manifest, lod, ...(was && was !== manifest.id ? { drop: [was] } : {}) });
    expectReply(r, 'put');
    if (was && was !== manifest.id) this.viewOn()?.setDetailBytes(was, null);
    this.made = libraryOf(manifest);
    this.madeDetail = null;
    this.madeBlocks = null;
    const dna = useHuman.getState().dna;
    const lib = (id: string) => this.garment(id);
    const part = manifest.category.startsWith('top.') ? 'top' : manifest.category.startsWith('bottom.') ? 'bottom' : null;
    this.madePreview = withGarment(dna ? outfitOf(dna) : { items: [] }, manifest.layer, part, this.made, lib);
    await this.refit();
    return performance.now() - t0;
  }

  /** the made garment's look, made after it is worn: its detail drawn now and on every fit after */
  setMadeLook(id: string, detail: NonNullable<GarmentManifest['detail']>, rgba: Uint8Array): void {
    if (this.made?.id !== id) return;
    this.madeDetail = { id, detail };
    this.viewOn()?.setDetailBytes(id, rgba, detail.size);
    this.viewOn()?.setDetail(id, detail);
  }

  /** the Make section's garment worn now, its id */
  get madeId(): string | null { return this.made?.id ?? null; }

  /** the made garment's colour (ADR-0038, Kobina's #6): its item's tint, drawn at once (the fit reads no tint) */
  setMadeTint(id: string, tint: Record<string, RGB>): void {
    if (this.made?.id !== id || !this.madePreview) return;
    this.madePreview = { items: this.madePreview.items.map((i) => (i.garment === id ? { ...i, tint: { ...(i.tint ?? {}), ...tint } } : i)) };
    void this.refit();
  }

  /** the made garment's fabric colours and colour blocks as Make edits them, drawn at once (no remake: the next one
   *  bakes them in from the recipe); `fabricColours` null its fabric's as made */
  setMadeColours(id: string, c: { fabricColours?: RGB[] | null; blocks?: ColourBlock[] }): void {
    if (this.made?.id !== id || !this.madePreview) return;
    if (c.blocks) this.madeBlocks = c.blocks;
    if (c.fabricColours !== undefined) this.madePreview = { items: this.madePreview.items.map((i) => (i.garment === id ? { ...i, fabricColours: c.fabricColours ?? undefined } : i)) };
    void this.refit();
  }

  /** the Make section closed: its garment taken off, the DNA's outfit worn again */
  endMade(): void {
    if (!this.made) return;
    this.viewOn()?.setDetailBytes(this.made.id, null);
    this.made = null;
    this.madeDetail = null;
    this.madePreview = null;
    void this.refit();
  }

  /** the worker, the pack and the library loaded (once) */
  private start(): Promise<void> {
    if (!this.started) {
      set({ worker: 'loading', error: '' });
      const c = new WardrobeClient();
      this.client = c;
      this.started = c.ask({ type: 'load', packUrl: new URL(PACK_URL, location.href).href, garmentsUrl: new URL(GARMENTS_URL, location.href).href })
        .then(async (r) => { expectReply(r, 'load'); if (this.cutBytes) expectReply(await c.ask({ type: 'levels', bytes: this.cutBytes }), 'levels'); set({ worker: 'ready' }); })
        .catch((e: unknown) => { set({ worker: 'error', error: e instanceof Error ? e.message : String(e) }); this.started = null; c.terminate(); this.client = null; throw e; });
    }
    return this.started;
  }

  /** the view on the window's stage now (made, or moved to a new one), its look the stage's */
  private viewOn(): GarmentView | null {
    const st = this.editor.stage;
    if (!st) return null;
    if (!this.view) {
      this.view = new GarmentView(st);
      this.view.setOverlays(get().overlays);
    } else this.view.rebind(st);
    this.view.setLook(st.look);
    st.onLook = (l) => this.view?.setLook(l);
    return this.view;
  }

  /** the outfit as worn by a DNA: each garment its version for the body's age, or a stand-in (versions.ts: every
   *  garment is packed for one band, and W11 wears it only on that one), the base layer put on under 18, items with a
   *  problem left out */
  wornOf(dna: HumanDNA, outfit = outfitOf(dna)): { worn: Outfit; issues: OutfitIssue[]; switches: AgeSwitch[] } {
    const library = get().library;
    if (!library) return { worn: { items: [] }, issues: [], switches: [] };
    return wornBy(dna, outfit, library, (id) => this.garment(id));
  }

  /** the outfit fitted to the body on show (again only when the body or what the fit reads changed); `outfit` a
   *  preview (a ring's drag) in place of the DNA's */
  async refit(outfit?: Outfit): Promise<void> {
    const dna = useHuman.getState().baked;
    const view = this.viewOn();
    if (!dna || !view) return;
    // (the Make section's garment worn over the DNA's outfit; a ring's drag previews over that)
    const { worn, issues, switches } = this.wornOf(dna, outfit ?? this.madePreview ?? undefined);
    // (the pants under it all as the DNA has them, and none under a base layer's own bottom: briefs, a bikini's)
    this.editor.stage?.setPants(pantsUnder(dna, worn, (id) => this.garment(id)));
    this.worn = worn;
    this.wornFor = new Map(switches.flatMap((s) => (s.to ? [[s.to, s.from] as const] : [])));
    set({ outfitIssues: issues, ...(JSON.stringify(switches) === JSON.stringify(get().switches) ? {} : { switches }) });
    // (a placed shoe drawn by shoes.ts, on its own; the rest fitted in the worker)
    const placed = worn.items.map((i) => this.lib.get(i.garment)).find((g) => g?.placed) ?? null;
    this.placedOn = !!placed;
    if (this.editor.stage) this.shoes.attach(this.editor.stage);
    void this.shoes.wear(placed);
    if (this.editor.stage) this.jewellery.attach(this.editor.stage);
    void this.jewellery.wear();
    const { fits, items, looks: worn0 } = fitItems(worn, (id) => this.lib.get(id));
    // (a Bespoke top's own stiffness in the outfit, ADR-0042: the editor's alone, so not the fit's, but in the key)
    const stiff = fits.map((i) => (i.stiffness !== undefined && this.lib.get(i.garment)?.recipe?.block === 'bodice' ? i.stiffness : undefined));
    const looks: ItemLook[] = worn0.map((l, k) => (this.madeBlocks && fits[k].garment === this.made?.id ? { ...l, blocks: this.madeBlocks } : l));
    // (a preview, a ring's drag, hides each garment's mask as made; the outfit kept when the drag ends fits nothing
    // again but takes its rings' change to the hide, the K4 review's: so the preview is in the key)
    const key = `${shapeKey(dna)}|${fitKey(items)}|${JSON.stringify(stiff)}${outfit ? '|preview' : ''}|${this.levelFor(items)}`;
    if (key === this.key) { view.setLooks(looks); this.retune(); return; }
    this.key = key;
    // (a line's garment on a body outside its cut, or a top with its own stiffness: made again on this body, and that
    // one fitted. A stiffness not yet made waits for its slider to rest: each step of a drag changes the key)
    const band = bandOf(dna.body.age);
    const remade = (k: number) => this.offCut(items[k].id, dna.body.sex) || stiff[k] !== undefined;
    if (band && items.some((_, k) => remade(k))) {
      set({ fitting: true });
      if (stiff.some((x, k) => x !== undefined && this.onWearer.get(items[k].id)?.key !== wearerKey(dna, x))) {
        await new Promise((r) => setTimeout(r, SLIDER_PAUSE));
        if (this.key !== key) return;
      }
      const ids = await Promise.all(items.map((i, k) => (remade(k) ? this.onWearerOf(this.lib.get(i.id)!, dna, band, stiff[k]) : Promise.resolve(null))));
      if (this.key !== key) return;
      ids.forEach((id, k) => { if (id) items[k] = { ...items[k], id }; });
    }
    // (what the panel edits: the outfit's garment; what it names in the Fit: the one worn)
    const wornId = (id: string) => this.wornAs.get(id) ?? id, libId = (id: string) => this.wornFor.get(wornId(id)) ?? wornId(id);
    if (!items.length) {
      view.clear();
      this.fittedNow = [];
      this.live.stop();
      this.editor.stage?.setGarmentHide(null);
      this.editor.stage?.setPantsCover(null);
      this.editor.stage?.hair.setClothes(null);
      this.editor.stage?.hair.setHat(null);
      this.jewellery.setClothes(null);
      this.fitted = false;
      set({ worn: [], places: {}, fitIssues: [], fitting: false, cloth: [] });
      void this.stance(false, key);
      return;
    }
    set({ fitting: true });
    try {
      await this.start();
      const text = JSON.stringify({ ...dna, wardrobe: undefined });
      const level = this.levelFor(items);
      const r = await this.client!.latest('fit', { type: 'fit', dna: text, items, ...(level ? { level } : {}), ...(outfit ? { quickHide: true } : {}) });
      if (!r || this.key !== key) return;
      const f = expectReply(r, 'fit');
      this.fitLevel = level;
      this.show(f.garments, f.hidden, looks);
      // (the hair resting on the clothes as on the skin; G5, §15 Q3: the hair hidden inside the hat's crown and pressed
      // under its rim)
      this.editor.stage?.hair.setClothes(f.garments);
      this.editor.stage?.hair.setHat(f.hat ? readHatVolume(f.hat) : null);
      // (a chain resting on the clothes, as the street's people's: spawn.ts)
      this.jewellery.setClothes(f.garments);
      this.fitted = true;
      set({ ms: f.ms, fits: get().fits + 1, fitIssues: f.issues, error: '',
        worn: f.garments.map((g) => ({ id: libId(g.id), name: this.garment(wornId(g.id))?.name ?? g.id, slot: g.slot, report: g.report })),
        places: Object.fromEntries(f.garments.map((g) => [libId(g.id), g.places])) });
      if (this.posed) this.pose(this.posed);
      void this.stance(f.garments.some((g) => g.manifest.category === 'footwear'), key);
    } catch (e) {
      // (a refused fit: the key forgotten, so the same outfit is tried again)
      this.key = '';
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally { if (this.key === key || !this.key) set({ fitting: false }); }
  }

  /** whether a library garment is a line's, made from a recipe, and this sex is outside the side it is cut for */
  private offCut(id: string, sex: number): boolean {
    const g = this.lib.get(id);
    return !!g?.line && !!g.recipe && !cutFor(g.line, sex);
  }

  /** a line's garment made again on the wearer's body (its recipe, packed beside it, made in the importer's worker with
   *  its look; a top at `stiffness` when the outfit gives it one, ADR-0042) and put in the wardrobe's worker; its id, or
   *  null (the packed one is fitted then). Kept until the body or the stiffness changes: the one made before is dropped */
  private onWearerOf(g: LibraryGarment, dna: HumanDNA, band: AgeBand, stiffness?: number): Promise<string | null> {
    const key = wearerKey(dna, stiffness), body = JSON.stringify(dna.body).slice(1, -1);
    const had = this.onWearer.get(g.id);
    if (had && had.key === key) return had.made;
    const id = `worn/${g.id}/${++this.wearerSerial}`;
    const made = (async () => {
      const r = await fetch(new URL(`${g.id}/recipe.json`, new URL(GARMENTS_URL, location.href)));
      if (!r.ok) throw new Error(`${g.id}'s recipe: HTTP ${r.status}`);
      const packed = await r.json() as Recipe;
      const recipe = checkRecipe({ ...packed, bands: [band], ...(stiffness !== undefined ? { params: { ...packed.params, stiffness } } : {}) });
      const fabric = (await this.fabricList()).find((f) => f.source === recipe.fabric || f.name === recipe.fabric?.split(':')[1]);
      const m = want(await importer().c.ask({ type: 'make', recipe, band, body, look: true, ...(fabric ? { fabric } : {}) }), 'make');
      await this.start();
      const old = had ? await had.made : null;
      expectReply(await this.client!.ask({ type: 'put', garment: id, manifest: { ...m.manifest, id, name: g.name }, lod: m.lod, ...(old ? { drop: [old] } : {}) }), 'put');
      if (old) { this.viewOn()?.setDetailBytes(old, null); this.wornAs.delete(old); }
      if (m.look) this.viewOn()?.setDetailBytes(id, m.look.rgba, m.look.detail.size);
      this.wornAs.set(id, g.id);
      return id;
    })().catch((e: unknown) => {
      set({ error: `${g.name} on this body: ${e instanceof Error ? e.message : String(e)}` });
      return null;
    });
    this.onWearer.set(g.id, { key, made });
    return made;
  }

  /** the fabric library's index (once) */
  private fabricList(): Promise<MakeFabric[]> {
    this.fabrics ??= fetch(new URL('index.json', new URL(FABRICS_URL, location.href))).then((r) => (r.ok ? r.json() as Promise<MakeFabric[]> : [])).catch(() => []);
    return this.fabrics;
  }

  /** J5: the stance the shoes give, to the poses (model.ts heel); none without shoes */
  private async stance(shoes: boolean, key: string): Promise<void> {
    // (a placed shoe's stance is its fit's: shoes.ts stands it)
    if (this.placedOn) return;
    let s: HeelStance | null = null;
    if (shoes && this.client) {
      const r = await this.client.latest('stance', { type: 'stance' });
      if (!r || this.key !== key) return;
      s = r.type === 'stance' ? r.stance : null;
      if (r.type === 'error') set({ error: r.message });
    }
    const was = this.editor.heel;
    if (JSON.stringify(was) === JSON.stringify(s)) return;
    this.editor.heel = s;
    set({ stance: s });
    this.editor.onHeel?.();
  }

  private show(garments: FittedGarment[], hidden: Uint32Array, looks: ItemLook[]): void {
    const st = this.editor.stage, view = this.viewOn();
    if (!st || !view) return;
    // (the made garment's look, made after it was put in the worker: on its manifest as the view reads it)
    const md = this.madeDetail;
    if (md) for (const g of garments) if (g.id === md.id) g.manifest.detail = md.detail;
    if (this.cut) { st.setLevels(this.cut, { mask: hidden, level: GARMENT_LEVELS[this.fitLevel] ?? 'editor' }); this.cut = null; }
    showFit(st, view, garments, hidden, looks, this.fitLevel);
    this.fittedNow = garments;
    this.clothAgain();
    this.posedGarments = null;
    this.startLive();
  }

  /** each garment's cloth now (ClothRow): the outfit's stiffness, weight, wrinkles, rules and pins (the garment in
   *  hand's, Make's), else as made: what Make saved with it (its recipe's cloth; a fabric picked in the outfit over its
   *  stiffness and weight), else its fabric's (the outfit's pick, else the one it was made in), else its recipe's
   *  stiffness, else its kind's; the weight from the stiffness without a fabric. Published, and the wrinkles drawn */
  private clothAgain(): void {
    const rows = clothRows(this.fittedNow, { worn: this.worn, garment: (id) => this.garment(id), idOf: (g) => this.wornAs.get(g.id) ?? g.id, inHand: this.made?.id ?? null, made: useMadeCloth.getState() });
    this.clothNow = clothOfRows(rows, this.fittedNow);
    this.pinKey = JSON.stringify(rows.map((r) => [r.carry, r.pins]));
    this.view?.setWrinkles(rows.map((r) => ({ wrinkles: r.now.wrinkles, stiffness: r.now.stiffness })));
    set({ cloth: rows });
  }

  /** the cloth's settings alone changed (the Physics tab, a fabric picked): the live cloth re-weighted as it moves,
   *  nothing fitted or made again */
  private retune(): void {
    if (!this.fittedNow.length) return;
    const tuned = () => JSON.stringify(this.clothNow.map((c) => c && [c.stiffness, c.weight]));
    const was = tuned(), pinsWere = this.pinKey;
    this.clothAgain();
    // (the pins or the rules changed: the cloth made again with them, from the garments as posed now; else re-weighted)
    if (this.pinKey !== pinsWere) { this.startLive(); this.showPins(); } else if (tuned() !== was) this.live.tune(this.clothNow);
  }

  /** the pins shown on the garments, or not (the Physics tab open or shut) */
  setPinsShown(on: boolean): void { this.pinsOn = on; this.showPins(); }
  private showPins(): void {
    const view = this.view;
    if (!view) return;
    const carried = useLive.getState().carried, rows = get().cloth;
    view.setPins(this.pinsOn && useLive.getState().on ? rows.map((r, i) => (r.live ? { carried: carried[i] ?? null, mine: r.mine } : null)) : null);
  }

  /** a garment as fitted now, by its place in the fit */
  fittedAt(i: number): FittedGarment | undefined { return this.fittedNow[i]; }

  /** the garment drawn where the picture's ray meets one (the pin tool's) */
  hitGarment(ray: THREE.Ray): GarmentHit | null { return this.view?.hit(ray) ?? null; }

  /** ADR-0043: the live cloth made for the outfit on show (or stopped: the Physics off, nothing to simulate), the
   *  garments it doesn't draw placed as skinned */
  private startLive(): void {
    const st = this.editor.stage, view = this.view;
    if (!st || !view) return;
    this.holdPoses(false);
    const body = st.clothBody();
    // (the live cloth the editor's and the close people's alone, as the street's levels are skinned: ADR-0043; its
    // pins and rules are on the editor level's vertices)
    const live = this.fitLevel <= 1;
    const mask = this.live.setOutfit(live ? this.fittedNow : [], live ? this.clothNow : [], body ? { pos: body.rest.pos, nrm: body.rest.nrm, tri: body.tri, part: body.part } : null);
    view.setLive(mask);
    view.setPosed(this.posedGarments);
    if (body && st.posed && this.posedGarments) this.live.pose(this.posedGarments.map((q) => q.positions), body.now, st.poseNumber);
  }

  /** a frame of the window's loop (its seconds): the live cloth stepped, the one wind blowing it (src/core/wind.ts, as
   *  the stage turns it into the person's space: figure.ts air) */
  tick(dt: number): void {
    this.live.tick(dt, this.editor.stage?.air ?? STILL, wind.gust);
    // (a pose held longer than its cloth should take: drawn anyway, the body not left behind by a slow cloth)
    if (this.editor.stage?.holdingPoses) this.placeHeld(this.editor.stage.release(-1, HELD_MS));
  }

  /** the live cloth's frame, in pose `n`: drawn, and the stage's body and the skinned garments drawn in that pose (the
   *  first frame starts the hold: the body is drawn with its cloth from then on, a clip's body still for the two or
   *  three frames the cloth takes to reach it) */
  private liveFrame(f: LiveFrame, n: number): void {
    const st = this.editor.stage;
    this.view?.placeLive(f);
    if (!st) return;
    if (!st.holdingPoses && n > 0) st.holdPoses(true);
    if (st.holdingPoses) this.placeHeld(st.release(n));
  }

  /** the skinned garments of the pose the stage drew (`n`; -1: none) placed, the older ones dropped */
  private placeHeld(n: number): void {
    if (n < 0) return;
    let k = -1;
    for (let i = 0; i < this.heldGarments.length; i++) if (this.heldGarments[i].n <= n) k = i;
    if (k < 0) return;
    this.view?.setPosed(this.heldGarments[k].gs);
    this.heldGarments = this.heldGarments.slice(k + 1);
  }

  /** the stage's poses held for the cloth, or let go (the latest pose and its garments drawn) */
  private holdPoses(on: boolean): void {
    const st = this.editor.stage;
    if (!on) {
      if (this.heldGarments.length) this.view?.setPosed(this.heldGarments[this.heldGarments.length - 1].gs);
      this.heldGarments = [];
    }
    st?.holdPoses(on);
  }

  /** the live cloth dropped back onto the skinned garments, still, to fall and settle again */
  drapeAgain(): void { this.live.reset(); }

  private onPosed(p: { street: Float32Array; skin: number; extra: Float32Array } | null): void {
    this.posed = p;
    if (!p) {
      this.holdPoses(false);
      this.posedGarments = null;
      this.view?.setPosed(null);
      const body = this.editor.stage?.clothBody();
      if (body) this.live.pose(null, body.rest);
      return;
    }
    this.pose(p);
  }

  private pose(p: { street: Float32Array; skin: number; extra: Float32Array }): void {
    if (!this.client || !this.fitted) return;
    // (the body as this pose has it, for the live cloth with its garments in the same pose: the stage's body when the
    // garments come back is a pose or two on in a clip, and a walk's legs ran 5 cm ahead of the jeans and tore them)
    // (the pose's number: its body is held on the stage while the cloth draws, and drawn with its cloth)
    const st = this.editor.stage, n = st?.poseNumber ?? 0, now = st?.latestBody();
    const body = now && useLive.getState().on ? { pos: now.pos.slice(), nrm: now.nrm.slice() } : null;
    void this.client.latest('pose', { type: 'pose', street: p.street, skin: p.skin, extra: p.extra }).then((r) => {
      if (!r || r.type === 'error') { if (r && this.posed === p) set({ error: r.message }); return; }
      const gs = expectReply(r, 'pose').garments;
      // (every pose the cloth is given, a later one on its way or not: they come in order)
      if (body) this.live.pose(gs.map((q) => q.positions), body, n);
      if (this.editor.stage?.holdingPoses) { this.heldGarments.push({ n, gs }); if (this.posed === p) this.posedGarments = gs; return; }
      if (this.posed !== p) return;
      this.posedGarments = gs;
      this.view?.setPosed(gs);
    });
  }

  /** for the checks and the shots: the stage the garments are on */
  get stage(): HumanStage | null { return this.editor.stage; }

  dispose(): void {
    for (const u of this.unsub) u();
    this.shoes.dispose();
    this.jewellery.dispose();
    this.live.dispose();
    this.view?.dispose();
    this.view = null;
    this.editor.stage?.setGarmentHide(null);
    this.editor.stage?.setPantsCover(null);
    if (this.editor.stage) this.editor.stage.onLook = null;
    this.client?.terminate();
    this.client = null;
    this.started = null;
    if (this.editor.wardrobe === this) this.editor.wardrobe = null;
    this.editor.onPosed = null;
  }
}
