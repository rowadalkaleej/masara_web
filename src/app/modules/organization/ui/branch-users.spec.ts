import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LanguageService, provideTheme } from '@core';
import { Subject } from 'rxjs';
import { BranchUser, Page } from '../data-access/models';
import { OrganizationApi } from '../data-access/organization.api';
import { BranchUsers } from './branch-users';

const none: Page<BranchUser> = { items: [], page: 1, pageSize: 10, totalCount: 0 };

describe('the users of a branch', () => {
  async function open() {
    const answers: Subject<Page<BranchUser>>[] = [];
    const sorts: (string | undefined)[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: {}, en: {} },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTheme(),
        {
          provide: OrganizationApi,
          useValue: {
            branchUsers: (_: string, query: { sort?: string }) => {
              sorts.push(query.sort);
              const answer = new Subject<Page<BranchUser>>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BranchUsers);
    fixture.componentRef.setInput('branchId', 'b1');
    await fixture.whenStable();
    return {
      el: fixture.nativeElement as HTMLElement,
      answers,
      sorts,
      settle: () => fixture.whenStable(),
    };
  }

  it('load, and only then there are none', async () => {
    const { el, answers, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('organization.details.noUsers');
    answers[0].next(none);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('organization.details.noUsers');
  });

  it('are sorted by the name that is shown', async () => {
    const { sorts, settle } = await open();
    void TestBed.inject(LanguageService).use('en');
    await settle();
    void TestBed.inject(LanguageService).use('ar');
    await settle();
    expect(sorts.slice(-2)).toEqual(['nameEn', 'name']);
  });

  it('could not be read, and are asked for again', async () => {
    const { el, answers, settle } = await open();
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.textContent).not.toContain('organization.details.noUsers');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    expect(answers).toHaveLength(2);
  });
});
