// Every Properties pane of the editor, in one folder (Kobina, 18 Oct 2026: "the dock panel configs in separate files,
// all in one folder, to make them easy to manage"). Each file is one pane as config (src/editor/ui/panel: panel groups,
// sections, inner sections, fields), named for what it shows; this list gives each module its pane by the module's id
// (src/editor/accra.ts setPanes, before the modules are registered), so a module never imports its pane. The settings
// rows (the Sky and its parts, Ground, Sea, Water bodies, Sound, Street life) are config through and through: their
// files give the rows' specs, which src/editor/modules/index.ts makes into modules. Roads and bridges
// are here too (roads.tsx, bridges.tsx): neither has a dock tab any more.
import type { EntityBase } from '@sculptor/core/types';
import type { Items } from '../ui/panel/items';
import { aquaticPanel } from './aquatic';
import { sandPanel } from './sand';
import { shoreLinesPanel } from './shoreLines';
import { splashPanel } from './splashPoints';
import { hullHolePanel } from './hullHoles';
import { seaLifePanel } from './seaLife';
import { seaPartPanel } from './seaPart';
import { grassPanelOf } from './grass';
import { assetsPanel } from './asset';
import { blocksPanel } from './block';
import { bridgesPanel } from './bridges';
import { bridgePathPanel } from './bridgePath';
import { buildingsPanel } from './building';
import { cityPanel } from './city';
import { cityRoadsPanel } from './cityRoad';
import { drainsPanel } from './drain';
import { fuelPanel } from './fuel';
import { fxPanel } from './fx';
import { hedgesPanel } from './hedge';
import { landmarksPanel } from './landmark';
import { mallShopPanel } from './mallShop';
import { homePanel } from './home';
import { jetPanel } from './jet';
import { paintPanel } from './paint';
import { plantsPanel } from './plant';
import { flagPanel } from './flag';
import { waterFeaturePanel } from './waterFeature';
import { riverPanel } from './river';
import { signPanel } from './sign';
import { polePanel } from './pole';
import { powerLinesPanel } from './powerLine';
import { roadsPanel } from './roads';
import { sculptPanel } from './sculpt';
import { settlementsPanel } from './settlement';
import { triggersPanel } from './trigger';
import { soundPanel } from './sound';
import { seaObjectsPanel } from './seaObjects';
import { structuresPanel } from './structures';
import { textPanel } from './text';
import { lightPanel } from './lights';
import { substationPanel } from './substation';
import { railPanel } from './rail';
import { vegAreasPanel } from './vegArea';
import { wallsPanel } from './wall';
import { kerbsPanel } from './kerb';
import { markingsPanel } from './marking';
import { furniturePanel } from './furniture';
import { cityBinPanel } from './cityBin';
import { cityStandPanel } from './cityStand';
import { gatesPanel } from './gate';
import { surfacesPanel } from './surface';
import { dropsPanel } from './drop';
import { waterPanel } from './water';

/** module id -> its pane */
export const PANES: Readonly<Record<string, (e: EntityBase) => Items>> = {
  aquatic: aquaticPanel,
  sand: sandPanel,
  'g:sand': sandPanel,
  'g:sandkinds': sandPanel,
  wrack: shoreLinesPanel,
  track: shoreLinesPanel,
  printshapes: shoreLinesPanel,
  'g:wracks': shoreLinesPanel,
  'g:tracks': shoreLinesPanel,
  'g:printshapes': shoreLinesPanel,
  splashpoint: splashPanel,
  hullhole: hullHolePanel,
  'g:splashes': splashPanel,
  sealife: seaLifePanel,
  'g:sealife': seaLifePanel,
  seaparts: seaPartPanel,
  surf: seaObjectsPanel,
  rip: seaObjectsPanel,
  boatrun: seaObjectsPanel,
  waterlook: seaObjectsPanel,
  seabar: seaObjectsPanel,
  seabed: seaObjectsPanel,
  rockshelf: seaObjectsPanel,
  harbour: seaObjectsPanel,
  wavestyles: seaObjectsPanel,
  'g:wavestyles': seaObjectsPanel,
  grass: grassPanelOf,
  'g:grass': grassPanelOf,
  assets: assetsPanel,
  blocks: blocksPanel,
  bridges: bridgesPanel,
  bridgepaths: bridgePathPanel,
  buildings: buildingsPanel,
  city: cityPanel,
  cityroads: cityRoadsPanel,
  drains: drainsPanel,
  fuel: fuelPanel,
  fx: fxPanel,
  hedges: hedgesPanel,
  landmarks: landmarksPanel,
  mallshops: mallShopPanel,
  home: homePanel,
  jets: jetPanel,
  paint: paintPanel,
  plants: plantsPanel,
  flags: flagPanel,
  waterfeatures: waterFeaturePanel,
  rivers: riverPanel,
  signs: signPanel,
  poles: polePanel,
  powerlines: powerLinesPanel,
  roads: roadsPanel,
  sculpt: sculptPanel,
  settlements: settlementsPanel,
  triggers: triggersPanel,
  sound: soundPanel,
  structures: structuresPanel,
  text: textPanel,
  lights: lightPanel,
  substations: substationPanel,
  rail: railPanel,
  vegareas: vegAreasPanel,
  walls: wallsPanel,
  gates: gatesPanel,
  kerbs: kerbsPanel,
  markings: markingsPanel,
  surfaces: surfacesPanel,
  drops: dropsPanel,
  furniture: furniturePanel,
  citybins: cityBinPanel,
  citystands: cityStandPanel,
  waterbodies: waterPanel,
};
