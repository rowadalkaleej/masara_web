import { TestBed } from '@angular/core/testing';
import { NotificationService, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  NotificationsApi,
  TemplateItem,
} from '@modules/notifications/data-access/notifications.api';
import { TemplatesPage } from '@modules/notifications/feature/templates';
import { of } from 'rxjs';
import ar from '../../public/i18n/notifications/ar.json';
import en from '../../public/i18n/notifications/en.json';

const messagePosted: TemplateItem = {
  id: 't1',
  key: 'conversations.message_posted',
  channel: 'Sms',
  titleAr: '',
  titleEn: '',
  bodyAr: '',
  bodyEn: '',
  isActive: true,
  version: 1,
};

// Here and not beside the screen, because files in a module may not reach the real translations outside it.
describe('notification template labels, with the real translations', () => {
  it.each([
    { language: 'en', notifications: en, label: 'New message in a conversation' },
    { language: 'ar', notifications: ar, label: 'رسالة جديدة في محادثة' },
  ])('names a new conversation message ($language)', ({ language, notifications, label }) => {
    TestBed.configureTestingModule({
      imports: [
        TemplatesPage,
        TranslocoTestingModule.forRoot({
          langs: { [language]: { notifications } },
          translocoConfig: { availableLangs: [language], defaultLang: language },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: NotificationsApi, useValue: { templates: () => of([messagePosted]) } },
        { provide: NotificationService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(TemplatesPage);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.key')?.textContent?.trim()).toBe(label);
  });
});
