import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppDatePipe, translationChanges } from '@shared';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';
import { countText } from '../ui/setting-text';
import { END_TITLE } from './iep-titles';
import { PlaceList, placeLeader } from './place-list';
import { placeOfUnfinished, waitsForSupervisor } from './unfinished';

/**
 * The end of the IEP, for every reader. From the notice period on: how far away it is, and what nobody has finished, with what
 * waits for a Supervisor first. Afterwards: how it ended, when, by whom and why.
 */
@Component({
  selector: 'app-end-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, AppDatePipe, IepPersonPipe, PlaceList],
  template: `
    @let i = iep();
    @if (i.ended; as end) {
      <section class="card">
        <h2 class="card-title" tabindex="-1" [id]="titleId">
          {{ 'iep.ended.title.' + i.status | transloco }}
        </h2>
        <dl class="fields">
          <dt>{{ 'iep.ended.at' | transloco }}</dt>
          <dd>
            <bdi>{{ end.at | appDate }}</bdi>
          </dd>
          <dt>{{ 'iep.ended.by' | transloco }}</dt>
          <dd>
            @if (end.by) {
              {{ end.by | iepPerson }}
            } @else {
              {{ 'iep.ended.byItself' | transloco }}
            }
          </dd>
          @if (end.reason) {
            <dt>{{ 'iep.actions.reason' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ end.reason }}</bdi>
            </dd>
          }
        </dl>
        <p class="after">
          {{ 'iep.ended.readOnly' | transloco }}
          <a [routerLink]="['/iep/students', i.student.id]">{{ 'iep.ended.toList' | transloco }}</a>
        </p>
      </section>
    } @else if (i.ending; as ending) {
      <section class="card ending" [class.past]="ending.period === 'Grace'">
        <h2 class="card-title" tabindex="-1" [id]="titleId">{{ headline() }}</h2>
        <p>
          {{ 'iep.ending.completesOn' | transloco }}
          <bdi>{{ ending.completesOn | appDate }}</bdi>
        </p>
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
      .ending {
        border-inline-start: 4px solid var(--color-gold);
      }
      .past {
        border-inline-start-color: var(--color-danger);
      }
    `,
  ],
})
export class EndCard {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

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
}
