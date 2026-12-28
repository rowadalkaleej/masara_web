/** What stands in an element, with a space between two texts, and without the marks that keep a value in its place in a sentence. */
export function words(el: Element | null | undefined): string {
  if (!el) return '';
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (texts.nextNode()) found.push(texts.currentNode.textContent!);
  return found
    .join(' ')
    .replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
