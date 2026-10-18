/**
 * The Roads dock panel.
 *
 * Lives in this module rather than in the shared tool-options bar, which is the
 * point of the plugin contract: a subsystem contributes its own UI and the core
 * composes it. The pre-existing tool-options row still works — it reads
 * `ROAD_TYPES`, which is now a view over the class table — but everything a
 * class needs (lane count, one-way, shoulder, junction and car-park controls) is
 * here.
 */
// ACCRA: the panel is config now (Kobina, 18 Oct 2026: "externalise the road dock tab one and make it available to the
// road properties panel"): src/editor/panels/roads.tsx holds what this file held (the creation band, the selected
// road's band with its shape, street furniture and section markings, its sides, the network read-out), as panel items
// the Roads tab and a road's Properties both draw. What each control does is unchanged: this file's roadEditing.ts.
export { RoadsDock as default } from '../../../../panels/roads';
