import { DOCUMENT } from '@angular/common';
import { DestroyRef, effect, inject } from '@angular/core';

/** A text between quotes in a style sheet. Whatever a name has in it stays text. */
const quoted = (text: string): string =>
  `"${text.replace(/["\\\p{Cc}]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `)}"`;

const sheet = (head: string, dir: string): string => `
@page {
  size: A4;
  margin: 18mm 12mm 16mm;
  @top-center { content: ${quoted(head)}; direction: ${dir}; font: 9pt sans-serif; color: #000; }
  @bottom-center { content: counter(page) " / " counter(pages); direction: ltr; font: 9pt sans-serif; color: #000; }
}
@page iep-calendar { size: A4 landscape; }
@media print {
  main * { color: #000 !important; }
  main .card { padding: 0; border: 0; border-radius: 0; }
}`;

/**
 * The sheets of the printed IEP: A4, on its side for the calendar, with `head` and the page number on each one. Rules for sheets
 * count for the whole document and cannot stand in the styles of a component, so they go in with the page and out with it. A
 * browser that has no text in the margins of a sheet leaves the head and the number out. Call it in an injection context.
 */
export function layOutOnPaper(head: () => { text: string; dir: string } | null): void {
  const style = inject(DOCUMENT).createElement('style');
  inject(DOCUMENT).head.append(style);
  effect(() => {
    const now = head();
    style.textContent = now ? sheet(now.text, now.dir) : '';
  });
  inject(DestroyRef).onDestroy(() => style.remove());
}
