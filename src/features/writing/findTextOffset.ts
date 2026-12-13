/** How far into `container`'s text the DOM position `node`/`offset` falls,
 *  counting only the writing itself: the corrections shown above it in
 *  `<rt>` elements don't count. */
export function findTextOffset(
  container: HTMLElement,
  node: Node,
  offset: number,
): number {
  const before = document.createRange();
  before.setStart(container, 0);
  before.setEnd(node, offset);

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let length = 0;
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.parentElement?.closest('rt')) continue;
    if (!before.intersectsNode(text)) continue;
    if (text === node) {
      length += offset;
    } else if (before.comparePoint(text, text.textContent?.length ?? 0) <= 0) {
      length += text.textContent?.length ?? 0;
    }
  }
  return length;
}
