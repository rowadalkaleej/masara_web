import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective, Sentence, personName } from '@shared';
import { GuardianProvider } from '../data-access/guardian-models';
import { isolated } from '../ui/iep-ui';

/** What the Supervisor wrote to the guardians, as written. The name is there once it is known who publishes it. */
@Component({
  selector: 'app-supervisor-says',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, TextLangDirective, Sentence],
  template: `
    <p class="text">
      <bdi>{{ text() }}</bdi>
    </p>
    <p class="by">
      @if (name(); as name) {
        <app-sentence key="iep.report.signed" [params]="{ name }" />
      } @else {
        {{ 'iep.report.supervisor' | transloco }}
      }
    </p>
  `,
  styles: `
    :host {
      display: block;
      padding-inline-start: 16px;
      border-inline-start: 4px solid var(--color-primary);
    }
    p {
      margin: 0;
    }
    .text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .by {
      margin-block-start: 4px;
      font-size: var(--by-size, 16px);
      color: var(--color-text-secondary);
    }
  `,
})
export class SupervisorSays {
  private readonly language = inject(LanguageService);

  readonly text = input.required<string>();
  readonly supervisor = input.required<GuardianProvider | null>();

  protected readonly name = computed(() => {
    const who = this.supervisor();
    return who && isolated(personName(this.language.code(), who.fullName, who.fullNameEn));
  });
}
