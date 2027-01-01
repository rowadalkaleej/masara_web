import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  HasUnsavedChanges,
  appDateText,
  closesByButtonOnly,
  TextLangDirective,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore, MOVES_EARLIER } from '../data-access/iep.store';
import { IEP_STYLES, isolated } from '../ui/iep-ui';
import { sessionsText } from '../ui/setting-text';
import { DAY_IN_DIALOG, DayField, schoolToday } from './day-field';
import { DialogFrame } from './dialog-frame';
import { ABOUT_TITLE, END_TITLE } from './iep-titles';

/**
 * Moves the end date of an Active IEP. It asks before it goes to an earlier day: the sessions after it keep a day that no longer holds.
 * It closes with the id of the place on the page to go to.
 */
@Component({
  selector: 'app-extend-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, DayField, DialogFrame, TextLangDirective],
  template: `
    <app-dialog-frame
      titleKey="iep.ending.extend.title"
      sendKey="iep.ending.extend.send"
      [error]="error()"
      (sent)="extend()"
    >
      <dl class="fields">
        <dt>{{ 'iep.ending.extend.now' | transloco }}</dt>
        <dd>
          <bdi>{{ store.iep()?.endDate | appDate }}</bdi>
        </dd>
      </dl>
      <app-day-field
        [label]="'iep.ending.extend.next' | transloco"
        inputId="new-end-date"
        [control]="endDate"
        [min]="today()"
      />
      <p>{{ 'iep.ending.extend.whatItDoes' | transloco }}</p>
    </app-dialog-frame>
  `,
  styles: [IEP_STYLES, DAY_IN_DIALOG, 'p { margin: 0; }'],
})
export class ExtendDialog implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly ref = inject<MatDialogRef<ExtendDialog, string>>(MatDialogRef);
  private readonly confirm = inject(ConfirmService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly dateText = appDateText();
  protected readonly today = schoolToday();
  protected readonly store = inject(IepStore);

  protected readonly error = signal<string | null>(null);
  protected readonly endDate = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      ({ value }) =>
        value && value < this.today() ? { api: { code: 'iep.errors.end_date.too_early' } } : null,
    ],
  });

  constructor() {
    closesByButtonOnly(this.endDate);
    effect(() => {
      if (!this.store.iep()?.canChangeEndDate) this.ref.close(END_TITLE);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.endDate.dirty;
  }

  protected extend(): void {
    // The day can have changed since it was typed.
    this.endDate.updateValueAndValidity();
    this.endDate.markAsTouched();
    if (this.endDate.invalid) return;
    this.error.set(null);
    this.save(this.endDate.value);
  }

  /** @param confirmed How many sessions the user was told lose their day. */
  private save(endDate: string, confirmed?: number): void {
    this.store.save((iep) => this.api.changeEndDate(iep, endDate, confirmed), {
      saidKey: 'iep.ending.extend.done',
      done: () => this.ref.close(ABOUT_TITLE),
      refused: (key, error) => {
        if (error.code === MOVES_EARLIER) void this.ask(endDate, error);
        else this.error.set(key);
      },
      stillShown: (iep) => iep.canChangeEndDate,
    });
  }

  /** The number can have grown since a yes. Then it is asked again, with the new one. */
  private async ask(endDate: string, { args }: ApiError): Promise<void> {
    const count = args?.['count'] as number;
    const sessions = sessionsText(count, this.language.code(), (key, params) =>
      this.transloco.translate(key, params),
    );
    const sure = await this.confirm.ask({
      titleKey: 'iep.ending.extend.earlier.title',
      messageKey: `iep.ending.extend.earlier.${count ? 'message' : 'none'}`,
      params: { date: isolated(this.dateText(endDate)), sessions },
      acceptKey: 'iep.ending.extend.earlier.accept',
      cancelKey: 'iep.ending.extend.earlier.keep',
    });
    if (sure) this.save(endDate, count);
  }
}
