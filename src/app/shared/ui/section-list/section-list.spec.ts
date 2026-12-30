import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { SectionList, SectionTitle } from './section-list';

@Component({
  selector: 'app-inner-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionTitle],
  template: `<h2 appSectionTitle="Goals">Goals of the year</h2>`,
})
class InnerCard {}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InnerCard, SectionList, SectionTitle],
  template: `
    <app-section-list>
      <h2 appSectionTitle="About">About</h2>
      @if (hasReports()) {
        <h2 appSectionTitle="Reports">Reports</h2>
      }
      <app-inner-card />
      <h2 appSectionTitle="History">History</h2>
    </app-section-list>
  `,
})
class Host {
  readonly hasReports = signal(false);
}

async function open() {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
  });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const entries = () => [...el.querySelectorAll<HTMLButtonElement>('nav button')];
  const current = () =>
    entries()
      .filter((b) => b.getAttribute('aria-current') === 'true')
      .map((b) => b.textContent!.trim());
  return {
    fixture,
    el,
    entries,
    current,
    names: () => entries().map((b) => b.textContent!.trim()),
  };
}

describe('the list of the sections of a page', () => {
  it('names them in the order of the page, also those of cards inside it and those that come later', async () => {
    const { fixture, names } = await open();
    expect(names()).toEqual(['About', 'Goals', 'History']);

    fixture.componentInstance.hasReports.set(true);
    await fixture.whenStable();
    expect(names()).toEqual(['About', 'Reports', 'Goals', 'History']);

    fixture.componentInstance.hasReports.set(false);
    await fixture.whenStable();
    expect(names()).toEqual(['About', 'Goals', 'History']);
  });

  it('jumps to a section, and the keyboard goes on from there', async () => {
    const { el, entries } = await open();
    const goals = el.querySelector('app-inner-card h2')!;
    const scrolled: Element[] = [];
    goals.scrollIntoView = () => void scrolled.push(goals);
    entries()[1].click();
    expect(document.activeElement).toBe(goals);
    expect(scrolled).toEqual([goals]);
  });

  describe('marks the section that is read', () => {
    /** The titles stand 500 px apart on a page of 2,000 px, in a window of 600 px. */
    async function openLong() {
      const page = await open();
      let scrolled = 0;
      const { fixture, el } = page;
      el.querySelectorAll('h2').forEach((title, i) => {
        title.getBoundingClientRect = () => ({ top: 100 + 500 * i - scrolled }) as DOMRect;
      });
      vi.stubGlobal('innerHeight', 600);
      vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(1300);
      const scrollTo = async (y: number) => {
        scrolled = y;
        vi.stubGlobal('scrollY', y);
        document.dispatchEvent(new Event('scroll'));
        await fixture.whenStable();
      };
      return { ...page, scrollTo };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('while the page is scrolled, up to the last one at its end', async () => {
      const { scrollTo, current } = await openLong();
      expect(current()).toEqual(['About']);
      await scrollTo(480);
      expect(current()).toEqual(['Goals']);
      await scrollTo(100);
      expect(current()).toEqual(['About']);
      await scrollTo(700);
      expect(current()).toEqual(['History']);
    });

    it('and nothing while it is off the page, as in a tab that is not open', async () => {
      const { fixture, el, current } = await open();
      const place = el.parentElement!;
      el.remove();
      document.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('resize'));
      place.append(el);
      await fixture.whenStable();
      expect(current()).toEqual(['About']);
    });

    it('and one that something led to, also where it cannot stand on top', async () => {
      const { el, scrollTo, current } = await openLong();
      await scrollTo(480);
      el.querySelectorAll('h2')[2].focus();
      await scrollTo(490);
      expect(current()).toEqual(['History']);
      // From then on the page is scrolled by hand.
      await scrollTo(500);
      expect(current()).toEqual(['Goals']);
    });
  });
});
