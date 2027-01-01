import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../../public/i18n/en.json';
import { FormField } from './form-field';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, MatFormField, MatInput, MatOption, MatSelect, ReactiveFormsModule],
  template: `
    <app-form-field label="Name" for="name" [hint]="hint()" [control]="control">
      <mat-form-field><input matInput id="name" [formControl]="control" /></mat-form-field>
    </app-form-field>
    <app-form-field label="City" for="city" [control]="control">
      <mat-form-field>
        <mat-select id="city" [formControl]="control"
          ><mat-option value="a">A</mat-option></mat-select
        >
      </mat-form-field>
    </app-form-field>
    <app-form-field label="Note" for="note" [control]="control">
      <textarea id="note" aria-describedby="beside" [formControl]="control"></textarea>
    </app-form-field>
    <p id="beside">Seen by the guardians.</p>
  `,
})
class Host {
  readonly control = new FormControl('', { nonNullable: true, validators: Validators.required });
  readonly hint = signal<string | undefined>('As on the ID.');
}

describe('FormField', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
  });

  /** What a screen reader adds to the name of the control. */
  const description = (id: string) =>
    (document.getElementById(id)!.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((by) => document.getElementById(by)?.textContent.trim());

  it('describes its control by the error, for who comes back to it', async () => {
    host.control.markAsTouched();
    await fixture.whenStable();
    expect(description('city')).toEqual(['This field is required.']);
    expect(description('note')).toEqual(['Seen by the guardians.', 'This field is required.']);

    host.control.setValue('a');
    await fixture.whenStable();
    expect(description('city')).toEqual([]);
    expect(description('note')).toEqual(['Seen by the guardians.']);
  });

  it('describes its control by the hint, until there is an error to read', async () => {
    expect(description('name')).toEqual(['As on the ID.']);
    host.control.markAsTouched();
    await fixture.whenStable();
    expect(description('name')).toEqual(['This field is required.']);
    host.control.setValue('a');
    host.hint.set(undefined);
    await fixture.whenStable();
    expect(description('name')).toEqual([]);
  });
});
