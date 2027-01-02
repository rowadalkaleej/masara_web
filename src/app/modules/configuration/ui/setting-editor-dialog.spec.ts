import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp, provideTheme } from '@core';
import { tryToClose, whyNot } from '@shared/testing';
import { SettingRow } from '../data-access/models';
import { row } from '../testing';
import {
  SettingEditorData,
  SettingEditorDialog,
  editorKind,
  toValue,
} from './setting-editor-dialog';

describe('SettingEditorDialog', () => {
  function configure(r: SettingRow, level: 'global' | 'branch' = 'global') {
    const ref = { close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [
        SettingEditorDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: MatDialogRef, useValue: ref },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { row: r, target: { level, branchId: 'b1' } } satisfies SettingEditorData,
        },
      ],
    });
    return ref;
  }

  function setUp(...given: Parameters<typeof configure>) {
    const ref = configure(...given);
    const fixture = TestBed.createComponent(SettingEditorDialog);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const component = fixture.componentInstance as unknown as {
      control: { value: unknown; setValue(v: unknown): void; invalid: boolean };
      save(): void;
      error(): { key: string; params: Record<string, unknown> } | null;
    };
    return { fixture, http, ref, component, el: fixture.nativeElement as HTMLElement };
  }

  const minLength = row({
    key: 'security.password.minLength',
    category: 'security',
    valueType: 'integer',
    constraints: { min: 8, max: 128, allowedValues: null, maxLength: null, isRequired: true },
    value: 8,
    inheritedValue: 8,
    source: 'default',
    inheritedFrom: 'default',
  });

  it('starts a customization from the inherited value and says where it comes from', () => {
    const { el, component } = setUp(
      row({ inheritedValue: 'en', inheritedFrom: 'global' }),
      'branch',
    );

    expect(component.control.value).toBe('en');
    expect(el.textContent).toContain('configuration.editor.inheritedFrom');
  });

  it('checks the bounds and whole numbers before saving', () => {
    const { component } = setUp(minLength);

    component.control.setValue(7);
    expect(component.control.invalid).toBe(true);
    component.control.setValue(8.5);
    expect(component.control.invalid).toBe(true);
    component.control.setValue(129);
    expect(component.control.invalid).toBe(true);
    component.control.setValue(12);
    expect(component.control.invalid).toBe(false);
  });

  it('says at "Save" that the value has to be corrected first', () => {
    const { component, fixture, el, http } = setUp(minLength);
    const save = [...el.querySelectorAll('button')].at(-1)!;
    expect(whyNot(save)).toBeNull();
    component.control.setValue(7);
    fixture.detectChanges();
    expect(whyNot(save)).toBe('configuration.editor.correctFirst');
    save.click();
    http.expectNone(() => true);
  });

  it('sends the value with If-Match and closes with the saved row', () => {
    const { http, ref, component } = setUp({ ...minLength, isOverridden: true, version: 4 });
    component.control.setValue('12');
    component.save();

    const req = http.expectOne('/api/v1/configuration/settings/security.password.minLength/global');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ value: 12 });
    expect(req.request.headers.get('If-Match')).toBe('"4"');
    req.flush({ ...minLength, value: 12 });
    expect(ref.close).toHaveBeenCalledWith({ ...minLength, value: 12 });
  });

  it('shows the server refusal with its arguments, and closes with null on a conflict', () => {
    const { http, ref, component } = setUp(minLength);
    component.control.setValue(9);
    component.save();
    http
      .expectOne(() => true)
      .flush(
        { code: 'configuration.value.dependency', key: 'security.session.absoluteTimeoutHours' },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(component.error()?.key).toBe('configuration.errors.configuration.value.dependency');
    expect(component.error()?.params['setting']).toBe(
      'configuration.settings.security.session.absoluteTimeoutHours.label',
    );

    component.save();
    http
      .expectOne(() => true)
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    expect(ref.close).toHaveBeenCalledWith(null);
  });

  it('stays open while it saves, and can be left when that failed', async () => {
    configure(minLength);
    const data: SettingEditorData = { row: minLength, target: { level: 'global' } };
    TestBed.inject(MatDialog).open(SettingEditorDialog, { data });
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    const dialog = () => document.querySelector('app-setting-editor-dialog');
    [...dialog()!.querySelectorAll('button')]
      .find((b) => b.textContent.includes('common.save'))!
      .click();
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).not.toBeNull();

    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.method === 'PUT')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).toBeNull();
  });

  it('maps value types to editors and values to JSON', () => {
    expect(editorKind(row({ valueType: 'boolean' }))).toBe('boolean');
    expect(editorKind(row({ valueType: 'enum' }))).toBe('select');
    expect(editorKind(row({ valueType: 'timeZone' }))).toBe('timeZone');
    expect(toValue('  help@school.sa ', 'email')).toBe('help@school.sa');
    expect(toValue('', 'email')).toBeNull();
    expect(toValue('15', 'number')).toBe(15);
  });
});
