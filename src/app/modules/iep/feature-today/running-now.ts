import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, PageHeader } from '@shared';
import { OpenTogether } from '../data-access/today.store';
import { JUST_STARTED } from '../feature-session/just-started';
import { IepStudentNamesPipe } from '../ui/group-text';
import { IepIsolatedPipe, IepStudentNamePipe } from '../ui/iep-ui';
import { InPlaceOf, sinceText } from '../ui/session-text';

/**
 * The session that runs, or those of a group, over the whole page, with the one thing there is to do. The menu of the app stays where it is.
 */
@Component({
  selector: 'app-running-now',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepIsolatedPipe,
    IepStudentNamePipe,
    IepStudentNamesPipe,
    InPlaceOf,
    LocalNamePipe,
    MatButton,
    MatIcon,
    PageHeader,
    RouterLink,
    TranslocoPipe,
  ],
  template: `
    @let all = running().sessions;
    @let first = all[0];
    @let isOne = all.length === 1;
    <app-page-header
      [title]="all | iepStudentNames"
      [subtitle]="isOne ? (first.session.service | localName) : ('iep.group.session' | transloco)"
    />
    <div class="body">
      <div>
        <h2 #title tabindex="-1">
          {{
            'iep.record.runningSince' | transloco: { at: (since(first.runningSince) | iepIsolated) }
          }}
        </h2>
        @if (isOne) {
          <app-in-place-of [session]="first.session" />
        }
      </div>
      <div class="ways">
        @if (running().groupId; as id) {
          <a matButton="filled" [routerLink]="['/iep/groups', id]" [state]="state()">
            <mat-icon svgIcon="edit_note" aria-hidden="true" />
            {{ 'iep.today.record' | transloco }}
          </a>
        } @else {
          <!-- One each while it is not known which group they are. -->
          @for (r of all; track r.session.id) {
            <a matButton="filled" [routerLink]="['/iep/sessions', r.session.id]" [state]="state()">
              <mat-icon svgIcon="edit_note" aria-hidden="true" />
              {{ 'iep.today.record' | transloco }}
              @if (!isOne) {
                · <bdi>{{ r.student | iepStudentName }}</bdi>
              }
            </a>
          }
        }
      </div>
    </div>
  `,
  styles: `
    /* All that the top bar and the padding of the page leave. */
    :host {
      display: flex;
      flex-direction: column;
      min-block-size: calc(
        100dvh - 72px - var(--page-pad-block-start, 0px) - var(--page-pad-block-end, 0px)
      );
    }
    /* The button is within reach of the thumb. */
    .body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
    }
    .ways {
      display: grid;
      gap: 16px;
    }
    h2 {
      margin: 0;
      font-size: 22px;
      line-height: 30px;
      color: var(--color-primary-ink);
    }
    a {
      --mat-button-filled-container-height: 72px;
      --mat-button-filled-label-text-size: 17px;
      inline-size: 100%;
      max-inline-size: 26rem;
    }
  `,
})
export class RunningNow {
  readonly running = input.required<OpenTogether>();
  /** `FROM_TODAY` where the way back from the board leads to the Today list. */
  readonly from = input<object>({});
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  protected readonly since = sinceText();
  protected readonly state = computed(() => ({ ...JUST_STARTED, ...this.from() }));

  focus(): void {
    this.title().nativeElement.focus();
  }
}
