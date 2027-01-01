import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ApiError, LanguageService, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  ConfirmService,
  LoadFailed,
  LocalNamePipe,
  SectionTitle,
  Tag,
  focusAfterRemoval,
  WaitsDirective,
  TextLangDirective,
} from '@shared';
import { EMPTY, Subject, catchError, merge, switchMap } from 'rxjs';
import { CareTeamApi } from '../data-access/care-team.api';
import { CareTeamMember, CareTeamPage } from '../data-access/models';
import { DxNamePipe, diagnosisErrorKey, displayName } from '../ui/diagnosis-ui';
import {
  AddCareTeamMemberData,
  AddCareTeamMemberDialog,
  AddCareTeamMemberResult,
} from './add-care-team-member-dialog';
import { SpecializationNames } from './specialization-names';

/**
 * A student's care team: the required specializations, each covered or not, and the members. An uncovered one is a
 * warning and stops nothing. The API says who may add and remove.
 */
@Component({
  selector: 'app-care-team-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    MatButton,
    MatIcon,
    AppDatePipe,
    LocalNamePipe,
    DxNamePipe,
    LoadFailed,
    SpecializationNames,
    Tag,
    SectionTitle,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <div class="title">
        <h2
          class="card-title"
          data-after-removal="title"
          [appSectionTitle]="'diagnosis.careTeam.title' | transloco"
        >
          {{ 'diagnosis.careTeam.title' | transloco }}
        </h2>
        @if (canAdd()) {
          <button matButton="outlined" type="button" data-after-removal="add" (click)="add()">
            <mat-icon svgIcon="add" /> {{ 'diagnosis.careTeam.add.action' | transloco }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (team(); as t) {
        <h3>{{ 'diagnosis.careTeam.required' | transloco }}</h3>
        @if (uncovered()) {
          <p class="alert alert-warning">{{ 'diagnosis.careTeam.uncoveredHint' | transloco }}</p>
        }
        <ul class="required">
          @for (r of t.requiredSpecializations; track r.specialization.id) {
            <li>
              <bdi>{{ r.specialization | localName }}</bdi>&ngsp;<app-tag
                [tone]="r.isCovered ? 'success' : 'waiting'"
                >{{
                  'diagnosis.careTeam.' + (r.isCovered ? 'covered' : 'notCovered') | transloco
                }}</app-tag
              >
            </li>
          } @empty {
            <li class="muted">{{ 'diagnosis.careTeam.noneRequired' | transloco }}</li>
          }
        </ul>
        <h3>{{ 'diagnosis.careTeam.members' | transloco }}</h3>
        <ul>
          @for (m of t.members; track m.user.id) {
            <li class="member">
              <div class="who">
                <span class="name"
                  ><bdi>{{ m.user | dxName }}</bdi></span
                >
                @if (m.isOutsideSpecialization) {
                  <app-tag tone="information">{{
                    'diagnosis.careTeam.outside' | transloco
                  }}</app-tag>
                }
                <app-specialization-names class="line" [specializations]="m.specializations" />
                <span class="muted line">
                  {{ 'diagnosis.careTeam.addedBy' | transloco }}
                  <bdi>{{ m.addedBy | dxName }}</bdi> ·
                  <bdi>{{ m.addedAt | appDate }}</bdi>
                </span>
              </div>
              @if (t.canRemove) {
                <button
                  matButton
                  type="button"
                  data-removes
                  [appWaits]="busy()"
                  (click)="remove(m)"
                >
                  {{ 'common.remove' | transloco }}
                  <span class="cdk-visually-hidden">{{ m.user | dxName }}</span>
                </button>
              }
            </li>
          } @empty {
            <li class="muted">{{ 'diagnosis.careTeam.empty' | transloco }}</li>
          }
        </ul>
      } @else if (failed()) {
        <app-load-failed (retry)="again.next()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </section>
  `,
  styles: `
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-block-end: 12px;
    }
    .title .card-title {
      margin: 0;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .required {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 24px;
      margin-block-end: 16px;
      padding-block-end: 16px;
      border-block-end: 1px solid var(--color-border);
    }
    .required li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .member {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-block: 12px;
    }
    .member + .member {
      border-block-start: 1px solid var(--color-border);
    }
    .who {
      display: flex;
      flex: 1 1 14rem;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    .line {
      flex-basis: 100%;
      font-size: 13px;
    }
  `,
})
export class CareTeamCard {
  private readonly api = inject(CareTeamApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly notifications = inject(NotificationService);

  readonly studentId = input.required<string>();
  /** The team is read again when this changes, such as the medical diagnoses: the required specializations come from them. */
  readonly readAgainOn = input<unknown>();

  /** The API refused because the page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();
  /** Someone was added or removed here. */
  readonly changed = output<void>();

  protected readonly busy = signal(false);
  protected readonly team = signal<CareTeamPage | null>(null);
  protected readonly failed = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly again = new Subject<void>();

  protected readonly uncovered = computed(
    () => this.team()?.requiredSpecializations.some((r) => !r.isCovered) ?? false,
  );
  /** With nothing required nobody matches, so whoever may add matching staff only has nobody to add. */
  protected readonly canAdd = computed(() => {
    const team = this.team();
    return (
      !!team &&
      (team.canAddAnyone || (team.canAddMatching && team.requiredSpecializations.length > 0))
    );
  });

  constructor() {
    focusAfterRemoval(() => this.team());
    merge(toObservable(this.readAgainOn), this.again)
      .pipe(
        switchMap(() => {
          this.failed.set(false);
          return this.api.careTeam(this.studentId()).pipe(
            catchError(() => {
              this.team.set(null);
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((team) => this.team.set(team));
  }

  protected add(): void {
    const team = this.team();
    if (!team) return;
    this.dialog
      .open<AddCareTeamMemberDialog, AddCareTeamMemberData, AddCareTeamMemberResult>(
        AddCareTeamMemberDialog,
        {
          width: '40rem',
          maxWidth: 'calc(100vw - 32px)',
          data: {
            studentId: this.studentId(),
            anyone: team.canAddAnyone,
            hasRequired: team.requiredSpecializations.length > 0,
          },
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if ('error' in result) {
          this.outdated.emit(result.error);
          return;
        }
        this.team.set(result.team);
        this.changed.emit();
        this.notifications.success('diagnosis.careTeam.add.done', {
          name: displayName(this.language.code(), result.added),
        });
      });
  }

  protected async remove({ user }: CareTeamMember): Promise<void> {
    const name = displayName(this.language.code(), user);
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.careTeam.remove.title',
      messageKey: 'diagnosis.careTeam.remove.message',
      params: { name },
      acceptKey: 'diagnosis.careTeam.remove.action',
      danger: true,
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.remove(this.studentId(), user.id).subscribe({
      next: (team) => {
        this.busy.set(false);
        this.team.set(team);
        this.changed.emit();
        this.notifications.success('diagnosis.careTeam.remove.done', { name });
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.code.startsWith('diagnosis.')) {
          // Off the team already, or no longer theirs to change.
          this.outdated.emit(e);
          return;
        }
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
