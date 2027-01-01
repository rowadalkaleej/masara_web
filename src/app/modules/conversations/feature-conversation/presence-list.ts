import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { personName } from '@modules/students';
import { AppDatePipe, Tag, TextLangDirective } from '@shared';
import { GuardianPresence } from '../data-access/models';

/** For the Supervisors: which guardians are online now, when the others last were, and who never was. */
@Component({
  selector: 'app-presence-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, AppDatePipe, Tag, TextLangDirective],
  template: `
    @for (p of shown(); track p.userId) {
      <p>
        <bdi>{{ p.shownName }}</bdi>
        @if (p.isOnline) {
          <app-tag tone="success">{{ 'conversations.presence.online' | transloco }}</app-tag>
        } @else if (!p.lastSeenAt) {
          <span class="muted">{{ 'conversations.presence.never' | transloco }}</span>
        } @else {
          <span class="muted">
            {{ 'conversations.presence.lastSeen' | transloco }}
            <time dir="ltr" [attr.datetime]="p.lastSeenAt">{{
              p.lastSeenAt | appDate: 'datetime'
            }}</time>
          </span>
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 24px;
      font-size: 13px;
    }
    p {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      /* As high with the label as without it. */
      min-block-size: 24px;
      margin: 0;
    }
  `,
})
export class PresenceList {
  private readonly language = inject(LanguageService);

  readonly people = input.required<readonly GuardianPresence[]>();
  protected readonly shown = computed(() =>
    this.people().map((p) => ({
      ...p,
      shownName: personName(this.language.code(), p.name, p.nameEn),
    })),
  );
}
