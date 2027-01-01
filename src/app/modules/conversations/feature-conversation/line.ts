import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '@core';
import { AppDatePipe, guardianNames, localText, Sentence } from '@shared';
import { ConversationLine, ConversationReader, ReportLine } from '../data-access/models';
import { LinkedReportView } from '../feature-report-request/linked-report';
import { isolated } from '../ui/isolated';
import { Attachment } from './attachment';

/** The text of a line, as a translation key and its parameters. */
export function lineText(
  line: ConversationLine,
  language: 'ar' | 'en',
  nameOf: ReturnType<typeof guardianNames>,
): { key: string; params: Record<string, string> } {
  const by = isolated(nameOf(line.by));
  if ('activity' in line) {
    const activity = isolated(localText(language, line.activity.objective));
    return { key: `conversations.activities.lines.${line.kind}`, params: { by, activity } };
  }
  if ('report' in line) {
    return { key: `conversations.reportRequest.lines.${line.kind}`, params: { by } };
  }
  const person = isolated(nameOf(line.person));
  return { key: `conversations.members.lines.${line.kind}`, params: { by, person } };
}

/** A line among the messages: who added or removed which care team member, marked which activity done, or answered with a
 * report, and when. */
@Component({
  selector: 'app-conversation-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, Attachment, LinkedReportView, Sentence],
  template: `
    @let t = text();
    <p class="muted">
      <app-sentence [key]="t.key" [params]="t.params" />&ngsp;<time
        dir="ltr"
        [attr.datetime]="line().at"
        >{{ line().at | appDate: 'datetime' }}</time
      >
    </p>
    @if (activity(); as a) {
      @if (a.note) {
        <p class="note" dir="auto">{{ a.note }}</p>
      }
      @if (a.photo; as photo) {
        <app-conversation-attachment [conversationId]="conversationId()" [attachment]="photo" />
      }
    }
    @if (report(); as r) {
      <app-linked-report
        [conversationId]="conversationId()"
        [studentId]="studentId()"
        [report]="r.report"
        [reader]="reader()"
        [canRemove]="canRemoveReport()"
        (removed)="reportRemoved.emit(r)"
        (outdated)="outdated.emit()"
      />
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
  private readonly nameOf = guardianNames();
  readonly conversationId = input.required<string>();
  readonly line = input.required<ConversationLine>();
  readonly studentId = input.required<string>();
  /** Null while not known. */
  readonly reader = input.required<ConversationReader | null>();
  readonly canRemoveReport = input(false);
  readonly reportRemoved = output<ReportLine>();
  /** Somebody else was faster: what is shown is out of date. */
  readonly outdated = output<void>();
  protected readonly text = computed(() =>
    lineText(this.line(), this.language.code(), this.nameOf),
  );
  protected readonly activity = computed(() => {
    const line = this.line();
    return 'activity' in line ? line.activity : null;
  });
  protected readonly report = computed(() => {
    const line = this.line();
    return 'report' in line ? line : null;
  });
}
