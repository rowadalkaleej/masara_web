import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ApiError, QUESTIONS_FRAGMENT } from '@core';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { HasUnsavedChanges, LoadFailed } from '@shared';
import { EMPTY, Subject, catchError, map, merge, switchMap } from 'rxjs';
import { MyChildDiagnosisApi } from '../data-access/my-child-diagnosis.api';
import { Questions } from '../data-access/parent-item-models';
import { MyQuestions } from './my-questions';

/**
 * On a child's page in the parent area: the questions of the school, apart from any result, and only while there are some
 * to answer. It names no diagnosis. Shown outside this module's routes, so it provides its own translations.
 */
@Component({
  selector: 'app-my-questions-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LoadFailed, MyQuestions],
  providers: [provideTranslocoScope('diagnosis')],
  template: `
    @if (list().length || failed() || reason()) {
      <section class="card">
        <h2 #heading class="card-title" tabindex="-1">
          {{ 'diagnosis.myQuestions.title' | transloco }}
        </h2>
        @if (list().length) {
          <p>{{ 'diagnosis.myQuestions.intro' | transloco }}</p>
          <p class="muted">{{ 'diagnosis.myQuestions.untilFinished' | transloco }}</p>
        } @else if (reason()) {
          <div class="alert alert-warning" role="alert">{{ reason()! | transloco }}</div>
        }
        @for (q of list(); track q.educationalDiagnosisId) {
          <app-my-questions
            [studentId]="studentId()"
            [questions]="q"
            [reason]="reason()"
            (outdated)="again.next($event)"
          />
        }
        @if (failed()) {
          <app-load-failed (retry)="again.next(reason())" />
        }
      </section>
    }
  `,
  styles: `
    p {
      margin: 0 0 8px;
    }
    h2:focus {
      outline: none;
    }
  `,
})
export class MyQuestionsCard implements HasUnsavedChanges {
  private readonly api = inject(MyChildDiagnosisApi);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly forms = viewChildren(MyQuestions);

  readonly studentId = input.required<string>();

  /** One for each open diagnosis whose parent items are on. */
  protected readonly list = signal<Questions[]>([]);
  protected readonly failed = signal(false);
  /** Why the questions were loaded again, as a translation key. */
  protected readonly reason = signal<string | null>(null);
  /** Loads the questions again; what was typed stays. The value is the reason to show. */
  protected readonly again = new Subject<string | null>();

  constructor() {
    const opened = toObservable(this.studentId).pipe(map(() => ({ isNew: true, reason: null })));
    const again = this.again.pipe(map((reason) => ({ isNew: false, reason })));
    merge(opened, again)
      .pipe(
        switchMap(({ isNew, reason }) => {
          // What was typed for one child must not be saved for another.
          if (isNew) this.list.set([]);
          this.reason.set(null);
          this.failed.set(false);
          return this.api.questions(this.studentId()).pipe(
            catchError((e: ApiError) => {
              this.reason.set(reason);
              if (e.status === 404) this.list.set([]);
              else this.failed.set(true);
              return EMPTY;
            }),
            map((list) => ({ isNew, reason, list })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ isNew, reason, list }) => {
        this.list.set(list);
        this.reason.set(reason);
        if (isNew && list.length) this.leadHere();
      });
  }

  hasUnsavedChanges(): boolean {
    return this.forms().some((f) => f.hasUnsavedChanges());
  }

  /** The questions come after the page, too late for the browser to go to them by itself. */
  private leadHere(): void {
    if (this.router.parseUrl(this.router.url).fragment !== QUESTIONS_FRAGMENT) return;
    afterNextRender(
      () => {
        const heading = this.heading()?.nativeElement;
        heading?.focus();
        heading?.scrollIntoView?.({ block: 'start' });
      },
      { injector: this.injector },
    );
  }
}
