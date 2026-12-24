import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormGroup, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { ApiError, AuthService, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { StudentNamePipe, personName } from '@modules/students';
import { AppDatePipe, FormField, PageHeader, applyApiErrors, inlineApiErrorKey } from '@shared';
import { EMPTY, catchError, combineLatest, filter, of, switchMap } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import {
  ConversationDetails,
  ConversationPerson,
  ConversationReader,
  MyChild,
  TEXT_MAX_LENGTH,
} from '../data-access/models';
import { CP } from '../data-access/permissions';
import { ConversationStatusTag } from '../ui/conversation-status';
import { showNotFoundOn404 } from '../ui/not-found';
import { textControl } from '../ui/text-control';

/** A conversation, for the guardians and the Supervisors alike: its messages, oldest first, and a box to reply. */
@Component({
  selector: 'app-conversation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    AppDatePipe,
    StudentNamePipe,
    ConversationStatusTag,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    @if (conversation(); as c) {
      <app-page-header [title]="c.title" [subtitle]="c.student | studentName">
        <div actions>
          <button matButton="outlined" type="button" (click)="refresh()">
            {{ 'conversations.conversation.refresh' | transloco }}
          </button>
        </div>
      </app-page-header>
      @if (failed()) {
        <div class="alert alert-danger" role="alert">
          {{ 'conversations.conversation.failed' | transloco }}
        </div>
      }
      <section class="card" aria-labelledby="messages-title">
        <div class="head">
          <h2 id="messages-title" class="card-title">
            {{ 'conversations.conversation.messages' | transloco }}
          </h2>
          @if (reader(); as r) {
            <app-conversation-status [status]="c.status" [reader]="r" />
          }
        </div>
        <ol>
          @for (m of c.messages; track m.id) {
            <li>
              <div class="by">
                <strong
                  ><bdi>{{ name(m.author) }}</bdi></strong
                >
                <span class="muted">{{ 'conversations.roles.' + m.authorRole | transloco }}</span>
                <time class="muted" dir="ltr" [attr.datetime]="m.sentAt">{{
                  m.sentAt | appDate: 'datetime'
                }}</time>
              </div>
              <p class="text" dir="auto">{{ m.text }}</p>
            </li>
          }
        </ol>
      </section>
      <form class="card" [formGroup]="form" (ngSubmit)="send(c.id)" novalidate>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="'conversations.conversation.reply' | transloco"
          for="reply"
          [required]="true"
          [control]="form.controls.text"
        >
          <mat-form-field>
            <textarea matInput id="reply" rows="4" formControlName="text" dir="auto"></textarea>
          </mat-form-field>
        </app-form-field>
        <div class="form-actions">
          <button matButton="filled" type="submit" [disabled]="busy()">
            {{ 'conversations.conversation.send' | transloco }}
          </button>
        </div>
      </form>
    } @else if (failed()) {
      <div class="card">
        <p>{{ 'conversations.conversation.failed' | transloco }}</p>
        <button matButton="outlined" type="button" (click)="refresh()">
          {{ 'conversations.conversation.refresh' | transloco }}
        </button>
      </div>
    } @else {
      <p class="muted">{{ 'common.loading' | transloco }}</p>
    }
  `,
  styles: `
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .card-title {
      margin: 0;
    }
    ol {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    li {
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .by {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      font-size: 13px;
    }
    .text {
      margin: 4px 0 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class ConversationPage {
  private readonly api = inject(ConversationsApi);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  readonly id = input.required<string>();

  protected readonly conversation = signal<ConversationDetails | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({ text: textControl(TEXT_MAX_LENGTH) });
  private readonly formDirective = viewChild(FormGroupDirective);
  private readonly reload = signal(0);
  /** Counts the conversations opened on this page, so a reply that arrives late leaves the next one alone. */
  private visit = 0;

  /** Null until known: every reload asks again until then. */
  private readonly myChildren: Signal<MyChild[] | null> = toSignal(
    inject(AuthService).hasPermission(CP.myChildrenView)
      ? toObservable(this.reload).pipe(
          filter(() => !this.myChildren()),
          switchMap(() => this.api.myChildren().pipe(catchError(() => of(null)))),
        )
      : of([] as MyChild[]),
    { initialValue: null },
  );

  /** The side the reader takes part on, or null while not known (or when it could not be read). A Supervisor reads
   * about their own child as a guardian, as the API has it. */
  protected readonly reader = computed<ConversationReader | null>(() => {
    const children = this.myChildren();
    const studentId = this.conversation()?.student.id;
    if (!children) return null;
    return children.some((c) => c.studentId === studentId) ? 'guardian' : 'staff';
  });

  constructor() {
    combineLatest([toObservable(this.id), toObservable(this.reload)])
      .pipe(
        switchMap(([id]) => {
          if (this.conversation()?.id !== id) {
            // A notification can open another conversation while this page is open.
            this.conversation.set(null);
            this.error.set(null);
            this.busy.set(false);
            this.visit++;
            this.clearForm();
          }
          this.failed.set(false);
          return this.api.conversation(id).pipe(
            catchError((e: ApiError) => {
              showNotFoundOn404(this.router, e);
              this.failed.set(e.status !== 404);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((c) => this.conversation.set(c));
  }

  protected name(person: ConversationPerson): string {
    return personName(this.language.code(), person.fullName, person.fullNameEn);
  }

  protected refresh(): void {
    this.reload.update((n) => n + 1);
  }

  /** Empties the box; through the directive when shown, so it no longer counts as submitted. */
  private clearForm(): void {
    const directive = this.formDirective();
    if (directive) {
      directive.resetForm();
    } else {
      this.form.reset();
    }
  }

  protected send(id: string): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const visit = this.visit;
    this.busy.set(true);
    this.error.set(null);
    this.api.reply(id, this.form.getRawValue().text.trim()).subscribe({
      next: (message) => {
        if (visit !== this.visit) {
          // Left and come back to meanwhile: read it again, with the reply in it.
          if (this.id() === id) this.refresh();
          return;
        }
        this.busy.set(false);
        this.clearForm();
        this.conversation.update((c) => c && { ...c, messages: [...c.messages, message] });
        // The API works out the status from who wrote last, and others may have written meanwhile.
        this.refresh();
      },
      error: (e: ApiError) => {
        if (visit !== this.visit) return;
        this.busy.set(false);
        showNotFoundOn404(this.router, e);
        const unmatched = applyApiErrors(this.form, e);
        this.error.set(e.errors?.length && !unmatched.length ? null : inlineApiErrorKey(e));
      },
    });
  }
}
