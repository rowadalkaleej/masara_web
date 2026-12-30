import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { ParentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ParentDetailsPage } from './parents';

const details = {
  parent: { fullName: 'خالد', fullNameEn: null, email: 'k@parents.test', person: {} },
  children: [],
} as unknown as ParentDetails;

describe('the page of a parent', () => {
  async function open() {
    const answers: Subject<ParentDetails>[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: BranchContextService, useValue: { activeBranchId: signal('b1') } },
        {
          provide: StudentsApi,
          useValue: {
            parent: () => {
              answers.push(new Subject());
              return answers.at(-1);
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ParentDetailsPage);
    fixture.componentRef.setInput('id', 'u1');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      loads: () => el.querySelector('app-skeleton [role=status]') !== null,
      fail: async (status: number) => {
        answers.at(-1)!.error({ status } as ApiError);
        await fixture.whenStable();
      },
      answer: async () => {
        answers.at(-1)!.next(details);
        await fixture.whenStable();
      },
      retry: async () => {
        el.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('says that it loads, and tries again after a failure', async () => {
    const page = await open();
    expect(page.loads()).toBe(true);

    await page.fail(500);
    expect(page.loads()).toBe(false);
    expect(page.el.querySelector('[role=alert]')!.textContent).toBe('common.loadFailed');

    await page.retry();
    expect(page.loads()).toBe(true);
    await page.answer();
    expect(page.loads()).toBe(false);
    expect(page.el.querySelector('h1')!.textContent.trim()).toBe('خالد');
  });

  it('says that there is no such parent', async () => {
    const page = await open();
    await page.fail(404);
    expect(page.el.textContent).toContain('students.parents.notFound');
    expect(page.el.querySelector('button')).toBeNull();
  });
});
