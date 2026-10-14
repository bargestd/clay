/**
 * The class on a hint's clipped description, and the one operation the editor's
 * suites need in order to reason about it.
 *
 * ## Why this exists at all
 *
 * A hint's prose is always in the document — it is the trigger's
 * `aria-describedby` target, so a screen reader can reach it without a hover it
 * cannot perform (see `Hint.tsx`). Visually it is clipped to a 1 px box out of
 * flow, so it occupies nothing.
 *
 * That is the right behaviour and it broke every test that pinned it. The
 * suites run against `renderToStaticMarkup`, and they had been asserting
 * "the prose is *not in the markup*" as a stand-in for the thing they actually
 * care about — that a paragraph of usage text is not sitting on the face of a
 * 34 px toolbar, shoving the controls sideways. Once the description is always
 * present, the proxy is simply false while the property it stood for is still
 * true.
 *
 * So the property gets stated directly: strip the clipped descriptions, and
 * assert against what is left. `HINT_TEXT_CLASS` is shared with `Hint.tsx`
 * rather than spelled twice, because a renamed class that silently stopped
 * matching here would turn this guard off without failing anything.
 */
export const HINT_TEXT_CLASS = 'hint-text';

const OPEN_TAG = /<span\b[^>]*\bclass="[^"]*\bhint-text\b[^"]*"[^>]*>/;

/**
 * Rendered markup with every hint description removed — what the author
 * actually sees laid out.
 *
 * Spans are counted rather than matched with a lazy `.*?</span>`: a hint's
 * prose is allowed to contain markup of its own, and one `<span>` inside it
 * would end the match early and leave the tail of the sentence behind, which
 * would make this quietly useless exactly when the prose is complicated enough
 * to matter.
 */
export function withoutHintText(markup: string): string {
  let out = markup;
  for (;;) {
    const open = OPEN_TAG.exec(out);
    if (!open) return out;

    const start = open.index;
    let cursor = start + open[0].length;
    let depth = 1;
    while (depth > 0) {
      const next = /<\/?span\b/i.exec(out.slice(cursor));
      // Unbalanced markup: drop the rest rather than loop forever. Renderers do
      // not emit this, but a test helper that can hang is worse than one that
      // is blunt about malformed input.
      if (!next) return out.slice(0, start);
      const at = cursor + next.index;
      const close = out.startsWith('</span', at);
      const tagEnd = out.indexOf('>', at);
      if (tagEnd < 0) return out.slice(0, start);
      depth += close ? -1 : 1;
      cursor = tagEnd + 1;
    }
    out = out.slice(0, start) + out.slice(cursor);
  }
}
