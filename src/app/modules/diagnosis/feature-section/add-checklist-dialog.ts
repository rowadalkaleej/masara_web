import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LoadFailed,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { ChecklistOption, SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { DialogResult, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

/** Adds a checklist to a section, among those of its discipline. Closes as the dialog of the skill items does. */
@Component({
  selector: 'app-add-checklist-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    LoadFailed,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.checklists.add' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (options(); as list) {
        @if (list.length) {
          <p class="muted">{{ 'diagnosis.sections.checklists.addHint' | transloco }}</p>
          <ul>
            @for (o of list; track o.checklistId) {
              <li>
                <div class="about">
                  <strong
                    ><bdi>{{ o | localName }}</bdi></strong
                  >
                  <div class="muted">
                    {{
                      'diagnosis.sections.checklists.version' | transloco: { n: o.versionNumber }
                    }}
                    ·
                    {{ 'diagnosis.sections.checklists.itemCount' | transloco: { n: o.itemCount } }}
                  </div>
                </div>
                <button matButton="outlined" type="button" [appWaits]="busy()" (click)="add(o)">
                  {{ 'diagnosis.sections.checklists.addOne' | transloco }}
                  <span class="cdk-visually-hidden">{{ o | localName }}</span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="muted" role="status">
            {{ 'diagnosis.sections.checklists.noneToAdd' | transloco }}
          </p>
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
    </mat-dialog-actions>
  `,
  styles: `
    p,
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-block: 12px;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .about {
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class AddChecklistDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref =
    inject<MatDialogRef<AddChecklistDialog, DialogResult<SectionDetails>>>(MatDialogRef);
  private readonly section = inject<SectionDetails>(MAT_DIALOG_DATA);

  protected readonly options = signal<ChecklistOption[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    staysOpenWhile(() => this.busy());
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.checklistOptions(this.section.id).subscribe({
      next: (options) => this.options.set(options),
      error: () => this.failed.set(true),
    });
  }

  protected add({ checklistId }: ChecklistOption): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.addChecklist(this.section, checklistId).subscribe({
      next: (done) => this.ref.close({ done }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
