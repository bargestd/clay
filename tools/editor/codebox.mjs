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
