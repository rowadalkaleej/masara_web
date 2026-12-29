import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SpecialEducationScopeService } from '@core';
import { CONVERSATIONS_STUDENT_LINKS } from './conversations.extensions';

describe('"New conversation" on the student file', () => {
  const [link] = CONVERSATIONS_STUDENT_LINKS;

  it('opens the page for that student', () => {
    expect(link.route('s1')).toBe('/conversations/new');
    expect(link.queryParams!('s1')).toEqual({ studentId: 's1' });
  });

  it.each([
    ['a Supervisor of the branch', false, ['b1'], true],
    ['a Supervisor of another branch', false, ['b2'], false],
    ['the Head Supervisor', true, [], true],
    ['anybody else', false, [], false],
  ])('is there for %s: %#', (_, isHeadSupervisor, branches, isThere) => {
    const scope = signal({ isHeadSupervisor, supervisorBranches: branches.map((id) => ({ id })) });
    TestBed.configureTestingModule({
      providers: [{ provide: SpecialEducationScopeService, useValue: { scope } }],
    });
    const student = signal<{ id: string; branchId: string } | null>(null);
    const visible = TestBed.runInInjectionContext(() => link.visible(student));
    expect(visible()).toBe(false);
    student.set({ id: 's1', branchId: 'b1' });
    expect(visible()).toBe(isThere);
  });
});
