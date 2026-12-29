import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp, provideTheme } from '@core';
import { TemplateItem } from '../data-access/notifications.api';
import { TemplatesPage } from './templates';

const URL = '/api/v1/notifications/templates';
const texts = { titleAr: 'ع', titleEn: 'T', bodyAr: 'نص', bodyEn: 'Text' };
const template: TemplateItem = {
  ...texts,
  id: 't1',
  key: 'iep.edited',
  channel: 'Sms',
  version: 3,
};

describe('TemplatesPage', () => {
  it('changes the texts of a template, and has nothing that switches it off', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const fixture = TestBed.createComponent(TemplatesPage);
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(URL).flush([template]);
    await fixture.whenStable();
    el.querySelector<HTMLElement>('.key')!.click();
    await fixture.whenStable();
    expect(el.querySelector('[type="checkbox"], [role="switch"]')).toBeNull();

    const body = el.querySelector<HTMLTextAreaElement>('#tpl-bodyEn')!;
    body.value = 'Our words';
    body.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const sent = http.expectOne(`${URL}/t1`).request;
    expect(sent.method).toBe('PUT');
    expect(sent.headers.get('If-Match')).toBe('"3"');
    expect(sent.body).toEqual({ ...texts, bodyEn: 'Our words' });
  });
});
