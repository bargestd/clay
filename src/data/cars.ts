// A project's own cars (the Cars pack, src/data/packs.ts): the ones placed (world.json `cars`), and how its roads fill (`settings.traffic`; the
// roads themselves are `paths.added`, src/traffic/pathEdits.ts).
import type { PathAdded } from '../traffic/pathEdits';
import type { WorldRead } from './worldEdits';

/** a kind of car: its place among the simulation's (src/npc/layout.ts MODELS) and its size (m: public/cars/own/npc/vehicles.json); `share`: of the
 *  traffic at first, none for what has nobody to ride it */
export interface CarKind { id: string; name: string; model: number; size: readonly [length: number, width: number, height: number]; share?: number }
export const CARS: readonly CarKind[] = [
  { id: 'saloon', name: 'Saloon', model: 0, size: [4.52, 2, 1.45], share: 35 },
  { id: 'hatchback', name: 'Hatchback', model: 1, size: [3.87, 1.94, 1.49], share: 20 },
  { id: 'suv', name: 'SUV', model: 2, size: [4.69, 2.14, 1.77], share: 20 },
  { id: 'pickup', name: 'Pickup', model: 3, size: [5.37, 2.1, 1.76], share: 10 },
  { id: 'minibus', name: 'Minibus', model: 4, size: [5, 2.09, 2], share: 15 },
  { id: 'motorbike', name: 'Motorbike', model: 7, size: [2, 0.79, 1.15] },
];
export const carKind = (id: string): CarKind => CARS.find((c) => c.id === id) ?? CARS[0];
/** the paints a new one is given, one after the other */
export const PAINTS = ['#e8e8e4', '#a3a7ab', '#2c4a78', '#8a1c1c', '#141517', '#5d6166', '#b8a878', '#24503a'];

export interface PlacedCar { id: string; name?: string; kind: string;
  /** m east and north; the way it faces (degrees clockwise from north) */
  x: number; y: number; rot?: number;
  colour?: string; /** its lamps lit */ lamps?: boolean; hidden?: boolean }

export interface TrafficLook { /** vehicles a kilometre of lane */ perKm: number; [kind: string]: number }
export const TRAFFIC: Readonly<TrafficLook> = { perKm: 12, ...Object.fromEntries(CARS.filter((c) => c.share).map((c) => [c.id, c.share!])) };
export const trafficOf = (w: WorldRead): TrafficLook => ({ ...TRAFFIC, ...(w.settings.traffic as Partial<TrafficLook> | undefined) as TrafficLook });

/** the ones that are seen, and the roads that are driven */
export const carsSeen = (w: WorldRead): PlacedCar[] => ((w.cars ?? []) as PlacedCar[]).filter((c) => !c.hidden);
export const roadsOpen = (w: WorldRead): PathAdded[] => ((w.paths?.added ?? []) as PathAdded[]).filter((r) => !r.hidden && r.pts.length > 1);
