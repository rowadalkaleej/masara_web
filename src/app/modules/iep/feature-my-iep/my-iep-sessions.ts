import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  runInInjectionContext,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  FileAccess,
  LoadFailed,
  StoredFile,
  appDateText,
  localText,
  translationChanges,
  unitText,
  TextLangDirective,
  Sentence,
  personName,
} from '@shared';
import {
  GuardianProvider,
  GuardianSession,
  GuardianSessionResult,
} from '../data-access/guardian-models';
import { iepErrorKey } from '../data-access/iep.store';
import { MyChildIepApi } from '../data-access/my-child-iep.api';
import { PagesShown } from '../data-access/pages-shown';
import { percentOf } from '../data-access/session-values';
import { IepTextPipe, isolated, leadTo } from '../ui/iep-ui';

/**
 * The sessions of an IEP for the guardian, the newest first, a page at a time. Without any there is nothing at all: the page never says
 * that something is not shown.
 */
@Component({
  selector: 'app-my-iep-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepTextPipe,
    LoadFailed,
    MatButton,
    StoredFile,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (pages.items()?.length) {
      <section class="card sessions">
        <h2 #heading class="card-title" tabindex="-1">
          {{ 'iep.myIep.sessions.title' | transloco }}
        </h2>
        <ul>
          @for (s of pages.items(); track $index) {
            <li>
              <strong>{{ dayOf(s) }}</strong>
              <p>
                <bdi>{{ s.service | iepText }}</bdi>
              </p>
              @if (s.status === 'Complete') {
                <p><app-sentence [text]="heldText(s.heldBy, s.actualMinutes)" /></p>
                @if (s.results.length) {
                  <ul class="results">
                    @for (r of s.results; track $index) {
                      <li>
                        <p>
                          <bdi>{{ r.objective | iepText }}</bdi>
                        </p>
                        <p>
                          <app-sentence [text]="resultText(r)" />&ngsp;
                          @if (r.helpGiven) {
                            {{ 'iep.myIep.sessions.help.' + r.helpGiven | transloco }}
                          }
                        </p>
                      </li>
                    }
                  </ul>
                }
                @if (s.sessionNote) {
                  <p class="written">
                    {{ 'iep.myIep.sessions.note' | transloco }} <bdi>{{ s.sessionNote }}</bdi>
                  </p>
                }
                @if (s.files.length) {
                  <p>{{ 'iep.myIep.sessions.files' | transloco }}</p>
                  <ul class="results">
                    @for (f of s.files; track f.id) {
                      <li>
                        <p>{{ 'iep.record.files.kinds.' + f.kind | transloco }}</p>
                        <app-stored-file [file]="access().get(f.id)!" />
                      </li>
                    }
                  </ul>
                }
              } @else {
                <p>{{ 'iep.myIep.sessions.notHeld.' + s.notHeldReason | transloco }}</p>
              }
            </li>
          }
        </ul>
        @if (pages.failed()) {
          <app-load-failed (retry)="pages.retry()" />
        } @else if (pages.hasMore()) {
          <button matButton="outlined" type="button" (click)="pages.more()">
            {{ 'iep.myIep.sessions.more' | transloco }}
          </button>
        }
      </section>
    } @else if (pages.failed()) {
      <app-load-failed (retry)="pages.retry()" />
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
      --mat-button-outlined-container-height: 44px;
    }
    /* The space above it would say that there is something. */
    :host:empty {
      display: none;
    }
    p {
      margin: 0;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      gap: 4px;
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .results {
      padding-inline-start: 12px;
      border-inline-start: 2px solid var(--color-border-strong);
    }
    .results li {
      padding-block: 4px;
      border: 0;
    }
    .written bdi {
      white-space: pre-wrap;
    }
  `,
})
export class MyIepSessions implements OnInit {
  private readonly api = inject(MyChildIepApi);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  private readonly dateText = appDateText();

  readonly studentId = input.required<string>();
  readonly iepId = input.required<string>();
  readonly termId = input.required<string | null>();
  /** Whether there is any, once that is known. */
  readonly found = output<boolean>();

  protected pages!: PagesShown<GuardianSession>;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly access = computed(() => {
    const files = (this.pages.items() ?? []).flatMap((s) =>
      s.status === 'Complete' ? s.files : [],
    );
    return new Map(
      files.map(({ id, fileName }): [string, FileAccess] => [
        id,
        {
          id,
          fileName,
          read: () => this.api.sessionFile(this.studentId(), this.iepId(), id),
          openings: null,
          errorKey: iepErrorKey,
        },
      ]),
    );
  });

  constructor() {
    // `#sessions`, from the message about a new file. The list comes after the page, too late for the browser to go there.
    effect(() => {
      const heading = this.heading()?.nativeElement;
      if (heading && this.router.parseUrl(this.router.url).fragment === 'sessions') leadTo(heading);
    });
  }

  ngOnInit(): void {
    const of = { studentId: this.studentId(), iepId: this.iepId(), termId: this.termId() };
    runInInjectionContext(this.injector, () => {
      // They have no id, and nothing that tells two of one day apart.
      this.pages = new PagesShown((page, size) => this.api.sessions(of, page, size));
      effect(() => {
        const items = this.pages.items();
        if (items) this.found.emit(items.length > 0);
      });
    });
  }

  /** One that was not held can have had no day. */
  protected dayOf(session: GuardianSession): string {
    const day = session.status === 'Complete' ? session.heldDate : session.plannedDate;
    return day ? this.dateText(day) : this.t('sessions.noDay');
  }

  protected heldText(who: GuardianProvider, minutes: number): string {
    const lang = this.language.code();
    return this.t('sessions.held', {
      name: isolated(personName(lang, who.fullName, who.fullNameEn)),
      minutes: isolated(unitText(minutes, 'minute', lang)),
    });
  }

  /** "7 out of 10", "3 times", or "Correct answers: 7 of 10 (70%)". */
  protected resultText(result: GuardianSessionResult): string {
    const { score, quantity, correct, attempts, unit } = result;
    if (score !== null) return this.t('measure.Rating', { value: isolated(score) });
    if (quantity !== null) {
      return `${isolated(quantity)} ${isolated(localText(this.language.code(), unit))}`;
    }
    return this.t('sessions.correct', {
      correct: isolated(correct ?? 0),
      attempts: isolated(attempts ?? 0),
      share: isolated(`${percentOf(result)}%`),
    });
  }

  private t(key: string, params: Record<string, string> = {}): string {
    this.translations();
    return this.transloco.translate(`iep.myIep.${key}`, params);
  }
}
