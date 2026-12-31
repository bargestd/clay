// The editor's code box (src/editor/code/CodeBox.tsx) as a check reads and writes it. A short script is all on the page, a line an element.
export function codeBox(page) {
  const at = page.locator('.sc-code .cm-content'), lines = page.locator('.sc-code .cm-line');
  return {
    at, lines, waitFor: () => at.waitFor(), press: (k) => at.press(k), type: (t) => at.pressSequentially(t),
    text: () => at.evaluate((e) => [...e.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n')),
    async end() { await lines.last().click(); await at.press('ControlOrMeta+End'); await lines.last().click(); await at.press('End'); },
    async fill(t) { await at.focus(); await at.press('ControlOrMeta+a'); await at.evaluate((e, s) => { const d = new DataTransfer(); d.setData('text/plain', s); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, t); },
    /** the caret in the middle of the nth `word` on the page */
    async on(word, nth = 0) {
      const c = await at.evaluate((e, [word, nth]) => {
        let n = 0; const re = new RegExp(`(?<![\\w$])${word.replace(/[$()]/g, '\\$&')}(?![\\w$])`, 'g');
        for (const l of e.querySelectorAll('.cm-line')) for (const m of l.textContent.matchAll(re)) {
          if (n++ !== nth) continue;
          const w = document.createTreeWalker(l, 4); let k = 0, x; const want = m.index + Math.floor(word.length / 2);
          while ((x = w.nextNode())) { if (k + x.length > want) { const r = document.createRange(); r.setStart(x, want - k); r.setEnd(x, want - k + 1); const b = r.getBoundingClientRect(); return [b.left + 1, b.top + b.height / 2]; } k += x.length; }
        }
      }, [word, nth]);
      if (!c) throw new Error(`${word} is not on the page`); await page.mouse.click(...c); return c;
    },
  };
}
/** a flag of one triangle, as a file to import */
export const glb = () => {
  const f = new Float32Array([0, 0, 0, 3, 0, 0, 0, 4, 0]), j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.2, 0.1, 1], metallicFactor: 0 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], buffers: [{ byteLength: f.byteLength }], bufferViews: [{ buffer: 0, byteLength: f.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [3, 4, 0] }] }), t = Buffer.from(j.padEnd(Math.ceil(j.length / 4) * 4)), h = Buffer.alloc(20), k = Buffer.alloc(8);
  [0x46546c67, 2, 28 + t.length + f.byteLength, t.length, 0x4e4f534a].forEach((x, i) => h.writeUInt32LE(x, 4 * i)); k.writeUInt32LE(f.byteLength, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, t, k, Buffer.from(f.buffer)]);
};
