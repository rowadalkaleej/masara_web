import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, TextLangDirective } from '@shared';
import { IepCareTeamMember, IepPerson } from '../data-access/models';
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
    TextLangDirective,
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
            @for (who of candidates(); track who.id) {
              <mat-option [value]="who.id"
                ><bdi>{{ who | iepPerson }}</bdi></mat-option
              >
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
  /** Who has it now. They can stay, also when they left the care team. */
  readonly current = input<IepPerson | null>(null);
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly control = input.required<FormControl<string | null>>();
  /** What it means to choose nobody. Without it somebody has to be chosen. */
  readonly noneText = input('');

  protected readonly candidates = computed(() => {
    const current = this.current();
    const offered = withAccess(this.members())
      .map((m) => m.user)
      .filter((who) => who.id !== this.except());
    return current && offered.every((who) => who.id !== current.id)
      ? [current, ...offered]
      : offered;
  });
}
