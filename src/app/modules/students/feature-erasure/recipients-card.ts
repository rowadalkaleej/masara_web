import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TextLangDirective, Sentence } from '@shared';
import { Recipient } from '../data-access/erasure.models';
import { dayText, partsKey } from '../ui/erasure-ui';
import { StudentNamePipe, personName } from '../ui/student-ui';
import { Erased } from './erasure.store';

/**
 * Who received the data that was just erased, to ask them to destroy it. The API says it once and nothing keeps it, so it
 * can be printed or copied and stays until the administrator is done with it.
 */
@Component({
  selector: 'app-recipients-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    StudentNamePipe,
    MatButton,
    MatIcon,
    MatTooltip,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <section class="card" aria-labelledby="recipients-title">
      <h2 class="card-title" id="recipients-title">
        {{ 'students.erasure.recipients.title' | transloco }}
      </h2>
      <p class="alert alert-warning no-print">
        {{ 'students.erasure.recipients.text' | transloco }}
      </p>
      @for (e of erased(); track $index) {
        <article>
          <h3>
            <bdi>{{ e | studentName }}</bdi>
          </h3>
          @for (line of facts(e); track $index) {
            <p><app-sentence [text]="line" /></p>
          }
          <ul>
            @for (r of e.recipients; track $index) {
              <li>
                {{ 'students.erasure.recipients.kinds.' + r.kind | transloco }}:
                <bdi>{{ nameOf(r) }}</bdi>
              </li>
            } @empty {
              <li>{{ 'students.erasure.recipients.none' | transloco }}</li>
            }
          </ul>
        </article>
      }
      <p class="no-print backups">
        {{ 'students.erasure.backups' | transloco: { day: backupsUntil() } }}
      </p>
      <div class="form-actions no-print">
        <span role="status">{{ said() ? (said()! | transloco) : '' }}</span>
        <button matButton="outlined" type="button" (click)="print()">
          <mat-icon svgIcon="print" /> {{ 'students.erasure.recipients.print' | transloco }}
        </button>
        <button matButton="outlined" type="button" (click)="copy()">
          <mat-icon svgIcon="content_copy" /> {{ 'students.erasure.recipients.copy' | transloco }}
        </button>
        <button
          matButton="filled"
          type="button"
          disabledInteractive
          [disabled]="busy()"
          [matTooltip]="busy() ? ('students.erasure.run.busy' | transloco) : ''"
          (click)="busy() || done.emit()"
        >
          {{ 'students.erasure.recipients.done' | transloco }}
        </button>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 16px;
    }
    article {
      padding-block: 12px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
    }
    p {
      margin: 0 0 4px;
    }
    .alert {
      margin-block-end: 12px;
    }
    ul {
      margin: 0;
      padding-inline-start: 20px;
    }
    .form-actions {
      align-items: center;
      flex-wrap: wrap;
    }
    @media print {
      .no-print {
        display: none;
      }
    }
  `,
})
export class RecipientsCard {
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly day = dayText();

  readonly erased = input.required<readonly Erased[]>();
  /** More names are still to come. */
  readonly busy = input(false);
  readonly done = output<void>();

  /** The key of what became of the copying. */
  protected readonly said = signal<string | null>(null);

  /** Of the student erased last, when a run went past midnight. ISO days sort as text. */
  protected readonly backupsUntil = computed(() => {
    const days = this.erased().map((e) => e.backupExpiresOn);
    return this.day(days.sort().at(-1)!);
  });

  protected facts(e: Erased): string[] {
    const t = (key: string, params = {}) => this.transloco.translate<string>(key, params);
    const erased = t(`students.erasure.recipients.erased.${partsKey(e.parts)}`);
    if (e.parts.includes('Medical')) return [erased];
    const until = e.medicalKeptUntil;
    return [
      erased,
      until
        ? t('students.erasure.recipients.medicalUntil', { day: this.day(until) })
        : t('students.erasure.recipients.medicalUntilUnknown'),
    ];
  }

  protected nameOf({ name, nameEn }: Recipient): string {
    return personName(this.language.code(), name, nameEn);
  }

  protected print(): void {
    window.print();
  }

  protected async copy(): Promise<void> {
    const t = (key: string) => this.transloco.translate<string>(key);
    const text = this.erased()
      .map((e) =>
        [
          personName(this.language.code(), e.fullNameAr, e.fullNameEn),
          ...this.facts(e),
          ...(e.recipients.length
            ? e.recipients.map(
                (r) => `- ${t(`students.erasure.recipients.kinds.${r.kind}`)}: ${this.nameOf(r)}`,
              )
            : [t('students.erasure.recipients.none')]),
        ].join('\n'),
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      this.said.set('students.erasure.recipients.copied');
    } catch {
      this.said.set('students.erasure.recipients.copyFailed');
    }
  }
}
