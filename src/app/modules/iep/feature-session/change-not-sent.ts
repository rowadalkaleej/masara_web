import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { NotSent, SessionChangeStore } from '../data-access/session-change.store';
import { IEP_STYLES, leadTo } from '../ui/iep-ui';
import { RecordDifferences } from './record-differences';

/** What a person entered as a change of a session that is no longer as they had it, beside what the session says now. */
@Component({
  selector: 'app-change-not-sent',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, RecordDifferences, TranslocoPipe, TextLangDirective],
  template: `
    @let n = notSent();
    <section class="card" role="alert">
      <h2 #title class="card-title" tabindex="-1">
        {{ 'iep.record.change.notSent.title' | transloco }}
      </h2>
      <p>{{ n.key | transloco }}</p>
      <strong>{{ 'iep.record.change.notSent.entered' | transloco }}</strong>
      <app-record-differences
        [page]="n.page"
        [other]="n.saved"
        [board]="n.board"
        [sides]="sides()"
      />
      <p>
        {{ 'iep.record.change.reason' | transloco }}: <bdi class="text">{{ n.reason }}</bdi>
      </p>
      <button matButton="outlined" type="button" (click)="store.notSent.set(null); closed.emit()">
        {{ 'common.close' | transloco }}
      </button>
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      p {
        margin: 0 0 8px;
      }
    `,
  ],
})
export class ChangeNotSent {
  protected readonly store = inject(SessionChangeStore);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  readonly notSent = input.required<NotSent>();
  /** The person put it away. */
  readonly closed = output<void>();
  protected readonly sides = computed(() => {
    const { page, now } = this.notSent();
    return [
      { labelKey: 'iep.record.change.notSent.yours', record: page },
      ...(now ? [{ labelKey: 'iep.record.change.notSent.now', record: now }] : []),
    ];
  });

  constructor() {
    // The board and the sheet went, and the focus with them. So it does when a second try was not sent either.
    effect(() => {
      this.notSent();
      const title = this.title();
      untracked(() => leadTo(title.nativeElement));
    });
  }
}
