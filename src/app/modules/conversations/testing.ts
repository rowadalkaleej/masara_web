import { Provider, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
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
import { vi } from 'vitest';
import { ConversationsApi } from './data-access/conversations.api';
import {
  ConversationAttachment,
  ConversationAuditEntry,
  ConversationDetails,
  ConversationItem,
  Page,
} from './data-access/models';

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

const untouched = { state: 'Normal' as const, editedAt: null, attachments: [] };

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
      ...untouched,
    },
    {
      id: 'm2',
      author: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: null },
      authorRole: 'Supervisor',
      text: 'Read together every day.',
      sentAt: '2026-12-21T08:30:00Z',
      ...untouched,
    },
  ],
  canHideMessages: false,
  canReadAudit: false,
};

export const photo: ConversationAttachment = {
  id: 'a1',
  fileName: 'homework.png',
  contentType: 'image/png',
  kind: 'Image',
  size: 1.5 * 1024 * 1024,
};
export const report: ConversationAttachment = {
  id: 'a2',
  fileName: 'report.pdf',
  contentType: 'application/pdf',
  kind: 'Pdf',
  size: 200 * 1024,
};

/** The first message edited by its author, then hidden by the Supervisor. */
export const auditEntries: ConversationAuditEntry[] = [
  {
    id: 'e1',
    messageId: 'm1',
    action: 'Edited',
    by: { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' },
    at: '2026-12-21T08:00:00Z',
    oldText: 'How can I help?',
    newText: 'How can I help at home?',
    fileNames: ['homework.png'],
    reason: null,
  },
  {
    id: 'e2',
    messageId: 'm1',
    action: 'Hidden',
    by: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: null },
    at: '2026-12-21T09:00:00Z',
    oldText: 'Rude words',
    newText: null,
    fileNames: [],
    reason: null,
  },
];

/** A file of a given size without its bytes. */
export function fileOf(name: string, type: string, size = 1024): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

/** jsdom has no object URLs: hands out blob:1, blob:2, ... */
export function stubObjectUrls() {
  let count = 0;
  const create = vi.fn((blob: Blob) => (blob ? `blob:${++count}` : ''));
  const revoke = vi.fn();
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  return { create, revoke };
}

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
    /** The signed-in user's id. */
    userId?: string;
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
      { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      { provide: ConversationsApi, useValue: options.api },
      {
        provide: AuthService,
        useValue: {
          hasPermission: (p: string) => (options.permissions ?? []).includes(p),
          user: () => (options.userId ? { id: options.userId } : null),
        },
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
    /** Chooses files in the form's file picker. */
    pick: async (...files: File[]) => {
      const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: files, configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle();
    },
    /** Presses the button (or link) with this text or accessible name, within `scope`. */
    press: async (label: string, scope: ParentNode = el) => {
      const button = buttonIn(scope, label);
      if (!button) throw new Error(`No button "${label}"`);
      button.click();
      await settle();
    },
    submit: async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    },
  };
}

/** The text an element is described by (`aria-describedby`). */
export function descriptionOf(element: HTMLElement): string | undefined {
  return document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent;
}

/** The button or link with this text or accessible name. */
export function buttonIn(scope: ParentNode, label: string): HTMLElement | undefined {
  return [...scope.querySelectorAll<HTMLElement>('button, a')].find(
    (b) => b.textContent!.trim() === label || b.getAttribute('aria-label') === label,
  );
}
