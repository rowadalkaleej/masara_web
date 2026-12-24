import { Provider, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  EffectiveSettingsService,
  LanguageService,
  MyBranch,
  provideTheme,
} from '@core';
import { ConversationsApi } from './data-access/conversations.api';
import { ConversationDetails, ConversationItem, Page } from './data-access/models';

export const student = { id: 's1', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan Ahmed' };

export const item: ConversationItem = {
  id: 'c1',
  kind: 'Question',
  student,
  title: 'Homework help',
  status: 'WaitingForSupervisor',
  openedAt: '2026-12-20T07:00:00Z',
  lastMessageAt: '2026-12-21T08:30:00Z',
};

export const conversation: ConversationDetails = {
  id: 'c1',
  kind: 'Question',
  student,
  branchId: 'ruh',
  title: 'Homework help',
  status: 'WaitingForGuardian',
  openedBy: { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' },
  openedAt: '2026-12-20T07:00:00Z',
  messages: [
    {
      id: 'm1',
      author: { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' },
      authorRole: 'Guardian',
      text: 'How can I help at home?',
      sentAt: '2026-12-20T07:00:00Z',
    },
    {
      id: 'm2',
      author: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: null },
      authorRole: 'Supervisor',
      text: 'Read together every day.',
      sentAt: '2026-12-21T08:30:00Z',
    },
  ],
};

export const riyadh: MyBranch = {
  id: 'ruh',
  code: 'RUH',
  nameAr: 'الرياض',
  nameEn: 'Riyadh',
  isActive: true,
  roles: [],
};

export const pageOf = <T>(...items: T[]): Page<T> => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
});

/** A screen with the API service mocked. English and untranslated keys unless `translations` are given. Test helper only. */
export async function render<T>(
  screen: Type<T>,
  options: {
    api: Partial<Record<keyof ConversationsApi, unknown>>;
    permissions?: string[];
    inputs?: Record<string, unknown>;
    language?: 'ar' | 'en';
    translations?: Translation;
    /** The active branch; Riyadh unless given. */
    branch?: MyBranch | null;
    providers?: Provider[];
  },
) {
  const language = options.language ?? 'en';
  const branch = options.branch === undefined ? riyadh : options.branch;
  TestBed.configureTestingModule({
    imports: [
      screen,
      TranslocoTestingModule.forRoot({
        langs: { [language]: options.translations ?? {} },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter([]),
      provideTheme(),
      { provide: ConversationsApi, useValue: options.api },
      {
        provide: AuthService,
        useValue: { hasPermission: (p: string) => (options.permissions ?? []).includes(p) },
      },
      {
        provide: BranchContextService,
        useValue: { activeBranch: signal(branch), activeBranchId: signal(branch?.id ?? null) },
      },
      {
        provide: EffectiveSettingsService,
        useValue: {
          timeZone: () => 'Asia/Riyadh',
          dateFormat: () => 'dd/MM/yyyy',
          calendar: () => 'gregorian',
        },
      },
      ...(options.providers ?? []),
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  const fixture = TestBed.createComponent(screen);
  for (const [name, value] of Object.entries(options.inputs ?? {})) {
    fixture.componentRef.setInput(name, value);
  }
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    el,
    settle,
    type: (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    },
    submit: async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    },
  };
}
