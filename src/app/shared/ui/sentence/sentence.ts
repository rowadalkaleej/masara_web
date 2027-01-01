import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '../../directives/text-lang.directive';

/** Around a name on its way through a translation. Nobody sees these: `Sentence` takes them out. */
const [BEGIN, END] = ['\uE000', '\uE001'];
/** What opens a part that stands apart in Unicode, and what closes it. The first is what the modules put around a name in code. */
const [NAME, OPENS, CLOSES] = ['\u2068', '\u2066\u2067\u2068', '\u2069'];

/** A name in a text that is put together in code, for `Sentence`. */
export const isolated = (name: string): string => `\u2068${name}\u2069`;

/** The same without the marks of Unicode in the text, where the words around the name need none. */
export const named = (name: string): string => BEGIN + name + END;

/** What is put into a translated text, with its names marked for `Sentence`. A list whose names are `isolated` stays as it is. */
export function markNames(params: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      typeof value === 'string' && value && !value.includes(NAME) ? named(value) : value,
    ]),
  );
}

interface Part {
  text: string;
  isName: boolean;
}

/** The names in a text and what stands between them. A name inside another belongs to that one. */
export function splitNames(text: string): Part[] {
  const parts: Part[] = [{ text: '', isName: false }];
  const open: string[] = [];
  for (const sign of text) {
    const isMark = sign === BEGIN || sign === END;
    if (sign === BEGIN || OPENS.includes(sign)) {
      if (!open.length && sign !== '\u2066')
        parts.push({ text: '', isName: sign === BEGIN || sign === NAME });
      open.push(sign);
    }
    if (!isMark) parts.at(-1)!.text += sign;
    if ((sign === END || sign === CLOSES) && open.length) {
      open.pop();
      if (!open.length) parts.push({ text: '', isName: false });
    }
  }
  return parts.filter((part) => part.text);
}

/**
 * A translated text with names in it. Each name is a `<bdi>` of its own, so that a screen reader reads it in its language and the words
 * around it do not move it: `<app-sentence key="users.addedBy" [params]="{ name: user.name }" />`. A `text` that is put together in
 * code has its names between `\u2068` and `\u2069`, or in `named`.
 */
@Component({
  selector: 'app-sentence',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TextLangDirective, TranslocoPipe],
  template: `
    @for (part of split(key() ? (key() | transloco: marked()) : text()); track $index) {
      @if (part.isName) {
        <bdi>{{ part.text }}</bdi>
      } @else {
        <ng-container>{{ part.text }}</ng-container>
      }
    }
  `,
})
export class Sentence {
  /** A translation key, with what is put into its text. */
  readonly key = input('');
  readonly params = input<object | null | undefined>(null);
  readonly text = input('');

  protected readonly marked = computed(() => markNames({ ...this.params() }));
  protected readonly split = splitNames;
}
