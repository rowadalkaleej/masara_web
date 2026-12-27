import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { AppDatePipe, localText } from '@shared';
import { ConversationLine } from '../data-access/models';
import { isolated } from '../ui/isolated';
import { Attachment } from './attachment';

/** The text of a line, as a translation key and its parameters. */
export function lineText(
  line: ConversationLine,
  language: 'ar' | 'en',
): { key: string; params: Record<string, string> } {
  const by = isolated(personName(language, line.by.fullName, line.by.fullNameEn));
  if ('activity' in line) {
    const activity = isolated(localText(language, line.activity.objective));
    return { key: `conversations.activities.lines.${line.kind}`, params: { by, activity } };
  }
  const person = isolated(personName(language, line.person.fullName, line.person.fullNameEn));
  return { key: `conversations.members.lines.${line.kind}`, params: { by, person } };
}

/** A line among the messages: who added or removed which care team member, or marked which activity done, and when. */
@Component({
  selector: 'app-conversation-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, Attachment],
  template: `
    @let t = text();
    <p class="muted">
      {{ t.key | transloco: t.params }}
      <time dir="ltr" [attr.datetime]="line().at">{{ line().at | appDate: 'datetime' }}</time>
    </p>
    @if (activity(); as a) {
      @if (a.note) {
        <p class="note" dir="auto">{{ a.note }}</p>
      }
      @if (a.photo; as photo) {
        <app-conversation-attachment [conversationId]="conversationId()" [attachment]="photo" />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 8px;
      font-size: 13px;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
    .note {
      font-size: 14px;
      white-space: pre-wrap;
    }
    time {
      margin-inline-start: 4px;
      white-space: nowrap;
    }
  `,
})
export class ConversationLineView {
  private readonly language = inject(LanguageService);
  readonly conversationId = input.required<string>();
  readonly line = input.required<ConversationLine>();
  protected readonly text = computed(() => lineText(this.line(), this.language.code()));
  protected readonly activity = computed(() => {
    const line = this.line();
    return 'activity' in line ? line.activity : null;
  });
}
