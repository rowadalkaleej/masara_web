import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { expectFocusNotNowOn } from '@shared/testing';
import { RoleDetails } from '../data-access/models';
import { RoleDetailsPage } from './role-details';

const ROLE = '/api/v1/identity/roles/r1';
const role: RoleDetails = {
  id: 'r1',
  nameAr: 'معلم',
  nameEn: 'Teacher',
  description: null,
  level: 'branch',
  isSystem: false,
  systemKey: null,
  isActive: true,
  isEditable: true,
  permissions: ['a.view'],
  userCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  version: 1,
};
const permission = (code: string) => ({ code, labelKey: code, minimumLevel: 'branch' });

describe('the permissions of a role', () => {
  /** With a change that is not saved. */
  async function change() {
    TestBed.configureTestingModule({
      imports: [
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
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            permissions: () => new Set(['a.view', 'a.edit']),
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(RoleDetailsPage);
    fixture.componentRef.setInput('roleId', 'r1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(ROLE).flush(role);
    http
      .expectOne((r) => r.url.endsWith('/permissions'))
      .flush({
        modules: [
          {
            module: 'a',
            labelKey: 'a',
            groups: [
              { group: 'a', labelKey: 'a', permissions: ['a.view', 'a.edit'].map(permission) },
            ],
          },
        ],
      });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const press = async (text: string) => {
      const button = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(text))!;
      button.focus();
      button.click();
      await fixture.whenStable();
    };
    [...el.querySelectorAll<HTMLElement>('[role=tab]')]
      .find((tab) => tab.textContent.includes('identity.roles.permissions'))!
      .click();
    await fixture.whenStable();
    const boxes = [...el.querySelectorAll<HTMLInputElement>('app-permission-matrix input')];
    boxes.at(-1)!.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('identity.roles.unsaved');
    return { http, press, settle: () => fixture.whenStable() };
  }

  it('leave the focus on "Save" once they are saved', async () => {
    const { http, press, settle } = await change();
    await press('common.save');
    http
      .expectOne({ method: 'PUT', url: `${ROLE}/permissions` })
      .flush({ ...role, permissions: ['a.edit', 'a.view'], version: 2 });
    await settle();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });

  it('leave the focus on "Discard" once the change is taken back', async () => {
    const { press } = await change();
    await press('identity.roles.discard');
    expectFocusNotNowOn('identity.roles.discard', 'identity.roles.nothingToDiscard');
  });
});
