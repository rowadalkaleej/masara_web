import { ChangeDetectionStrategy, Component, input, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges } from '@shared';
import { Iep } from '../data-access/models';
import { AttachedFile } from './attached-file';

/** The timetable of the student's regular class as a file. */
@Component({
  selector: 'app-class-timetable-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AttachedFile],
  template: `
    @let i = iep();
    <section class="card">
      <h2 class="card-title">{{ 'iep.classTimetable.title' | transloco }}</h2>
      <app-attached-file
        kind="classTimetable"
        [iepId]="i.id"
        [file]="i.classTimetable"
        [earlier]="i.earlierClassTimetables"
        [canEdit]="i.canEdit"
      />
    </section>
  `,
})
export class ClassTimetableCard implements HasUnsavedChanges {
  readonly iep = input.required<Iep>();
  private readonly file = viewChild.required(AttachedFile);

  hasUnsavedChanges(): boolean {
    return this.file().hasUnsavedChanges();
  }
}
