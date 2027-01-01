import { Directionality } from '@angular/cdk/bidi';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { ApiError, AuthService, LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ConfirmService,
  HasUnsavedChanges,
  LoadFailed,
  PageAbove,
  PageHeader,
  Skeleton,
  TextLangDirective,
  Sentence,
  isolated,
} from '@shared';
import { IepApi } from '../data-access/iep.api';
import { iepErrorKey } from '../data-access/iep.store';
import { SessionGroup } from '../data-access/today-models';
import { shortStudentNames, studentNames } from '../ui/group-text';
import { IepStudentNamePipe, studentName } from '../ui/iep-ui';
import { GroupMember } from './group-member';
import { FROM_TODAY, isFromToday, isJustStarted } from './just-started';
import { SESSION_LINE } from './session-line';

/**
 * The board of a group: a tab for each student, and below it the board of that one. All of them stay open behind the tabs, each with its own
 * store. Made for one hand on a phone, as the page of one session is.
 */
@Component({
  selector: 'app-group-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GroupMember,
    IepStudentNamePipe,
    LoadFailed,
    MatIcon,
    PageHeader,
    RouterLink,
    TranslocoPipe,
    Skeleton,
    TextLangDirective,
    Sentence,
  ],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  template: `
    <app-page-header
      [title]="'iep.group.session' | transloco"
      [subtitle]="group()?.room?.name ?? ''"
      [above]="above"
    />
    @if (group(); as g) {
      <div class="bar">
        <a class="back" [routerLink]="back.link" [attr.aria-label]="back.key | transloco">
          <mat-icon svgIcon="arrow_back" aria-hidden="true" />
        </a>
        <div class="tabs" role="tablist" [attr.aria-label]="'iep.group.students' | transloco">
          @for (one of g.sessions; track one.session.id) {
            @let isOpen = one.session.id === opened();
            <button
              #tab
              type="button"
              role="tab"
              [id]="'tab-' + one.session.id"
              [attr.aria-controls]="'board-' + one.session.id"
              [attr.aria-selected]="isOpen"
              [tabindex]="isOpen ? 0 : -1"
              (click)="open(one.session.id)"
              (keydown)="move($event)"
            >
              @let name = one.student | iepStudentName;
              @let short = shortNames()[$index];
              <bdi>{{ short }}</bdi>
              @if (short !== name) {
                <!-- After what can be seen, so that who says that to their computer finds the tab too. -->
                <span class="cdk-visually-hidden"
                  >(<bdi>{{ name }}</bdi
                  >)</span
                >
              }
              @if (marks()[$index]; as key) {
                <small>{{ key | transloco }}</small>
              }
            </button>
          }
        </div>
      </div>
      @for (one of g.sessions; track one.session.id) {
        <app-group-member
          role="tabpanel"
          tabindex="-1"
          [id]="'board-' + one.session.id"
          [attr.aria-labelledby]="'tab-' + one.session.id"
          [hidden]="one.session.id !== opened()"
          [member]="one"
          [isOpen]="one.session.id === opened()"
          [from]="from"
          [leads]="isStarted && one.session.id === opened()"
          (saved)="goOn()"
        />
      }
    } @else if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      <a [routerLink]="back.link">{{ back.key | transloco }}</a>
    } @else if (failed()) {
      <app-load-failed (retry)="load()" />
    } @else {
      <app-skeleton kind="form" />
    }
    <p class="cdk-visually-hidden" role="status"><app-sentence [text]="said()" /></p>
  `,
  styles: [
    SESSION_LINE,
    `
      /* For a thumb. */
      :host {
        --mat-button-filled-container-height: 48px;
        --mat-button-outlined-container-height: 48px;
        --mat-button-text-container-height: 44px;
        display: block;
      }
      /* The students stay in reach on a long board. */
      .bar {
        position: sticky;
        inset-block-start: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        margin-block: -16px 16px;
        margin-inline: calc(-1 * var(--page-pad-inline, 0px));
        padding-inline: var(--page-pad-inline, 12px);
        border-block-end: 1px solid var(--color-border);
        background: var(--color-surface);
      }
      .tabs {
        display: flex;
        flex: 1;
        min-inline-size: 0;
        overflow-x: auto;
      }
      .tabs button {
        position: relative;
        display: grid;
        align-content: center;
        flex: 0 0 auto;
        max-inline-size: 14rem;
        min-block-size: 52px;
        padding: 0 16px;
        border: solid transparent;
        border-width: 0;
        border-block-end-width: 3px;
        background: none;
        color: var(--color-text);
        font: inherit;
        font-weight: 500;
        text-align: start;
        cursor: pointer;
      }
      .tabs button[aria-selected='true'] {
        border-block-end-color: var(--color-primary);
        font-weight: 700;
      }
      .tabs button:focus-visible {
        outline-offset: -4px;
      }
      /* Two lines of a name and the one below them have room in the 52 px. A wider font, which stands in until the one of the school has
         loaded, would need a third line: the name ends after two, and the whole one is still said. The padding keeps the tails of the
         letters, which reach out of a line of 16 px. Only the name that is seen: the whole one inside the hidden part stays in its line. */
      .tabs button > bdi {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
        margin-block: -3px;
        padding-block: 3px;
        line-height: 16px;
        overflow-wrap: anywhere;
      }
      .tabs small {
        font-size: 12px;
        line-height: 16px;
        font-weight: 400;
      }
    `,
  ],
})
export class GroupPage implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly direction = inject(Directionality);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);

  /** From the route. */
  readonly id = input.required<string>();
  /** `?session=`: whose board is open, so that a reload and Back come to the same student. */
  readonly session = input<string>();
  private readonly members = viewChildren(GroupMember);
  private readonly tabs = viewChildren<ElementRef<HTMLElement>>('tab');

  protected readonly group = signal<SessionGroup | null>(null);
  /** Why there is no group to show. */
  protected readonly error = signal<string | null>(null);
  protected readonly failed = signal(false);
  /** The id of the session whose board is open. */
  protected readonly opened = signal('');
  protected readonly shortNames = computed(() =>
    shortStudentNames(
      this.group()?.sessions.map(({ student }) => student) ?? [],
      this.language.code(),
    ),
  );
  protected readonly marks = computed(() => this.members().map((member) => member.mark()));
  /** What each board says to who does not see it, with the name: it can be about one that is not open. */
  protected readonly said = computed(() =>
    this.members()
      .filter((member) => member.said())
      .map((member) =>
        this.transloco.translate('iep.group.said', {
          name: isolated(studentName(member.member().student, this.language.code())),
          text: member.said(),
        }),
      )
      .join(' '),
  );

  protected readonly isStarted = isJustStarted(this.router);
  protected readonly from = isFromToday(this.router) ? FROM_TODAY : {};
  protected readonly above: readonly PageAbove[] = isFromToday(this.router)
    ? [{ labelKey: 'nav.today', link: '/iep/today' }]
    : [{ labelKey: 'nav.sessionsWithStudents', link: '/iep/sessions' }];
  protected readonly back = isFromToday(this.router)
    ? { key: 'iep.record.toToday', link: ['/iep/today'] }
    : { key: 'iep.record.toMySessions', link: ['/iep/sessions'] };

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.load());
    });
    effect(() => {
      const asked = this.memberId(this.session());
      if (asked) this.opened.set(asked);
    });
    // It waits for another navigation: the address is only of a page that stays.
    effect(() => {
      const session = this.opened();
      if (!session || session === this.session() || this.router.currentNavigation()) return;
      const address = { queryParams: { session }, replaceUrl: true, state: this.from };
      untracked(() => void this.router.navigate([], address));
    });
  }

  hasUnsavedChanges(): boolean {
    return this.members().some((member) => member.hasUnsavedChanges());
  }

  /**
   * For the guard of the route: saves all at once. Work that was not taken is shown before the page goes. For what is still not saved it asks,
   * with the names.
   *
   * @returns Whether the page can go.
   */
  async leave(): Promise<boolean> {
    if (!this.auth.isAuthenticated()) return true;
    const members = this.members();
    for (const { isLeaving } of members) isLeaving.set(true);
    await Promise.all(members.map(({ store }) => store.saveToLeave()));
    // The person can have been signed out meanwhile. Then nobody would answer.
    const canGo = !this.auth.isAuthenticated() || (!this.showUnseen() && (await this.isSure()));
    for (const { isLeaving } of members) isLeaving.set(false);
    return canGo;
  }

  private async isSure(): Promise<boolean> {
    const unsaved = this.members().filter((member) => member.hasUnsavedChanges());
    if (!unsaved.length) return true;
    const students = unsaved.map((member) => member.member().student);
    return this.confirm.ask({
      titleKey: 'common.unsavedTitle',
      messageKey: 'iep.group.unsaved',
      params: { names: studentNames(students, this.language.code()) },
      acceptKey: 'common.leave',
      danger: true,
    });
  }

  /** Opens the first board with work that was not taken and that nobody has seen. @returns Whether there is one. */
  private showUnseen(): boolean {
    const unseen = this.members().find((member) => member.hasUnseen());
    if (!unseen) return false;
    this.open(unseen.member().session.id);
    unseen.show();
    return true;
  }

  /** The id when the group has this session. */
  private memberId(id: string | undefined): string | null {
    return this.group()?.sessions.find(({ session }) => session.id === id)?.session.id ?? null;
  }

  protected load(): void {
    this.group.set(null);
    this.error.set(null);
    this.failed.set(false);
    this.api
      .sessionGroup(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (group) => {
          const first = group.sessions.find(({ session }) => session.canRecord);
          this.group.set(group);
          this.opened.set(this.memberId(this.session()) ?? (first ?? group.sessions[0]).session.id);
        },
        error: (e: ApiError) => {
          this.error.set(iepErrorKey(e));
          this.failed.set(true);
        },
      });
  }

  /** What was recorded on the board that goes out of sight is saved, as when the page is left. */
  protected open(id: string): void {
    if (id === this.opened()) return;
    const left = this.members().find((member) => member.member().session.id === this.opened());
    void left?.store.save();
    this.opened.set(id);
  }

  /** By the arrow keys, Home and End. */
  protected move(event: KeyboardEvent): void {
    const ids = this.group()!.sessions.map(({ session }) => session.id);
    const at = ids.indexOf(this.opened());
    const forward = this.direction.value === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const to = {
      [forward]: (at + 1) % ids.length,
      [forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft']: (at + ids.length - 1) % ids.length,
      Home: 0,
      End: ids.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    this.open(ids[to]);
    this.tabs()[to].nativeElement.focus();
  }

  /**
   * Once none of them runs any more, the day goes on. Of a board that did not load nobody knows. One that somebody else records by now is not
   * waited for.
   */
  protected goOn(): void {
    const isOver = this.members().every(({ store }) => {
      const session = store.session();
      return !!session && !(session.canRecord && session.runningSince);
    });
    if (isOver && !this.showUnseen()) void this.router.navigate(this.back.link);
  }

  protected beforeUnload(event: Event): void {
    const isUnseen = this.members().some((member) => member.hasUnseen());
    if (!isUnseen && !this.hasUnsavedChanges()) return;
    event.preventDefault();
    for (const { store } of this.members()) void store.save();
  }
}
