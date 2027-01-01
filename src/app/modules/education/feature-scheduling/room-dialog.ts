import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import {
  FormField,
  applyDefinitionErrors,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
  Sentence,
} from '@shared';
import { RoomItem } from '../data-access/models';
import { SchedulingApi } from '../data-access/scheduling.api';
import { isolate, messageError, notBlank, schedulingErrorKey } from '../ui/scheduling-forms';

export interface RoomDialogData {
  branchId: string;
  /** The Room to rename; none to add one. */
  room?: RoomItem;
}

/** The Room as saved, or that a deactivated one was activated instead of adding another. */
export type RoomDialogResult = RoomItem | 'activated';

/** Add a Room or rename one. */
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
    WaitsDirective,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <h2 mat-dialog-title>
      {{
        (data.room ? 'education.scheduling.rooms.rename' : 'education.scheduling.rooms.add')
          | transloco
      }}
      @if (data.room; as room) {
        · <bdi>{{ room.name }}</bdi>
      }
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
        @if (inactiveRoom(); as found) {
          <div class="offer" role="alert">
            {{ 'education.scheduling.rooms.activateInstead' | transloco }}
            <button
              type="button"
              class="link-button"
              [appWaits]="saving()"
              (click)="activate(found.id)"
            >
              <app-sentence
                key="education.scheduling.rooms.activateNamed"
                [params]="{ name: isolate(found.name) }"
              />
            </button>
          </div>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close [appWaits]="saving()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" type="submit" [appWaits]="saving()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
    .offer {
      margin-block-start: 8px;
      font-size: 12px;
      line-height: 18px;
      overflow-wrap: anywhere;
    }
  `,
})
export class RoomDialog {
  private readonly api = inject(SchedulingApi);
  private readonly ref = inject<MatDialogRef<RoomDialog, RoomDialogResult>>(MatDialogRef);
  protected readonly data = inject<RoomDialogData>(MAT_DIALOG_DATA);
  private version = this.data.room?.version ?? 0;

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The deactivated Room that has the name to add. */
  protected readonly inactiveRoom = signal<{ id: string; name: string } | null>(null);
  protected readonly isolate = isolate;
  protected readonly form = new FormGroup({
    name: new FormControl(this.data.room?.name ?? '', {
      nonNullable: true,
      validators: [notBlank, Validators.maxLength(100)],
    }),
  });

  constructor() {
    staysOpenWhile(() => this.saving());
    // The offer is about the name that was refused, not about another one.
    this.form.controls.name.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.inactiveRoom.set(null));
  }

  protected submit(): void {
    const control = this.form.controls.name;
    control.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const { branchId, room } = this.data;
    const name = control.value.trim();
    this.saving.set(true);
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
        this.saving.set(false);
        if (e.code === 'iep.rooms.name_taken' || e.code === 'iep.rooms.name_taken_inactive') {
          control.setErrors(messageError(schedulingErrorKey(e)!));
          if (!room && e.code === 'iep.rooms.name_taken_inactive') {
            const { roomId, roomName } = e.args ?? {};
            if (typeof roomId === 'string' && typeof roomName === 'string') {
              this.inactiveRoom.set({ id: roomId, name: roomName });
            }
          }
        } else if (e.code === 'validation.failed') {
          this.error.set(applyDefinitionErrors(this.form, e)[0] ?? null);
        } else {
          this.error.set(schedulingErrorKey(e));
        }
      },
    });
  }

  /** Instead of adding a Room: the one that has the name is used again. */
  protected activate(id: string): void {
    this.saving.set(true);
    this.error.set(null);
    this.api.activateRoom(this.data.branchId, id).subscribe({
      next: () => this.ref.close('activated'),
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(schedulingErrorKey(e));
      },
    });
  }

  /** Someone else renamed it: their name is shown before it is changed again. */
  private showLatest(id: string): void {
    this.api.room(this.data.branchId, id).subscribe({
      next: (latest) => {
        this.saving.set(false);
        this.version = latest.version;
        this.form.reset({ name: latest.name });
        this.error.set('definitions.errors.concurrency_conflict');
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(schedulingErrorKey(e));
      },
    });
  }
}
