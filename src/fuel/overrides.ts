// Fuel stations changed by hand, by OSM id (the rows of stations.gen.ts): any field of a row, merged over it. A brand
// that has changed (a GOIL station now a Star Oil), a canopy the tool sized from the wrong footprint, a totem on the
// other side of the entrance, a closed station (hidden: true). Kept out of the generated file so a data run keeps them.
import type { StationRow } from './types';

export const OVERRIDES: Record<string, Partial<StationRow>> = {
};
