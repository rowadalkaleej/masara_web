import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ObjectiveWording } from '../data-access/catalog.api';

/** The parts of an objective's wording, in reading order. */
export const PARTS = ['performance', 'condition', 'criterion'] as const;

/** The API's limits for a catalog objective. An own text has none until it joins the catalog. */
export const MAX_LENGTH = { performance: 200, condition: 2000, criterion: 2000 } as const;

/** Whether the catalog accepts this wording as it is: every part in both languages, none too long. */
export function canJoinAsIs(wording: ObjectiveWording): boolean {
  return PARTS.every((part) =>
    [wording[part]?.ar, wording[part]?.en].every(
      (text) => !!text?.trim() && text.trim().length <= MAX_LENGTH[part],
    ),
  );
}

/** The wording of an objective: its three parts, each in both languages, saying which was not written. */
@Component({
  selector: 'app-own-text-wording',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <dl>
      @for (part of parts; track part) {
        <dt>{{ 'catalog.fields.' + part | transloco }}</dt>
        <dd>
          @if (wording()[part].ar; as ar) {
            <p lang="ar" dir="rtl">{{ ar }}</p>
          } @else {
            <p class="muted">{{ 'catalog.ownText.noArabic' | transloco }}</p>
          }
          @if (wording()[part].en; as en) {
            <p lang="en" dir="ltr">{{ en }}</p>
          } @else {
            <p class="muted">{{ 'catalog.ownText.noEnglish' | transloco }}</p>
          }
        </dd>
      }
    </dl>
  `,
  styles: `
    :host {
      display: block;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 6px 16px;
      margin: 0;
    }
    dt {
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    dd {
      margin: 0;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
  `,
})
export class OwnTextWording {
  readonly wording = input.required<ObjectiveWording>();
  protected readonly parts = PARTS;
}
