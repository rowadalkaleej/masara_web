import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, FileAccess, GuardianNamePipe, StoredFile, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { iepErrorKey } from '../data-access/iep.store';
import { IepDoneMark } from '../data-access/section-models';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';
import { IepNonePipe } from '../ui/none-text';

/** What the guardians marked done at home, the last one first. It says who and when, and counts in no progress. */
@Component({
  selector: 'app-done-marks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    GuardianNamePipe,
    IepNonePipe,
    IepTextPipe,
    StoredFile,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    <h3>{{ 'iep.family.doneMarks.title' | transloco }}</h3>
    <ul>
      @for (m of shown(); track m.mark.id) {
        <li>
          <strong
            ><bdi>{{ m.mark.objective | iepText }}</bdi></strong
          >
          <span class="text"
            ><bdi>{{ m.mark.instruction | iepText }}</bdi></span
          >
          <span class="muted">
            <bdi>{{ m.mark.by | guardianName }}</bdi> ·
            <bdi>{{ m.mark.at | appDate: 'datetime' }}</bdi>
          </span>
          @if (m.mark.note) {
            <span class="labelled">
              <span class="muted">{{ 'iep.family.doneMarks.note' | transloco }}</span>
              <bdi class="text">{{ m.mark.note }}</bdi>
            </span>
          }
          @if (m.photo) {
            <span class="labelled">
              <span class="muted">{{ 'iep.family.doneMarks.photo' | transloco }}</span>
              <app-stored-file [file]="m.photo" />
            </span>
          }
        </li>
      } @empty {
        <li class="muted">{{ 'iep.family.doneMarks.empty' | iepNone | transloco }}</li>
      }
    </ul>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
        margin-block-start: 16px;
      }
      h3 {
        margin: 0;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: grid;
        gap: 4px;
        padding-block: 12px;
        overflow-wrap: anywhere;
      }
      li + li {
        border-block-start: 1px solid var(--color-border);
      }
      .text {
        white-space: pre-line;
      }
      .labelled {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
      }
    `,
  ],
})
export class DoneMarks {
  private readonly api = inject(IepApi);

  readonly iepId = input.required<string>();
  readonly marks = input.required<readonly IepDoneMark[]>();

  protected readonly shown = computed(() => {
    const iepId = this.iepId();
    return this.marks().map((mark) => ({ mark, photo: this.photoOf(iepId, mark) }));
  });

  private photoOf(iepId: string, { id, photoName }: IepDoneMark): FileAccess | null {
    if (!photoName) return null;
    return {
      id,
      fileName: photoName,
      read: () => this.api.doneMarkPhoto(iepId, id),
      openings: null,
      // The error body of a file request is not read as JSON, so its code is lost: go by the status.
      errorKey: (e) =>
        e.status === 404 ? 'iep.errors.family_role.photo_not_found' : iepErrorKey(e),
    };
  }
}
