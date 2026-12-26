import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { AppDatePipe, ConfirmService, ErrorKey } from '@shared';
import { Observable, map } from 'rxjs';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationMember, ConversationPerson } from '../data-access/models';
import { silentErrorKey } from '../ui/error-key';
import { focusMover, isFocusLeftBy } from '../ui/focus';
import { isolated } from '../ui/isolated';
import { AddMemberDialog, AddMemberResult } from './add-member-dialog';

/** For the Supervisors: the care team members who were added to the conversation, whom they add, remove, and let write or
 * only read. */
@Component({
  selector: 'app-member-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, MatButton],
  template: `
    <section class="card" aria-labelledby="members-title">
      <div class="head">
        <h2 id="members-title" class="card-title">
          {{ 'conversations.members.title' | transloco }}
        </h2>
        <button matButton="outlined" class="add" type="button" [disabled]="busy()" (click)="add()">
          {{ 'conversations.members.add.action' | transloco }}
        </button>
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
      }
      @if (shown().length) {
        <ul>
          @for (m of shown(); track m.user.userId) {
            <li [attr.data-id]="m.user.userId">
              <div class="who">
                <strong [id]="'member-' + m.user.userId"
                  ><bdi>{{ m.name }}</bdi></strong
                >
                <span>{{ 'conversations.members.permissions.' + m.permission | transloco }}</span>
                <span class="muted added">
                  {{ 'conversations.members.addedBy' | transloco: { name: m.addedByName } }}
                  <time dir="ltr" [attr.datetime]="m.addedAt">{{ m.addedAt | appDate }}</time>
                </span>
                @if (!m.hasAccess) {
                  <span class="no-access">{{ 'conversations.members.noAccess' | transloco }}</span>
                }
              </div>
              <div class="actions">
                <button
                  matButton
                  class="permission"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-describedby]="'member-' + m.user.userId"
                  (click)="changePermission(m)"
                >
                  {{ 'conversations.members.change.' + other(m) | transloco }}
                </button>
                <button
                  matButton
                  class="remove"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-describedby]="'member-' + m.user.userId"
                  (click)="remove(m)"
                >
                  {{ 'common.remove' | transloco }}
                </button>
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="muted">{{ 'conversations.members.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    /* The gap between cards, which the elements around this one would hide. */
    :host {
      display: block;
      margin-block-end: 16px;
    }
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
    .alert,
    p {
      margin-block: 8px 0;
    }
    ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
      padding-block: 8px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .who {
      display: flex;
      flex: 1 1 14rem;
      flex-wrap: wrap;
      gap: 4px 8px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .added,
    .no-access {
      flex-basis: 100%;
      font-size: 13px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      /* The text of the first button lines up with the name when it is below it. */
      margin-inline-start: -12px;
    }
  `,
})
export class MemberList {
  private readonly api = inject(ConversationsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly moveFocus = focusMover();

  readonly conversationId = input.required<string>();
  readonly members = input.required<readonly ConversationMember[]>();
  /** Goes up when the person asks for the conversation again, which puts away what is said here. */
  readonly asked = input(0);

  /** The members as they are after a change made here. */
  readonly changed = output<ConversationMember[]>();
  /** Someone else changed them meanwhile: what is shown is out of date. */
  readonly outdated = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly shown = computed(() =>
    this.members().map((m) => ({
      ...m,
      name: this.nameOf(m.user),
      addedByName: isolated(this.nameOf(m.addedBy)),
    })),
  );

  constructor() {
    toObservable(this.asked)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.error.set(null));
  }

  private nameOf({ fullName, fullNameEn }: ConversationPerson): string {
    return personName(this.language.code(), fullName, fullNameEn);
  }

  /** The permission the member does not have now. */
  protected other({ permission }: ConversationMember): ConversationMember['permission'] {
    return permission === 'Read' ? 'ReadAndWrite' : 'Read';
  }

  protected add(): void {
    this.error.set(null);
    this.dialog
      .open<AddMemberDialog, string, AddMemberResult>(AddMemberDialog, {
        width: '28rem',
        maxWidth: 'calc(100vw - 32px)',
        data: this.conversationId(),
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if (result === 'outdated') {
          if (!this.destroyRef.destroyed) this.outdated.emit();
          return;
        }
        this.done('conversations.members.add.done', result);
        if (this.destroyRef.destroyed) return;
        this.changed.emit([...this.without(result), result]);
      });
  }

  protected changePermission(member: ConversationMember): void {
    const { userId } = member.user;
    const permission = this.other(member);
    this.change(
      this.api
        .setMemberPermission(this.conversationId(), userId, permission)
        .pipe(map((saved) => this.members().map((m) => (m.user.userId === userId ? saved : m)))),
      member,
      `conversations.members.changed.${permission}`,
      '.permission',
    );
  }

  protected async remove(member: ConversationMember): Promise<void> {
    const confirmed = await this.confirm.ask({
      titleKey: 'conversations.members.remove.title',
      messageKey: member.hasAccess
        ? 'conversations.members.remove.message'
        : 'conversations.members.remove.messageNoAccess',
      params: { name: isolated(this.nameOf(member.user)) },
      acceptKey: 'common.remove',
      danger: true,
    });
    if (!confirmed || this.destroyRef.destroyed) return;
    this.change(
      this.api
        .removeMember(this.conversationId(), member.user.userId)
        .pipe(map(() => this.without(member))),
      member,
      'conversations.members.remove.done',
      '.remove',
    );
  }

  private without({ user }: ConversationMember): ConversationMember[] {
    return this.members().filter((m) => m.user.userId !== user.userId);
  }

  private done(key: string, { user }: ConversationMember): void {
    this.notifications.success(key, { name: isolated(this.nameOf(user)) });
  }

  private change(
    request: Observable<ConversationMember[]>,
    member: ConversationMember,
    doneKey: string,
    button: '.permission' | '.remove',
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // Not cut off when the page is left: that would abort the request.
    request.subscribe({
      next: (members) => {
        this.done(doneKey, member);
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.changed.emit(members);
        this.returnFocus(member, button);
      },
      error: (e: ApiError) => {
        if (this.destroyRef.destroyed) return;
        this.busy.set(false);
        this.error.set(silentErrorKey(e));
        if (e.status === 404 || e.status === 409) this.outdated.emit();
        this.returnFocus(member, button);
      },
    });
  }

  /** The button lost the focus while it was disabled, and is gone with a member who was removed. */
  private returnFocus({ user }: ConversationMember, button: string): void {
    this.moveFocus((host) => {
      const row = [...host.querySelectorAll<HTMLElement>('li')].find(
        (li) => li.dataset['id'] === user.userId,
      );
      const used = row?.querySelector<HTMLElement>(button) ?? null;
      return isFocusLeftBy(used) ? (used ?? host.querySelector<HTMLElement>('.add')) : null;
    });
  }
}
