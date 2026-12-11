import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService } from '@shared';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';
import {
  CareTeamCandidate,
  CareTeamMember,
  DisciplineItem,
  StudentRights,
} from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DIALOG, DX_STYLES, DxPairPipe, diagnosisErrorKey } from '../ui/diagnosis-ui';

/**
 * The student's care team for the current year (R10): who evaluates and supports the student, by discipline.
 * Members see the student's diagnoses; "fill from teaching" adds the teachers of the student's group.
 */
@Component({
  selector: 'app-dx-care-team-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, DxPairPipe, MatButton, MatIconButton, MatIcon, MatTooltip],
  template: `
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">{{ 'diagnosis.careTeam.title' | transloco }}</h3>
        <span class="spacer"></span>
        @if (rights().canManageCareTeam) {
          <button matButton type="button" (click)="fill()" [disabled]="busy()">
            <mat-icon svgIcon="group_add" /> {{ 'diagnosis.careTeam.fill' | transloco }}
          </button>
          <button matButton="outlined" type="button" (click)="add()">
            <mat-icon svgIcon="person_add" /> {{ 'diagnosis.careTeam.add' | transloco }}
          </button>
        }
      </div>
      @if (members().length) {
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col">{{ 'diagnosis.metrics.discipline' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.careTeam.member' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.careTeam.role' | transloco }}</th>
                <th scope="col" class="actions">
                  <span class="cdk-visually-hidden">{{ 'common.actions' | transloco }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (m of sorted(); track m.id) {
                <tr>
                  <td>{{ m | dxPair: 'discipline' }}</td>
                  <td>
                    {{ m.userName ?? '—' }}
                    @if (m.userEmail) {
                      <span class="muted" dir="ltr"> · {{ m.userEmail }}</span>
                    }
                  </td>
                  <td>{{ m.role || '—' }}</td>
                  <td class="actions">
                    @if (rights().canManageCareTeam) {
                      <button
                        matIconButton
                        type="button"
                        (click)="remove(m)"
                        [attr.aria-label]="'common.remove' | transloco"
                        [matTooltip]="'common.remove' | transloco"
                      >
                        <mat-icon svgIcon="person_remove" />
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="muted">{{ 'diagnosis.careTeam.empty' | transloco }}</p>
      }
    </section>
  `,
  styles: [DX_STYLES],
})
export class CareTeamCard {
  private readonly api = inject(DiagnosisApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);
  readonly studentId = input.required<string>();
  readonly rights = input.required<StudentRights>();
  protected readonly members = signal<CareTeamMember[]>([]);
  protected readonly busy = signal(false);
  /** Members in the order of their discipline in the definitions list. */
  protected readonly sorted = computed(() => {
    const order = this.disciplineOrder();
    const at = (m: CareTeamMember) => order.get(m.disciplineId) ?? Number.MAX_SAFE_INTEGER;
    return [...this.members()].sort((a, b) => at(a) - at(b));
  });
  private readonly disciplineOrder = toSignal(
    this.api.disciplines().pipe(
      map((list) => new Map(list.map((d) => [d.id, d.sequence]))),
      catchError(() => of(new Map<string, number>())),
    ),
    { initialValue: new Map<string, number>() },
  );

  constructor() {
    effect(() => {
      const id = this.studentId();
      untracked(() => this.load(id));
    });
  }

  private load(id: string): void {
    this.api.careTeam(id).subscribe({
      next: (m) => this.members.set(m),
      error: () => this.members.set([]),
    });
  }

  private fail(e: ApiError): void {
    const key = diagnosisErrorKey(e);
    if (key) this.notifications.error(key);
  }

  protected fill(): void {
    this.busy.set(true);
    this.api.fillCareTeam(this.studentId()).subscribe({
      next: (added) => {
        this.busy.set(false);
        this.notifications.success('diagnosis.careTeam.filled', { count: added.length });
        this.load(this.studentId());
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        this.fail(e);
      },
    });
  }

