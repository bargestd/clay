// What is new, from CHANGELOG.md, which Release Please writes: only what somebody can download. A version that was never published is told with
// the next one that was; one newer than the download is left out until it is.
const num = (v) => v.split('.').reduce((a, n) => a * 1000 + Number(n), 0);
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
/** `log`: the file's text; `rel`: website/releases.json. Gives [{ version, day, added, mended }], the newest first */
export function news(log, rel) {
  const out = new Map(), known = [...rel.published].sort((a, b) => num(a) - num(b));
  for (const part of log.split(/^## /m).slice(1)) {
    const [, v, d] = /^\[?(\d+\.\d+\.\d+)\]?.*\((\d{4}-\d\d-\d\d)\)/.exec(part) ?? []; if (!v) throw new Error(`CHANGELOG.md: no version in "${part.slice(0, 60)}"`);
    const to = known.find((k) => num(k) >= num(v)); if (!to) continue;
    const e = out.get(to) ?? { version: to, day: day(d), added: [], mended: [] }; out.set(to, e);
    for (const sec of part.split(/^### /m).slice(1)) { const kind = /^Features/.test(sec) ? e.added : /^Bug Fixes/.test(sec) ? e.mended : null; if (kind) for (const [, t] of sec.matchAll(/^\* (.+?)(?: \(\[[0-9a-f]+\]\([^)]+\)\))*$/gm)) kind.push(t[0].toUpperCase() + t.slice(1)); }
  }
  return [...out.values()].sort((a, b) => num(b.version) - num(a.version));
}
