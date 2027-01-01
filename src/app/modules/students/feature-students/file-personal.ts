import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ConfirmService,
  HasUnsavedChanges,
  SectionList,
  UNSAVED,
  WaitsDirective,
  applyDefinitionErrors,
} from '@shared';
import { StudentDetails } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { StudentsApi } from '../data-access/students.api';
import {
  StudentPersonalFields,
  followStudentForm,
  requireArabicName,
  resetStudentForm,
  studentForm,
  studentValue,
} from '../ui/student-form';
import { StudentPermissions } from '../ui/student-permissions';
import { StudentPersonalText } from '../ui/student-personal-text';
import { studentsErrorKey } from '../ui/student-ui';

/** Personal tab: the data as text and, for who may change it, its form. */
@Component({
  selector: 'app-file-personal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    SectionList,
    StudentPersonalFields,
    StudentPersonalText,
    TranslocoPipe,
    WaitsDirective,
  ],
  template: `
    <app-section-list>
      @if (editing()) {
        <form class="card" (submit)="$event.preventDefault(); save()" novalidate>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <app-student-personal-fields
            [form]="form"
            [recorded]="shown()"
            [hasNamePreview]="false"
          />
          <div class="form-actions in-reach">
            <button matButton type="button" [appWaits]="saving()" (click)="cancel()">
              {{ 'common.cancel' | transloco }}
            </button>
            <button
              matButton="filled"
              type="submit"
              [notNow]="form.pristine && 'common.nothingToSave'"
              [appWaits]="saving()"
            >
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      } @else {
        <app-student-personal-text [student]="shown()">
          @if (canManage()) {
            <button
              action
              matButton="outlined"
              type="button"
              class="edit"
              [appWaits]="loading()"
              (click)="edit()"
            >
              {{ 'students.file.edit' | transloco }}
            </button>
          }
        </app-student-personal-text>
      }
    </app-section-list>
  `,
  styles: `
    .edit {
      scroll-margin-block-start: var(--section-list-room);
    }
  `,
})
export class FilePersonal implements HasUnsavedChanges {
  private readonly confirm = inject(ConfirmService);
  private readonly api = inject(StudentsApi);
  private readonly permissions = inject(StudentPermissions);
  private readonly notifications = inject(NotificationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly student = input.required<StudentDetails>();
  /** The file is read again, so the student can be what they were before a change. */
  readonly loading = input.required<boolean>();
  /** The data was saved, so the rest of the file is out of date. */
  readonly changed = output<void>();

  /** What was saved, until the file is read again. */
  protected readonly shown = linkedSignal(() => this.student());
  protected readonly canManage = computed(() => this.permissions.has(SP.studentsManage));
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = studentForm();

  constructor() {
    requireArabicName(this.form);
    // The ID changes only with the code sent to the primary guardian (G3).
    this.form.controls.idType.disable();
    this.form.controls.idNumber.disable();
    // Something else on the file changed it, such as the status.
    effect(() => {
      const student = this.shown();
      if (untracked(this.editing)) followStudentForm(this.form, student);
    });
  }

  protected edit(): void {
    resetStudentForm(this.form, this.shown());
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.error.set(null);
    this.editing.set(true);
    this.focusOn('#nameAr-first');
  }

  hasUnsavedChanges(): boolean {
    return this.editing() && this.form.dirty;
  }

  protected async cancel(): Promise<void> {
    if (this.hasUnsavedChanges() && !(await this.confirm.ask(UNSAVED))) return;
    this.close();
  }

  private close(): void {
    this.editing.set(false);
    this.focusOn('.edit');
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.update(this.shown(), studentValue(this.form)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.shown.set(saved);
        this.close();
        this.notifications.success('students.saved');
        this.changed.emit();
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.error.set(
          e.code === 'validation.failed'
            ? (applyDefinitionErrors(this.form, e)[0] ?? 'validation.failed')
            : studentsErrorKey(e),
        );
      },
    });
  }

  /** What was pressed is gone, so what came in its place takes the focus. */
  private focusOn(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
