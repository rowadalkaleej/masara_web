import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  FileAccess,
  FilePicker,
  FormField,
  HasUnsavedChanges,
  SCAN_FILE_ACCEPT,
  StoredFile,
  scanFileProblem,
} from '@shared';
import { IepClassTimetable } from '../data-access/accommodation-models';
import { IepApi } from '../data-access/iep.api';
import { IepStore, iepErrorKey } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { IEP_STYLES, IepPersonPipe } from '../ui/iep-ui';

/** One timetable file, the one the IEP has now or one that was replaced. */
@Component({
  selector: 'app-class-timetable-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, IepPersonPipe, StoredFile],
  template: `
    @let t = timetable();
    <dl class="fields">
      <dt>{{ 'iep.classTimetable.file' | transloco }}</dt>
      <dd><app-stored-file [file]="file()" /></dd>
      <dt>{{ 'iep.classTimetable.attachedBy' | transloco }}</dt>
      <dd>
        {{ t.attachedBy | iepPerson }} · <bdi>{{ t.attachedAt | appDate: 'datetime' }}</bdi>
      </dd>
      @if (t.replacedAt) {
        <dt>{{ 'iep.classTimetable.replacedAt' | transloco }}</dt>
        <dd>
          <bdi>{{ t.replacedAt | appDate: 'datetime' }}</bdi>
        </dd>
      }
    </dl>
  `,
  styles: IEP_STYLES,
})
export class ClassTimetableRecord {
  private readonly api = inject(IepApi);

  readonly iepId = input.required<string>();
  readonly timetable = input.required<IepClassTimetable>();
  readonly canSeeOpenings = input.required<boolean>();

  protected readonly file = computed<FileAccess>(() => {
    const { id, fileName } = this.timetable();
    const iepId = this.iepId();
    return {
      id,
      fileName,
      read: () => this.api.classTimetableFile(iepId, id),
      openings: this.canSeeOpenings() ? () => this.api.classTimetableOpenings(iepId, id) : null,
      // The error body of a file request is not read as JSON, so its code is lost: go by the status.
      errorKey: (e) => (e.status === 404 ? 'iep.errors.class_timetable.not_found' : iepErrorKey(e)),
    };
  });
}

/**
 * The timetable of the student's regular class as a file. Every reader of the IEP opens it, and whoever may edit the IEP
 * attaches one. The API gives the ones that were replaced only to who may open them, who also see who opened a file.
 */
@Component({
  selector: 'app-class-timetable-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, ClassTimetableRecord, FilePicker, FormField, MatButton],
  template: `
    @let i = iep();
    @let earlier = i.earlierClassTimetables;
    <section class="card">
      <h2 class="card-title">{{ 'iep.classTimetable.title' | transloco }}</h2>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (i.classTimetable; as timetable) {
        <app-class-timetable-record
          [iepId]="i.id"
          [timetable]="timetable"
          [canSeeOpenings]="!!earlier"
        />
      } @else {
        <p class="muted">{{ 'iep.classTimetable.none' | transloco }}</p>
      }
      @if (i.canEdit) {
        <form (submit)="$event.preventDefault(); save()" novalidate>
          @if (i.classTimetable) {
            <p class="muted">{{ 'iep.classTimetable.replaceHint' | transloco }}</p>
          }
          <app-form-field
            [label]="
              (i.classTimetable ? 'iep.classTimetable.newFile' : 'iep.classTimetable.file')
                | transloco
            "
            for="class-timetable"
            [hint]="'common.files.scanHint' | transloco"
            [control]="control"
          >
            <app-file-picker
              inputId="class-timetable"
              [control]="control"
              [fileName]="control.value?.name"
              [accept]="accept"
            />
          </app-form-field>
          <div class="form-actions">
            <button matButton="outlined" type="submit" [disabled]="store.busy()">
              {{
                (i.classTimetable ? 'iep.classTimetable.replace' : 'iep.classTimetable.attach')
                  | transloco
              }}
            </button>
          </div>
        </form>
      }
      @if (earlier?.length) {
        <div class="earlier">
          <h3>{{ 'iep.classTimetable.earlier' | transloco }}</h3>
          <ul>
            @for (t of earlier; track t.id) {
              <li>
                <app-class-timetable-record
                  [iepId]="i.id"
                  [timetable]="t"
                  [canSeeOpenings]="true"
                />
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 12px;
      }
      form,
      .earlier {
        margin-block-start: 16px;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding-block: 12px;
        border-block-start: 1px solid var(--color-border);
      }
    `,
  ],
})
export class ClassTimetableCard implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly iep = input.required<Iep>();

  protected readonly accept = SCAN_FILE_ACCEPT;
  protected readonly error = signal<string | null>(null);
  protected readonly control = new FormControl<File | null>(null, [
    Validators.required,
    ({ value }) => {
      const problem = value && scanFileProblem(value as File);
      return problem ? { api: { code: `iep.errors.class_timetable.${problem}` } } : null;
    },
  ]);

  hasUnsavedChanges(): boolean {
    return this.iep().canEdit && !!this.control.value;
  }

  protected save(): void {
    this.control.markAsTouched();
    const file = this.control.value;
    if (!file || this.control.invalid) return;
    this.error.set(null);
    this.store.save((iep) => this.api.attachClassTimetable(iep, file), {
      done: () => this.control.reset(),
      refused: (key) => this.error.set(key),
    });
  }
}
