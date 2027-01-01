import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Skeleton } from './skeleton';

describe('Skeleton', () => {
  let fixture: ComponentFixture<Skeleton>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        Skeleton,
        TranslocoTestingModule.forRoot({
          langs: { en: { common: { loading: 'Loading' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    });
    // Its element is there before the words, as it must be to be read.
    TestBed.inject(LiveAnnouncer);
    fixture = TestBed.createComponent(Skeleton);
    fixture.componentRef.setInput('kind', 'list');
    fixture.detectChanges();
  });

  const said = () => document.querySelector('.cdk-live-announcer-element')!.textContent;
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('says to a screen reader that something loads', async () => {
    await vi.waitFor(() => expect(said()).toBe('Loading'));
  });

  it('says nothing when the answer is there at once', async () => {
    fixture.destroy();
    await pause(700);
    expect(said()).toBe('');
  });
});
