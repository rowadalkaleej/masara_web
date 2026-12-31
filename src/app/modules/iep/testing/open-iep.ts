import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  DEFINITION_TYPES,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { ConfirmOptions, ConfirmService } from '@shared';
import { HistoryItem, Iep, SetUpOptions } from '../data-access/models';
import { IepActivation } from '../data-access/activation-models';
import { SESSION_KINDS, WAITING_KINDS } from '../data-access/ending-models';
import { ENDS_BEFORE, LEFT_OUT, NEEDS_SOMEBODY } from '../data-access/next-models';
import { iepRoutes } from '../iep.routes';
import { ready } from './iep-data';

export const API = '/api/v1/iep';
export const IEP = `${API}/ieps/i1`;
export const SET_UP = `${IEP}/set-up`;
export const HISTORY = `${IEP}/history`;
export const ACTIVATION = `${IEP}/activation`;
export const TEAM = '/api/v1/diagnosis/students/s1/care-team';

/** The care team as Diagnosis answers it, to someone who may not change it. */
export const readOnlyTeam = {
  canAddAnyone: false,
  canAddMatching: false,
  canRemove: false,
  members: [] as object[],
  requiredSpecializations: [] as object[],
};

/** Every other text is its key alone. These have a value in the sentence, which the specs look for. */
const SENTENCES: readonly (readonly [key: string, ...params: string[]])[] = [
  ['progress.percent', 'percent'],
  ['reports.openedBy', 'names'],
  ['reports.titles.OnDemand', 'from', 'to'],
  ['reports.titles.Term', 'term', 'from', 'to'],
  ['reports.titles.Final', 'from', 'to'],
  ['reports.version', 'n'],
  ['report.versions.beforeReopening', 'date'],
  ['report.reopened.note', 'date'],
  ['report.information.title', 'n'],
  ['report.information.planned', 'date'],
  ['report.information.flags.NoImprovement', 'date'],
  ['report.information.flags.NoSession', 'date'],
  ['progress.average', 'percent'],
  ['overview.facts.of', 'n', 'total'],
  ['overview.numbers', 'decisions', 'looks'],
  ['overview.search.found.other', 'n'],
  ['overview.search.more.other', 'n'],
  ['progress.mastered', 'mastered', 'of'],
  ['progress.basedOn.other', 'n'],
  ['objectives.check.again', 'date'],
  ['review.since', 'date'],
  ['review.changeHint', 'kinds'],
  ['review.editHint', 'kinds'],
  ['review.about', 'kinds'],
  ['chart.changes.Target', 'value'],
  ['chart.changes.MasteryRule', 'value'],
  ['chart.changes.Baseline', 'value'],
  ['next.link', 'start', 'end'],
  ['ending.completesOn', 'date'],
  ['activation.needed', 'n'],
  ['activation.endOf', 'term'],
  ['activation.warnings.NoLongerEligible', 'outcome'],
  ['activation.warnings.UncoveredSpecialization', 'name'],
  ['services.remove.session.total', 'sessions'],
  ['sessions.number', 'number', 'total'],
  ['sessions.numberAlone', 'number'],
  ['sessions.week.dates', 'start', 'end'],
  ['sessions.undated.count', 'n', 'total'],
  ['errors.sessions.day_off', 'name'],
  ['errors.sessions.room_full', 'room'],
  ['errors.sessions.day_after_end', 'lastDay'],
  ['errors.sessions.room_busy', 'room'],
  ['record.openSince', 'at'],
  ['today.left.one', 'n'],
  ['today.left.other', 'n'],
  ['today.done', 'n'],
  ['group.with', 'names'],
  ['group.unsaved', 'names'],
  ['group.busy', 'names'],
  ['group.notTaken', 'work'],
  ['group.said', 'name', 'text'],
  ['mySessions.withoutDay', 'n'],
  ['mySessions.moreOnIep', 'n'],
  ['mySessions.sessions.other', 'n'],
  ['print.calendar.sessions', 'n'],
  ['errors.sessions.held_before_start', 'startDate'],
  ['record.ofAttempts', 'correct', 'attempts'],
  ['record.runningSince', 'at'],
  ['record.heldAfter', 'days'],
  ['record.plannedWas', 'day'],
  ['record.byAt', 'name', 'at'],
  ['record.responsible', 'name'],
  ['record.worked.other', 'n'],
  ['record.conflict.by', 'name'],
  ['record.moved.Draft', 'name'],
  ['record.moved.Incomplete', 'name'],
  ['record.moved.Complete', 'name'],
  ['record.said.undone', 'objective', 'result'],
  ['record.finish.signature', 'name'],
  ['sessions.held', 'held', 'total'],
  ['sessions.toDecide.by', 'day', 'name'],
  ['sessions.marks.substitute', 'name'],
  ['sessions.inPlaceOf', 'name'],
  ['record.substitute.holds', 'name', 'provider'],
  ['record.substitute.youHold', 'provider'],
  ['record.substitute.objectivesOf', 'name'],
  ['record.change.count', 'n'],
  ['record.changes.proposedBy', 'name', 'at'],
  ['record.changes.madeBy', 'name', 'at'],
  ['record.changes.decidedBy', 'name', 'at'],
  ['record.changes.past', 'n'],
  ...[
    ...[...NEEDS_SOMEBODY, ...ENDS_BEFORE, 'AgeRange', 'other'].map(
      (k) => `carriedOver.settle.${k}`,
    ),
    ...[...LEFT_OUT, 'other'].map((k) => `carriedOver.leftOut.${k}`),
    ...[...WAITING_KINDS, 'ObjectiveWithoutResponsible'].map((k) => `ending.unfinished.${k}`),
  ].map((key) => [key, 'name'] as const),
  ...['SessionChange', 'SessionFileRemoval', ...SESSION_KINDS].map(
    (k) => [`ending.unfinished.${k}`, 'name', 'number'] as const,
  ),
];
const texts = Object.fromEntries(
  SENTENCES.map(([key, ...params]) => [
    `iep.${key}`,
    [`iep.${key}`, ...params.map((param) => `{{${param}}}`)].join(' '),
  ]),
);

