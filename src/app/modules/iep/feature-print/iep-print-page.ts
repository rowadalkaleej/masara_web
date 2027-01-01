import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageHeader, translationChanges, WaitsDirective } from '@shared';
import { Subscription } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { IepPrint } from '../data-access/print-models';
import { studentLine } from '../ui/iep-ui';
import { layOutOnPaper } from './paper';
import { PrintedIep } from './printed-iep';

/**
 * An IEP laid out for paper. The API logs each request for it as a print, so the page says that first and asks only when it is
 * told to: not when it opens or is loaded again. What came is kept while the page is open. It is printed from there as often as
 * needed, in both languages, without another request.
 */
@Component({
  selector: 'app-iep-print-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoPipe, MatButton, MatIcon, PageHeader, PrintedIep, WaitsDirective],
  // The parts of the page of an IEP read the IEP from here. It is never asked for it.
  providers: [IepStore],
  template: `
    <app-page-header [title]="'iep.print.title' | transloco">
      <div actions>
        <a matButton="outlined" [routerLink]="['/iep/ieps', id()]">
          {{ 'iep.print.back' | transloco }}
        </a>
        @if (print()) {
          <button matButton="filled" type="button" (click)="toPrinter()">
            <mat-icon svgIcon="print" /> {{ 'iep.print.print' | transloco }}
          </button>
        }
      </div>
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (print(); as p) {
      <app-printed-iep [print]="p" />
    } @else {
      <section class="card">
        <p>{{ 'iep.print.isLogged' | transloco }}</p>
        <p>{{ 'iep.print.whatIsLeftOut' | transloco }}</p>
        <button matButton="filled" type="button" [appWaits]="asking()" (click)="prepare()">
          {{ 'iep.print.prepare' | transloco }}
        </button>
        <span role="status">
          @if (asking()) {
            {{ 'common.loading' | transloco }}
          }
        </span>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0 0 12px;
    }
    @media print {
      app-page-header,
      .alert {
        display: none;
      }
    }
  `,
})
export class IepPrintPage {
  private readonly api = inject(IepApi);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly store = inject(IepStore);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly id = input.required<string>();

  protected readonly print = signal<IepPrint | null>(null);
  protected readonly asking = signal(false);
  /** A translation key. */
  protected readonly error = signal<string | null>(null);
  private readonly sheets = viewChild(PrintedIep);
  private request?: Subscription;

  constructor() {
    this.store.isOnPaper.set(true);
    effect((onCleanup) => {
      this.id();
      untracked(() => {
        this.print.set(null);
        this.asking.set(false);
        this.error.set(null);
      });
      onCleanup(() => this.request?.unsubscribe());
    });
    layOutOnPaper(() => {
      this.translations();
      const iep = this.print()?.iep;
      if (!iep) return null;
      const lang = this.language.code();
      const title = this.transloco.translate<string>('iep.title');
      const status = this.transloco.translate<string>(`iep.statuses.${iep.status}`);
      return {
        text: `${title} (${status}) · ${studentLine(iep.student, lang)}`,
        dir: lang === 'ar' ? 'rtl' : 'ltr',
      };
    });
  }

  protected prepare(): void {
    if (this.asking()) return;
    this.asking.set(true);
    this.error.set(null);
    this.request = this.api.print(this.id()).subscribe({
      next: (print) => {
        this.asking.set(false);
        this.store.iep.set(print.iep);
        this.print.set(print);
        // The button that was pressed is gone.
        afterNextRender(() => this.sheets()?.focus(), { injector: this.injector });
      },
      error: (e: ApiError) => {
        this.asking.set(false);
        this.error.set(e.status === 403 ? 'iep.print.supervisorOnly' : iepErrorKey(e));
      },
    });
  }

  protected toPrinter(): void {
    window.print();
  }
}
