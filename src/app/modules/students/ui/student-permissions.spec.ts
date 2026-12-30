import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PERMISSIONS, overMockedApi, signIn } from '../testing';
import { StudentPermissions } from './student-permissions';

describe('what the user may do with a student', () => {
  it('is nothing while no student is known, whatever they may do in the active branch', async () => {
    TestBed.configureTestingModule(overMockedApi());
    await signIn(['students.view']);
    const branchId = signal<string | null>(null);
    const permissions = TestBed.runInInjectionContext(() => new StudentPermissions(branchId));
    TestBed.tick();
    expect(permissions.has('students.view')).toBe(false);
    TestBed.inject(HttpTestingController).expectNone((r) => r.url === PERMISSIONS);
    branchId.set('ruh');
    expect(permissions.has('students.view')).toBe(true);
    expect(permissions.hasAny(['students.manage', 'other'])).toBe(false);
  });
});
