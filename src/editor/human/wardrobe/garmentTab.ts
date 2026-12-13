// The Garment tab's state (Kobina's #13, "a tab on the right when making or editing an outfit, for more control";
// ADR-0039; ADR-0041, his flow of 25 Nov: "the garment d tab ... should now have 3 c tabs outfit settings, fit and
// garment options"): which of the Wardrobe's views is in hand (its Outfit, Make or Import), which of the tab's own
// views shows (the Outfit settings, the Fit, the Physics, the Garment; the Physics Kobina's of 26 Nov: "make a new c
// tab in the garment d tab for these settings so they're not repeated"), the layer picked in the Outfit, and a count
// the window reveals the tab on (HumanWindow.tsx, its dock's reveal).
import { create } from 'zustand';
import type { LayerSlot } from '../../../human/wardrobe/format/types';

export type WardrobeTab = 'outfit' | 'make' | 'import' | 'jewellery' | 'uniforms';
/** the Garment tab's views: the worn layers' settings (the Outfit's), the fit's numbers, the cloth's physics (every
 *  worn garment's stiffness, weight and wrinkles, and the live cloth), the garment in hand (Make's) */
export type GarmentView = 'settings' | 'fit' | 'physics' | 'garment';

interface GarmentTabUi {
  /** the Wardrobe's view in hand (WardrobePanel.tsx's tabs) */
  wardrobeTab: WardrobeTab;
  /** the Fit or the Physics shown, by choice; otherwise (null) the view of the Wardrobe's in hand (garmentView) */
  chosen: 'fit' | 'physics' | null;
  /** the layer picked in the Outfit: its settings opened in the Outfit settings */
  layer: LayerSlot | null;
  /** bumped at each pick of a layer: its group opened again and scrolled to */
  picked: number;
  /** the Outfit's layer rows opened (their pickers shown); all closed at first (Kobina, 25 Nov: "all collapsed by
   *  default") */
  openLayers: LayerSlot[];
  /** bumped to have the window show the tab (a garment taken in hand in Make, a layer picked in the Outfit) */
  reveal: number;
}

export const useGarmentTab = create<GarmentTabUi>(() => ({ wardrobeTab: 'outfit', chosen: null, layer: null, picked: 0, openLayers: [], reveal: 0 }));

/** the view showing: the Fit or the Physics when chosen, the Fit when neither of the others may show (the Import in
 *  hand), else the Outfit settings with the Outfit in hand and the Garment with Make */
export function garmentView(s: Pick<GarmentTabUi, 'wardrobeTab' | 'chosen'>): GarmentView {
  if (s.chosen) return s.chosen;
  if (s.wardrobeTab === 'import') return 'fit';
  // (the Jewellery's and the Uniforms': the outfit's settings, as the Outfit's)
  return s.wardrobeTab === 'make' ? 'garment' : 'settings';
}

/** the Garment tab shown (the window opens its group on it), on the view of the Wardrobe's in hand */
export function revealGarment(): void { useGarmentTab.setState((s) => ({ reveal: s.reveal + 1, chosen: null })); }

/** a layer picked in the Outfit: its settings shown in the Garment tab */
export function pickLayer(layer: LayerSlot): void {
  useGarmentTab.setState((s) => ({ layer, picked: s.picked + 1, reveal: s.reveal + 1, chosen: null }));
}

/** an Outfit layer row opened or closed */
export function toggleLayer(layer: LayerSlot): void {
  useGarmentTab.setState((s) => ({ openLayers: s.openLayers.includes(layer) ? s.openLayers.filter((l) => l !== layer) : [...s.openLayers, layer] }));
}
