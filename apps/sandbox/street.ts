// The sandbox's street perf scene: Clay's game, booted from Clay's own main.ts (imported, not copied), so the street
// and its people are drawn by Clay's own code at each preset's Quality values (?q=low|medium|high|ultra, ?qset=...).
// The bench (tools/human/bench.mjs) stands the camera at the street poses of Clay's people profiler
// (tools/npc/poses.json) and measures the frame there, here and in Clay's own page, the same way.
// Adam's people join this scene behind a Quality switch from Phase 10; until then it draws Clay's people only.
// Adam's editor window (Phase 4) is in Clay's editor here: the humans row and "Open Adam" in Assets,
// registered first, before Clay's editor seeds its rows (src/editor/human/clay.tsx).
import '../../src/editor/human/register';
import '../../src/main.ts';

declare global { interface Window { __adam?: { sandbox: true; clayRoot: string } } }
window.__adam = { sandbox: true, clayRoot: import.meta.env.DEV ? 'dev' : 'build' };
