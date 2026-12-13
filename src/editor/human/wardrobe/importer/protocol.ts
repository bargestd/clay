// The editor's importer worker's messages (I3; worker.ts): the pack loaded once; then a garment file opened, its
// structure detected on its band's reference (the UI confirms it, and may paint the rigid groups), its levels
// computed, tried on the band's targets (the QA, §14: its numbers and the try-on grid's shots), and packaged into the
// library through the sandbox server (POST /__garment). Requests run one at a time, in the order sent.
import type { AgeBand, Category, FitTemplate, GarmentManifest, LayerSlot } from '../../../../human/wardrobe/format/types';
import type { Recipe } from '../../../../human/wardrobe/bespoke/recipe';
import type { DetectReport, Report } from '../../../../human/wardrobe/import/pipeline';
import type { QaReport } from '../../../../human/wardrobe/import/qa';
import type { MakeHandle } from '../../../../human/wardrobe/bespoke/handles';

export interface ImportForm {
  name: string; id: string;
  /** null: suggested from what the garment covers */
  category: Category | null;
  bands: AgeBand[]; layer?: LayerSlot; template: FitTemplate;
  licence: string; author: string; source: string; url?: string;
  align: 'auto' | 'check' | 'none'; pushOut: 'auto' | 'none';
  tuckable?: boolean; defaultTucked?: boolean; toeStiffness?: number;
  /** a pack's garments lying apart: the n-th from the left */
  pick?: number;
  /** the zip's member to read */
  member?: string;
}

/** a detected rigid group, as the UI shows and paints it */
export type RigidGroup = DetectReport['rigid'][number];
export interface DetectView {
  category: Category;
  suggested: DetectReport['suggested'];
  openings: { name: string; vertices: number; landmark: string; through: boolean }[];
  unmatchedLoops: number;
  rigid: RigidGroup[];
  tintSlots: GarmentManifest['tintSlots'];
}
/** what a try-on tile is drawn from: base vertices (the base's triangles are the load's), the garment's cloth */
export interface Shot { label: string; body: Float32Array; P: Float32Array; tri: Uint32Array; views: boolean }

export type ImportRequest =
  | { id: number; type: 'load'; packUrl: string }
  | { id: number; type: 'open'; name: string; bytes: Uint8Array; beside: Record<string, Uint8Array>; member?: string }
  | { id: number; type: 'detect'; form: ImportForm }
  /** the levels computed; `group` the painted rigid groups (a cloth vertex's id, 0 the cloth) and `rigid` their list */
  | { id: number; type: 'compute'; group?: Uint8Array; rigid?: RigidGroup[] }
  | { id: number; type: 'tryon' }
  /** POST /__garment: the garment written into the library (a failed QA only with `force`, its report beside it) */
  | { id: number; type: 'package'; force: boolean }
  /** Bespoke P3.4, the Make section: a recipe made on the wearer's own body (`body`: its DNA's body members as JSON;
   *  the band's reference at its line's sex without one), its editor level alone (a preview: pipeline.ts
   *  ImportOptions.preview), with its look; `fabric` the library entry its material takes. `look`: its detail and atlas
   *  in the reply (the driver's remake of a line's garment on a wearer outside its cut, ADR-0035), the Make section's
   *  last made garment kept for its own 'look' */
  | { id: number; type: 'make'; recipe: Recipe; band: AgeBand; body?: string; fabric?: MakeFabric; look?: boolean;
      /** the library entries of its parts in fabrics of their own, by their tint slot (parts.ts partLooks), each at its
       *  part's scale */
      partFabrics?: Record<string, MakeFabric & { scale?: number }>;
      /** its own correctives made too: the cloth in motion (pipeline.ts ImportOptions.own, ADR-0039) */
      motion?: boolean }
  /** the last made garment's look (bespoke/look.ts), made after it is worn: its detail and the atlas */
  | { id: number; type: 'look' };

/** a fabric library entry (public/data/v1/npc/fabrics/index.json) */
export interface MakeFabric { name: string; tileM: [number, number]; source: string; title: string; colour: boolean; weave: 'knit' | 'woven' | 'stretch';
  /** it has a swatch (swatch.jpg): its colour map as photographed, for the picker (tools/human/bespoke/fabric.mjs) */
  swatch?: boolean;
  /** its group in the picker, where its source gives one (fabrics.ts FabricGroup; Binary Cloth's) */
  group?: string;
  /** whether it is CC0 (false: Binary Cloth's, no licence stated, not free: added at Kobina's own risk, 27 Nov), and
   *  its licence as its source states it */
  cc0?: boolean; licence?: string;
  /** an entry in its own colours: its main colours (sRGB 0..1), most of its cloth first, each with its share (at most
   *  four: tools/human/bespoke/fabric.mjs paletteOf), each a colour the picker can change (Recipe.fabricColours) */
  palette?: { rgb: [number, number, number]; share: number }[] }

export type ImportReply =
  | { id: number; type: 'load'; tri: Uint32Array; ms: number }
  | { id: number; type: 'open'; members: string[]; member: string; files: string[]; vertices: number; triangles: number; materials: number; format: string }
  | { id: number; type: 'detect'; report: Report; detect: DetectView; cloth: { pos: Float32Array; tri: Uint32Array; group: Uint8Array }; body: Float32Array; ms: number }
  | { id: number; type: 'compute'; manifest: GarmentManifest; levels: { level: string; triangles: number; vertices: number; bytes: number }[]; report: Report; ms: number }
  | { id: number; type: 'tryon'; qa: QaReport; shots: Shot[]; ms: number }
  | { id: number; type: 'package'; id2: string; files: string[] }
  | { id: number; type: 'make'; manifest: GarmentManifest; lod: Uint8Array; issues: string[];
      /** Make's handles for the picture (bespoke/handles.ts), where they stand as made on the wearer */
      handles?: MakeHandle[];
      /** each part's time: the reference, the editor level made, computed (bound, fitted at rest, written) */
      ms: { reference: number; make: number; compute: number; total: number };
      /** asked with `motion`: what its own correctives cost (the drape's poses and frames, the push-out's) */
      own?: NonNullable<Report['own']>[number];
      /** asked with `look`: the detail (in the manifest too) and its atlas */
      look?: { detail: NonNullable<GarmentManifest['detail']>; rgba: Uint8Array } }
  | { id: number; type: 'look'; detail: NonNullable<GarmentManifest['detail']>; rgba: Uint8Array; ms: number }
  | { id: number; type: 'progress'; stage: string; note?: string }
  | { id: number; type: 'error'; message: string; report?: Report };

export type ImportAsk = ImportRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;
