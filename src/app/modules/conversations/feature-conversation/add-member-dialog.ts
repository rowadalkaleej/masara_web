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
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { ApiError, LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { ErrorKey, FormField, ListSelect, Loaded } from '@shared';
import { ConversationsApi } from '../data-access/conversations.api';
import { ConversationMember, ConversationPerson, MemberPermission } from '../data-access/models';
import { applyFormErrors, silentErrorKey } from '../ui/error-key';
import { focusMover, isFocusLeftBy } from '../ui/focus';

/** Closes with the added member, or with `outdated` when the conversation can no longer be found. */
export type AddMemberResult = ConversationMember | 'outdated';

/** Adds a member of the student's care team to one conversation, whose id is the dialog's data. */
@Component({
  selector: 'app-add-member-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    FormField,
    ListSelect,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatRadioGroup,
    MatRadioButton,
    MatButton,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'conversations.members.add.title' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="intro muted">{{ 'conversations.members.add.intro' | transloco }}</p>
        @if (error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e.key | transloco: e.params }}</div>
        }
        <app-form-field
          [label]="'conversations.members.add.person' | transloco"
          for="member"
          [required]="true"
          [control]="form.controls.userId"
        >
          <app-list-select
            inputId="member"
            formControlName="userId"
            [list]="candidates"
            [idOf]="idOf"
            [textOf]="nameOf"
            emptyKey="conversations.members.add.none"
          />
        </app-form-field>
        <app-form-field
          class="permission"
          [label]="'conversations.members.permission' | transloco"
          for="member-permission"
          [required]="true"
          [control]="form.controls.permission"
        >
          <mat-radio-group
            id="member-permission"
            aria-labelledby="member-permission-label"
            formControlName="permission"
          >
            @for (p of permissions; track p) {
              <mat-radio-button [value]="p">{{
                'conversations.members.permissions.' + p | transloco
              }}</mat-radio-button>
            }
          </mat-radio-group>
        </app-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="outlined" type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.cancel' | transloco }}
        </button>
        <button matButton="filled" class="save" type="submit" [disabled]="busy()">
          {{ 'conversations.members.add.submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .intro {
      margin: 0 0 16px;
    }
    .permission {
      display: block;
      margin-block-start: 16px;
    }
    mat-radio-group {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
    }
  `,
})
export class AddMemberDialog {
  private readonly api = inject(ConversationsApi);
  private readonly language = inject(LanguageService);
  private readonly ref = inject<MatDialogRef<AddMemberDialog, AddMemberResult>>(MatDialogRef);
  private readonly conversationId = inject<string>(MAT_DIALOG_DATA);
  private readonly moveFocus = focusMover();

  protected readonly permissions: readonly MemberPermission[] = ['Read', 'ReadAndWrite'];
  protected readonly candidates = Loaded.now(() => this.api.memberCandidates(this.conversationId));
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorKey | null>(null);
  protected readonly form = new FormGroup({
    userId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    permission: new FormControl<MemberPermission>('Read', { nonNullable: true }),
  });

  protected readonly idOf = (person: ConversationPerson) => person.userId;
  protected readonly nameOf = (person: ConversationPerson) =>
    personName(this.language.code(), person.fullName, person.fullNameEn);

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const { userId, permission } = this.form.getRawValue();
    this.setBusy(true);
    this.error.set(null);
    this.api.addMember(this.conversationId, userId, permission).subscribe({
      next: (member) => this.ref.close(member),
      error: (e: ApiError) => {
        this.setBusy(false);
        if (e.status === 404) {
          this.ref.close('outdated');
          return;
        }
        this.error.set(applyFormErrors(this.form, e, silentErrorKey));
        if (e.status === 409) {
          // Off the care team, or added by someone else meanwhile: the choice is out of date.
          this.form.controls.userId.reset();
          this.candidates.reload();
        }
        // It lost the focus while it was disabled.
        this.moveFocus((host) => {
          const save = host.querySelector<HTMLElement>('.save');
          return isFocusLeftBy(save) ? save : null;
        });
      },
    });
  }

  /** Stays open while it is being saved, so that the page behind it learns of it. */
  private setBusy(busy: boolean): void {
    this.busy.set(busy);
    this.ref.disableClose = busy;
  }
}
