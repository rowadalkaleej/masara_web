import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { AppDatePipe } from '@shared';
import { ConversationLine } from '../data-access/models';
import { isolated } from '../ui/isolated';

/** The text of a line, as a translation key and its parameters. */
export function memberLineText({ kind, person, by }: ConversationLine, language: 'ar' | 'en') {
  return {
    key: `conversations.members.lines.${kind}`,
    params: {
      person: isolated(personName(language, person.fullName, person.fullNameEn)),
      by: isolated(personName(language, by.fullName, by.fullNameEn)),
    },
  };
}

/** A line among the messages: who added or removed which care team member, and when. */
@Component({
  selector: 'app-member-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe],
  host: { class: 'muted' },
  template: `
    @let t = text();
    {{ t.key | transloco: t.params }}
    <time dir="ltr" [attr.datetime]="line().at">{{ line().at | appDate: 'datetime' }}</time>
  `,
  styles: `
    :host {
      display: block;
      font-size: 13px;
      overflow-wrap: anywhere;
    }
    time {
      margin-inline-start: 4px;
      white-space: nowrap;
    }
  `,
})
export class MemberLine {
  private readonly language = inject(LanguageService);
  readonly line = input.required<ConversationLine>();
  protected readonly text = computed(() => memberLineText(this.line(), this.language.code()));
}
