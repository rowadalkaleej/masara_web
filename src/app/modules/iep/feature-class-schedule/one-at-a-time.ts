import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ElementRef, Injector, Signal, afterNextRender, effect, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { localName } from '@shared';
import { IepEntry, IepStudent } from '../data-access/models';
import { isolated, studentName } from '../ui/iep-ui';

/**
 * What the dialogs share that go through sessions one at a time: after each step the focus goes to what is shown next, and a screen
 * reader says which session that is. Create it in an injection context.
 */
export class OneAtATime {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  /** The dialog itself takes the focus when it opens. */
  private isUnderWay = false;

  /**
   * @param now What is shown: the name of the student, the end, or that the list could not be read.
   * @param failed The list could not be read.
   */
  constructor(
    private readonly now: Signal<ElementRef<HTMLElement> | undefined>,
    failed: Signal<boolean>,
  ) {
    // The button that had the focus goes with the session.
    effect(() => {
      if (failed()) this.focus();
    });
  }

  /** A step was taken, so the focus goes along from now on. */
  start(): void {
    this.isUnderWay = true;
  }

  focus(): void {
    if (this.isUnderWay) {
      afterNextRender(() => this.now()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  announce(student: IepStudent, service: IepEntry, at: number, total: number): void {
    const lang = this.language.code();
    void this.announcer.announce(
      this.transloco.translate('iep.classSchedule.remaining.now', {
        student: isolated(studentName(student, lang)),
        service: isolated(localName(lang, service.nameAr, service.nameEn)),
        at,
        total,
      }),
    );
  }
}
