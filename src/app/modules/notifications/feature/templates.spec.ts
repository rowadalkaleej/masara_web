import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { expectFocusNotNowOn } from '@shared/testing';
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

/** Opens the page with these templates as the answer of the API, or with a failure. */
async function open(...templates: (TemplateItem | null)[]) {
  const ask = vi.fn(() => Promise.resolve(true));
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
      { provide: ConfirmService, useValue: { ask } },
    ],
  });
  const fixture = TestBed.createComponent(TemplatesPage);
  const http = TestBed.inject(HttpTestingController);
  const el = fixture.nativeElement as HTMLElement;
  fixture.detectChanges();
  const asked = http.expectOne(URL);
  if (templates.includes(null)) asked.flush(null, { status: 500, statusText: '' });
  else asked.flush(templates);
  await fixture.whenStable();
  const english = () => el.querySelector<HTMLTextAreaElement>('#tpl-bodyEn')?.value;
  return {
    ...{ el, http, english, ask },
    settle: () => fixture.whenStable(),
    current: () => el.querySelector('[aria-current=true]')?.textContent?.trim(),
    press: async (text: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!.click();
      await fixture.whenStable();
    },
    type: async (text: string) => {
      const body = el.querySelector<HTMLTextAreaElement>('#tpl-bodyEn')!;
      body.value = text;
      body.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    },
    choose: async (channel: string) => {
      el.querySelector<HTMLElement>('mat-select')!.click();
      await fixture.whenStable();
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((o) => o.textContent!.includes(channel))!
        .click();
      await fixture.whenStable();
    },
  };
}

describe('TemplatesPage', () => {
  it('opens the first template, and marks it in the list', async () => {
    const { english, current } = await open(template, {
      ...{ ...template, id: 't2', key: 'iep.closed', bodyEn: 'Other' },
    });
    expect(english()).toBe('Text');
    expect(current()).toBe('notifications.keys.iep_edited');
  });

  it('opens the first template of another channel, but not over what was typed', async () => {
    const inApp: TemplateItem = { ...template, id: 't2', channel: 'InApp', bodyEn: 'In the app' };
    const { english, type, choose } = await open(template, inApp);
    await choose('InApp');
    expect(english()).toBe('In the app');

    await type('Our words');
    await choose('Sms');
    expect(english()).toBe('Our words');
  });

  it('asks before another template takes the place of what was typed', async () => {
    const closed: TemplateItem = { ...template, id: 't2', key: 'iep.closed', bodyEn: 'Other' };
    const { english, current, type, press, ask } = await open(template, closed);
    await type('Our words');

    ask.mockResolvedValueOnce(false);
    await press('notifications.keys.iep_closed');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(english()).toBe('Our words');
    expect(current()).toBe('notifications.keys.iep_edited');

    await press('notifications.keys.iep_closed');
    expect(english()).toBe('Other');
    await press('notifications.keys.iep_edited');
    expect(english()).toBe('Text');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('keeps what was typed when the open template is chosen again', async () => {
    const { english, type, press, ask } = await open(template);
    await type('Our words');
    await press('notifications.keys.iep_edited');
    expect(english()).toBe('Our words');
    expect(ask).not.toHaveBeenCalled();
  });

  it('waits with another template until the open one is saved, and keeps what is typed meanwhile', async () => {
    const closed: TemplateItem = { ...template, id: 't2', key: 'iep.closed', bodyEn: 'Other' };
    const { el, http, english, type, press, settle } = await open(template, closed);
    await type('Our words');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    await press('notifications.keys.iep_closed');
    expect(english()).toBe('Our words');

    await type('Our words, and more');
    http.expectOne(`${URL}/t1`).flush({ ...template, bodyEn: 'Our words', version: 4 });
    await settle();
    expect(english()).toBe('Our words, and more');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(http.expectOne(`${URL}/t1`).request.headers.get('If-Match')).toBe('"4"');
  });

  it('leaves the focus on "Save" once it is saved, with nothing to save', async () => {
    const { el, http, type, press, settle } = await open(template);
    await type('Our words');
    el.querySelector<HTMLElement>('[type=submit]')!.focus();
    await press('common.save');
    http.expectOne(`${URL}/t1`).flush({ ...template, bodyEn: 'Our words', version: 4 });
    await settle();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });

  it('says that the templates could not be read, and reads them again', async () => {
    const { el, http, press, english } = await open(null);
    expect(el.querySelector('app-load-failed')).not.toBeNull();
    await press('common.retry');
    http.expectOne(URL).flush([template]);
    await vi.waitFor(() => expect(english()).toBe('Text'));
  });

  it('changes the texts of a template, and has nothing that switches it off', async () => {
    const { el, http, type } = await open(template);
    expect(el.querySelector('[type="checkbox"], [role="switch"]')).toBeNull();

    await type('Our words');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const sent = http.expectOne(`${URL}/t1`).request;
    expect(sent.method).toBe('PUT');
    expect(sent.headers.get('If-Match')).toBe('"3"');
    expect(sent.body).toEqual({ ...texts, bodyEn: 'Our words' });
  });
});
