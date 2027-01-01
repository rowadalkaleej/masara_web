import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  inject,
  input,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, unitText, TextLangDirective } from '@shared';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { IepSessionService, IepSupportService, ServiceDays } from '../data-access/service-models';

export const sessionServiceOf = (iep: Iep, id: string): IepSessionService | undefined =>
  iep.services.sessionServices.find((s) => s.id === id);

/** One that is on the IEP, or one that was only suggested. */
export const supportServiceOf = (iep: Iep, id: string): IepSupportService | undefined =>
  [...iep.services.supportServices, ...iep.services.suggestedSupportServices].find(
    (s) => s.id === id,
  );

/** `{{ 45 | iepMinutes }}`: "45 minutes". */
@Pipe({ name: 'iepMinutes', pure: false })
export class IepMinutesPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(minutes: number): string {
    return unitText(minutes, 'minute', this.language.code());
  }
}

/** The first and the last day of a service. An empty one is that of the IEP, and says so. For a list of values with the class `fields`. */
@Component({
  selector: 'app-service-days',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, TranslocoPipe, TextLangDirective],
  template: `
    @for (day of days; track day) {
      <div>
        {{ 'iep.services.' + day | transloco }}:
        @if (service()[day]; as date) {
          <bdi>{{ date | appDate }}</bdi>
        } @else {
          @if (store.iep()?.[day]; as ofTheIep) {
            <bdi>{{ ofTheIep | appDate }}</bdi> ·
          }
          {{ 'iep.services.ofTheIep' | transloco }}
        }
      </div>
    }
  `,
})
export class ServiceDaysText {
  protected readonly store = inject(IepStore);

  readonly service = input.required<ServiceDays>();
  protected readonly days = ['startDate', 'endDate'] as const;
}
