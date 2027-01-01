import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { isUnanswered } from '../data-access/session-values';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';

/** In a sheet: the objectives whose help given or note is not kept, because they have no result. */
@Component({
  selector: 'app-loose-notes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, TranslocoPipe, TextLangDirective],
  template: `
    @if (store.loose().length) {
      <div class="loose" role="status">
        {{ 'iep.record.loose.inSheet' | transloco }}
        <ul>
          @for (o of store.loose(); track o.objectiveId) {
            <li>
              <bdi>{{ o.performance | iepText }}</bdi>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    .loose {
      margin-block-start: 12px;
    }
    ul {
      margin: 0;
      padding-inline-start: 24px;
    }
  `,
})
export class LooseNotes {
  protected readonly store = inject(RecordEditing);
}

/** In a sheet: what the session still needs to be Complete, or that nothing is missing. */
@Component({
  selector: 'app-missing-parts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepTextPipe, TranslocoPipe, TextLangDirective],
  template: `
    <div class="missing" role="status">
      @if (store.missing().length) {
        <h3 #title tabindex="-1">{{ 'iep.record.missing' | transloco }}</h3>
        <ul>
          @for (gap of store.missing(); track gap) {
            <li>
              {{ 'iep.record.gaps.' + gap | transloco }}
              @if (gap === 'Answer') {
                <ul>
                  @for (q of unanswered(); track q.id) {
                    <li>
                      <bdi>{{ q.text | iepText }}</bdi>
                    </li>
                  }
                </ul>
              } @else if (gap === 'File') {
                <ul>
                  @for (kind of files(); track $index) {
                    <li>{{ 'iep.record.files.kinds.' + kind | transloco }}</li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
        <p id="missing-hint">{{ hintKey() | transloco }}</p>
      } @else {
        <p>{{ 'iep.record.finish.nothingMissing' | transloco }}</p>
      }
    </div>
  `,
  styles: [
    IEP_STYLES,
    `
      .missing {
        margin-block: 16px 8px;
        padding-block-start: 12px;
        border-block-start: 1px solid var(--color-border);
      }
      ul {
        margin: 0;
        padding-inline-start: 24px;
      }
      p {
        margin: 4px 0;
      }
    `,
  ],
})
export class MissingParts {
  protected readonly store = inject(RecordEditing);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  protected readonly unanswered = computed(() =>
    (this.store.session()?.questions ?? []).filter((q) => isUnanswered(this.store.record(), q)),
  );
  /** The kinds of those that are not there. */
  protected readonly files = computed(() =>
    (this.store.session()?.requiredFiles ?? []).filter((f) => f.isMissing).map((f) => f.kind),
  );

  /** What it means that something is missing. */
  readonly hintKey = input.required<string>();

  focus(): void {
    this.title()?.nativeElement.focus();
  }
}