  protected add(): void {
    this.dialog
      .open(CareTeamDialog, { ...DIALOG, width: '40rem', data: { studentId: this.studentId() } })
      .afterClosed()
      .subscribe((added) => {
        if (added) this.load(this.studentId());
      });
  }

  protected async remove(m: CareTeamMember): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'diagnosis.careTeam.removeTitle',
      messageKey: 'diagnosis.careTeam.removeMessage',
      danger: true,
    });
    if (!ok) return;
    this.api.removeCareTeamMember(this.studentId(), m.id).subscribe({
      next: () => this.load(this.studentId()),
      error: (e: ApiError) => this.fail(e),
    });
  }
}

/** Adds a staff member of the branch to the care team, with their discipline and an optional role. */
@Component({
  selector: 'app-dx-care-team-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoPipe,
    DxPairPipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
    MatIcon,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.careTeam.add' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <mat-form-field class="full">
        <mat-icon matPrefix svgIcon="search" />
        <input
          matInput
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          [attr.aria-label]="'common.search' | transloco"
          [placeholder]="'diagnosis.careTeam.search' | transloco"
        />
      </mat-form-field>
      <mat-radio-group
        class="people"
        [(ngModel)]="userId"
        [attr.aria-label]="'diagnosis.careTeam.member' | transloco"
      >
        @for (c of candidates(); track c.userId) {
          <mat-radio-button [value]="c.userId">
            {{ c.name }}
            @if (c.email) {
              <span class="muted" dir="ltr"> · {{ c.email }}</span>
            }
          </mat-radio-button>
        } @empty {
          <p class="muted">{{ 'diagnosis.careTeam.noCandidates' | transloco }}</p>
        }
      </mat-radio-group>
      <div class="form-grid">
        <div class="stack">
          <span class="filter-label" id="ct-disc"
            >{{ 'diagnosis.metrics.discipline' | transloco }} *</span
          >
          <mat-form-field>
            <mat-select aria-labelledby="ct-disc" [(ngModel)]="disciplineId">
              @for (d of disciplines(); track d.id) {
                <mat-option [value]="d.id">{{ d | dxPair }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="stack">
          <label class="filter-label" for="ct-role">{{
            'diagnosis.careTeam.role' | transloco
          }}</label>
          <mat-form-field>
            <input matInput id="ct-role" maxlength="100" [(ngModel)]="role" />
          </mat-form-field>
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
      <button
        matButton="filled"
        type="button"
        [disabled]="!userId || !disciplineId || busy()"
        (click)="save()"
      >
        {{ 'common.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .full {
      inline-size: 100%;
    }
    .people {
      display: flex;
      flex-direction: column;
      max-block-size: 16rem;
      overflow-y: auto;
      margin-block-end: 16px;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class CareTeamDialog {
  private readonly api = inject(DiagnosisApi);
  private readonly ref = inject(MatDialogRef<CareTeamDialog, boolean>);
  private readonly data = inject<{ studentId: string }>(MAT_DIALOG_DATA);
  /** The active disciplines. */
  protected readonly disciplines = toSignal(
    this.api.disciplines(false).pipe(catchError(() => of([] as DisciplineItem[]))),
    { initialValue: [] as DisciplineItem[] },
  );
  protected readonly search = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected userId: string | null = null;
  protected disciplineId: string | null = null;
  protected role = '';
  protected readonly candidates = toSignal(
    toObservable(this.search).pipe(
      debounceTime(250),
      switchMap((s) =>
        this.api
          .careTeamCandidates(this.data.studentId, s.trim())
          .pipe(catchError(() => of([] as CareTeamCandidate[]))),
      ),
    ),
    { initialValue: [] as CareTeamCandidate[] },
  );

  protected save(): void {
    if (!this.userId || !this.disciplineId) return;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .addCareTeamMember(this.data.studentId, {
        userId: this.userId,
        disciplineId: this.disciplineId,
        role: this.role.trim() || null,
      })
      .subscribe({
        next: () => this.ref.close(true),
        error: (e: ApiError) => {
          this.busy.set(false);
          this.error.set(diagnosisErrorKey(e));
        },
      });
  }
}
