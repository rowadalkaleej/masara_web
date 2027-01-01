import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { AuthService, BranchContextService, LanguageService, NavBadgesService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { NEVER, Observable, of } from 'rxjs';
import { HomeApi } from '../data-access/home.api';
import { HomeData, HomePart } from '../data-access/models';
import { HP } from '../data-access/permissions';
import { HomePage } from './home-page';

const COORDINATOR = 'academic_coordinator';
const SUPERVISOR = 'special_education_supervisor';

/** Where these parts could not be read, and nothing is in the others. */
const nothingBut = (...failed: HomePart[]): HomeData => ({
  ...{ students: null, education: null, overview: null, children: [], parentItemsToAnswer: [] },
  ...{ activitiesToDo: [], unopenedReports: [], unopenedConversations: [], nextSessions: [] },
  ...{ waitingConversations: 0, reportsOfWhoLeft: [], overviewBranches: [], myStudents: [] },
  ...{ uncoveredCareTeams: [], appointmentsToDecide: [], mySections: [], myPendingObjectives: [] },
  ...{ careTeamStudents: { items: [], totalCount: 0 }, classAccommodations: [] },
  ...{ sessionStudents: 0, sessionsNeedingAction: { items: [], totalCount: 0 }, worthALook: [] },
  failed,
});

describe('the home page', () => {
  async function open(
    staff: () => Observable<HomeData>,
    { roles = [] as string[], held = [] as string[], fullNameEn = 'Mona' as string | null } = {},
  ) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { home: { greeting: 'Welcome, {{name}}' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: HomeApi, useValue: { staff, parent: () => NEVER, catalogWork: () => NEVER } },
        {
          provide: AuthService,
          useValue: {
            portal: () => 'staff',
            permissions: () => new Set(held),
            isAuthenticated: () => true,
            hasPermission: (p: string) => held.includes(p),
            user: () => ({ fullName: 'منى', fullNameEn }),
          },
        },
        {
          provide: BranchContextService,
          useValue: {
            branches: signal([]),
            activeBranch: signal(null),
            activeBranchId: signal(null),
            holdsRole: (keys: readonly string[]) => keys.some((k) => roles.includes(k)),
          },
        },
      ],
    });
    const badges = TestBed.inject(NavBadgesService);
    badges.set({ '/diagnosis': 3 });
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      ...{ el, badges, settle: () => fixture.whenStable() },
      failures: () => [...el.querySelectorAll('[role=alert]')].map((a) => a.textContent),
      subtitle: () => el.querySelector('app-page-header')!.textContent,
    };
  }

  it('has the name of the greeting as an element of its own, in the language of the name', async () => {
    const { el, settle } = await open(() => NEVER, { fullNameEn: null });
    await TestBed.inject(LanguageService).use('en');
    await settle();
    const title = el.querySelector('h1')!;
    expect(title.textContent.replace(/[\u2068\u2069]/g, '').trim()).toBe('Welcome, منى');
    expect(title.querySelector('[lang=ar]')!.textContent).toBe('\u2068منى\u2069');
  });

  it('draws grey lines until its tasks are read, and says to a screen reader that it loads', async () => {
    const { el } = await open(() => NEVER);
    const skeleton = el.querySelector('app-skeleton')!;
    expect(skeleton.querySelector('[role=status]')!.textContent).toBe('common.loading');
  });

  it('says in its title that there are no tasks only when all of them were read', async () => {
    let failed: HomePart[] = ['mySections'];
    const { el, subtitle, failures, settle } = await open(() => of(nothingBut(...failed)));
    expect(subtitle()).not.toContain('home.noTasks');
    expect(failures()).toEqual(['home.failed.tasks']);

    failed = [];
    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await settle();
    expect(subtitle()).toContain('home.noTasks');
    expect(failures()).toEqual([]);
    expect(el.textContent).toContain('home.empty.tasks');
  });

  it('does not say in its title how many tasks there are while some are not known', async () => {
    const objective = {
      ...{ objectiveId: 'o1', iepId: 'i1', performance: { ar: 'ي', en: null }, since: '' },
      ...{ state: 'Rejected' as const, rejectReason: null, rejectCode: null },
      student: { id: 's1', studentNumber: '1', fullNameAr: 'ط', fullNameEn: null },
    };
    const { el, subtitle } = await open(() =>
      of({ ...nothingBut('students'), myPendingObjectives: [objective] }),
    );
    expect(el.querySelectorAll('app-task-row')).toHaveLength(1);
    expect(subtitle()).not.toContain('home.tasksCount');
  });

  it('says which lines could not be read', async () => {
    const { failures } = await open(() => of(nothingBut('classAccommodations', 'sessionStudents')));
    expect(failures()).toEqual(['home.failed.accommodations', 'home.failed.mySessions']);
  });

  it.each([
    { roles: [COORDINATOR], shown: ['home.failed.specializations'] },
    { roles: [], shown: [] },
  ])('says that who has no specialization is not known, to $roles', async ({ roles, shown }) => {
    const { failures } = await open(() => of(nothingBut('education')), { roles });
    expect(failures()).toEqual(shown);
  });

  it('says it to a Supervisor too, whose page has no list of tasks when there are none', async () => {
    const { el, failures, settle } = await open(
      () => of(nothingBut('reportsOfWhoLeft', 'careTeamStudents')),
      { roles: [SUPERVISOR] },
    );
    await settle();
    expect(failures()).toEqual(['home.failed.tasks', 'common.loadFailed']);
    expect(el.textContent).not.toContain('home.empty.tasks');
  });

  it('reads everything again from the dashboard, and keeps the counts of the menu that are not known', async () => {
    let failed: HomePart[] = ['students', 'mySections'];
    const { el, badges, failures, settle } = await open(() => of(nothingBut(...failed)), {
      held: [HP.resultsApprove],
    });
    expect(badges.counts().get('/diagnosis')).toBe(3);
    expect(failures()).toEqual(['common.loadFailed', 'home.failed.tasks']);
    failed = [];
    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    await settle();
    expect(failures()).toEqual([]);
    expect(badges.counts().get('/diagnosis')).toBeUndefined();
  });
});
