import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { LiveTyping } from '../data-access/live-events';
import { ConversationMessage, ConversationReader } from '../data-access/models';
import { isolated } from '../ui/isolated';

/** Who is writing in the open conversation, each until it is not said again in time. */
export class Typists {
  private readonly people = signal<ReadonlyMap<string, LiveTyping>>(new Map());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  readonly all = computed(() => [...this.people().values()]);

  constructor(destroyRef: DestroyRef) {
    destroyRef.onDestroy(() => this.clear());
  }

  told(typing: LiveTyping): void {
    // A guardian is not told which Supervisor it is.
    const key = typing.userId ?? typing.role;
    if (typing.forSeconds <= 0) {
      this.remove(key);
      return;
    }
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => this.remove(key), typing.forSeconds * 1000),
    );
    // Said again, a name keeps its place among the others.
    this.people.update((people) => new Map(people).set(key, typing));
  }

  /** Their message is there, so they are not writing it any more. */
  wrote(message: ConversationMessage): void {
    this.remove(message.author.userId);
    this.remove(message.authorRole);
  }

  clear(): void {
    for (const key of [...this.timers.keys()]) this.remove(key);
  }

  private remove(key: string): void {
    clearTimeout(this.timers.get(key));
    if (!this.timers.delete(key)) return;
    this.people.update((people) => new Map([...people].filter(([other]) => other !== key)));
  }
}

/** "... is typing", in a place kept free for it so that nothing moves. Not read out, because it comes and goes. */
@Component({
  selector: 'app-typing-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  host: { class: 'muted', '[class.names]': "reader() === 'staff'" },
  template: `
    @if (reader() === 'staff') {
      @if (names(); as n) {
        {{
          (n.count > 1 ? 'conversations.typing.guardians' : 'conversations.typing.guardian')
            | transloco: { names: n.text }
        }}
      }
    } @else if (supervisor()) {
      {{ 'conversations.typing.supervisor' | transloco }}
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 20px;
      overflow: hidden;
      font-size: 13px;
      line-height: 20px;
    }
    /* Names may need a second line on a phone. */
    @media (max-width: 600px) {
      :host(.names) {
        block-size: 40px;
      }
    }
  `,
})
export class TypingLine {
  private readonly language = inject(LanguageService);

  readonly typists = input.required<readonly LiveTyping[]>();
  /** The side of the person who sees this. */
  readonly reader = input.required<ConversationReader | null>();

  protected readonly supervisor = computed(() =>
    this.typists().some((t) => t.role === 'Supervisor'),
  );
  protected readonly names = computed(() => {
    const language = this.language.code();
    const names = this.typists()
      .filter((t) => t.role === 'Guardian' && t.name)
      .map((t) => isolated(personName(language, t.name!, t.nameEn)));
    if (!names.length) return null;
    return {
      count: names.length,
      text: new Intl.ListFormat(language, { type: 'conjunction' }).format(names),
    };
  });
}
