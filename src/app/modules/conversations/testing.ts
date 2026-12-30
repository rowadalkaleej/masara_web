import { DestroyRef, Provider, Type, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Navigation, Router, provideRouter } from '@angular/router';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  EffectiveSettingsService,
  LanguageService,
  MyBranch,
  provideTheme,
} from '@core';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { ConversationsApi } from './data-access/conversations.api';
import { LiveConnection, LiveProblem } from './data-access/live-connection';
import { LiveEvent } from './data-access/live-events';
import {
  ActivityOffer,
  ConversationAttachment,
  ConversationAuditEntry,
  ConversationDetails,
  ConversationItem,
  ConversationLine,
  ConversationMember,
  DoneMark,
  Page,
  ReportLine,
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

const ahmed = { userId: 'u1', fullName: 'أحمد علي', fullNameEn: 'Ahmed Ali' };

export const conversation: ConversationDetails = {
  id: 'c1',
  kind: 'Question',
  student,
  branchId: 'ruh',
  title: 'Homework help',
  status: 'WaitingForGuardian',
  openedBy: ahmed,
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
  canWrite: true,
  canHideMessages: false,
  canReadAudit: false,
  canManageMembers: false,
  canActOnHistory: false,
  isHidden: false,
  members: null,
  lines: [],
};

/** A care team member who may only read, added by the Supervisor between the two messages. */
export const omar: ConversationMember = {
  user: { userId: 'u5', fullName: 'عمر علي', fullNameEn: 'Omar Ali' },
  permission: 'Read',
  addedBy: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: 'Sara Khaled' },
  addedAt: '2026-12-20T09:00:00Z',
  hasAccess: true,
};
export const omarAdded: ConversationLine = {
  id: 'l1',
  kind: 'MemberAdded',
  person: omar.user,
  by: omar.addedBy,
  at: omar.addedAt,
};
export const omarRemoved: ConversationLine = {
  ...omarAdded,
  id: 'l2',
  kind: 'MemberRemoved',
  at: '2026-12-22T09:00:00Z',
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

/** A guardian did it, with a note and a photo. */
export const doneByAhmed: DoneMark = {
  id: 'd1',
  by: ahmed,
  at: '2026-12-22T09:00:00Z',
  note: 'He did it twice',
  photo,
};

/** Without a message. The first activity is done and is written in both languages; the second is not, has a date, and is
 * written in Arabic only. */
export const activityRequest: ConversationDetails = {
  ...conversation,
  kind: 'ActivityRequest',
  title: 'This week',
  openedBy: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: 'Sara Khaled' },
  messages: [],
  lines: [
    {
      id: 'd1-done',
      kind: 'ActivityDone',
      by: doneByAhmed.by,
      at: doneByAhmed.at,
      activity: {
        activityId: 'a1',
        objective: { ar: 'ينظر إلى الناس', en: 'Looks at people' },
        note: doneByAhmed.note,
        photo,
      },
    },
  ],
  activityRequest: {
    canMark: true,
    isIepEnded: false,
    activities: [
      {
        id: 'a1',
        objectiveId: 'o1',
        objective: { ar: 'ينظر إلى الناس', en: 'Looks at people' },
        instruction: { ar: 'انظروا إليه', en: 'Look at him' },
        dueOn: null,
        done: doneByAhmed,
      },
      {
        id: 'a2',
        objectiveId: 'o2',
        objective: { ar: 'يسمي الأشياء', en: null },
        instruction: { ar: 'سموا الأشياء على العشاء', en: null },
        dueOn: '2026-12-30',
        done: null,
      },
    ],
  },
};

/** About a published progress report. */
export const reportDiscussion: ConversationDetails = {
  ...conversation,
  kind: 'ReportDiscussion',
  title: 'تقرير التقدم · Progress report 2026-03-15 – 2026-06-15',
  reportDiscussion: {
    reportId: 'r1',
    firstDay: '2026-03-15',
    lastDay: '2026-06-15',
    isWithdrawn: false,
  },
};

/** The same once the report was withdrawn. */
export const withdrawnDiscussion: ConversationDetails = {
  ...reportDiscussion,
  status: 'Closed',
  canWrite: false,
  canClose: false,
  reportDiscussion: { ...reportDiscussion.reportDiscussion!, isWithdrawn: true },
};

/** A guardian asked for a progress report, without a note. */
export const reportRequest: ConversationDetails = {
  ...conversation,
  kind: 'ReportRequest',
  title: 'طلب تقرير · Report request · 2026-12-20',
  status: 'WaitingForSupervisor',
  messages: [],
};
/** The Supervisor answered it with a report. */
export const linkedReport: ReportLine = {
  id: 'k1-linked',
  kind: 'ReportLinked',
  person: null,
  by: { userId: 'u2', fullName: 'سارة خالد', fullNameEn: 'Sara Khaled' },
  at: '2026-12-22T09:00:00Z',
  report: { reportId: 'r1', firstDay: '2026-03-15', lastDay: '2026-06-15', isWithdrawn: false },
};
export const withdrawnReport: ReportLine = {
  ...linkedReport,
  report: { ...linkedReport.report, isWithdrawn: true },
};

