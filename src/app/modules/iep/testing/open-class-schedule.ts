import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  LanguageCode,
  LanguageService,
  MyBranch,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { ScheduleWeek } from '../data-access/class-schedule-models';
import { IP } from '../data-access/permissions';
import { iepRoutes } from '../iep.routes';
import { week } from './schedule-data';

export const PAGE = '/iep/class-schedule';
export const SCHEDULE = '/api/v1/iep/branches/ruh/class-schedule';

const branch = (id: string, nameEn: string): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr: nameEn,
  nameEn,
  isActive: true,
  roles: [],
});

/** Every other text is its key alone. These have a value in the sentence, which the specs look for. */
const FORMS = ['one', 'two', 'few', 'many', 'other', 'zero'];
const SENTENCES: readonly (readonly [key: string, ...params: string[]])[] = [
  ['sessions.numberAlone', 'number'],
  ['sessions.week.dates', 'start', 'end'],
  ...FORMS.flatMap((form) =>
    [
      'sessionCount',
      'classSchedule.left',
      'classSchedule.teacherCount',
      'classSchedule.month.draft',
    ].map((key) => [`${key}.${form}`, 'n'] as const),
  ),
  ['classSchedule.approvedBy', 'name', 'at'],
  ['classSchedule.cell.session', 'service', 'student', 'day'],
  ['classSchedule.cell.also', 'label', 'more'],
  ['classSchedule.cell.place', 'student', 'day'],
  ['classSchedule.day.open', 'teacher', 'day', 'sessions'],
  ['classSchedule.day.minutesOf', 'minutes', 'length'],
  ['classSchedule.day.up', 'student'],
  ['classSchedule.day.down', 'student'],
  ['classSchedule.day.moved', 'student', 'n'],
  ['classSchedule.roomFull', 'room'],
  ['classSchedule.session.removed', 'service', 'student'],
  ['classSchedule.approve.message', 'sessions', 'teachers'],
  ['classSchedule.approve.left', 'sessions'],
  ['classSchedule.approve.problem', 'service', 'student', 'day'],
  ['classSchedule.planned', 'sessions'],
  ['classSchedule.remaining.progress', 'at', 'total'],
  ['classSchedule.remaining.now', 'student', 'service', 'at', 'total'],
  ['classSchedule.remaining.suggested', 'day'],
  ['classSchedule.month.open', 'start', 'end'],
  ['classSchedule.month.day', 'day', 'sessions'],
  ['classSchedule.changes.byAt', 'name', 'at'],
  ...['moved', 'movedIn', 'movedOut', 'room', 'priority', 'teacherChanged'].map(
    (key) => [`classSchedule.changes.${key}`, 'from', 'to'] as const,
  ),
  ...['placed', 'on', 'removed'].map((key) => [`classSchedule.changes.${key}`, 'day'] as const),
  ['classSchedule.changes.order', 'teacher', 'day'],
  ...['grouped', 'ungrouped'].map((key) => [`classSchedule.changes.${key}`, 'day'] as const),
  ['classSchedule.group.add', 'student', 'service'],
  ['classSchedule.group.remove', 'student', 'service'],
  ['group.with', 'names'],
  ['errors.sessions.day_off', 'name'],
  ['errors.sessions.room_full', 'room'],
];
const texts = Object.fromEntries(
  SENTENCES.map(([key, ...params]) => [
    `iep.${key}`,
    [`iep.${key}`, ...params.map((param) => `{{${param}}}`)].join(' '),
  ]),
);

@Component({ selector: 'app-stub', template: 'elsewhere' })
class Stub {}

