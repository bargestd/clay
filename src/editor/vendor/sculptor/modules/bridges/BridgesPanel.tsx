/**
 * The Bridges dock panel.
 *
 * Three jobs, in the order an author works: pick a structure and what it
 * carries; grade-separate the crossings the road network already has; drop a
 * whole interchange. Everything it shows about a bridge is *derived* — the deck
 * width, the span count, the pier heights and the grade are all read back out of
 * the resolved profile rather than being sliders, because they are consequences
 * of the class and the road, not independent settings.
 */
// ACCRA: the panel is config now (Kobina, 18 Oct 2026, as the Roads panel is): src/editor/panels/bridges.tsx holds what
// this file held (the selected bridge's band with its structure and deck, the creation band with grade separation and
// interchanges, the build's read-out), as panel items the Bridges tab draws, and a bridge's Properties the selected
// bridge's band. What each control does is unchanged: this folder's bridgeEditing.ts and the bridge's data.
export { BridgesDock as default } from '../../../../panels/bridges';
