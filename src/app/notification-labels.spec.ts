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

const template: TemplateItem = {
  id: 't1',
  key: '',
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
    { key: 'conversations.message_posted', language: 'en', label: 'New message in a conversation' },
    { key: 'conversations.message_posted', language: 'ar', label: 'رسالة جديدة في محادثة' },
    { key: 'conversations.overdue', language: 'en', label: 'Overdue conversation' },
    { key: 'conversations.overdue', language: 'ar', label: 'محادثة متأخرة' },
    { key: 'catalog.own_text_waiting', language: 'en', label: 'Own text waiting for a decision' },
    { key: 'catalog.own_text_waiting', language: 'ar', label: 'نص خاص بانتظار القرار' },
  ])('names $key ($language)', ({ key, language, label }) => {
    const notifications = language === 'ar' ? ar : en;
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
        {
          provide: NotificationsApi,
          useValue: { templates: () => of([{ ...template, key }]) },
        },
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
