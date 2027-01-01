import { HttpTestingController } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, Subject, of } from 'rxjs';
import { GuardianItem } from '../data-access/models';
import { UNAVAILABLE, overMockedApi, tryToCloseAndSettle } from '../testing';
import { GuardianDialog, GuardianDialogData, GuardianDraft } from './guardian-dialog';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';

const LISTS = '/api/v1/students/lists';
const entry = (id: string, nameEn: string) => ({ id, nameAr: id, nameEn });
/** What the lists offer, and what they no longer do: only the names of those can be asked for. */
const saudi = { ...entry('n1', 'Saudi'), code: 'SA' };
const university = { ...entry('l1', 'University'), code: 'UNI' };
const FORMER = [entry('n2', 'Former nationality'), entry('l2', 'Former level')];

interface Recorded {
  nationalityId: string | null;
  educationLevelId: string | null;
  idIssueDate?: string | null;
  idExpiryDate?: string | null;
}

const guardian = (person: Recorded) =>
  ({
    ...{ userId: 'g1', relation: 'Father', kinshipDegree: 1, hasAccess: true, isAlive: true },
    parent: {
      ...{ id: 'g1', fullName: 'Khalid', email: 'khalid@school.test', phone: '+966551234567' },
      person: { firstNameAr: 'خالد', familyNameAr: 'الحربي', address: {}, ...person },
    },
  }) as unknown as GuardianItem;

