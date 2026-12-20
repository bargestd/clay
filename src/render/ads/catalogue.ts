// Written by tools/ads/pack.py from tools/ads/catalogue.json: do not edit here. The adverts and posters of Chale City
// (Kobina's pictures, 16 Dec 2026), a layer each in the ads' arrays (public/textures/ads_<size>.ktx2) in this order;
// `aspect` is the picture's own width over height (the arrays hold each stretched to a square).
export interface AdPicture { id: string; name: string; kind: 'billboard' | 'portrait' | 'banner' | 'poster' | 'chalk'; aspect: number }
export const ADS: readonly AdPicture[] = [
  { id: "boilmax", name: "BoilMax fuel", kind: "billboard", aspect: 1.7778 },
  { id: "nowahala-closed", name: "No Wahala Insurance (closed)", kind: "billboard", aspect: 1.7778 },
  { id: "bigmart", name: "BigMart Ghana", kind: "billboard", aspect: 2.3328 },
  { id: "nowahala-relax", name: "No Wahala Insurance (relax)", kind: "billboard", aspect: 1.7778 },
  { id: "zoomrat", name: "ZoomRat", kind: "billboard", aspect: 1.7778 },
  { id: "chalefm", name: "Chale FM 102.9", kind: "billboard", aspect: 1.7778 },
  { id: "sikabank", name: "SikaBank", kind: "billboard", aspect: 1.7778 },
  { id: "choptime", name: "Chop Time", kind: "billboard", aspect: 1.7778 },
  { id: "chaletel", name: "ChaleTel", kind: "billboard", aspect: 1.7778 },
  { id: "happybrother", name: "HappyBrother herbal bitters", kind: "portrait", aspect: 0.75 },
  { id: "asstv", name: "Asstv", kind: "banner", aspect: 0.5625 },
  { id: "asstv-live", name: "Asstv: Live in Chale City", kind: "banner", aspect: 0.5625 },
  { id: "chale-city", name: "Chale City logo", kind: "portrait", aspect: 1.0 },
  { id: "workers", name: "Workers needed", kind: "poster", aspect: 1.5233 },
  { id: "seven-nights", name: "7 Nights of Total Fire", kind: "poster", aspect: 0.75 },
  { id: "apprentice", name: "Apprentice wanted", kind: "poster", aspect: 0.75 },
  { id: "herbal", name: "Spiritual & Herbal Help", kind: "poster", aspect: 0.75 },
  { id: "syto", name: "SYTO Experimental School", kind: "poster", aspect: 0.75 },
  { id: "midnight-fire", name: "Midnight Fire & Miracles", kind: "poster", aspect: 0.5625 },
  { id: "rocktop", name: "Rocktop Street Jams", kind: "poster", aspect: 0.75 },
  { id: "midnight-runners", name: "Midnight Runners", kind: "poster", aspect: 0.75 },
  { id: "meet-me", name: "Meet Me There", kind: "poster", aspect: 0.7731 },
  { id: "rooms", name: "Rooms for rent (chalk)", kind: "chalk", aspect: 0.75 },
];
const BY_ID = new Map(ADS.map((a, k) => [a.id, k]));
/** an advert's layer by its id (-1: none) */
export const adLayer = (id: string | undefined): number => (id ? BY_ID.get(id) ?? -1 : -1);
