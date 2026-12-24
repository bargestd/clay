// J4: the outfit API for the main character and the editor (PROMPT §11; ADR-0026):
//   outfit.wear(garmentId, { tint, tucked })    outfit.remove(id)    outfit.list()
// Each change goes through the outfit's rules (validateOutfit, A3): under 18 the built-in base layer is always worn and
// can't be taken off (W12), a garment is refused outside the age range it sets (W11; none set, any age wears it,
// fitted to the body) and an adult-only shape under 18 (D4), a slot holds one top and one
// bottom (a stacking slot) or one garment (an attaching one), so wearing one where another is takes that one off. A
// refused change leaves the outfit as it was and says why. `fit()` fits what is worn through the fitter it is given
// (the wardrobe worker, or a Fitter in Node); the Fitter's cache (J1) re-fits only the layer changed and those above
// it, so wearing a hat fits the hat and nothing else.
import { BASE_LAYER_GARMENT, baseLayerRequired, type GarmentArt, type GarmentColours, type GarmentRingEdit, type Outfit, type OutfitItem } from '../../contract';
import { validateOutfit, wearItem, type OutfitIssue } from '../format/outfit';
import { fillsOf, stacks } from '../format/registry';
import type { GarmentManifest, RGB } from '../format/types';
import type { WearItem } from './protocol';

export interface WearOptions {
  tint?: Record<string, RGB>;
  tucked?: boolean;
  rings?: Record<string, GarmentRingEdit>;
  colours?: GarmentColours;
  art?: GarmentArt[];
}
export interface OutfitChange { ok: boolean; issues: OutfitIssue[]; /** the garments it took off */ removed: string[] }

export interface OutfitHost {
  /** a garment's manifest (the library's) */
  manifest(id: string): GarmentManifest | undefined;
  /** the wearer's age now (a minor's outfit keeps the base layer) */
  age(): number;
  /** the wearer's sex now (Bespoke D3: a line's garments are worn on its sex range) */
  sex(): number;
}

export class OutfitApi {
  private items: OutfitItem[];

  constructor(private readonly host: OutfitHost, start: Outfit = { items: [] }) {
    this.items = validateOutfit(start, host.age(), (id) => host.manifest(id), host.sex()).worn.items;
  }

  /** wear `garmentId` (in its own slot, with its default tuck unless `tucked` says): what it replaces taken off */
  wear(garmentId: string, o: WearOptions = {}): OutfitChange {
    const m = this.host.manifest(garmentId);
    if (!m) return { ok: false, issues: [{ code: 'unknown', item: -1, message: `no garment ${garmentId}` }], removed: [] };
    const parts = fillsOf(m.category);
    const removed: string[] = [];
    const kept = this.items.filter((it) => {
      if (it.slot !== m.layer || it.garment === BASE_LAYER_GARMENT) return true;
      const other = this.host.manifest(it.garment);
      const clash = it.garment === garmentId || !stacks(it.slot) || (other ? fillsOf(other.category).some((p) => parts.includes(p)) : true);
      if (clash) removed.push(it.garment);
      return !clash;
    });
    const item = wearItem(m, { ...(o.tucked !== undefined ? { tucked: o.tucked } : {}), ...(o.tint ? { tint: o.tint } : {}), ...(o.rings ? { rings: o.rings } : {}), ...(o.colours ? { colours: o.colours } : {}), ...(o.art ? { art: o.art } : {}) });
    const next = [...kept, item];
    const check = validateOutfit({ items: next }, this.host.age(), (id) => this.host.manifest(id), this.host.sex());
    // (the new item refused: the outfit as it was)
    const k = next.length - 1, own = check.issues.filter((i) => i.item === k && i.code !== 'tint');
    if (own.length) return { ok: false, issues: own, removed: [] };
    this.items = check.worn.items;
    return { ok: true, issues: check.issues, removed };
  }

  /** take `garmentId` off (under 18 the base layer can't be) */
  remove(garmentId: string): OutfitChange {
    if (garmentId === BASE_LAYER_GARMENT && baseLayerRequired(this.host.age()))
      return { ok: false, issues: [{ code: 'base-locked', item: -1, message: 'under 18 the base layer is always worn (W12)' }], removed: [] };
    if (!this.items.some((i) => i.garment === garmentId)) return { ok: false, issues: [{ code: 'unknown', item: -1, message: `${garmentId} is not worn` }], removed: [] };
    this.items = validateOutfit({ items: this.items.filter((i) => i.garment !== garmentId) }, this.host.age(), (id) => this.host.manifest(id), this.host.sex()).worn.items;
    return { ok: true, issues: [], removed: [garmentId] };
  }

  /** what is worn, as worn (under 18 the base layer first) */
  list(): OutfitItem[] { return this.items.map((i) => ({ ...i })); }

  /** the outfit to save (the DNA's `wardrobe`, I2) */
  outfit(): Outfit { return { items: this.list() }; }

  /** a new age or sex (a character grown up or down, or changed): the outfit checked again, what no longer fits its
   *  band or line taken off */
  reage(): OutfitIssue[] {
    const c = validateOutfit({ items: this.items }, this.host.age(), (id) => this.host.manifest(id), this.host.sex());
    this.items = c.worn.items;
    return c.issues;
  }

  /** the fitter's items: what is worn but the built-in base layer (the body's own, drawn by the skin) */
  wearItems(): WearItem[] {
    return this.items.filter((i) => i.garment !== BASE_LAYER_GARMENT)
      .map((i) => ({ id: i.garment, slot: i.slot, ...(i.tucked !== undefined ? { tucked: i.tucked } : {}), ...(i.rings ? { rings: i.rings } : {}), ...(i.drape ? { drape: i.drape } : {}) }));
  }
}
