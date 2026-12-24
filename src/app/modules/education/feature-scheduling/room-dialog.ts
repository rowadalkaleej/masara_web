import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, applyDefinitionErrors } from '@shared';
import { RoomItem } from '../data-access/models';
import { SchedulingApi } from '../data-access/scheduling.api';
import { messageError, notBlank, schedulingErrorKey } from '../ui/scheduling-forms';

export interface RoomDialogData {
  branchId: string;
  /** The Room to rename; none to add one. */
  room?: RoomItem;
}

/** Add a Room or rename one. Closes with the Room as saved. */
@Component({
  selector: 'app-room-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatInput,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>
      {{
        (data.room ? 'education.scheduling.rooms.rename' : 'education.scheduling.rooms.add')
          | transloco
      }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        <app-form-field
          [label]="'education.scheduling.rooms.name' | transloco"
          for="room-name"
          [required]="true"
          [control]="form.controls.name"
        >
          <mat-form-field>
            <input matInput id="room-name" formControlName="name" dir="auto" autocomplete="off" />
          </mat-form-field>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [disabled]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
  `,
})
export class RoomDialog {
  private readonly api = inject(SchedulingApi);
  private readonly ref = inject<MatDialogRef<RoomDialog, RoomItem>>(MatDialogRef);
  protected readonly data = inject<RoomDialogData>(MAT_DIALOG_DATA);
  private version = this.data.room?.version ?? 0;

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    name: new FormControl(this.data.room?.name ?? '', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(100)],
    }),
  });

  protected submit(): void {
    const control = this.form.controls.name;
    control.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const { branchId, room } = this.data;
    const name = control.value.trim();
    this.busy(true);
    this.error.set(null);
    (room
      ? this.api.renameRoom(branchId, room.id, name, this.version)
      : this.api.addRoom(branchId, name)
    ).subscribe({
      next: (saved) => this.ref.close(saved),
      error: (e: ApiError) => {
        if (room && e.code === 'common.concurrency_conflict') {
          this.showLatest(room.id);
          return;
        }
        this.busy(false);
        if (e.code === 'iep.rooms.name_taken') {
          control.setErrors(messageError(schedulingErrorKey(e)!));
        } else if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else {
          this.error.set(schedulingErrorKey(e));
        }
      },
    });
  }

  /** Someone else renamed it: their name is shown before it is changed again. */
  private showLatest(id: string): void {
    this.api.room(this.data.branchId, id).subscribe({
      next: (latest) => {
        this.busy(false);
        this.version = latest.version;
        this.form.reset({ name: latest.name });
        this.error.set('definitions.errors.concurrency_conflict');
      },
      error: (e: ApiError) => {
        this.busy(false);
        this.error.set(schedulingErrorKey(e));
      },
    });
  }

  /** Stays open while it is being saved, so that the list behind it learns of it. */
  private busy(saving: boolean): void {
    this.saving.set(saving);
    this.ref.disableClose = saving;
  }
}
