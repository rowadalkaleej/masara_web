import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField } from '@shared';
import { IepCareTeamMember } from '../data-access/models';
import { IepPersonPipe } from '../ui/iep-ui';

/** The care team members who work in the student's branch: only they can be given something on the IEP. */
export const withAccess = (members: readonly IepCareTeamMember[]): IepCareTeamMember[] =>
  members.filter((m) => m.hasAccess);

/** Chooses a care team member who works in the student's branch, or says that there is nobody. */
@Component({
  selector: 'app-member-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    IepPersonPipe,
    MatFormField,
    MatOption,
    MatSelect,
  ],
  template: `
    @if (candidates().length) {
      <app-form-field
        [label]="label()"
        [for]="inputId()"
        [required]="!noneText()"
        [control]="control()"
      >
        <mat-form-field>
          <mat-select
            [id]="inputId()"
            [aria-labelledby]="inputId() + '-label'"
            [placeholder]="noneText()"
            [formControl]="control()"
          >
            @if (noneText(); as text) {
              <mat-option [value]="null">{{ text }}</mat-option>
            }
            @for (m of candidates(); track m.user.id) {
              <mat-option [value]="m.user.id">{{ m.user | iepPerson }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </app-form-field>
    } @else {
      <p role="status">{{ 'iep.careTeam.none' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      inline-size: 100%;
    }
    p {
      margin: 0;
    }
  `,
})
export class MemberSelect {
  readonly members = input.required<readonly IepCareTeamMember[]>();
  /** The id of someone who is not offered: they have it already. */
  readonly except = input<string | null>(null);
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly control = input.required<FormControl<string | null>>();
  /** What it means to choose nobody. Without it somebody has to be chosen. */
  readonly noneText = input('');

  protected readonly candidates = computed(() =>
    withAccess(this.members()).filter((m) => m.user.id !== this.except()),
  );
}