/** One activity of the family role, and one that the catalog suggests. */
export const activityOffer: ActivityOffer = {
  iepId: 'i1',
  student,
  today: '2026-12-27',
  activities: [
    {
      sourceId: 'p1',
      isSuggested: false,
      objectiveId: 'o2',
      objective: { ar: 'يسمي الأشياء', en: 'Names things' },
      instruction: { ar: 'سموا الأشياء على العشاء', en: 'Name things at dinner' },
    },
    {
      sourceId: 'o1',
      isSuggested: true,
      objectiveId: 'o1',
      objective: { ar: 'ينظر إلى الناس', en: 'Looks at people' },
      instruction: { ar: null, en: 'Look at him' },
    },
  ],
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

/** The Head Supervisor moved the conversation to another student, and then hid it. */
export const otherStudent = { id: 's2', fullNameAr: 'يوسف أحمد', fullNameEn: 'Yousef Ahmed' };
const hind = { userId: 'head', fullName: 'هند سالم', fullNameEn: 'Hind Salem' };
const history = { messageId: null, by: hind, oldText: '', newText: null, fileNames: [] };
export const historyEntries: ConversationAuditEntry[] = [
  {
    ...history,
    id: 'e5',
    action: 'ConversationMoved',
    at: '2026-12-22T08:00:00Z',
    reason: 'Opened on the wrong child',
    fromStudent: student,
    toStudent: otherStudent,
  },
  {
    ...history,
    id: 'e6',
    action: 'ConversationHidden',
    at: '2026-12-22T09:00:00Z',
    reason: 'Written by mistake',
  },
];

/** A Supervisor took a report out of the conversation. */
export const removedReportEntry: ConversationAuditEntry = {
  ...history,
  id: 'e7',
  action: 'ReportRemoved',
  at: '2026-12-22T10:00:00Z',
  reason: null,
  report: { reportId: 'r1', firstDay: '2026-03-15', lastDay: '2026-06-15' },
};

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

/** The live connection as the screens see it: a test sends its events and says what is wrong with it. */
export function fakeLive() {
  const told = new Subject<LiveEvent>();
  return {
    send: (event: LiveEvent) => told.next(event),
    isUsed: () => told.observed,
    problem: signal<LiveProblem | null>(null),
    resume: vi.fn(),
    events: (destroyRef: DestroyRef) => told.pipe(takeUntilDestroyed(destroyRef)),
  };
}

/** jsdom lays nothing out: a test says which element is on the screen. */
class FakeIntersectionObserver {
  static readonly open = new Set<FakeIntersectionObserver>();
  readonly elements = new Set<Element>();
  constructor(readonly callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {}
  observe(element: Element): void {
    this.elements.add(element);
    FakeIntersectionObserver.open.add(this);
  }
  disconnect(): void {
    FakeIntersectionObserver.open.delete(this);
  }
}

/** How many elements are being watched for coming on the screen. */
export const watchedElements = (): number =>
  [...FakeIntersectionObserver.open].reduce((sum, { elements }) => sum + elements.size, 0);

/** The element comes on the screen with this part of it, or leaves it (0). Its `height` is on a screen of 600 px. */
export function intersect(element: Element, ratio: number, height = 100): void {
  for (const observer of [...FakeIntersectionObserver.open]) {
    if (!observer.elements.has(element)) continue;
    observer.callback([
      {
        target: element,
        isIntersecting: ratio > 0,
        intersectionRatio: ratio,
        intersectionRect: { height: ratio * height } as DOMRectReadOnly,
        rootBounds: { height: 600 } as DOMRectReadOnly,
      },
    ]);
  }
}

/** A screen with the API service mocked. English and untranslated keys unless `translations` are given. Test helper only. */
export async function render<T>(
  screen: Type<T>,
  options: {
    api: Partial<Record<keyof ConversationsApi, unknown>>;
    permissions?: string[];
    /** System roles held in the branches of the reader. */
    roles?: string[];
    isGuardian?: boolean;
    /** Works in the school too, beside being a guardian. */
    hasBothPortals?: boolean;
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
  const live = fakeLive();
  FakeIntersectionObserver.open.clear();
  Object.assign(globalThis, { IntersectionObserver: FakeIntersectionObserver });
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
      {
        provide: ConversationsApi,
        useValue: { typing: () => of(undefined), read: () => of(undefined), ...options.api },
      },
      { provide: LiveConnection, useValue: live },
      {
        provide: AuthService,
        useValue: {
          hasPermission: (p: string) => (options.permissions ?? []).includes(p),
          isGuardian: () => options.isGuardian ?? false,
          hasBothPortals: () => options.hasBothPortals ?? false,
          portal: () => (options.isGuardian ? 'guardian' : 'staff'),
          user: () => (options.userId ? { id: options.userId } : null),
        },
      },
      {
        provide: BranchContextService,
        useValue: {
          branches: signal(branch ? [branch] : []),
          activeBranch: signal(branch),
          activeBranchId: signal(branch?.id ?? null),
          holdsRole: (keys: readonly string[]) =>
            (options.roles ?? []).some((r) => keys.includes(r)),
        },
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
    live,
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

/** From now on the page has one of the app before it. */
export function openedFromAnotherPage(): void {
  const value = signal({ previousNavigation: {} } as Navigation);
  Object.defineProperty(TestBed.inject(Router), 'lastSuccessfulNavigation', { value });
}

/** The text an element is described by (`aria-describedby`). */
export function descriptionOf(element: HTMLElement): string | undefined {
  return document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent;
}

/** The pages above this one, as its header names them. */
export const pagesAbove = (el: Element) =>
  [...el.querySelectorAll('app-page-header nav a')].map((a) => [
    a.textContent!.trim(),
    a.getAttribute('href'),
  ]);

/** The button or link with this text or accessible name. */
export function buttonIn(scope: ParentNode, label: string): HTMLElement | undefined {
  return [...scope.querySelectorAll<HTMLElement>('button, a')].find(
    (b) => b.textContent!.trim() === label || b.getAttribute('aria-label') === label,
  );
}
