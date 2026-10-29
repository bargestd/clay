// Where a path tool's click puts its node (Kobina, 17 Oct 2026: "when i click to add a path node ... the point is added
// slightly away from where I expect"). Draw Drain is armed and the view clicked on a grid of points over the city (over
// open ground, roads, trees and buildings); after each click the node just drawn is projected back onto the screen and
// its distance from the click is measured, in pixels as drawn, and in metres on the ground from the point where the
// pointer's ray meets the ground. Run before and after a change, at the same poses.
//   node tools/editor/clickcheck.mjs [--base=http://127.0.0.1:5186/] [--tool=drain.draw]
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const tool = args.tool ?? 'drain.draw';
void ROOT;
// x, y (local m), height above the ground, heading, pitch: a street of trees and houses from a low slant, the same from
// higher and steeper, and the open square the paths check draws on
const POSES = {
  street: [2969, -7099, 25, 50, -22],
  above: [2969, -7099, 70, 50, -45],
  square: [3025, -7010, 70, 0, -42],
};
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const view = await page.evaluate(async () => { const m = await import('/src/ui/viewport.ts'); return { ...m.viewRect }; });
  for (const [name, pose] of Object.entries(POSES)) {
    await page.evaluate(async (p) => {
      const ed = window.__accra.editor;
      ed.store.getState().setTool('select');
      window.__accra.look(...p);
      await new Promise((r) => setTimeout(r, 2000));
      await window.__accra.idle(30000);
    }, pose);
    await page.evaluate((t) => window.__accra.editor.store.getState().setTool(t), tool);
    const rows = [];
    for (const fy of [0.45, 0.6, 0.75, 0.9]) for (const fx of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
      const sx = Math.round(view.x + view.w * fx), sy = Math.round(view.y + view.h * fy);
      const before = await page.evaluate(() => { const n = window.__accra.editor.host.overlay.getObjectByName('editor_outline_draft_nodes'); return n?.visible ? n.geometry.attributes.position.count : 0; });
      await page.mouse.click(sx, sy);
      await page.waitForTimeout(120);
      const r = await page.evaluate(async ([sx, sy, before]) => {
        const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect;
        const { groundPointUnder } = await import('/src/editor/vendor/sculptor/state/canvasMenu.ts');
        const V3 = h.camera.position.constructor;
        const n = h.overlay.getObjectByName('editor_outline_draft_nodes');
        const count = n?.visible ? n.geometry.attributes.position.count : 0;
        if (count <= before) return null;
        const a = n.geometry.attributes.position, i = count - 1;
        const node = new V3(a.getX(i), a.getY(i), a.getZ(i));
        const v = node.clone().project(h.camera);
        const px = vr.x + (v.x + 1) / 2 * vr.w, py = vr.y + (1 - v.y) / 2 * vr.h;
        // (the pointer's ray, as the editor makes it: from the camera through the pixel)
        const o = h.camera.position.clone(), d = new V3(((sx - vr.x) / vr.w) * 2 - 1, -((sy - vr.y) / vr.h) * 2 + 1, 0.5).unproject(h.camera).sub(o).normalize();
        const g = groundPointUnder({ origin: o, direction: d, intersectPlane: undefined, at: (t, out) => out.copy(d).multiplyScalar(t).add(o) });
        const hit = h.pick(sx, sy);
        // (what the depth under the pointer is: the ground, or something standing on it)
        const over = hit ? hit.y - Math.max(h.terrain.heightAt(hit.x, -hit.z), 0) : 0;
        return { px: Math.hypot(px - sx, py - sy), m: g ? Math.hypot(node.x - g.x, node.z - g.z) : NaN, over };
      }, [sx, sy, before]);
      if (r) rows.push(r);
    }
    await page.keyboard.press('Escape');
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
    const ground = rows.filter((r) => r.over < 0.5), raised = rows.filter((r) => r.over >= 0.5);
    const fmt = (rs) => rs.length ? `${rs.length} clicks: on screen median ${med(rs.map((r) => r.px)).toFixed(1)} px, worst ${Math.max(...rs.map((r) => r.px)).toFixed(1)} px; on the ground median ${med(rs.map((r) => r.m)).toFixed(2)} m, worst ${Math.max(...rs.map((r) => r.m)).toFixed(2)} m` : 'none';
    console.log(`${name}: over open ground ${fmt(ground)}`);
    console.log(`${' '.repeat(name.length)}  over something standing (roof, tree, wall, car) ${fmt(raised)}`);
  }
  console.log(errors.length ? `console errors: ${errors.length}\n  ${errors.join('\n  ')}` : 'no console errors');
} finally {
  await browser.close();
}
