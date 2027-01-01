/**
 * What stands in an element, with a space between two texts, and without the marks that keep a value in its place in a
 * sentence. A sentence (`app-sentence`) is one text, although each name in it is an element.
 */
export function words(el: Element | null | undefined): string {
  if (!el) return '';
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let found = '';
  let before: Element | null = null;
  while (texts.nextNode()) {
    const sentence = texts.currentNode.parentElement!.closest('app-sentence');
    if (!sentence || sentence !== before) found += ' ';
    found += texts.currentNode.textContent;
    before = sentence;
  }
  return found
    .replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
