import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiError, NotificationService } from '@core';
import { EditedRecord, FormField, LoadFailed, PageHeader, Skeleton, WaitsDirective } from '@shared';
import { MyContact } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import {
  AddressFields,
  addressForm,
  addressValue,
  resetAddress,
  studentsErrorKey,
} from '../ui/student-ui';

/**
 * A parent's own contact details (S7): email, extra phones and the national address are edited here. The phone is
 * the parent's sign-in name, so a new phone is confirmed with a code sent to it (until an SMS provider is
 * subscribed the code is written to the API's console log, H1).
 */
@Component({
  selector: 'app-my-contact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    PageHeader,
    FormField,
    AddressFields,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
    LoadFailed,
    Skeleton,
  ],
  template: `
    <app-page-header
      [title]="'students.myContact.title' | transloco"
      [subtitle]="'students.myContact.subtitle' | transloco"
    />

    @switch (record.state()) {
      @case ('loading') {
        <app-skeleton kind="form" />
      }
      @case ('failed') {
        <app-load-failed data-removes (retry)="record.load()" />
      }
      @default {
        <section class="card" aria-labelledby="phone-title">
          <h2 id="phone-title" class="card-title">
            {{ 'students.myContact.phoneTitle' | transloco }}
          </h2>
          <p class="muted">
            {{ 'students.myContact.currentPhone' | transloco }}:
            <span dir="ltr" class="mono">{{ contact()?.phone ?? '—' }}</span>
          </p>
          @if (phoneError(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <form class="row" [formGroup]="phoneForm" (ngSubmit)="phoneStep()" novalidate>
            <app-form-field
              [label]="'students.myContact.newPhone' | transloco"
              for="new-phone"
              [required]="true"
              [control]="phoneForm.controls.phone"
            >
              <mat-form-field>
                <input
                  matInput
                  id="new-phone"
                  formControlName="phone"
                  dir="ltr"
                  autocomplete="tel"
                />
              </mat-form-field>
            </app-form-field>
            @if (codeSent()) {
              <app-form-field
                [label]="'students.myContact.code' | transloco"
                for="phone-code"
                [required]="true"
                [hint]="'students.myContact.codeHint' | transloco"
                [control]="phoneForm.controls.code"
              >
                <mat-form-field>
                  <input
                    matInput
                    id="phone-code"
                    formControlName="code"
                    dir="ltr"
                    inputmode="numeric"
                    autocomplete="one-time-code"
                  />
                </mat-form-field>
              </app-form-field>
            }
            <button matButton="tonal" type="submit" [appWaits]="busy()">
              {{
                (codeSent() ? 'students.myContact.changePhone' : 'students.myContact.sendCode')
                  | transloco
              }}
            </button>
          </form>
        </section>

        <form
          class="card"
          data-removes
          [formGroup]="form"
          (ngSubmit)="save()"
          novalidate
          aria-labelledby="contact-title"
        >
          <h2 id="contact-title" class="card-title">
            {{ 'students.myContact.contactTitle' | transloco }}
          </h2>
          @if (error(); as e) {
            <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
          }
          <div class="form-grid">
            <app-form-field
              [label]="'students.guardians.email' | transloco"
              for="my-email"
              [required]="true"
              [hint]="
                contact()?.emailConfirmed === false
                  ? ('students.myContact.emailUnconfirmed' | transloco)
                  : ''
              "
              [control]="form.controls.email"
            >
              <mat-form-field>
                <input
                  matInput
                  id="my-email"
                  type="email"
                  formControlName="email"
                  dir="ltr"
                  autocomplete="email"
                />
              </mat-form-field>
            </app-form-field>
            @for (f of phones; track f) {
              <app-form-field
                [label]="'students.guardians.' + f | transloco"
                [for]="'my-' + f"
                [control]="form.controls[f]"
              >
                <mat-form-field>
                  <input
                    matInput
                    [id]="'my-' + f"
                    [formControlName]="f"
                    dir="ltr"
                    autocomplete="off"
                  />
                </mat-form-field>
              </app-form-field>
            }
          </div>
          <h3>{{ 'students.address.title' | transloco }}</h3>
          <app-address-fields [group]="form.controls.address" prefix="my-address" />
          <div class="actions">
            <button matButton="filled" type="submit" [appWaits]="busy()">
              {{ 'common.save' | transloco }}
            </button>
          </div>
        </form>
      }
    }
  `,
  styles: `
    h3 {
      margin: 16px 0 8px;
      font-size: 14px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-block-start: 12px;
    }
  `,
})
export class MyContactPage {
  private readonly api = inject(StudentsApi);
  private readonly notify = inject(NotificationService);

  protected readonly contact = signal<MyContact | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly phoneError = signal<string | null>(null);
  protected readonly codeSent = signal(false);
  protected readonly phones = ['alternatePhone', 'homePhone', 'workPhone'] as const;

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(256)],
    }),
    alternatePhone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(32)],
    }),
    homePhone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(32)] }),
    workPhone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(32)] }),
    address: addressForm(),
  });

  protected readonly phoneForm = new FormGroup({
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(32)],
    }),
    code: new FormControl('', { nonNullable: true }),
  });

  protected readonly record = new EditedRecord(
    () => this.api.myContact(),
    (c) => this.show(c),
  );

  constructor() {
    this.record.load();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const c = (s: string) => s.trim() || null;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .updateMyContact({
        email: v.email.trim(),
        alternatePhone: c(v.alternatePhone),
        homePhone: c(v.homePhone),
        workPhone: c(v.workPhone),
        address: addressValue(this.form.controls.address),
      })
      .subscribe({
        next: (contact) => {
          this.busy.set(false);
          this.show(contact);
          this.notify.success('students.myContact.saved');
        },
        error: (e: ApiError) => {
          this.busy.set(false);
          this.error.set(studentsErrorKey(e));
        },
      });
  }

  /** First press sends the code to the new phone; the second confirms the change with it. */
  protected phoneStep(): void {
    this.phoneForm.markAllAsTouched();
    const { phone, code } = this.phoneForm.getRawValue();
    if (!phone.trim()) return;
    this.busy.set(true);
    this.phoneError.set(null);
    const fail = (e: ApiError) => {
      this.busy.set(false);
      this.phoneError.set(studentsErrorKey(e));
    };
    if (!this.codeSent()) {
      this.api.requestPhoneCode(phone.trim()).subscribe({
        next: () => {
          this.busy.set(false);
          this.codeSent.set(true);
          this.notify.info('students.myContact.codeSent');
        },
        error: fail,
      });
      return;
    }
    if (!code.trim()) return;
    this.api.changeMyPhone(phone.trim(), code.trim()).subscribe({
      next: (contact) => {
        this.busy.set(false);
        this.codeSent.set(false);
        this.phoneForm.reset();
        this.contact.set(contact);
        this.notify.success('students.myContact.phoneChanged');
      },
      error: fail,
    });
  }

  private show(c: MyContact): void {
    this.contact.set(c);
    this.form.reset({
      email: c.email,
      alternatePhone: c.alternatePhone ?? '',
      homePhone: c.homePhone ?? '',
      workPhone: c.workPhone ?? '',
    });
    resetAddress(this.form.controls.address, c.address);
  }
}