describe('the dialog of a guardian', () => {
  /** The lists that these addresses give cannot be read the first time. */
  async function open(
    person: Recorded,
    failing: string[] = [],
    answered: Observable<unknown> = of(null),
  ) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { students: { fields: { inactiveEntry: '{{name}} (inactive)' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        ...overMockedApi().providers,
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    await TestBed.inject(LanguageService).use('en');
    const http = TestBed.inject(HttpTestingController);
    const saved: GuardianDraft[] = [];
    const data: GuardianDialogData = {
      branchId: 'ruh',
      guardian: guardian(person),
      linkedUserIds: [],
      save: (draft) => {
        saved.push(draft);
        return answered;
      },
    };
    TestBed.inject(MatDialog).open(GuardianDialog, { data });
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    /** Answers the one request for the list. */
    const answer = async (list: string, entries: object[], fails = false) => {
      const request = http.expectOne(`${LISTS}/${list}`);
      if (fails) request.flush(null, UNAVAILABLE);
      else request.flush(entries);
      await settle();
    };
    await answer('nationalities', [saudi], failing.includes('nationalities'));
    await answer('education-levels', [university], failing.includes('education-levels'));
    const words = (e: Element) => e.textContent.replace(/\s+/g, ' ').trim();
    const field = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
    const listOf = async (id: string) => {
      field(id).click();
      await settle();
      return [...document.querySelectorAll<HTMLElement>('mat-option')];
    };
    return {
      ...{ http, settle, saved, answer },
      title: () => words(document.querySelector('[mat-dialog-title]')!),
      retry: (id: string) =>
        field(id)
          .closest('app-form-field')!
          .querySelector<HTMLButtonElement>('button[aria-label="common.retry"]'),
      shows: (id: string) => words(field(id)),
      choose: async (id: string, option: string) => {
        (await listOf(id)).find((o) => words(o) === option)!.click();
        await settle();
      },
      optionsOf: async (id: string) => {
        const options = (await listOf(id)).map(words);
        document.querySelector<HTMLElement>('.cdk-overlay-transparent-backdrop')!.click();
        await settle();
        return options;
      },
      day: (id: string) => (field(id) as HTMLInputElement).value,
      type: async (id: string, text: string) => {
        (field(id) as HTMLInputElement).value = text;
        field(id).dispatchEvent(new Event('input'));
        await settle();
      },
      errorOf: (id: string) =>
        field(id).closest('app-form-field')!.querySelector('[role=alert]')?.textContent.trim(),
      submit: async () => {
        document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
        await settle();
      },
    };
  }

  it('says in its title whom it is about', async () => {
    const { title } = await open({ nationalityId: null, educationLevelId: null });
    expect(title()).toBe('students.guardians.edit · Khalid');
  });

  it('keeps an inactive nationality and education level, and offers no other inactive one', async () => {
    const { http, settle, saved, shows, optionsOf, submit } = await open({
      nationalityId: 'n2',
      educationLevelId: 'l2',
    });
    const names = http.expectOne((r) => r.url === `${LISTS}/names`);
    expect(names.request.params.getAll('ids')).toEqual(['n2', 'l2']);
    names.flush(FORMER);
    await settle();
    expect(shows('parent-nationality')).toBe('Former nationality (inactive)');
    expect(shows('parent-education')).toBe('Former level (inactive)');
    expect(await optionsOf('parent-nationality')).toEqual([
      ...['—', 'Saudi', 'Former nationality (inactive)'],
    ]);
    expect(await optionsOf('parent-education')).toEqual([
      ...['—', 'University', 'Former level (inactive)'],
    ]);
    await submit();
    expect(saved[0].parent!.person).toMatchObject({ nationalityId: 'n2', educationLevelId: 'l2' });
  });

  it('gives back an inactive entry after another one was chosen', async () => {
    const { http, settle, saved, shows, choose, submit } = await open({
      nationalityId: 'n2',
      educationLevelId: null,
    });
    http.expectOne((r) => r.url === `${LISTS}/names`).flush([FORMER[0]]);
    await settle();
    await choose('parent-nationality', 'Saudi');
    expect(shows('parent-nationality')).toBe('Saudi');
    await choose('parent-nationality', 'Former nationality (inactive)');
    await submit();
    expect(saved[0].parent!.person).toMatchObject({ nationalityId: 'n2', educationLevelId: null });
  });

  it('says that the name of an inactive entry could not be read, and keeps the entry', async () => {
    const { http, settle, saved, shows, submit } = await open({
      nationalityId: 'n1',
      educationLevelId: 'l2',
    });
    http.expectOne((r) => r.url === `${LISTS}/names`).flush(null, UNAVAILABLE);
    await settle();
    expect(shows('parent-nationality')).toBe('Saudi');
    expect(shows('parent-education')).toBe('audit.nameUnavailable (inactive)');
    await submit();
    expect(saved[0].parent!.person).toMatchObject({ nationalityId: 'n1', educationLevelId: 'l2' });
  });

  it('marks nothing and asks for no name when what is recorded is active', async () => {
    const { http, optionsOf } = await open({ nationalityId: 'n1', educationLevelId: null });
    http.expectNone((r) => r.url === `${LISTS}/names`);
    expect(await optionsOf('parent-nationality')).toEqual(['—', 'Saudi']);
    expect(await optionsOf('parent-education')).toEqual(['—', 'University']);
  });

  it.each([
    ['parent-nationality', 'nationalities', saudi, 'Saudi'],
    ['parent-education', 'education-levels', university, 'University'],
  ])(
    'says that the list of %s could not be read, and reads it again',
    async (id, list, entry, name) => {
      const recorded = { nationalityId: 'n1', educationLevelId: 'l1' };
      const { answer, settle, shows, retry, optionsOf } = await open(recorded, [list]);
      expect(shows(id)).toBe('common.loadFailed');
      retry(id)!.click();
      await settle();
      await answer(list, [entry]);
      expect(shows(id)).toBe(name);
      expect(retry(id)).toBeNull();
      expect(await optionsOf(id)).toEqual(['—', name]);
    },
  );

  it('stays open while it is saved, and can be closed again after a refusal', async () => {
    const answer = new Subject<unknown>();
    const recorded = { nationalityId: 'n1', educationLevelId: 'l1' };
    const { saved, submit, settle } = await open(recorded, [], answer);
    const dialog = () => document.querySelector('app-guardian-dialog');
    await submit();
    expect(saved).toHaveLength(1);
    await tryToCloseAndSettle();
    expect(dialog()).not.toBeNull();

    answer.error({ status: 409, code: 'common.concurrency_conflict' });
    await settle();
    await tryToCloseAndSettle();
    expect(dialog()).toBeNull();
  });

  it('keeps what is recorded when the lists could not be read', async () => {
    const recorded = { nationalityId: 'n1', educationLevelId: 'l1' };
    const { saved, submit } = await open(recorded, ['nationalities', 'education-levels']);
    await submit();
    expect(saved[0].parent!.person).toMatchObject(recorded);
  });

  it('can take off the nationality and the education level', async () => {
    const { choose, saved, submit } = await open({ nationalityId: 'n1', educationLevelId: 'l1' });
    await choose('parent-nationality', '—');
    await choose('parent-education', '—');
    await submit();
    expect(saved[0].parent!.person).toMatchObject({ nationalityId: null, educationLevelId: null });
  });

  it('is sent once, and keeps the focus on "Save" when it is refused', async () => {
    const answer = new Subject<unknown>();
    const { settle, saved } = await open(
      { nationalityId: 'n1', educationLevelId: 'l1' },
      [],
      answer,
    );
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')];
    const [cancel, save] = buttons;
    save.focus();
    save.click();
    await settle();
    expectFocusWaitsOn('common.save');
    save.click();
    cancel.click();
    await settle();
    expect(saved).toHaveLength(1);
    expectFocusOn('common.save');
    answer.error({ status: 503, code: 'unexpected' });
    await settle();
    expect(canBePressed(expectFocusOn('common.save'))).toBe(true);
  });

  const dated = {
    ...{ nationalityId: 'n1', educationLevelId: 'l1' },
    ...{ idIssueDate: '2020-03-01', idExpiryDate: '2030-02-28' },
  };

  it('shows the issue and the expiry date of the ID, and keeps them when it is saved', async () => {
    const { day, saved, submit } = await open(dated);
    expect(day('parent-idIssueDate')).toBe('01/03/2020');
    expect(day('parent-idExpiryDate')).toBe('28/02/2030');
    await submit();
    expect(saved[0].parent!.person).toMatchObject({
      ...{ idIssueDate: '2020-03-01', idExpiryDate: '2030-02-28' },
    });
  });

  it('sends the dates that are typed, and nothing for one that is cleared', async () => {
    const { type, saved, submit } = await open(dated);
    await type('parent-idIssueDate', '2021-04-02');
    await type('parent-idExpiryDate', '');
    await submit();
    expect(saved[0].parent!.person).toMatchObject({
      ...{ idIssueDate: '2021-04-02', idExpiryDate: null },
    });
  });

  it('refuses at the field an ID that expires before it was issued', async () => {
    const { type, errorOf, saved, submit } = await open(dated);
    await type('parent-idExpiryDate', '2020-02-29');
    await submit();
    expect(saved).toEqual([]);
    expect(errorOf('parent-idExpiryDate')).toBe('validation.date_min');

    // The day itself will do, as for the API.
    await type('parent-idIssueDate', '2020-02-29');
    expect(errorOf('parent-idExpiryDate')).toBeUndefined();
    await submit();
    expect(saved[0].parent!.person).toMatchObject({
      ...{ idIssueDate: '2020-02-29', idExpiryDate: '2020-02-29' },
    });
  });
});