/** The answer to a save that somebody else was faster with. */
export const CONFLICT = [
  { code: 'common.concurrency_conflict' },
  { status: 409, statusText: 'Conflict' },
] as const;

/**
 * Opens a page of the module in English over a mocked API, with keys as texts, for someone with no permission: the API says what may be done. `confirms` answers the confirmations; what was asked is in `asked`.
 */
export async function openIep(url: string) {
  const confirms = { answer: true };
  const asked: ConfirmOptions[] = [];
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: texts },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideRouter([{ path: 'iep', children: iepRoutes }], withComponentInputBinding()),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      // A dialog takes the focus once it has opened, which would be some time during a test.
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
      { provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => true,
          hasBothPortals: () => false,
          permissions: () => new Set(),
          user: () => ({
            id: 'u1',
            fullName: 'سارة',
            fullNameEn: 'Sara',
            mustChangePassword: false,
          }),
          hasPermission: () => false,
          hasPermissionAny: () => false,
        },
      },
      {
        provide: ConfirmService,
        useValue: {
          ask: (options: ConfirmOptions) => (asked.push(options), Promise.resolve(confirms.answer)),
        },
      },
    ],
  });
  await TestBed.inject(LanguageService).use('en');
  // Kept for the user, not for the next spec.
  localStorage.removeItem('masara.lang');
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create();
  const render = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
    }
  };
  await router.navigateByUrl(url);
  await render();
  const el = harness.fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string, text: string, root: ParentNode = el) =>
    [...root.querySelectorAll<T>(selector)].find((e) => e.textContent!.includes(text));
  return {
    http,
    el,
    router,
    render,
    confirms,
    asked,
    button: (text: string, root?: ParentNode) => find<HTMLButtonElement>('button', text, root),
    link: (text: string, root?: ParentNode) => find<HTMLAnchorElement>('a', text, root),
    click: async (target: HTMLElement | null | undefined) => {
      target!.click();
      await render();
    },
    type: async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await render();
    },
  };
}

/** Opens the page of the IEP `i1` on its set-up, with what is offered there. */
export async function openSetUp(iep: Iep, options: SetUpOptions, url = '/iep/ieps/i1') {
  const page = await openIep(url);
  page.http.expectOne(IEP).flush(iep);
  await page.render();
  page.http.expectOne(SET_UP).flush(options);
  await page.render();
  return page;
}

/** Answers the request for the care team, which goes out once the code of its card has loaded. */
export async function answerTeam(
  page: Pick<Awaited<ReturnType<typeof openIep>>, 'http' | 'render'>,
  team: object = readOnlyTeam,
) {
  for (let i = 0; i < 300; i++) {
    const [asked] = page.http.match(TEAM);
    if (asked) {
      asked.flush(team);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
    await page.render();
  }
  await page.render();
}

/** Opens the page of the IEP `i1` as the plan itself, with its care team and history, and how a Draft stands. */
export async function openPlan(
  iep: Iep,
  history: HistoryItem[] = [],
  team: object = readOnlyTeam,
  activation: IepActivation = ready,
  query = '',
) {
  const page = await openIep(`/iep/ieps/i1${query}`);
  page.http.expectOne(IEP).flush(iep);
  await page.render();
  // The page of one that ended does not show the care team of today.
  if (!iep.ended) await answerTeam(page, team);
  if (iep.canActivate) page.http.expectOne(ACTIVATION).flush(activation);
  page.http
    .expectOne((r) => r.url === HISTORY)
    .flush({ items: history, page: 1, pageSize: 10, totalCount: history.length });
  await page.render();
  return page;
}
