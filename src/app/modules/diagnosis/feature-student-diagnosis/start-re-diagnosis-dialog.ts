import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  LoadFailed,
  localText,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { ReDiagnosisOptions, UsedChecklist } from '../data-access/models';
import { DialogResult, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

export interface StartReDiagnosisData<T> {
  studentId: string;
  /** Starting clears the date the Supervisors set. Null when the page does not know whether there is one. */
  hasDueDate: boolean | null;
  /** Translation keys. The intro says why a re-diagnosis starts, when the action has another name. */
  titleKey: string;
  introKey?: string;
  actionKey: string;
  /** Does the action, with the ids of the checklists that take their new version. */
  send: (useNewVersionOf: string[]) => Observable<T>;
}

/**
 * Starts a re-diagnosis from the last approved diagnosis. A checklist keeps its version of last time, so that then and
 * now compare; where the catalog has a newer version, the Supervisor can choose that one. Accepting a referral of a
 * student who has an approved diagnosis starts one too.
 */
@Component({
  selector: 'app-start-re-diagnosis-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LoadFailed,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.titleKey | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (options(); as o) {
        @if (data.introKey; as intro) {
          <p>{{ intro | transloco }}</p>
        }
        <!-- New tabs: what was chosen here stays. -->
        <p>
          {{ 'diagnosis.reDiagnosis.start.from' | transloco }}
          <a [routerLink]="['/diagnosis/educational-diagnoses', o.fromDiagnosisId]" target="_blank">
            {{ 'diagnosis.current.approvedOn' | transloco }}
            <bdi>{{ o.approvedAt | appDate }}</bdi>
            {{ 'diagnosis.reDiagnosis.start.newTab' | transloco }}
          </a>
        </p>
        @if (o.openDiagnosisId; as openId) {
          <p class="alert alert-warning">
            <span>
              {{ 'diagnosis.reDiagnosis.openFirst' | transloco }}
              <a [routerLink]="['/diagnosis/educational-diagnoses', openId]" target="_blank">
                {{ 'diagnosis.referrals.openDiagnosis' | transloco }}
                {{ 'diagnosis.reDiagnosis.start.newTab' | transloco }}
              </a>
            </span>
          </p>
        } @else {
          <p>{{ 'diagnosis.reDiagnosis.start.copies' | transloco }}</p>
          <p>{{ 'diagnosis.reDiagnosis.start.assignees' | transloco }}</p>
          @if (o.hasHiddenSections) {
            <p>{{ 'diagnosis.reDiagnosis.start.hiddenStay' | transloco }}</p>
          }
          @if (data.hasDueDate) {
            <p>{{ 'diagnosis.reDiagnosis.start.clearsDate' | transloco }}</p>
          } @else if (data.hasDueDate === null) {
            <p>{{ 'diagnosis.reDiagnosis.start.clearsAnyDate' | transloco }}</p>
          }
          @if (newer().length) {
            <h3>{{ 'diagnosis.reDiagnosis.start.versions' | transloco }}</h3>
            <p class="muted">{{ 'diagnosis.reDiagnosis.start.versionsHint' | transloco }}</p>
            @for (c of newer(); track c.checklistId) {
              <div class="checklist">
                <strong [id]="'version-' + c.checklistId"
                  ><bdi>{{ name(c) }}</bdi></strong
                >
                <mat-radio-group
                  [attr.aria-labelledby]="'version-' + c.checklistId"
                  [disabled]="busy()"
                  [value]="useNew().has(c.checklistId)"
                  (change)="choose(c.checklistId, $event.value)"
                >
                  <mat-radio-button [value]="false">{{
                    'diagnosis.reDiagnosis.start.sameVersion' | transloco: { n: c.usedVersion }
                  }}</mat-radio-button>
                  <mat-radio-button [value]="true">{{
                    'diagnosis.reDiagnosis.start.newVersion' | transloco: { n: c.newerVersion }
                  }}</mat-radio-button>
                </mat-radio-group>
              </div>
            }
          }
        }
      } @else if (failed()) {
        <app-load-failed (retry)="load()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      @if (options()?.openDiagnosisId === null) {
        <button matButton="filled" type="button" [appWaits]="busy()" (click)="start()">
          {{ data.actionKey | transloco }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 12px;
    }
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    .checklist {
      overflow-wrap: anywhere;
    }
    .checklist + .checklist {
      margin-block-start: 12px;
      padding-block-start: 12px;
      border-block-start: 1px solid var(--color-border);
    }
    mat-radio-group {
      display: grid;
      gap: 4px;
    }
  `,
})
export class StartReDiagnosisDialog<T> {
  private readonly api = inject(DiagnosisApi);
  private readonly language = inject(LanguageService);
  private readonly ref =
    inject<MatDialogRef<StartReDiagnosisDialog<T>, DialogResult<T>>>(MatDialogRef);
  protected readonly data = inject<StartReDiagnosisData<T>>(MAT_DIALOG_DATA);

  protected readonly options = signal<ReDiagnosisOptions | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The checklists with a choice to make. */
  protected readonly newer = computed(
    () => this.options()?.checklists.filter((c) => c.newerVersion !== null) ?? [],
  );
  /** The ids of the checklists that take their new version. */
  protected readonly useNew = signal<ReadonlySet<string>>(new Set());

  constructor() {
    staysOpenWhile(() => this.busy());
    this.load();
  }

  protected name({ name }: UsedChecklist): string {
    return localText(this.language.code(), name);
  }

  protected load(): void {
    this.failed.set(false);
    this.api.reDiagnosisOptions(this.data.studentId).subscribe({
      next: (options) => this.options.set(options),
      error: (e: ApiError) => {
        if (e.code.startsWith('diagnosis.')) this.ref.close({ error: e });
        else this.failed.set(true);
      },
    });
  }

  protected choose(checklistId: string, isNew: boolean): void {
    this.useNew.update((chosen) => {
      const next = new Set(chosen);
      if (isNew) next.add(checklistId);
      else next.delete(checklistId);
      return next;
    });
  }

  protected start(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.data.send([...this.useNew()]).subscribe({
      next: (done) => this.ref.close({ done }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