/** The texts of an element one after the other, without the marks that keep a value in its place in the sentence. */
export function words(el: Element | null | undefined): string {
  const textsOf = (node: Node): string[] =>
    node.nodeType === Node.TEXT_NODE
      ? [node.textContent ?? '']
      : [...node.childNodes].flatMap(textsOf);
  return (el ? textsOf(el) : [])
    .join(' ')
    .replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const REFUSED = (status: number) => ({ status, statusText: 'Refused' });

export interface OpenOptions {
  url?: string;
  /** Null: the request for the week is left for the spec. */
  week?: ScheduleWeek | null;
  permissions?: readonly string[];
  hasBranch?: boolean;
  isActive?: boolean;
  language?: LanguageCode;
  translations?: Translation;
}

/** Opens the page as a Supervisor of Riyadh over a mocked API, with keys as texts unless `translations` are given. */
export async function openClassSchedule(options: OpenOptions = {}) {
  const { url = PAGE, hasBranch = true, isActive = true, language = 'en' } = options;
  const permissions = options.permissions ?? [IP.classSchedulesManage];
  document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.replaceChildren());
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [language]: options.translations ?? texts },
        translocoConfig: { availableLangs: [language], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'iep', children: iepRoutes },
          { path: 'forbidden', component: Stub },
          { path: 'education/scheduling-settings', component: Stub },
        ],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      // A dialog takes the focus once it has opened, which would be some time during a test.
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => true,
          permissions: () => new Set(),
          hasPermission: (p: string | readonly string[]) =>
            [p].flat().every((code) => permissions.includes(code)),
          hasPermissionAny: (p: readonly string[]) => p.some((c) => permissions.includes(c)),
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  localStorage.removeItem('masara.lang');
  const context = TestBed.inject(BranchContextService);
  context.replace({
    userId: 'u1',
    branches: [{ ...branch('ruh', 'Riyadh'), isActive }, branch('jed', 'Jeddah')],
    activeBranchId: hasBranch ? 'ruh' : null,
  });
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create();
  document.body.append(harness.fixture.nativeElement);
  const render = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
    }
  };
  await router.navigateByUrl(url);
  await render();
  const el = harness.fixture.nativeElement as HTMLElement;

  const click = async (target: Element | null | undefined) => {
    if (!target) throw new Error('There is nothing to click.');
    (target as HTMLElement).click();
    await render();
  };
  const dialog = () =>
    [...document.querySelectorAll<HTMLElement>('mat-dialog-container')].at(-1) ?? null;
  const buttonIn = (root: ParentNode, text: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => words(b).includes(text) || (b.getAttribute('aria-label') ?? '').includes(text),
    );
  const page = {
    http,
    el,
    router,
    render,
    context,
    click,
    dialog,
    buttonIn,
    button: (text: string) => buttonIn(el, text),
    /** The one request of this kind that waits for an answer. */
    asked: (method: string, path = ''): TestRequest => {
      const found = http
        .match((r) => r.method === method && r.url === `${SCHEDULE}${path}`)
        .filter((r) => !r.cancelled);
      if (found.length !== 1) throw new Error(`${found.length} requests: ${method} ${path}`);
      return found[0];
    },
    none: (method: string, path = '') =>
      http.expectNone((r) => r.method === method && r.url === `${SCHEDULE}${path}`),
    answer: async (method: string, path: string, body: object, status = 200) => {
      page.asked(method, path).flush(body, status === 200 ? undefined : REFUSED(status));
      await render();
    },
    session: (id: string) => el.querySelector<HTMLButtonElement>(`#session-${id}`),
    cell: (student: string, day: string) =>
      el.querySelector<HTMLButtonElement>(`#cell-${student}-${day}`),
    /** The rows of the table, by the text of their heads. */
    heads: () => [...el.querySelectorAll('tbody th')].map((th) => words(th)),
    toasts: () =>
      TestBed.inject(NotificationService)
        .notifications()
        .map((n) => n.messageKey),
    choose: async (id: string, text: string) => {
      await click(document.querySelector(`#${id}`));
      const option = [...document.querySelectorAll<HTMLElement>('mat-option')].find((o) =>
        words(o).includes(text),
      );
      await click(option);
    },
    /** A dialog is gone once its animation has ended. */
    dialogGone: async () => {
      for (let i = 0; i < 100 && dialog(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        await render();
      }
      if (dialog()) throw new Error('The dialog is still open.');
      await render();
    },
  };
  // The code of the page loads by itself.
  if (hasBranch && permissions.length && options.week !== null) {
    for (let i = 0; i < 300; i++) {
      const [asked] = http.match((r) => r.url === SCHEDULE);
      if (asked) {
        asked.flush(options.week ?? week);
        break;
      }
      if (router.url.includes('view=month')) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
      await render();
    }
    await render();
  }
  return page;
}
export type OpenedSchedule = Awaited<ReturnType<typeof openClassSchedule>>;
