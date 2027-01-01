import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TextLangDirective } from '@shared';
import { StudentNamePipe } from './student-ui';

/** The dialogs about an erasure are described by the element with this id: it says whose data they are about. */
export const ERASURE_STUDENT_ID = 'erasure-student';

export interface NamedStudent {
  fullNameAr: string;
  fullNameEn: string | null;
  studentNumber: string | null;
}

/** Whose data a dialog is about, under its title and above what scrolls, so that it stays in sight. */
@Component({
  selector: 'app-erasure-student',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StudentNamePipe, TextLangDirective],
  template: `
    <p [id]="id">
      <strong
        ><bdi>{{ student() | studentName }}</bdi></strong
      >
      <bdi dir="ltr" class="mono">{{ student().studentNumber }}</bdi>
    </p>
  `,
  styles: `
    p {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 8px;
      margin: 0;
      padding: 0 24px 12px;
      font-size: 17px;
      overflow-wrap: anywhere;
    }
  `,
})
export class ErasureStudent {
  readonly student = input.required<NamedStudent>();
  protected readonly id = ERASURE_STUDENT_ID;
}
