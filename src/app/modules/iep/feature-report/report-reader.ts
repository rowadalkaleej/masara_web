import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { GuardianProvider } from '../data-access/guardian-models';
import { OpenReportAbout, ReportContent } from '../data-access/report-models';
import { ReportLetter, opens } from './report-letter';
import { ReportSkillView } from './report-skill';

/**
 * The letter, or one skill of it, as the guardians read it. Which one is in the address (`?skill=`), so the back button of a phone
 * leads from a skill to the letter. The staff see the same before they publish it.
 */
@Component({
  selector: 'app-report-reader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReportLetter, ReportSkillView],
  template: `
    <article class="card">
      @if (open(); as s) {
        <app-report-skill
          [skill]="s"
          [kind]="about().kind"
          [supervisor]="supervisor()"
          (closed)="toLetter()"
        />
      } @else {
        <app-report-letter
          [content]="content()"
          [about]="about()"
          [supervisor]="supervisor()"
          (opened)="cameFromLetter = true"
        />
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    article {
      max-inline-size: 48rem;
      margin-inline: auto;
    }
  `,
})
export class ReportReader {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  readonly content = input.required<ReportContent>();
  readonly about = input.required<OpenReportAbout>();
  readonly supervisor = input.required<GuardianProvider | null>();
  /** `?skill=`: its place among the skills of the content. Anything else shows the letter. */
  readonly skill = input<string>();

  private readonly view = viewChild(ReportSkillView);
  /** Then the letter is the page before the skill. */
  protected cameFromLetter = false;
  private shown: string | undefined;

  protected readonly open = computed(() => {
    const skill = this.content().skills?.[Number(this.skill() || NaN)];
    return skill && opens(skill) ? skill : null;
  });

  constructor() {
    effect(() => {
      const skill = this.skill();
      untracked(() => {
        const before = this.shown;
        this.shown = skill;
        if (skill === before) return;
        // The focus goes to the skill that opened, and back to its line in the letter.
        afterNextRender(
          () => {
            const view = this.view();
            if (view) return view.focus();
            this.cameFromLetter = false;
            this.host.nativeElement.querySelector<HTMLElement>(`[data-skill="${before}"]`)?.focus();
          },
          { injector: this.injector },
        );
      });
    });
  }

  protected toLetter(): void {
    if (this.cameFromLetter) {
      this.location.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { skill: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
