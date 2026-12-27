import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LocalNamePipe } from '@shared';
import { IepSession } from '../data-access/session-models';
import { IepSessionNamePipe } from './session-text';

/** "Session 3 of 24", which leads to its page. Among those of other services its name says the service too. */
@Component({
  selector: 'app-session-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IepSessionNamePipe, LocalNamePipe, RouterLink],
  template: `
    @let s = session();
    <a
      [routerLink]="['/iep/sessions', s.id]"
      [attr.aria-label]="(s.service | localName) + ', ' + (s | iepSessionName)"
      >{{ s | iepSessionName }}</a
    >
  `,
})
export class SessionLink {
  readonly session = input.required<Pick<IepSession, 'id' | 'service' | 'number' | 'total'>>();
}
