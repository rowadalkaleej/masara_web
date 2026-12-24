import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, isNavVisible } from '@core';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { P, SCHEDULING_PERMISSIONS } from './data-access/permissions';
import { educationRoutes } from './education.routes';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

const PAGE = '/education/scheduling-settings';

describe('branch scheduling settings route', () => {
  const [module] = educationRoutes;
  const reads = [P.calendarView, P.structureView, P.groupsView];

  it.each<[string, string[], boolean]>([
    // What both supervisor roles hold of this module (the API's SystemRoles).
    [
      'a Supervisor and a Head Supervisor',
      [...reads, P.branchCalendarManage, P.roomsManage, P.absencesManage],
      true,
    ],
    ['who may manage the calendar only', [...reads, P.branchCalendarManage], true],
    ['who may manage rooms only', [...reads, P.roomsManage], true],
    ['who may manage absences only', [...reads, P.absencesManage], true],
    [
      'a Branch Manager',
      [...reads, P.groupsManage, P.teachersManage, P.assignmentsView, P.assignmentsManage],
      false,
    ],
    ['a teacher', [...reads, P.assignmentsViewAssigned], false],
    [
      'an administrator, who holds everything but the three',
      Object.values(P).filter((p) => !(SCHEDULING_PERMISSIONS as readonly string[]).includes(p)),
      false,
    ],
    ['a guardian', ['students.my_children.view', 'identity.my_contact.update'], false],
  ])('%s', async (_, held, allowed) => {
    const viewer = {
      hasPermission: (p: string | readonly string[]) => [p].flat().every((c) => held.includes(c)),
      hasPermissionAny: (codes: readonly string[]) => codes.some((c) => held.includes(c)),
      isSupervisor: () => false,
    };
    // The guards of the module and of the page, without the screens behind them.
    const page = module.children!.find((r) => r.path === 'scheduling-settings')!;
    const guarded: Route = {
      path: 'education',
      canMatch: module.canMatch,
      children: [{ path: page.path, canMatch: page.canMatch, component: Stub }],
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([guarded, { path: 'forbidden', component: Stub }]),
        { provide: AuthService, useValue: viewer },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(PAGE);
    expect(TestBed.inject(Router).url).toBe(allowed ? PAGE : '/forbidden');

    const link = (module.data!['nav'] as ModuleNavGroup[])
      .find((g) => g.labelKey === 'education.nav.branch')!
      .links.find((l) => l.route === PAGE)!;
    expect(isNavVisible(link, viewer)).toBe(allowed);
  });
});
