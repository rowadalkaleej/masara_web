import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HomeTask, summarizeTasks } from '../data-access/tasks';
import { TaskRow } from './task-row';

describe('a row of what needs action', () => {
  async function open(task: HomeTask) {
    TestBed.configureTestingModule({
      imports: [
        TaskRow,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([]), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
    });
    await TestBed.inject(LanguageService).use('en');
    const fixture = TestBed.createComponent(TaskRow);
    fixture.componentRef.setInput('task', task);
    fixture.componentRef.setInput('compact', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const names = (place: string) =>
      [...el.querySelectorAll<HTMLElement>(`${place} bdi`)].map((n) => [n.textContent, n.lang]);
    return { el, names };
  }
  const waits = (name: string): HomeTask => ({
    ...{ kind: 'decideAppointment', about: { ar: name, en: name }, due: null, count: 1 },
    ...{ detail: { ar: 'الرياض', en: 'الرياض' }, tone: 'gold', link: ['/'] },
  });

  it('marks each of two names by itself, and has both plainly in the name of its link', async () => {
    const [row] = summarizeTasks([waits('هدى'), waits('Omar'), waits('Sara')]);
    const { el, names } = await open(row);
    expect(names('.about')).toEqual([
      ['هدى', 'ar'],
      ['Omar', ''],
    ]);
    expect(el.querySelector('.about')!.textContent).toBe('· هدى, Omar +1');
    expect(el.querySelector('a')!.getAttribute('aria-label')).toBe(
      'home.tasks.decideAppointment هدى, Omar +1',
    );
  });

  it('marks the name in the line under the title', async () => {
    const { names } = await open(waits('Omar'));
    expect(names('.detail')).toEqual([['الرياض', 'ar']]);
  });
});
