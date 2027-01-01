import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LoadFailed, LocalNamePipe, Tag, TextLangDirective } from '@shared';
import { MySessionsStore } from '../data-access/my-sessions.store';
import { IEP_STYLES, IepStudentNamePipe } from '../ui/iep-ui';
import { IepGapsPipe, IepSessionNamePipe, InPlaceOf, SessionStatusTag } from '../ui/session-text';

/**
 * What waits for the caller: the sessions whose day has passed, then those they started and did not sign, and those signed with something
 * missing. Each leads to its page, where the first are started or marked as Not held. Nothing without any.
 */
@Component({
  selector: 'app-sessions-needing-action',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepGapsPipe,
    IepSessionNamePipe,
    IepStudentNamePipe,
    InPlaceOf,
    LoadFailed,
    LocalNamePipe,
    MatButton,
    RouterLink,
    SessionStatusTag,
    Tag,
    TranslocoPipe,
    TextLangDirective,
  ],
  template: `
    @if (pages.items()?.length || pages.failed()) {
      <section class="card">
        <h2 class="card-title">{{ 'iep.mySessions.needsAction' | transloco }}</h2>
        <ul>
          @for (n of pages.items(); track n.session.id) {
            <li>
              <a [routerLink]="['/iep/sessions', n.session.id]">
                <bdi>{{ n.student | iepStudentName }}</bdi>
                <span
                  ><bdi>{{ n.session.service | localName }}</bdi> ·
                  {{ n.session | iepSessionName }}</span
                >
              </a>
              <span class="state">
                @if (n.session.needsRecording) {
                  <app-tag tone="waiting">{{
                    'iep.sessions.marks.needsRecording' | transloco
                  }}</app-tag>
                  <span class="muted"
                    >{{ 'iep.sessions.plannedDate' | transloco }}:
                    <bdi>{{ n.session.plannedDate | appDate }}</bdi></span
                  >
                } @else {
                  <app-session-status [status]="n.session.status" />
                }
                @if (n.isLeftOpenTooLong) {
                  <app-tag tone="waiting">{{
                    'iep.record.leftOpenTooLong.title' | transloco
                  }}</app-tag>
                } @else if (n.runningSince) {
                  <app-tag tone="information">{{ 'iep.record.running' | transloco }}</app-tag>
                }
                @if (n.session.heldDate; as day) {
                  <span class="muted"
                    >{{ 'iep.record.heldDate' | transloco }}: <bdi>{{ day | appDate }}</bdi></span
                  >
                }
              </span>
              <app-in-place-of [session]="n.session" />
              @if (n.missing?.length) {
                <span>{{ 'iep.record.missing' | transloco }} {{ n.missing! | iepGaps }}</span>
              }
            </li>
          }
        </ul>
        @if (pages.failed()) {
          <app-load-failed (retry)="pages.retry()" />
        } @else if (pages.hasMore()) {
          <button matButton="outlined" type="button" (click)="pages.more()">
            {{ 'iep.sessions.more' | transloco }}
          </button>
        }
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      .card {
        margin-block-end: 16px;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li {
        display: grid;
        gap: 4px;
        padding-block: 8px;
        border-block-start: 1px solid var(--color-border);
      }
      li a {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 12px;
        min-block-size: 44px;
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .state {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
      }
    `,
  ],
})
export class SessionsNeedingAction {
  protected readonly pages = inject(MySessionsStore).needingAction;
}
