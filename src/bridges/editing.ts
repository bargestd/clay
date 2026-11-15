// The bridges the editor has changed this session (src/editor/modules/bridgePaths.tsx): built by the bridges layer on
// their own (src/stream/layers.ts bridgeLayer, src/bridges/build.ts `apart`), not by the road chunks, so each step of an
// edit rebuilds the bridge alone. The layer asks for nothing while this is empty.
export const apart = new Set<string>();
