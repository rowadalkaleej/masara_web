import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService, BranchContextService, MyBranch } from '@core';
import { of } from 'rxjs';
import { CONVERSATIONS_NAV_ITEMS } from './conversations.navigation';
import { ConversationsApi } from './data-access/conversations.api';
import { MySpecialEducationScope } from './data-access/models';
import { CP } from './data-access/permissions';

const branch = (id: string, ...systemKeys: string[]): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: systemKeys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
});

const supervisorOf = (...ids: string[]): MySpecialEducationScope => ({
  isHeadSupervisor: false,
  supervisorBranches: ids.map((id) => ({ id, code: id, nameAr: id, nameEn: id, isActive: true })),
});

describe('conversations navigation', () => {
  function setUp(options: {
    branches: MyBranch[];
    permissions: string[];
    isGuardian?: boolean;
    /** The first of the branches unless given. */
    activeBranchId?: string | null;
    scope?: MySpecialEducationScope;
  }) {
    const isGuardian = signal(options.isGuardian ?? false);
    const activeBranchId = signal(
      options.activeBranchId === undefined ? options.branches[0].id : options.activeBranchId,
    );
    const mySpecialEducationScope = vi.fn(() =>
      of(options.scope ?? { isHeadSupervisor: false, supervisorBranches: [] }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ConversationsApi, useValue: { mySpecialEducationScope } },
        {
          provide: AuthService,
          useValue: { hasPermission: (p: string) => options.permissions.includes(p), isGuardian },
        },
        {
          provide: BranchContextService,
          useValue: {
            branches: signal(options.branches),
            activeBranchId,
            activeBranch: () => options.branches.find((b) => b.id === activeBranchId()) ?? null,
          },
        },
      ],
    });
    const rules = TestBed.runInInjectionContext(() =>
      CONVERSATIONS_NAV_ITEMS.map((item) => ({ item, visible: item.visible!() })),
    );
    TestBed.tick();
    const shown = () =>
      rules
        .filter(
          ({ item, visible }) =>
            item.permissions!.every((p) => options.permissions.includes(p)) && visible(),
        )
        .map(({ item }) => item.route);
    return { shown, isGuardian, activeBranchId, mySpecialEducationScope };
  }

  it('shows a guardian their conversations only', () => {
    const { shown, mySpecialEducationScope } = setUp({
      branches: [branch('ruh', 'parent')],
      permissions: [CP.myChildrenView],
      isGuardian: true,
    });
    expect(shown()).toEqual(['/conversations']);
    expect(mySpecialEducationScope).not.toHaveBeenCalled();
  });

  it.each([
    ['in several branches', [branch('ruh', 'parent'), branch('jed', 'parent')]],
    ['in no active branch', []],
  ])('shows a guardian of children %s their conversations', (_, branches) => {
    const { shown, isGuardian } = setUp({
      branches,
      permissions: [CP.myChildrenView],
      isGuardian: true,
      activeBranchId: null,
    });
    expect(shown()).toEqual(['/conversations']);
    isGuardian.set(false);
    expect(shown()).toEqual([]);
  });

  it('shows a Supervisor the inbox in the branches they supervise, and hides it in others', () => {
    const { shown, activeBranchId } = setUp({
      branches: [branch('ruh'), branch('jed'), branch('dmm')],
      permissions: [CP.studentsView],
      scope: supervisorOf('ruh', 'jed'),
    });
    expect(shown()).toEqual(['/conversations/inbox']);
    activeBranchId.set('jed');
    expect(shown()).toEqual(['/conversations/inbox']);
    activeBranchId.set('dmm');
    expect(shown()).toEqual([]);
  });

  it('shows the Head Supervisor the inbox in any branch', () => {
    const { shown, activeBranchId } = setUp({
      branches: [branch('ruh'), branch('jed')],
      permissions: [CP.studentsView],
      scope: { isHeadSupervisor: true, supervisorBranches: [] },
    });
    activeBranchId.set('jed');
    expect(shown()).toEqual(['/conversations/inbox']);
  });

  it('shows the Organization Administrator the inbox of any branch', () => {
    const { shown, activeBranchId } = setUp({
      branches: [branch('ruh', 'company_admin'), branch('jed', 'company_admin')],
      permissions: [CP.myChildrenView, CP.studentsView],
    });
    expect(shown()).toEqual(['/conversations/inbox']);
    activeBranchId.set('jed');
    expect(shown()).toEqual(['/conversations/inbox']);
  });

  it.each(['branch_manager', 'academic_coordinator'])(
    'shows a %s the inbox of the branches where they hold the role, and hides it in others',
    (role) => {
      const { shown, activeBranchId } = setUp({
        branches: [branch('ruh', role), branch('jed', 'teacher')],
        permissions: [CP.studentsView],
      });
      expect(shown()).toEqual(['/conversations/inbox']);
      activeBranchId.set('jed');
      expect(shown()).toEqual([]);
    },
  );

  it('shows neither to the Platform Administrator, who holds every permission but reads no conversation', () => {
    const { shown } = setUp({
      branches: [branch('ruh', 'platform_admin')],
      permissions: [CP.myChildrenView, CP.studentsView],
    });
    expect(shown()).toEqual([]);
  });
});
