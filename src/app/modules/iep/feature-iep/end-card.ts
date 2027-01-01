import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  HasUnsavedChanges,
  SectionTitle,
  translationChanges,
  Sentence,
} from '@shared';
import { Iep } from '../data-access/models';
import { EndFacts } from '../ui/end-facts';
import { IEP_STYLES, IepIsolatedPipe } from '../ui/iep-ui';
import { countText } from '../ui/setting-text';
import { PartDialog } from './iep-dialog';
import { ABOUT_TITLE, END_TITLE } from './iep-titles';
import { PlaceList, placeLeader } from './place-list';
import { PrepareNext } from './prepare-next';
import { ReopenDialog, ReopenResult } from './reopen-dialog';
import { placeOfUnfinished, waitsForSupervisor } from './unfinished';

/**
 * The end of the IEP, for every reader. From the notice period on: how far away it is, and what nobody has finished, with what
 * waits for a Supervisor first. Afterwards: how it ended, when, by whom and why. A Supervisor prepares the next IEP from here, or
 * reopens one that ended.
 */
@Component({
  selector: 'app-end-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    EndFacts,
    IepIsolatedPipe,
    MatButton,
    PlaceList,
    PrepareNext,
    SectionTitle,
    Sentence,
  ],
  template: `
    @let i = iep();
    @if (i.ended; as end) {
      <section class="card">
        <h2
          class="card-title"
          tabindex="-1"
          [id]="titleId"
          [appSectionTitle]="'iep.ended.title.' + i.status | transloco"
        >
          {{ 'iep.ended.title.' + i.status | transloco }}
        </h2>
        <app-end-facts [ended]="end" />
        <p class="after">
          {{ 'iep.ended.readOnly' | transloco }}
          <a [routerLink]="['/iep/students', i.student.id]">{{ 'iep.ended.toList' | transloco }}</a>
        </p>
        @if (i.canReopen) {
          <button class="after" matButton="outlined" type="button" (click)="reopen()">
            {{ 'iep.reopen.open' | transloco }}
          </button>
        }
      </section>
    } @else if (i.ending; as ending) {
      <section class="card ending" [class.past]="ending.period === 'Grace'">
        <h2 class="card-title" tabindex="-1" [id]="titleId" [appSectionTitle]="headline()">
          <app-sentence [text]="headline()" />
        </h2>
        <p>
          {{
            'iep.ending.completesOn'
              | transloco: { date: (ending.completesOn | appDate | iepIsolated) }
          }}
        </p>
        @if (i.canPrepareNext) {
          <p class="after">{{ 'iep.next.nearTheEnd' | transloco }}</p>
          <app-prepare-next />
        }
        @if (waiting().length) {
          <h3>{{ 'iep.ending.waiting' | transloco }}</h3>
          <app-place-list [places]="waiting()" (lead)="leadTo($event)" />
        }
        @if (rest().length) {
          <h3>{{ 'iep.ending.rest' | transloco }}</h3>
          <app-place-list [places]="rest()" (lead)="leadTo($event)" />
        }
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0;
      }
      h3 {
        margin-block-start: 16px;
      }
      .after {
        margin-block-start: 12px;
      }
      app-prepare-next {
        display: block;
        margin-block-start: 8px;
      }
      .ending {
        border-inline-start: 4px solid var(--color-gold);
      }
      .past {
        border-inline-start-color: var(--color-danger);
      }
    `,
  ],
})
export class EndCard implements HasUnsavedChanges {
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dialog = new PartDialog<ReopenDialog, null, ReopenResult>(ReopenDialog);

  readonly iep = input.required<Iep>();

  protected readonly titleId = END_TITLE;
  protected readonly leadTo = placeLeader();
  /** "Ends in 3 days", or that the end date passed. */
  protected readonly headline = computed(() => {
    this.translations();
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate<string>(key, params);
    const days = this.iep().ending?.endsInDays ?? null;
    if (days === null) return t('iep.ending.passed');
    return days === 0
      ? t('iep.ending.today')
      : countText('iep.ending.endsIn', days, this.language.code(), t);
  });
  private readonly unfinished = computed(() => this.iep().ending?.unfinished ?? []);
  protected readonly waiting = computed(() =>
    this.unfinished().filter(waitsForSupervisor).map(placeOfUnfinished),
  );
  protected readonly rest = computed(() =>
    this.unfinished()
      .filter((u) => !waitsForSupervisor(u))
      .map(placeOfUnfinished),
  );

  hasUnsavedChanges(): boolean {
    return this.dialog.hasUnsavedChanges();
  }

  protected reopen(): void {
    this.dialog.open(null, (result) => {
      // The button that opened it is gone.
      if (!result) return;
      afterNextRender(() => this.leadTo(this.iep().ended ? END_TITLE : ABOUT_TITLE), {
        injector: this.injector,
      });
    });
  }
}
