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
import { AppDatePipe, unitText } from '@shared';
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

/** The first and the last day of a service, or that it is that of the IEP. For a list of values with the class `fields`. */
@Component({
  selector: 'app-service-days',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, TranslocoPipe],
  template: `
    @for (day of days; track day) {
      <div>
        {{ 'iep.services.' + day | transloco }}:
        @if (service()[day]; as date) {
          <bdi>{{ date | appDate }}</bdi>
        } @else {
          {{ 'iep.services.ofTheIep' | transloco }}
        }
      </div>
    }
  `,
})
export class ServiceDaysText {
  readonly service = input.required<ServiceDays>();
  protected readonly days = ['startDate', 'endDate'] as const;
}

/** A service in a card, with its form or its buttons. */
export const SERVICE_ITEM_STYLES = `
  :host {
    display: block;
    padding-block: 12px;
  }
  :host + :host {
    border-block-start: 1px solid var(--color-border);
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-start: 12px;
  }
  .form,
  .alert {
    margin-block-start: 12px;
  }
`;
