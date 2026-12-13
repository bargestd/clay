// The worn jewellery in the Adam window (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there
// are some in '/Volumes/Arx 1T/clothing/Accesories'").
//
// The pieces are drawn on the window's stage by the library's PlacedJewellery (src/human/wardrobe/jewellery/placed.ts:
// loaded, placed, a chain's rest found off the main thread, carried by their bones), the same as on the library's
// people (spawn.ts). Here: the panel's store (the pieces offered, busy, the error) and the window's wearer (the DNA
// baked, the rig from its worker). What is worn is the DNA's (jewelleryOf: its wardrobe's JEWELLERY_ID entry); the
// Jewellery tab (JewelleryPanel.tsx) edits it.
import { create } from 'zustand';
import { expect } from '../../../human/client';
import * as J from '../../../human/wardrobe/jewellery/jewel';
import { PlacedJewellery as JewelsWorn, inPack, msg, type JewelState } from '../../../human/wardrobe/jewellery/placed';
import { PACK_URL, useHuman, type HumanEditor } from '../model';

export { JEWELLERY_URL } from '../../../human/wardrobe/jewellery/placed';

export interface JewelleryUi {
  /** the pieces (index.json; null until read) */
  index: J.JewelIndexEntry[] | null;
  /** the pieces being loaded and placed (a chain's rest being found) */
  busy: boolean;
  error: string;
}
export const useJewellery = create<JewelleryUi>(() => ({ index: null, busy: false, error: '' }));
const set = useJewellery.setState;

let indexLoad: Promise<J.JewelIndexEntry[]> | null = null;
/** the pieces offered (once) */
export function jewelIndex(): Promise<J.JewelIndexEntry[]> {
  indexLoad ??= (async () => {
    const r = await fetch(inPack('index.json'));
    if (!r.ok) throw new Error(`the jewellery's index: HTTP ${r.status}`);
    const pieces = ((await r.json()) as J.JewelIndex).pieces;
    set({ index: pieces });
    return pieces;
  })().catch((e: unknown) => { indexLoad = null; set({ error: msg(e) }); return []; });
  return indexLoad;
}
/** a piece's picture */
export const thumbOf = (e: J.JewelIndexEntry): string => inPack(e.thumb).href;

/** the window's: worn by the DNA baked last, its state in the panel's store */
export class PlacedJewellery extends JewelsWorn {
  constructor(editor: HumanEditor) {
    super({
      baked: () => useHuman.getState().baked,
      rig: async (dna) => expect(await editor.client.ask({ type: 'rig', dna: JSON.stringify(dna) }), 'rig').rig,
    }, PACK_URL);
  }

  protected override set(patch: Partial<JewelState>): void {
    super.set(patch);
    set(patch);
  }
}
