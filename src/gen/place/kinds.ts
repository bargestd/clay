// The kinds of building the editor places (Place Building's categories, and a settlement's): Clay's categories as the
// game's kinds, and Accra's own; their typical footprint, floors, the generator's type and district, roof shape and
// material. Plain data: the place worker lays settlements out with it.
import { CTX, TYP } from '../typology';

/** what can be placed: Clay's categories (BUILDING_CATEGORIES: size w x h x d) as the game's kinds, and Accra's own */
export const CATEGORIES: Record<string, { label: string; w: number; d: number; floors: number; typ: number; roof?: string; roofMat?: string; ctx?: number; clay?: boolean }> = {
  // Clay's
  house: { label: 'House', w: 8, d: 8, floors: 2, typ: TYP.bungalow, roof: 'hip', roofMat: 'sheet', clay: true },
  cabin: { label: 'Cabin', w: 6, d: 7, floors: 1, typ: TYP.hut, roof: 'gable', roofMat: 'sheet', clay: true },
  barn: { label: 'Barn', w: 12, d: 16, floors: 2, typ: TYP.shed, roof: 'gable', roofMat: 'sheet', clay: true },
  farm: { label: 'Farm building', w: 10, d: 14, floors: 1, typ: TYP.shed, roof: 'gable', roofMat: 'sheet', clay: true },
  warehouse: { label: 'Warehouse', w: 20, d: 30, floors: 3, typ: TYP.warehouse, roof: 'gable', roofMat: 'sheet', ctx: CTX.industrial, clay: true },
  shop: { label: 'Shop', w: 10, d: 10, floors: 2, typ: TYP.retail, roof: 'flat', ctx: CTX.commercial, clay: true },
  industrial: { label: 'Industrial', w: 24, d: 24, floors: 4, typ: TYP.warehouse, roof: 'flat', ctx: CTX.industrial, clay: true },
  city: { label: 'City block', w: 14, d: 14, floors: 9, typ: TYP.midrise, roof: 'flat', ctx: CTX.commercial, clay: true },
  skyscraper: { label: 'Skyscraper', w: 16, d: 16, floors: 29, typ: TYP.tower, roof: 'flat', ctx: CTX.commercial, clay: true },
  // Accra's
  compound: { label: 'Compound house', w: 18, d: 16, floors: 1, typ: TYP.compound, roof: 'hip', roofMat: 'sheet', ctx: CTX.informal },
  bungalow: { label: 'Bungalow', w: 12, d: 10, floors: 1, typ: TYP.bungalow, roof: 'hip', roofMat: 'sheet' },
  villa: { label: 'Villa', w: 16, d: 12, floors: 2, typ: TYP.villa, roof: 'hip', roofMat: 'tile', ctx: CTX.estate },
  flats: { label: 'Block of flats', w: 22, d: 12, floors: 4, typ: TYP.block, roof: 'flat' },
  mixed: { label: 'Shops and flats', w: 16, d: 12, floors: 3, typ: TYP.mixed, roof: 'flat', ctx: CTX.commercial },
  office: { label: 'Office mid-rise', w: 26, d: 18, floors: 8, typ: TYP.midrise, roof: 'flat', ctx: CTX.commercial },
  tower: { label: 'Tower', w: 24, d: 24, floors: 20, typ: TYP.tower, roof: 'flat', ctx: CTX.commercial },
  hotel: { label: 'Hotel', w: 32, d: 18, floors: 7, typ: TYP.hotel, roof: 'flat', ctx: CTX.commercial },
  kiosk: { label: 'Kiosk', w: 6, d: 2.6, floors: 1, typ: TYP.kiosk, roof: 'flat', ctx: CTX.informal },
  church: { label: 'Church', w: 16, d: 30, floors: 3, typ: TYP.church, roof: 'gable', roofMat: 'sheet' },
  mosque: { label: 'Mosque', w: 18, d: 18, floors: 2, typ: TYP.mosque, roof: 'flat' },
  school: { label: 'School block', w: 36, d: 10, floors: 2, typ: TYP.school, roof: 'gable', roofMat: 'sheet' },
  market: { label: 'Market shed', w: 30, d: 20, floors: 1, typ: TYP.market, roof: 'gable', roofMat: 'sheet', ctx: CTX.commercial },
  fuel: { label: 'Fuel station', w: 20, d: 14, floors: 1, typ: TYP.fuel, roof: 'flat', ctx: CTX.commercial },
  unfinished: { label: 'Unfinished building', w: 14, d: 12, floors: 2, typ: TYP.unfinished, roof: 'flat' },
};
